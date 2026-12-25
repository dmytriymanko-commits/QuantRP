// A set of binds as a .json file: to keep, to move to another computer, to give to a friend.
import { randomUUID } from "node:crypto";
import { cleanBind } from "./binds.js";
import { knownHotkey, opensChat } from "./hotkeys.js";
import { T } from "../ui/lang.js";

export const FILE_LIMIT = 100_000_000;
const BINDS_MAX = 500;

/** The text of the file: the binds of one folder or of all, with their pictures inside. The person's own name and badge never go there. */
export function toFile(binds, folder = "", pictures = null) {
  const list = binds.filter((b) => !folder || b.folder === folder).flatMap(({ folder, title, text, hotkey, enter, image, place, scale }) => {
    const bind = { folder, title, text, hotkey, enter: enter !== false };
    if (!image) return [bind];
    const data = pictures?.read(image);
    return data ? [{ ...bind, place, scale, picture: data.toString("base64") }] : [];
  });
  return `${JSON.stringify({ app: "Dodatok", kind: "binds", version: 1, binds: list }, null, 2)}\n`;
}
export const fileName = (folder) => `Dodatok ${(folder || T("усі бінди")).replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim()}.json`;

/** Adds the binds of a file, each in its own folder. The same bind is not added twice, and a busy key stays with its owner. */
export function fromFile(source, binds, { taken, chatKey, pictures = null }) {
  let data;
  try { data = JSON.parse(source.replace(/^\uFEFF/, "")); } catch { return { error: T("Файл пошкоджено, або це не профіль біндів .json.") }; }
  const list = Array.isArray(data) ? data : data?.binds;
  if (!Array.isArray(list)) return { error: T("У цьому файлі немає біндів.") };
  if (list.length > BINDS_MAX) return { error: T`У файлі понад ${BINDS_MAX} біндів, це забагато.` };
  const same = (b) => JSON.stringify([b.folder, b.title, b.text, b.image]), have = new Set(binds.map(same)), used = { ...taken }, added = [];
  let lost = 0, skipped = 0;
  for (const raw of list) {
    if (typeof raw?.text !== "string") continue;
    const { bind } = cleanBind({ ...raw, id: "", hotkey: "", image: raw.picture === undefined ? undefined : typeof raw.picture === "string" && pictures?.put(Buffer.from(raw.picture, "base64")) });
    if (!bind) continue;
    if (have.has(same(bind))) { skipped++; continue; }
    have.add(same(bind));
    let hotkey = typeof raw.hotkey === "string" ? knownHotkey(raw.hotkey) : "";
    if (hotkey && (used[hotkey] || opensChat(hotkey, chatKey))) { hotkey = ""; lost++; }
    if (hotkey) used[hotkey] = bind.title;
    added.push({ ...bind, id: randomUUID(), hotkey });
  }
  if (!added.length && !skipped) return { error: T("У цьому файлі немає біндів.") };
  return { binds: [...binds, ...added], added: added.length, lost, skipped, folder: new Set(added.map((b) => b.folder)).size === 1 ? added[0].folder : "" };
}
