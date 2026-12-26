// Binds somebody else made: from a file or the shop. A person sees them whole before they are added, and agrees to their keys.
import { safeKey } from "../ui/keys.js";

/** Pictures from links of one file; each request shows its owner the person's address on the internet. */
export const LINKS_MAX = 20;
export const LINK_KINDS = ["png", "jpg", "gif", "webp"];
/** The same binds with the keys that may stay, and how many lost theirs. Without the person's word none stays. */
export function vetted(list, keys) {
  let bare = 0;
  const binds = list.map((b) => {
    if (typeof b?.hotkey !== "string" || !b.hotkey || (keys && safeKey(b.hotkey))) return b;
    if (keys) bare++;
    return { ...b, hotkey: "" };
  });
  return { binds, bare };
}
/** What the page before adding shows. */
export const preview = (list) => list.filter((b) => b && typeof b === "object").map((b) => ({
  title: String(b.title ?? ""), folder: String(b.folder ?? ""), text: String(b.text ?? ""), hotkey: typeof b.hotkey === "string" ? b.hotkey : "", keeps: typeof b.hotkey === "string" && safeKey(b.hotkey),
  picture: Boolean(b.link || b.picture), host: b.link && !b.link.startsWith("data:") ? hostOf(b.link) : "",
}));
const hostOf = (link) => { try { return new URL(link).hostname; } catch { return ""; } };
