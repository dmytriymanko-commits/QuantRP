// What a bind is and what it turns into when it is sent. Nothing here touches the keyboard.

import { opensChat } from "./hotkeys.js";
import { isPicture } from "./pictures.js";
import { T } from "../ui/lang.js";

export const VARIABLES = ["ім'я", "жетон", "час", "дата"];
const LIMIT = { title: 60, folder: 30, text: 4000 };

const two = (n) => String(n).padStart(2, "0");
const plainName = (s) => s.trim().toLocaleLowerCase("uk").replace(/[’ʼ`′]/g, "'");

/** The profile no longer holds a rank. A text that asks for one gets `rank` as plain words, or loses the mark without a trace. */
export function withoutRank(text, rank = "") {
  if (rank.trim()) return text.replace(/\{\s*посада\s*\}/gi, () => rank.trim());
  return text.replace(/,?[ \t]*\{\s*посада\s*\}(?=[ \t]*(?:[.!?;:)]|$))/gim, "").replace(/\{\s*посада\s*\}[ \t]*,?[ \t]*/gi, "");
}

/** The same marks in English. */
const ENGLISH = { name: "ім'я", badge: "жетон", time: "час", date: "дата" };
const markOf = (name) => { const n = plainName(name); return Object.hasOwn(ENGLISH, n) ? ENGLISH[n] : n; };

/** Fills {ім'я}, {жетон}, {час} and {дата}, or {name}, {badge}, {time} and {date}. Unknown names in braces stay as they are. */
export function fill(text, profile = {}, now = new Date()) {
  const values = {
    "ім'я": profile.name ?? "", "жетон": profile.badge ?? "",
    "час": `${two(now.getHours())}:${two(now.getMinutes())}`,
    "дата": `${two(now.getDate())}.${two(now.getMonth() + 1)}.${now.getFullYear()}`,
  };
  return text.replace(/\{([^{}]+)\}/g, (whole, name) => values[markOf(name)] ?? whole);
}

/** The variables a text uses that the profile leaves empty. */
export function missing(text, profile = {}) {
  const have = { "ім'я": profile.name, "жетон": profile.badge };
  const used = [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => markOf(m[1]));
  return [...new Set(used.filter((name) => name in have && !have[name]?.trim()))];
}

/** "{?LSPD|FIB|EMS}" asks which one to write before the text goes. */
const CHOICE = /\{\?([^{}]*)\}/g;
export const choicesOf = (text) => [...text.matchAll(CHOICE)].map((m) => m[1].split("|").map((o) => o.trim()));
/** Puts the chosen options in, the first one where nothing was chosen. */
export function choose(text, picks = []) {
  let i = 0;
  return text.replace(CHOICE, (_, all) => { const options = all.split("|").map((o) => o.trim()); return options[picks[i++]] ?? options[0]; });
}

/** "{|}" is where the cursor stands when the text waits in the chat: `back` is how far that is from the end. Each line is one message; "[пауза 3]" on its own line waits that many seconds. */
export function steps(text, profile, now) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const pause = /^\[\s*(?:пауза|pause)\s+(\d+(?:[.,]\d+)?)\s*\]$/i.exec(line);
    if (pause) out.push({ wait: Math.min(60, Number(pause[1].replace(",", "."))) * 1000 });
    else {
      const [head, ...rest] = fill(line, profile, now).replace(/\s+/g, " ").trim().split("{|}"), tail = rest.join("");
      out.push({ say: head + tail, ...tail && { back: tail.length } });
    }
  }
  return out;
}

const text = (value, limit) => String(value ?? "").trim().slice(0, limit);
/** Checks a bind from the form. `taken` maps hotkeys already used to what uses them. */
export function cleanBind(input, taken = {}, chatKey = "") {
  const bind = {
    id: text(input.id, 40), title: text(input.title, LIMIT.title), folder: text(input.folder, LIMIT.folder),
    ...input.group && { group: text(input.group, LIMIT.folder) }, text: withoutRank(text(input.text, LIMIT.text)), hotkey: text(input.hotkey, 40), enter: input.enter !== false,
  };
  if (input.image !== undefined) {
    if (!isPicture(input.image)) return { error: T("Оберіть зображення.") };
    const place = Number(input.place ?? 4), scale = Number(input.scale ?? 0.5), opacity = Number(input.opacity ?? 1);
    Object.assign(bind, { text: "", image: input.image, place: Number.isInteger(place) && place >= 0 && place < 9 ? place : 4, scale: Number.isFinite(scale) ? Math.min(1, Math.max(0.1, scale)) : 0.5, opacity: Number.isFinite(opacity) ? Math.min(1, Math.max(0.2, opacity)) : 1 });
    bind.title ||= T("Зображення");
  } else if (!steps(bind.text).some((s) => s.say)) return { error: T("Напишіть хоча б один рядок, який піде в чат.") };
  if (!bind.title) bind.title = steps(bind.text).find((s) => s.say).say.slice(0, 40);
  if (bind.hotkey && taken[bind.hotkey]) return { error: T`Ця клавіша вже зайнята: ${taken[bind.hotkey]}.` };
  if (opensChat(bind.hotkey, chatKey)) return { error: T`Клавіша ${chatKey} відкриває чат гри. Оберіть іншу.` };
  return { bind };
}

/** Up to 1.4.1 every new person got these categories, and "Мої" where none was written. */
const GIVEN = { "LSPD": ["Представитися", "Кайданки", "Первинний обшук", "Зачитати права"], "Трафік-стоп": ["Перша вимога", "Друга вимога", "Третя вимога"], "Загальні": ["Рація", "Подякувати"] };
/** Leaves only the categories a person made. One where they added something of their own stays whole, and no bind is lost. */
export function ownFolders(binds) {
  const given = (b) => b.folder === "Мої" || (!b.from && GIVEN[b.folder]?.includes(b.title));
  const own = new Set(binds.filter((b) => !given(b)).map((b) => b.folder));
  return binds.map((b) => own.has(b.folder) ? b : { ...b, folder: "" });
}

export const STARTER = [
  { folder: "", title: "Представитися", hotkey: "Alt+1", text: "Вітаю, департамент поліції Лос-Сантоса, {ім'я}, жетон {жетон}.\n/me показує жетон і посвідчення\nПред'явіть, будь ласка, ваші документи." },
  { folder: "", title: "Кайданки", hotkey: "Alt+2", text: "/me дістає кайданки й застібає їх на руках затриманої особи\n/do Кайданки застібнуті." },
  { folder: "", title: "Первинний обшук", hotkey: "Alt+3", text: "/me одягає рукавички й проводить первинний обшук\n/do Триває обшук." },
  { folder: "", title: "Зачитати права", hotkey: "Alt+4", text: "Вас затримано. Ви маєте право зберігати мовчання.\nУсе, що ви скажете, може бути використане проти вас у суді.\nВи маєте право на адвоката. Якщо його немає, вам нададуть державного.\nВи зрозуміли свої права?" },
  { folder: "", title: "Перша вимога", hotkey: "Alt+5", text: "Водію, говорить поліція! Зупиніться на узбіччі та заглушіть двигун. Перша вимога!" },
  { folder: "", title: "Друга вимога", hotkey: "Alt+6", text: "Водію, негайно зупиніться! Друга вимога. Інакше буде застосовано таран!" },
  { folder: "", title: "Третя вимога", hotkey: "Alt+7", text: "Водію, негайно зупиніться! Третя й остання вимога. Інакше буде відкрито вогонь по колесах!" },
  { folder: "", title: "Рація", hotkey: "", text: "/me натискає кнопку рації й передає повідомлення" },
  { folder: "", title: "Подякувати", hotkey: "", text: "Дякую за співпрацю. Гарного дня!" },
];
