// The copy of a person's own things that the site keeps for them, if they turn it on: binds, profile, notes, timers, favourites and settings.
// Pictures stay on the computer. What comes back is checked like anything from outside.
import { createHash, randomUUID } from "node:crypto";
import { PLAIN, interfaceValue } from "../ui/looks.js";
import { cleanBind } from "./binds.js";
import { DEFAULTS, LIMITS } from "./config.js";
import { knownHotkey, opensChat, orderedHotkey } from "./hotkeys.js";
import { FLAGS } from "./protocol.js";
import { minutes } from "./schedule.js";
import { TIMERS_MAX, cleanTimer } from "./timers.js";

export const NOTES_MAX = 200, NOTE_MAX = 20_000, STARS_MAX = 200, STAR_MAX = 8000;
/** Those that belong to this computer stay here: the language, the programs of the game, and whether it is on. */
const HERE = new Set(["lang", "games", "on"]), KEYS = ["showKey", "powerKey", "lawsKey", "wheelKey"];
const MINE = Object.keys(DEFAULTS).filter((k) => !HERE.has(k));

export function copyOf(me, settings) {
  return {
    v: 1, binds: me.binds.filter((b) => b.image === undefined), profile: me.profile, notes: me.notes ?? [], stars: me.stars ?? [],
    timers: (me.timers ?? []).map(({ end, ...t }) => t), settings: { ...Object.fromEntries(MINE.map((k) => [k, settings[k]])), own: settings.own ?? {}, saved: settings.saved ?? [] },
  };
}
export const printOf = (copy) => createHash("sha256").update(JSON.stringify(copy)).digest("base64url");

const list = (v, max) => Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object") : [];
const key = (v) => typeof v === "string" && v ? orderedHotkey(knownHotkey(v)) || "" : "";
const idOf = (v) => typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : randomUUID();
const plain = (o) => Object.fromEntries(Object.keys(PLAIN).map((k) => [k, interfaceValue(k, o?.[k]) ?? ""]));
const number = (k, v) => Number.isFinite(v) ? Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v)) : DEFAULTS[k];

function settingsOf(raw) {
  const out = {};
  for (const k of MINE) {
    const v = raw?.[k];
    if (v === undefined) continue;
    if (k in LIMITS) out[k] = number(k, v);
    else if (k === "look" || k in PLAIN) { const kept = v === "" ? "" : interfaceValue(k, v); if (kept !== undefined) out[k] = kept; }
    else if (KEYS.includes(k)) { const one = key(v); if (one || k !== "showKey") out[k] = one; }
    else if (k === "chatKey") { if (typeof v === "string" && /^[A-Z]$/.test(v)) out[k] = v; }
    else if (k === "mode") out[k] = v === "paste" ? "paste" : "type";
    else if (k === "timerPlace") { if (TIMER_PLACES.includes(v)) out[k] = v; }
    else if (k === "order") out[k] = Array.isArray(v) ? v.filter((x) => typeof x === "string" && /^[a-z]{1,20}$/.test(x)).slice(0, 20) : [];
    else if (typeof v === typeof DEFAULTS[k]) out[k] = v;
  }
  out.own = Object.fromEntries(Object.entries(raw?.own ?? {}).filter(([id]) => interfaceValue("look", id)).map(([id, o]) => [id, plain(o)]));
  out.saved = list(raw?.saved, 12).filter((s) => typeof s.name === "string" && s.name && interfaceValue("look", s.look)).map((s) => ({ name: s.name.slice(0, 30), look: s.look, ...plain(s), ...Object.fromEntries(["size", "opacity", "text", "icons"].map((k) => [k, number(k, s[k])])) }));
  return out;
}
export const TIMER_PLACES = ["top-left", "top", "top-right", "bottom-left", "bottom-right"];

/** Puts a copy in place of what is here. Binds with pictures were never in it, so they stay. False when it is not a copy. */
export function takeCopy(me, settings, data) {
  if (data?.v !== 1 || !Array.isArray(data.binds)) return false;
  Object.assign(settings, settingsOf(data.settings));
  const taken = Object.fromEntries(KEYS.map((k) => settings[k]).filter(Boolean).map((k) => [k, true])), ids = new Set();
  const own = (v) => { let id = idOf(v); if (ids.has(id)) id = randomUUID(); ids.add(id); return id; };
  const free = (v) => { const k = key(v); if (!k || taken[k] || opensChat(k, settings.chatKey)) return ""; taken[k] = true; return k; };
  const pictures = me.binds.filter((b) => b.image !== undefined).map((b) => { ids.add(b.id); return { ...b, hotkey: free(b.hotkey) }; });
  me.binds = [...list(data.binds, 2000).flatMap((b) => {
    if (b.image !== undefined) return [];
    const { bind } = cleanBind({ ...b, hotkey: "" });
    if (!bind) return [];
    const flags = Array.isArray(b.flags) ? FLAGS.filter((f) => b.flags.includes(f)) : [];
    return [{ ...bind, id: own(b.id), hotkey: free(b.hotkey), ...Number.isInteger(b.from) && { from: b.from }, ...flags.length && { flags }, ...flags.includes("schedulable") && { every: minutes(b.every) } }];
  }), ...pictures];
  me.profile = Object.fromEntries(["name", "badge"].map((k) => [k, String(data.profile?.[k] ?? "").slice(0, 60)]));
  me.notes = list(data.notes, NOTES_MAX).map((n) => ({ id: own(n.id), text: String(n.text ?? "").slice(0, NOTE_MAX), at: Number(n.at) || 0 }));
  me.stars = list(data.stars, STARS_MAX).filter((s) => ["laws", "rules"].includes(s.book)).map((s) => ({ book: s.book, id: String(s.id).slice(0, 40), text: String(s.text ?? "").slice(0, STAR_MAX) }));
  me.timers = list(data.timers, TIMERS_MAX).flatMap((t) => { const { timer } = cleanTimer({ ...t, hotkey: "" }); return timer ? [{ ...timer, id: own(t.id), hotkey: free(t.hotkey) }] : []; });
  return true;
}
