// Binds that send themselves every few minutes, from the moment a person starts them until they stop them.
export const EVERY = 10, LONGEST = 180;
export const minutes = (value) => { const n = Math.round(Number(value)); return Number.isFinite(n) && n >= 1 ? Math.min(LONGEST, n) : EVERY; };

/** `ready()`: the game is in front and nobody writes in the chat. A bind that comes due at another time waits, and never goes twice for it. */
export function createSchedule({ ready, send, clock = Date.now }) {
  const running = new Map();
  let busy = false;
  return {
    start(id, every) { running.set(id, { every: minutes(every) * 60_000, next: clock() }); },
    stop: (id) => id === undefined ? running.clear() : running.delete(id),
    has: (id) => running.has(id),
    get size() { return running.size; },
    /** When each one goes next. */
    list: () => Object.fromEntries([...running].map(([id, r]) => [id, r.next])),
    async tick() {
      if (busy || !running.size || !ready()) return;
      const due = [...running].filter(([, r]) => r.next <= clock()).sort((a, b) => a[1].next - b[1].next)[0];
      if (!due) return;
      busy = true;
      try { due[1].next = clock() + due[1].every; await send(due[0]); } finally { busy = false; }
    },
  };
}
