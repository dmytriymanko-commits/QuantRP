// Countdowns a person starts from the tablet or by a key in the game. An end is kept as a moment, so closing the program does not stop the clock.
import { T } from "../ui/lang.js";
export const TIMERS_MAX = 12, LONGEST = 24 * 3600;
const SHOWN = 8000;

export function cleanTimer(input, taken = {}) {
  const seconds = Math.round(Number(input?.seconds)), title = String(input?.title ?? "").trim().slice(0, 40) || T("Таймер"), hotkey = String(input?.hotkey ?? "").slice(0, 40);
  if (!Number.isFinite(seconds) || seconds < 5 || seconds > LONGEST) return { error: T("Час має бути від 5 секунд до 24 годин.") };
  if (hotkey && taken[hotkey]) return { error: T`Ця клавіша вже зайнята: ${taken[hotkey]}.` };
  return { timer: { title, seconds, hotkey } };
}
/** `list()` gives the person's timers; `onEnd(timer, late)` is told once about each that ran out, `late` in milliseconds. */
export function createTimers({ list, onEnd, onChange, clock = Date.now }) {
  const over = new Map();
  return {
    toggle(id) {
      const t = list().find((x) => x.id === id);
      if (!t) return;
      if (over.delete(id)) return onChange();
      if (t.end) delete t.end; else t.end = clock() + t.seconds * 1000;
      onChange();
    },
    /** What stands above the game: those that run, the nearest first, and for a moment those that ended. */
    shown: () => list().filter((t) => t.end || over.has(t.id)).sort((a, b) => (a.end ?? 0) - (b.end ?? 0)).map(({ id, title, end }) => ({ id, title, end: end ?? 0 })),
    forget: () => over.clear(),
    tick() {
      const now = clock();
      let changed = false;
      for (const t of list()) if (t.end && t.end <= now) { const late = now - t.end; delete t.end; over.set(t.id, now); changed = true; onEnd(t, late); }
      for (const [id, at] of over) if (now - at > SHOWN) { over.delete(id); changed = true; }
      if (changed) onChange();
    },
  };
}
