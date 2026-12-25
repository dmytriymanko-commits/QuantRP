// Ready sets of binds: what a person gives to the shop and what comes from it.
import { randomUUID } from "node:crypto";
import { cleanBind } from "./binds.js";
import { knownHotkey, opensChat } from "./hotkeys.js";
import { T } from "../ui/lang.js";

/** What goes to the site: the texts and the keys, never the person's own profile. Pictures stay at home. */
export const packed = (binds, folders) => binds.filter((b) => !b.image && folders.includes(b.folder)).map(({ folder, title, text, hotkey, enter }) => ({ folder, title, text, hotkey, enter: enter !== false }));

/** Puts a set into the binder as one folder. An earlier copy of the same set gives way. A key that is busy stays with its owner. */
export function install(binds, set, { taken, chatKey }) {
  const kept = binds.filter((b) => b.from !== set.id), used = { ...taken };
  for (const b of binds) if (b.from === set.id) delete used[b.hotkey];
  const folders = new Set(kept.map((b) => b.folder));
  let folder = String(set.title).trim().slice(0, 30) || T("Магазин");
  for (let n = 2; folders.has(folder); n++) folder = `${String(set.title).trim().slice(0, 26)} ${n}`;
  let lost = 0;
  const added = set.binds.flatMap((raw) => {
    let hotkey = knownHotkey(raw.hotkey);
    if (hotkey && (used[hotkey] || opensChat(hotkey, chatKey))) { hotkey = ""; lost++; }
    const { bind } = cleanBind({ ...raw, id: "", folder, hotkey });
    if (!bind) return [];
    if (hotkey) used[hotkey] = bind.title;
    return [{ ...bind, id: randomUUID(), from: set.id }];
  });
  return { binds: [...kept, ...added], added: added.length, lost, folder };
}
