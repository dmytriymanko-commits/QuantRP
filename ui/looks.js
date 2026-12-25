// The looks a person chooses from. The colours and shapes are in looks.css; here is how each one is laid out:
// nav: a column with names, a narrow rail of icons, or a dock at the bottom; binds: tiles, rows or small tiles.
export const LOOKS = [
  { id: "ember", name: "Жар", nav: "side", binds: "tiles" },
  { id: "glass", name: "Скло", nav: "dock", binds: "tiles" },
  { id: "day", name: "День", nav: "side", binds: "tiles" },
  { id: "patrol", name: "Патруль", nav: "rail", binds: "rows" },
  { id: "neon", name: "Неон", nav: "dock", binds: "small" },
  { id: "ink", name: "Чорнило", nav: "rail", binds: "rows" },
  { id: "terminal", name: "Термінал", nav: "side", binds: "rows" },
  { id: "pine", name: "Ялинка", nav: "side", binds: "small" },
  { id: "sunset", name: "Вайнвуд", nav: "dock", binds: "tiles" },
  { id: "carbon", name: "Карбон", nav: "rail", binds: "small" },
];
export const lookOf = (id) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
