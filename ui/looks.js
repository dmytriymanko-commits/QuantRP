// The looks a person chooses from. The colours are in looks.css; here is how each one is laid out:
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

// What a person may change on top of a look. An empty value means "as in the look".
export const FONTS = { geologica: "Geologica", montserrat: "Montserrat", nunito: "Nunito", comfortaa: "Comfortaa" };
export const NAVS = { side: "Збоку з назвами", rail: "Збоку лише іконки", dock: "Знизу" };
export const LISTS = { tiles: "Великі плитки", small: "Малі плитки", rows: "Рядки" };
export const CORNERS = { sharp: "Прямі", soft: "М'які", round: "Круглі" };
export const WALLS = ["#0f1216", "#1b2230", "#13261f", "#2a1830", "#3a1a1c", "#3b3f46", "#cfd8e3", "#f4f5f7", "#f3e9dc"];
export const PENS = ["#ffab2e", "#ff6b4a", "#ff5cc8", "#a78bfa", "#4f8dff", "#2cc3d6", "#3ecf8e", "#d8dee8"];
const CHOICES = { font: FONTS, nav: NAVS, binds: LISTS, corners: CORNERS };
export const PLAIN = { wall: "", pen: "", font: "", nav: "", binds: "", corners: "" };
/** The value to keep for a setting of the interface, or undefined when it makes no sense. */
export function interfaceValue(key, value) {
  if (key === "look") return LOOKS.some((l) => l.id === value) ? value : undefined;
  if (value === "" && key in PLAIN) return "";
  if (key === "wall" || key === "pen") return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
  return CHOICES[key] && Object.hasOwn(CHOICES[key], value) ? value : undefined;
}

// ---- Colours: whatever is chosen, the text stays readable.
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => { const [r, g, b] = parts(hex).map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const best = (on, ...of) => of.sort((a, b) => contrast(b, on) - contrast(a, on))[0];
export const inkOn = (wall) => best(wall, "#f6f7f9", "#14181e");
/** Moves a colour towards the text's until it can be told from the wallpaper. */
export function penOn(pen, wall) {
  const ink = parts(inkOn(wall));
  for (let k = 0; k < 1; k += .1) {
    const c = `#${parts(pen).map((v, i) => Math.round(v + (ink[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
    if (contrast(c, wall) >= 3) return c;
  }
  return inkOn(wall);
}
