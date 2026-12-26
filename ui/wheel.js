/** The wheel of binds: up to ten around the place where the mouse stood. The first is at the top, then clockwise. */
export const WHEEL_MOST = 10, WHEEL = { width: 640, height: 520, rx: 240, ry: 200, still: 45 };
const angle = (i, n) => i / n * 2 * Math.PI;
/** Where the i-th of n stands, from the middle. */
export const spokeAt = (i, n) => ({ x: Math.sin(angle(i, n)) * WHEEL.rx, y: -Math.cos(angle(i, n)) * WHEEL.ry });
/** Which one the mouse points at, or -1 while it is near the middle. */
export function spokeOf(dx, dy, n) {
  if (!n || Math.hypot(dx, dy) < WHEEL.still) return -1;
  return Math.round(((Math.atan2(dx / WHEEL.rx, -dy / WHEEL.ry) / (2 * Math.PI)) + 1) * n) % n;
}
