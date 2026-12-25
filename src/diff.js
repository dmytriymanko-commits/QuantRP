// Finds what changed between the text of a law a person has read and the text on the forum now.

/** The longest common subsequence as a list of [kind, value]: "=" kept, "-" removed, "+" added. */
export function diff(before, after) {
  let start = 0, a = before.length, b = after.length;
  while (start < a && start < b && before[start] === after[start]) start++;
  while (a > start && b > start && before[a - 1] === after[b - 1]) { a--; b--; }
  const head = before.slice(0, start).map((v) => ["=", v]), tail = before.slice(a).map((v) => ["=", v]);
  const x = before.slice(start, a), y = after.slice(start, b), n = x.length, m = y.length;
  // A rewritten text this large has nothing to line up, and the table would not fit in memory.
  if (n * m > 9_000_000) return [...head, ...x.map((v) => ["-", v]), ...y.map((v) => ["+", v]), ...tail];
  const w = m + 1, best = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  const mid = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { mid.push(["=", x[i]]); i++; j++; }
    else if (i < n && (j === m || best[(i + 1) * w + j] >= best[i * w + j + 1])) mid.push(["-", x[i++]]);
    else mid.push(["+", y[j++]]);
  }
  return [...head, ...mid, ...tail];
}

const words = (s) => s.match(/\s+|[\p{L}\p{N}'’ʼ]+|[^\s\p{L}\p{N}]/gu) ?? [];
const merge = (parts) => parts.reduce((out, [kind, value]) => {
  if (out.length && out.at(-1)[0] === kind) out.at(-1)[1] += value; else out.push([kind, value]);
  return out;
}, []);
const shared = (parts) => parts.reduce((n, [kind, v]) => n + (kind === "=" ? v.trim().length : 0), 0);

/**
 * Compares two texts, given as lists of paragraphs. Returns paragraphs, each a list of [kind, text];
 * inside a corrected paragraph only the changed words are marked.
 */
export function compare(before, after) {
  const out = [];
  let gone = [], came = [];
  const flush = () => {
    // Each new paragraph is matched with the removed one it shares the most with, in order.
    for (const text of came) {
      let at = -1, parts, most = 0;
      gone.forEach((old, i) => {
        const p = diff(words(old), words(text)), n = shared(p);
        if (n > most && n >= Math.min(old.length, text.length) * 0.4) { most = n; at = i; parts = p; }
      });
      if (at < 0) { out.push([["+", text]]); continue; }
      for (const old of gone.splice(0, at)) out.push([["-", old]]);
      gone.shift();
      out.push(merge(parts));
    }
    for (const old of gone) out.push([["-", old]]);
    gone = []; came = [];
  };
  for (const [kind, value] of diff(before, after)) {
    if (kind === "-") gone.push(value);
    else if (kind === "+") came.push(value);
    else { flush(); out.push([["=", value]]); }
  }
  flush();
  return out;
}
export const isChanged = (parts) => parts.some(([kind]) => kind !== "=");
