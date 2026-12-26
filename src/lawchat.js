// An article on its way into the chat of the game. The text comes from the forum, so it may only be said: it never becomes a command.
export const PIECE = 120, PIECES_MAX = 8;
/** The messages of one article, cut between words; null when there would be too many of them. */
export function messagesOf(text, size = PIECE) {
  const words = String(text).replace(/[{\[]/g, "(").replace(/[}\]]/g, ")").replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim().split(" ").filter(Boolean), out = [];
  let line = "";
  for (let word of words) {
    // A cut may bring any word to the beginning, where a slash would make it a command.
    if (!line) word = word.replace(/^\/+/, "");
    if (line && line.length + 1 + word.length > size) { out.push(line); line = ""; word = word.replace(/^\/+/, ""); }
    for (; word.length > size; word = word.slice(size).replace(/^\/+/, "")) out.push(word.slice(0, size));
    if (word) line += (line ? " " : "") + word;
  }
  if (line) out.push(line);
  return out.length > PIECES_MAX ? null : out;
}
