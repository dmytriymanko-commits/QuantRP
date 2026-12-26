// Sets of binds another binder saves as a .protocol file (JSON, "format": "protocol-binds"). The file comes from outside, so nothing in it is trusted.
import { knownHotkey, orderedHotkey } from "./hotkeys.js";
import { PICTURE_LIMIT } from "./pictures.js";
import { T } from "../ui/lang.js";

const ALIASES = { ins: "Insert", del: "Delete", pgup: "PageUp", pgdn: "PageDown", pagedn: "PageDown", control: "Ctrl", return: "Enter", spacebar: "Space", scrlk: "ScrollLock", caps: "CapsLock", xbutton1: "Mouse4", xbutton2: "Mouse5", mbutton: "Mouse3", middlemouse: "Mouse3" };
/** Their name of a key in ours, or "" when there is no such key. */
export function theirHotkey(name) {
  const parts = String(name).split(/\s*\+\s*(?=.)/).map((p) => ALIASES[p.trim().toLowerCase()] ?? p.trim().replace(/^num(?:pad)?[ _]?(\d)$/i, "num$1").replace(/^[a-z]$/, (c) => c.toUpperCase()).replace(/^(ctrl|alt|shift|home|end|insert|delete|enter|tab|space|up|down|left|right|f\d+)$/i, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()));
  return orderedHotkey(knownHotkey(parts.join("+")));
}
const PLACES = ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"];
const placeOf = (name) => { const at = PLACES.indexOf(String(name).replace(/^(top|bottom)-center$/, "$1").replace(/^center-(left|right)$/, "$1")); return at < 0 ? 4 : at; };
const str = (v) => typeof v === "string" ? v : "";

/** Their binds in our form and what of them we cannot do. A picture stays a link here (`link`) until someone downloads it. */
export function readProtocol(data) {
  const list = [], left = new Map(), miss = (what) => left.set(what, (left.get(what) ?? 0) + 1);
  for (const set of Array.isArray(data.sets) ? data.sets : []) {
    let group = "";
    for (const item of Array.isArray(set?.items) ? set.items : []) {
      const title = str(item?.label).trim(), link = str(item?.imageSrc).trim();
      if (item?.type === "divider") { group = title; continue; }
      if (item?.type !== "bind" && item?.type !== "cheat") { miss(T("записи невідомого виду")); continue; }
      const hotkey = item.hotkey ? theirHotkey(item.hotkey) : "", base = { folder: str(set.name), group, title, hotkey };
      if (item.hotkey && !hotkey) miss(T("невідомі клавіші"));
      if (item.type === "cheat") {
        if (link) list.push({ ...base, link, place: placeOf(item.cheatPosition), opacity: Number.isFinite(item.cheatOpacity) ? item.cheatOpacity / 100 : 1 });
        else miss(T("шпаргалки без картинки"));
        continue;
      }
      if (!str(item.text).trim()) { miss(T("бінди без тексту")); continue; }
      if (link) miss(T("картинка біля тексту"));
      if (item.schedulable) miss(T("надсилання за розкладом"));
      if (item.recordAfterBind) miss(T("запис після бінда"));
      if (item.screenshotAfterBind) miss(T("знімок екрана після бінда"));
      if (item.blockGameKey) miss(T("блокування клавіші в грі"));
      if (item.trigger && item.trigger !== "press") miss(T("інший спосіб натискання"));
      if (item.showInWheel) miss(T("колесо вибору"));
      list.push({ ...base, text: item.text, enter: item.autoSend !== false });
    }
  }
  if (Array.isArray(data.triggers)) for (const _ of data.triggers) miss(T("тригери"));
  return { list, left: [...left].map(([what, n]) => `${what}: ${n}`) };
}

/** Only an ordinary public https address: a file must not make the program knock on the home network. */
export function publicLink(link) {
  let url; try { url = new URL(link); } catch { return ""; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return url.protocol === "https:" && !url.port && !url.username && !url.password && /\.[a-z][a-z0-9-]*$/.test(host) && !/\.(local|localhost|internal|intranet|lan|home|corp|arpa)$/.test(host) ? url.href : "";
}
/** The bytes of a picture from a link, or nothing. */
export async function download(link, get = fetch) {
  const inline = /^data:image\/[\w.+-]+;base64,([\w+/=\s]+)$/.exec(link);
  if (inline) return Buffer.from(inline[1], "base64");
  const url = publicLink(link);
  if (!url) return null;
  try {
    const r = await get(url, { redirect: "error", credentials: "omit", signal: AbortSignal.timeout(20_000) });
    if (!r.ok || Number(r.headers.get("content-length")) > PICTURE_LIMIT) return null;
    const parts = []; let size = 0;
    for await (const part of r.body) { size += part.length; if (size > PICTURE_LIMIT) return null; parts.push(part); }
    return Buffer.concat(parts);
  } catch { return null; }
}
