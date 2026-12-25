// The search in the laws, the same for the list and for the open text.

const plain = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
/** 5000 also finds $5.000 and 5 000; 8.2 does not find 18.2. */
function pattern(word) {
  const number = /^(\D*)(\d{4,})(\D*)$/.exec(word);
  const body = number ? plain(number[1]) + number[2].replace(/\B(?=(\d{3})+$)/g, "[.,\\s\\u00a0]?") + plain(number[3]) : plain(word).replace(/['’ʼ`′]/g, "['’ʼ`′]");
  return new RegExp((/^\d/.test(word) ? "(?<!\\d)" : "") + body, "giu");
}
export const wordsOf = (query) => [...new Set(query.trim().split(/\s+/).filter(Boolean))].map(pattern);
/** Where the words stand in a text, in order and without overlaps; empty unless every word is there. */
export function hits(text, words) {
  const all = [];
  for (const w of words) { const found = [...text.matchAll(w)].map((m) => [m.index, m.index + m[0].length]); if (!found.length) return []; all.push(...found); }
  const out = [];
  for (const [from, to] of all.sort((a, b) => a[0] - b[0])) { const last = out.at(-1); if (last && from <= last[1]) last[1] = Math.max(last[1], to); else out.push([from, to]); }
  return out;
}
/** A piece of a long text around its first hit, cut into [is it a hit, text]. */
export function snippet(text, words, most = 130) {
  const found = hits(text, words), first = found[0]?.[0] ?? 0;
  let from = text.length <= most || first < most / 2 ? 0 : text.lastIndexOf(" ", first - 30) + 1;
  const to = Math.min(text.length, from + most), out = [];
  if (from) out.push([false, "…"]);
  for (const [a, b] of found) { if (a >= to || b <= from) continue; if (a > from) out.push([false, text.slice(from, a)]); out.push([true, text.slice(Math.max(a, from), b)]); from = b; }
  if (from < to) out.push([false, text.slice(from, to)]);
  if (Math.max(from, to) < text.length) out.push([false, "…"]);
  return out;
}
