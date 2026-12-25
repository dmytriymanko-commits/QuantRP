// What a bind is and what it turns into when it is sent. Nothing here touches the keyboard.

export const VARIABLES = ["ім'я", "посада", "жетон", "час", "дата"];
const LIMIT = { title: 60, folder: 30, text: 4000 };

const two = (n) => String(n).padStart(2, "0");
const plainName = (s) => s.trim().toLocaleLowerCase("uk").replace(/[’ʼ`′]/g, "'");

/** Fills {ім'я}, {посада}, {жетон}, {час} and {дата}. Unknown names in braces stay as they are. */
export function fill(text, profile = {}, now = new Date()) {
  const values = {
    "ім'я": profile.name ?? "", "посада": profile.rank ?? "", "жетон": profile.badge ?? "",
    "час": `${two(now.getHours())}:${two(now.getMinutes())}`,
    "дата": `${two(now.getDate())}.${two(now.getMonth() + 1)}.${now.getFullYear()}`,
  };
  return text.replace(/\{([^{}]+)\}/g, (whole, name) => values[plainName(name)] ?? whole);
}

/** The variables a text uses that the profile leaves empty. */
export function missing(text, profile = {}) {
  const have = { "ім'я": profile.name, "посада": profile.rank, "жетон": profile.badge };
  const used = [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => plainName(m[1]));
  return [...new Set(used.filter((name) => name in have && !have[name]?.trim()))];
}

/** Each line is one message; "[пауза 3]" on its own line waits that many seconds. */
export function steps(text, profile, now) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const pause = /^\[\s*пауза\s+(\d+(?:[.,]\d+)?)\s*\]$/i.exec(line);
    if (pause) out.push({ wait: Math.min(60, Number(pause[1].replace(",", "."))) * 1000 });
    else out.push({ say: fill(line, profile, now).replace(/\s+/g, " ").trim() });
  }
  return out;
}

const NAMED = {
  NumpadAdd: "numadd", NumpadSubtract: "numsub", NumpadMultiply: "nummult", NumpadDivide: "numdiv", NumpadDecimal: "numdec",
  Insert: "Insert", Delete: "Delete", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
  ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Space: "Space", Backquote: "`", Minus: "-", Equal: "=",
};
/** Turns a pressed key into Electron's name for it. Returns {error} for what would get in the way of typing or of Windows. */
export function hotkeyFrom({ code, ctrlKey, altKey, shiftKey, metaKey }) {
  if (/^(Control|Alt|Shift|Meta)/.test(code)) return {};
  if (metaKey) return { error: "Клавіша Windows зайнята системою." };
  const key = /^Key[A-Z]$/.test(code) ? code[3] : /^Digit\d$/.test(code) ? code[5] : /^Numpad\d$/.test(code) ? `num${code[6]}` : /^F([1-9]|1\d|2[0-4])$/.test(code) ? code : NAMED[code];
  if (!key) return { error: "Ця клавіша не підходить. Спробуйте F1–F12, цифровий блок або Alt з цифрою." };
  const alone = /^(F\d+|num.+|Insert|Home|End|PageUp|PageDown)$/.test(key);
  if (!alone && !ctrlKey && !altKey) return { error: "Додайте Ctrl або Alt, інакше ця клавіша перестане працювати в грі." };
  if (altKey && ["F4", "Space"].includes(key)) return { error: "Це поєднання зайняте Windows." };
  return { hotkey: [ctrlKey && "Ctrl", altKey && "Alt", shiftKey && "Shift", key].filter(Boolean).join("+") };
}

const text = (value, limit) => String(value ?? "").trim().slice(0, limit);
/** Checks a bind from the form. `taken` maps hotkeys already used to what uses them. */
export function cleanBind(input, taken = {}) {
  const bind = {
    id: text(input.id, 40), title: text(input.title, LIMIT.title), folder: text(input.folder, LIMIT.folder) || "Мої",
    text: text(input.text, LIMIT.text), hotkey: text(input.hotkey, 40), enter: input.enter !== false,
  };
  if (!steps(bind.text).some((s) => s.say)) return { error: "Напишіть хоча б один рядок, який піде в чат." };
  if (!bind.title) bind.title = steps(bind.text).find((s) => s.say).say.slice(0, 40);
  if (bind.hotkey && taken[bind.hotkey]) return { error: `Ця клавіша вже зайнята: ${taken[bind.hotkey]}.` };
  return { bind };
}

export const STARTER = [
  { folder: "LSPD", title: "Представитися", hotkey: "Alt+1", text: "Вітаю, департамент поліції Лос-Сантоса, {посада} {ім'я}, жетон {жетон}.\n/me показує жетон і посвідчення\nПред'явіть, будь ласка, ваші документи." },
  { folder: "LSPD", title: "Кайданки", hotkey: "Alt+2", text: "/me дістає кайданки й застібає їх на руках затриманої особи\n/do Кайданки застібнуті." },
  { folder: "LSPD", title: "Первинний обшук", hotkey: "Alt+3", text: "/me одягає рукавички й проводить первинний обшук\n/do Триває обшук." },
  { folder: "LSPD", title: "Зачитати права", hotkey: "Alt+4", text: "Вас затримано. Ви маєте право зберігати мовчання.\nУсе, що ви скажете, може бути використане проти вас у суді.\nВи маєте право на адвоката. Якщо його немає, вам нададуть державного.\nВи зрозуміли свої права?" },
  { folder: "Трафік-стоп", title: "Перша вимога", hotkey: "Alt+5", text: "Водію, говорить поліція! Зупиніться на узбіччі та заглушіть двигун. Перша вимога!" },
  { folder: "Трафік-стоп", title: "Друга вимога", hotkey: "Alt+6", text: "Водію, негайно зупиніться! Друга вимога. Інакше буде застосовано таран!" },
  { folder: "Трафік-стоп", title: "Третя вимога", hotkey: "Alt+7", text: "Водію, негайно зупиніться! Третя й остання вимога. Інакше буде відкрито вогонь по колесах!" },
  { folder: "Загальні", title: "Рація", hotkey: "", text: "/me натискає кнопку рації й передає повідомлення" },
  { folder: "Загальні", title: "Подякувати", hotkey: "", text: "Дякую за співпрацю. Гарного дня!" },
];
