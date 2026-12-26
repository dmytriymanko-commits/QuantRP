// A set of binds as a .json file: to keep, to move to another computer, to give to a friend.
import { randomUUID } from "node:crypto";
import { cleanBind } from "./binds.js";
import { knownHotkey, opensChat } from "./hotkeys.js";
import { readProtocol } from "./protocol.js";
import { T } from "../ui/lang.js";

export const FILE_LIMIT = 100_000_000;
const BINDS_MAX = 500;

/** The text of the file: the binds of one folder or of all, with their pictures inside. The person's own name and badge never go there. */
export function toFile(binds, folder = "", pictures = null) {
  const list = binds.filter((b) => !folder || b.folder === folder).flatMap(({ folder, title, text, hotkey, enter, group, image, place, scale, opacity }) => {
    const bind = { folder, title, text, hotkey, enter: enter !== false, ...group && { group } };
    if (!image) return [bind];
    const data = pictures?.read(image);
    return data ? [{ ...bind, place, scale, opacity, picture: data.toString("base64") }] : [];
  });
  return `${JSON.stringify({ app: "Dodatok", kind: "binds", version: 1, binds: list }, null, 2)}\n`;
}
export const fileName = (folder) => `Dodatok ${(folder || T("усі бінди")).replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim()}.json`;

/** What a file holds: our own set or one of another binder. */
export function readBinds(source) {
  let data;
  try { data = JSON.parse(source.replace(/^\uFEFF/, "")); } catch { return { error: T("Файл пошкоджено, або це не профіль біндів.") }; }
  const { list, left = [] } = data?.format === "protocol-binds" ? readProtocol(data) : { list: Array.isArray(data) ? data : data?.binds };
  if (!Array.isArray(list)) return { error: T("У цьому файлі немає біндів.") };
  if (list.length > BINDS_MAX) return { error: T`У файлі понад ${BINDS_MAX} біндів, це забагато.` };
  return { list, left };
}
export function fromFile(source, binds, options) { const file = readBinds(source); return file.error ? file : addBinds(file.list, binds, options); }

/** Adds binds to those a person has, each in its own folder. The same bind is not added twice, and a busy key stays with its owner. */
export function addBinds(list, binds, { taken, chatKey, pictures = null }) {
  const same = (b) => JSON.stringify([b.folder, b.title, b.text, b.image]), have = new Set(binds.map(same)), used = { ...taken }, added = [];
  let lost = 0, skipped = 0;
  for (const raw of list) {
    if (typeof raw?.text !== "string" && raw?.picture === undefined) continue;
    const { bind } = cleanBind({ ...raw, id: "", hotkey: "", image: raw.picture === undefined ? undefined : pictures?.put(typeof raw.picture === "string" ? Buffer.from(raw.picture, "base64") : Buffer.isBuffer(raw.picture) ? raw.picture : Buffer.alloc(0)) ?? "" });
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
