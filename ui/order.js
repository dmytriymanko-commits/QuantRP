/** The sections in the person's own order. One that is new to them stands at the end. */
export function inOrder(sections, order = []) {
  const place = ([id]) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return [...sections].sort((a, b) => place(a) - place(b));
}
/** The list with one thing moved to another place. */
export function moved(list, from, to) { const out = [...list]; out.splice(to, 0, ...out.splice(from, 1)); return out; }

/**
 * Lets the buttons of a menu change places while the mouse holds one: only up and down, or only sideways where they stand in a row.
 * `onmove(from, to)` is called once it is let go. Alt with an arrow does the same from the keyboard.
 */
export function sortable(menu, onmove) {
  const items = () => [...menu.children];
  menu.addEventListener("pointerdown", (e) => {
    const item = e.target.closest("button"), all = items(), from = all.indexOf(item);
    if (e.button !== 0 || from < 0 || all.length < 2) return;
    const boxes = all.map((x) => x.getBoundingClientRect()), row = Math.abs(boxes[1].top - boxes[0].top) < 4;
    const start = (b) => row ? b.left : b.top, size = (b) => row ? b.width : b.height, at = (ev) => row ? ev.clientX : ev.clientY, shift = (px) => px ? `translate${row ? "X" : "Y"}(${px}px)` : "";
    const gap = start(boxes[1]) - start(boxes[0]) - size(boxes[0]), low = start(boxes[0]) - start(boxes[from]), high = start(boxes.at(-1)) + size(boxes.at(-1)) - start(boxes[from]) - size(boxes[from]);
    let to = from, dragging = false;
    const move = (ev) => {
      const by = at(ev) - at(e);
      if (!dragging) { if (Math.abs(by) < 6) return; dragging = true; menu.dataset.sorting = "1"; item.classList.add("held"); item.setPointerCapture(e.pointerId); }
      const px = Math.min(high, Math.max(low, by)), near = start(boxes[from]) + px, far = near + size(boxes[from]);
      // The edge that goes first decides, so a wide button also passes a narrow one.
      to = boxes.filter((b, i) => i !== from && start(b) + size(b) / 2 < (i < from ? near : far)).length;
      const step = size(boxes[from]) + gap;
      all.forEach((x, i) => { x.style.transform = shift(i === from ? px : i > from && i <= to ? -step : i < from && i >= to ? step : 0); });
    };
    const end = (ev) => {
      for (const [name, fn] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) removeEventListener(name, fn);
      if (!dragging) return;
      delete menu.dataset.sorting; item.classList.remove("held"); all.forEach((x) => { x.style.transform = ""; });
      // The click that follows a move does not open the section.
      const quiet = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener("click", quiet, { capture: true, once: true }); setTimeout(() => removeEventListener("click", quiet, true));
      if (ev.type === "pointerup" && to !== from) onmove(from, to);
    };
    for (const [name, fn] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) addEventListener(name, fn);
  });
  menu.addEventListener("keydown", (e) => {
    const from = items().indexOf(e.target.closest("button")), to = from + ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key] ?? 0);
    if (!e.altKey || from < 0 || to === from || to < 0 || to >= items().length) return;
    e.preventDefault(); onmove(from, to);
  });
}
