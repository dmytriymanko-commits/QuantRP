import { inOrder, moved, sortable } from "./order.js";
import { risky } from "./risky.js";
import { safeKey } from "./keys.js";
import { PARTS, partOf } from "./rules.js";
import { CORNERS, FONTS, LISTS, LOOKS, NAVS, PENS, WALLS, inkOn, isWorn, lookOf, penOn } from "./looks.js";
import { LANGS, T, lang, locale, setLang } from "./lang.js";
import { WHEEL_MOST, spokeAt } from "./wheel.js";
import { hits, snippet, wordsOf } from "./find.js";
const { call, onState, onNote } = window.binder;
/** The window above the game shows only the laws. */
const TIMERS = location.hash === "#timers", WHEEL = location.hash === "#wheel" || TIMERS, ASK = location.hash === "#ask", ALONE = ASK || WHEEL || location.hash === "#laws";
let state = await call("state");
setLang(state.settings.lang); document.documentElement.lang = lang;

/** h("p.hint", {onclick}, "text", child): text is always text, never markup. */
function h(tag, props, ...children) {
  if (props instanceof Node || typeof props !== "object" || Array.isArray(props) || props === null) { children.unshift(props); props = {}; }
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== "string") el[k] = v;
    else if (v !== undefined && v !== false && v !== null) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
  return el;
}
const ICONS = {
  binder: "M4 7h16v10H4zM8.5 13.5h7", laws: "M12 5v14M8.5 19h7M5 8h14M5 8l-2.5 5.5h5zM19 8l-2.5 5.5h5z", profile: "M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 19.5c.6-3.2 3.4-5 7-5s6.4 1.8 7 5",
  rules: "M7 4h10v16H7zM10 8.500h4M10 12h4M10 15.500h2.500",
  gear: "M12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
  power: "M12 4v8M7 7.5a7 7 0 1 0 10 0", hide: "M4 4l16 16M10.5 6.2A9 9 0 0 1 12 6c4.5 0 7.5 3.5 9 6a14 14 0 0 1-2.5 3.2M6.5 8A14 14 0 0 0 3 12c1.5 2.5 4.5 6 9 6a9 9 0 0 0 3.5-.7",
  play: "M8 5.5v13l10.5-6.5z", stop: "M7 7h10v10H7z", edit: "M5 19h3.5L18 9.5 14.5 6 5 15.5z", plus: "M12 6v12M6 12h12", refresh: "M19 12a7 7 0 1 1-2-5M19 4v4h-4", down: "M12 5v14M7 14l5 5 5-5", pin: "M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6", up: "M12 19V5M7 10l5-5 5 5", back: "M19 12H5M10 7l-5 5 5 5",
  idea: "M9.5 18h5M10.5 21h3M9.5 18c0-2.500-3.500-3.700-3.500-8a6 6 0 0 1 12 0c0 4.300-3.500 5.500-3.500 8",
  picture: "M4 5.500h16v13H4zM4 15.500l4.500-4 4 3.500 3-2.500 4.500 3.500M15.500 9.500h.01",
  timers: "M12 20.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15zM12 9v4l2.500 2M10 3h4M12 3v2.500", notes: "M6.500 4h11v16h-11zM9.500 8.500h5M9.500 12h5M9.500 15.500h3M4.500 8h3M4.500 12h3M4.500 16h3",
  star: "M12 4.500l2.300 4.900 5.200.7-3.800 3.700.9 5.300L12 16.500l-4.600 2.600.9-5.300L4.500 10.100l5.200-.7z", chat: "M4.500 5.500h15v10.500h-9l-4 3.500V16h-2z",
  cross: "M7 7l10 10M17 7L7 17",
  clock: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 7.500V12l3 2",
  trash: "M5 7.5h14M9.5 7.5V5h5v2.5M7 7.5l.8 11.5h8.4L17 7.5M10.5 11v4.5M13.5 11v4.5",
  cart: "M3.5 5H6l2 10h9.5l2-7.5H6.6M9.5 19.5h.01M16 19.5h.01",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "i"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICONS[name]); svg.append(path);
  return svg;
}
const $ = (id) => document.getElementById(id);
const plural = (n, one, few, many) => `${n} ${{ one, few }[new Intl.PluralRules(lang).select(n)] ?? many}`;
const KEY = { Mouse3: T("Коліщатко"), Mouse4: T("Миша 4"), Mouse5: T("Миша 5"), Up: "↑", Down: "↓", Left: "←", Right: "→", Space: T("Пробіл"), numadd: "Num +", numsub: "Num −", nummult: "Num ×", numdiv: "Num ÷", numdec: "Num ." };
const keyName = (k) => KEY[k] ?? (/^num\d$/.test(k) ? `Num ${k[3]}` : k);
const keysOf = (hotkey) => hotkey.split(/\+(?=.)/).map(keyName);
const clockOf = (at) => new Date(at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long", year: "numeric" });
const when = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const penned = new DOMParser().parseFromString(await (await fetch("art/whats-new.svg")).text(), "text/html").querySelector("svg");

const NAV = [["binder", T("Біндер"), "binder"], ["laws", T("Законодавча база"), "laws"], ["rules", T("Правила сервера"), "rules"], ["timers", T("Таймери"), "timers"], ["notes", T("Блокнот"), "notes"]];
/** The administrator closes and opens sections for everybody. A closed one opens only for them; whatever people keep there stays. */
const hidden = (page) => (state.user?.closed ?? ["binder"]).includes(page), closed = (page) => hidden(page) && !state.user?.admin;
const at = { page: "home", folder: "", edit: null, law: null, query: "", hit: -1, tab: "interface", shop: null, desk: "me", block: null, idea: "", before: "home", note: "", find: "", goto: "" };
// The books from the forum are shown the same way. What is open and looked for in the other one waits on the shelf.
const BOOKS = {
  laws: { count: T("Законів зі змінами"), often: T("Планшет звіряє тексти з форумом щодня о 00:01. Зміни буде виділено кольором, доки ви не натиснете «Ознайомився»."), search: T("Пошук у законодавчій базі"), choose: T("Оберіть закон зліва"), loading: T("Завантажую законодавчу базу"), none: T("Законів ще немає"), fresh: T("Це новий закон."), gone: T("Цей закон прибрали з форуму. Після ознайомлення він зникне зі списку.") },
  rules: { count: T("Правил зі змінами"), often: T("Планшет звіряє правила з форумом раз на тиждень. Зміни буде виділено кольором, доки ви не натиснете «Ознайомився»."), search: T("Пошук у правилах сервера"), choose: T("Оберіть правила зліва"), loading: T("Завантажую правила сервера"), none: T("Правил ще немає"), fresh: T("Це нові правила."), gone: T("Ці правила прибрали з форуму. Після ознайомлення вони зникнуть зі списку.") },
};
const EMPTY = { law: null, query: "", hit: -1, lawText: null, found: { found: [], counts: {}, total: 0 } }, shelf = {};
let book = "laws", { lawText, found } = EMPTY;
function turn(to) {
  if (to === book) return;
  if (book) shelf[book] = { law: at.law, query: at.query, hit: at.hit, lawText, found };
  const { law, query, hit, ...rest } = shelf[to] ?? EMPTY;
  Object.assign(at, { law, query, hit }); ({ lawText, found } = rest); book = to;
}
// Where the person is, saved as they go: closing the program at any moment loses nothing.
let kept, keeping;
function keep(now) {
  if (!state.user || ASK || WHEEL) return;
  const books = { ...shelf, [book]: { law: at.law, query: at.query } };
  for (const b in books) books[b] = { law: books[b].law, query: books[b].query };
  const view = ALONE ? { page: at.page, books } : { page: at.page === "news" ? "home" : at.page, news: at.page === "news", folder: at.folder, tab: at.tab, books, edit: at.edit, idea: at.idea, note: at.note, before: at.before }, text = JSON.stringify(view);
  if (text === kept) return;
  clearTimeout(keeping);
  const save = () => { kept = text; return call("view", ALONE ? "laws" : "main", view); };
  if (now) return save(); keeping = setTimeout(save, 200);
}
async function restore() {
  const v = state.view?.[ALONE ? "laws" : "main"];
  if (ALONE) at.page = Object.hasOwn(BOOKS, v?.page) ? v.page : "laws";
  if (!v) return;
  for (const k of ALONE ? [] : ["folder", "tab", "edit", "idea", "before", "note"]) if (v[k] !== undefined) at[k] = v[k];
  if (!ALONE && Object.hasOwn(PAGES, v.page)) at.page = v.page;
  for (const name of Object.keys(BOOKS)) {
    const { law, query = "" } = v.books?.[name] ?? {}, there = law && state[name].list.some((l) => l.id === law);
    shelf[name] = { ...EMPTY, query, found: query ? await call("searchLaws", name, query) : EMPTY.found, ...(there ? { law, lawText: await call("law", name, law) } : {}) };
  }
  const now = Object.hasOwn(BOOKS, at.page) ? at.page : "laws"; book = ""; turn(now);
}
/** Runs a request and shows what went wrong. True when it went well. */
async function ask(name, ...args) { const r = await call(name, ...args); if (r?.error) { say(r.error, "error"); return false; } return r ?? true; }

function say(text, kind = "info", go) {
  if (kind === "law" && at.page === go && document.hasFocus()) return;
  const note = h(go ? "button.note" : "div.note", go ? { onclick: () => { note.remove(); follow(go); } } : {}, text);
  note.classList.add(kind);
  if (kind !== "law") document.querySelectorAll(".note.info, .note.error").forEach((n) => n.remove());
  while ($("notes").children.length > 2) $("notes").firstChild.remove();
  $("notes").append(note);
  setTimeout(() => note.remove(), kind === "law" ? 15_000 : 6000);
}
function follow(go) { const [page, id] = go.split(":"); if (id) { turn(page); at.page = page; openLaw(id); } else open(go); }
function open(page) {
  if (page === "idea" && at.page !== "idea") at.before = at.page;
  if (page === "profile" && state.user.admin && at.desk !== "me") openDesk();
  if (Object.hasOwn(BOOKS, page)) { turn(page); freshen().then((now) => now && render(true)); }
  if (page === book) document.querySelectorAll(".note.law").forEach((n) => n.remove());
  Object.assign(at, { page, edit: null, shop: null, timer: null }); if (page === "news") call("readNews"); render(true);
}

// ---- Frame
let taps = 0, tapTimer;
/** The letter D with a plus inside: an addition to the game. It takes the colour of the chosen look. */
function logo() {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "logo");
  path.setAttribute("fill-rule", "evenodd"); path.setAttribute("d", "M14 6h17c15 0 27 11.5 27 26S46 58 31 58H14a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8zM25.5 18v9.5H16v9h9.5V46h9v-9.5H44v-9h-9.5V18z");
  svg.append(path);
  return svg;
}
function brand(big) {
  return h(big ? "div.brand" : "button.brand", { "aria-label": big ? "Dodatok by Lil Beagle" : T("Dodatok, головна сторінка"), title: big ? "" : T("Головна сторінка"), "aria-current": !big && at.page === "home" && "page", onclick: () => { tap(); if (!big && at.page !== "home") open("home"); } }, logo(), h("span", "Dodatok"), h("small", "by Lil Beagle"));
}
/** Five quick taps on the logo or the signature let the beagle out. */
function tap() {
  clearTimeout(tapTimer); tapTimer = setTimeout(() => (taps = 0), 1500);
  if (++taps < 5 || document.querySelector(".beagle")) return;
  taps = 0;
  const dog = h("div.beagle", h("img", { src: "art/run.svg", alt: "" }));
  dog.addEventListener("animationend", (e) => e.target === dog && dog.remove());
  document.querySelector(".screen").append(dog);
}
$("sign").addEventListener("click", tap);
$("idea").append(icon("idea"), T("Поділитись ідеєю")); $("idea").addEventListener("click", () => open("idea"));
function whatsNew(fresh) {
  // The handwriting is drawn for Ukrainian; English is written in the font of the signature.
  const svg = lang === "en" ? h("span.penned", T("Що нового?")) : penned.cloneNode(true);
  const b = h("button.whats-new", { onclick: () => open("news"), "aria-current": at.page === "news" && "page", title: fresh ? T("Є оновлення") : "" }, h("span.bulb"), svg);
  b.classList.toggle("fresh", fresh);
  if (fresh && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const round = { duration: 6000, iterations: Infinity }, writing = 0.55;
    for (const s of svg.querySelectorAll("[data-at]")) {
      const [start, share] = s.dataset.at.split(" ").map(Number);
      s.style.strokeDasharray = "1 2";
      s.animate([{ strokeDashoffset: 1.1, offset: 0 }, { strokeDashoffset: 1.1, offset: start * writing }, { strokeDashoffset: 0, offset: Math.min(1, (start + share) * writing) }, { strokeDashoffset: 0, offset: 1 }], round);
    }
    if (lang === "en") svg.animate([{ clipPath: "inset(-10% 100% -10% 0)", offset: 0 }, { clipPath: "inset(-10% 0 -10% 0)", offset: writing }, { clipPath: "inset(-10% 0 -10% 0)", offset: 1 }], round);
    svg.animate([{ opacity: 1 }, { opacity: 1, offset: .9 }, { opacity: 0, offset: .98 }, { opacity: 0 }], round);
  }
  return b;
}
const face = (u) => u.avatar ? h("img.face", { src: u.avatar, alt: "" }) : h("span.face", [...u.name][0].toLocaleUpperCase("uk"));
let sideKey, side;
function sidebar() {
  const changed = Object.fromEntries(Object.keys(BOOKS).map((b) => [b, state[b].list.filter((l) => l.kind).length])), fresh = state.newsFresh, nav = inOrder(NAV, state.settings.order);
  // Rebuilt only when it says something new, so the handwriting and the neon run on undisturbed.
  const key = JSON.stringify([at.page, changed, fresh, state.user, nav]);
  if (key === sideKey || side?.querySelector("[data-sorting]")) return side;
  sideKey = key;
  const item = ([page, name, i]) => h("button", { onclick: () => open(page), "aria-current": at.page === page && "page", title: name, "aria-label": name }, icon(i), h("span", name), changed[page] > 0 && h("span.count", { title: BOOKS[page].count }, String(changed[page])));
  const menu = h("nav.nav", { "aria-label": T("Розділи") }, nav.map(item));
  sortable(menu, (from, to) => {
    const order = moved(nav, from, to).map(([id]) => id), held = document.activeElement?.closest(".nav button")?.getAttribute("aria-label");
    state.settings.order = order; call("set", "order", order); render();
    if (held) [...document.querySelectorAll(".nav button")].find((b) => b.getAttribute("aria-label") === held)?.focus({ focusVisible: false });
  });
  return side = h("aside.side", brand(), menu, whatsNew(fresh),
    h("button.me", { onclick: () => open("profile"), "aria-current": at.page === "profile" && "page", title: T("Профіль"), "aria-label": T`Профіль: ${state.user.name}` }, face(state.user), h("span", state.user.name, h("small", `@${state.user.username}`)), state.user.ideas > 0 && h("span.count", { title: T("Нові ідеї") }, String(state.user.ideas))));
}
let closing = 0;
/** Closes the program itself. The first press asks, because beside it stands the button that only hides the tablet. */
async function exit() {
  if (closing) { await keep(true); return call("quit"); }
  closing = setTimeout(() => { closing = 0; bar(); }, 4000); bar();
  $("tools").querySelector(".exit").focus({ focusVisible: false });
}
function bar() {
  $("clock").replaceChildren(h("b", new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })), h("span", day.format(new Date())));
  const [dot, text] = !state.user ? ["", T("Вхід не виконано")] : state.running ? ["on", T("Надсилаю в чат")] : state.game.found ? ["on", T("Гру знайдено")] : ["wait", T("Чекаю на гру")];
  $("status").replaceChildren(h(`span.dot${dot && `.${dot}`}`), text);
  if (ASK) {
    $("idea").hidden = true; $("status").textContent = "";
    $("tools").replaceChildren(h("button.tool", { onclick: () => call("askClose"), title: T`Закрити (${"Esc"})`, "aria-label": T("Не надсилати") }, icon("cross")));
    return;
  }
  if (ALONE) {
    $("status").replaceChildren(...state.user ? NAV.filter(([b]) => Object.hasOwn(BOOKS, b) && !closed(b)).map(([b, name]) => h("button.book", { "aria-pressed": String(at.page === b), onclick: () => open(b) }, name)) : []); $("idea").hidden = true;
    $("tools").replaceChildren(h("button.tool", { onclick: () => call("hideLaws"), title: T`Закрити (${["Esc", state.settings.lawsKey && keysOf(state.settings.lawsKey).join(" + ")].filter(Boolean).join(T(" або "))})`, "aria-label": T("Закрити вікно законів") }, icon("cross")));
    return;
  }
  const on = state.settings.on;
  $("idea").hidden = !state.user; at.page === "idea" ? $("idea").setAttribute("aria-current", "page") : $("idea").removeAttribute("aria-current");
  $("tools").replaceChildren(...[
    state.user && h("button.power", { onclick: () => call("power"), "aria-pressed": String(on), title: on ? T("Вимкнути біндер") : T("Увімкнути біндер") }, on ? T("Увімкнено") : T("Вимкнено"), h("span.switch", h("span", icon("power")))),
    h("button.tool.gear", { onclick: () => showMenu($("menu").hidden), "aria-haspopup": "true", "aria-expanded": String(!$("menu").hidden), "aria-current": at.page === "settings" && state.user && "page", title: T("Меню"), "aria-label": T("Меню") }, icon("gear")),
    h(`button.tool.exit${closing ? ".sure" : ""}`, { onclick: exit, title: T("Закрити програму"), "aria-label": closing ? T("Точно закрити програму?") : T("Закрити програму") }, closing ? T("Закрити?") : icon("cross")),
  ].filter(Boolean));
  if (!$("menu").hidden) fillMenu();
}

// ---- The menu of the gear
const FLAGS = {
  uk: '<rect width="30" height="20" fill="#0057b7"/><rect y="10" width="30" height="10" fill="#ffd700"/>',
  en: '<rect width="30" height="20" fill="#012169"/><path d="M0 0l30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0l30 20M30 0L0 20" stroke="#c8102e" stroke-width="1.6"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6.6"/><path d="M15 0v20M0 10h30" stroke="#c8102e" stroke-width="4"/>',
};
function flag(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 30 20"); svg.setAttribute("aria-hidden", "true"); svg.innerHTML = FLAGS[id];
  return svg;
}
let filled;
function fillMenu() {
  const { onTop, showKey } = state.settings, key = JSON.stringify([onTop, showKey, Boolean(state.user)]);
  if (key === filled) return;
  filled = key;
  const held = [...$("menu").querySelectorAll("button")].indexOf(document.activeElement);
  const go = (act) => () => { showMenu(false); act(); };
  $("menu").replaceChildren(...[
    h("button.item.pin", { onclick: () => call("pin"), "aria-pressed": String(onTop), title: onTop ? T("Поверх інших вікон: увімкнено") : T("Поверх інших вікон: вимкнено") }, icon("pin"), h("span", T("Закріпити вікно")), h("span.switch.small", h("span"))),
    h("button.item", { onclick: go(() => call("hide")) }, icon("hide"), h("span", T("Приховати")), h("kbd.key", keyName(showKey))),
    state.user && h("button.item", { onclick: go(() => open("settings")) }, icon("gear"), h("span", T("Налаштування"))),
    h("div.flags", { role: "group", "aria-label": T("Мова") }, Object.entries(LANGS).map(([id, name]) => h("button", { onclick: async () => { await keep(true); showMenu(false); call("language", id); }, "aria-pressed": String(id === lang), title: name, "aria-label": name }, flag(id)))),
  ].filter(Boolean));
  if (held >= 0) $("menu").querySelectorAll("button")[held]?.focus({ focusVisible: false });
}
function showMenu(on) { $("menu").hidden = !on; filled = ""; bar(); if (on) $("menu").querySelector("button").focus({ focusVisible: false }); }
addEventListener("pointerdown", (e) => { if (!$("menu").hidden && !e.target.closest("#menu, .gear")) showMenu(false); });
addEventListener("blur", () => { if (!$("menu").hidden) showMenu(false); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("menu").hidden) { showMenu(false); $("tools").querySelector(".gear").focus(); } });

// ---- Sign-in
function gate() {
  return h("div.gate", brand(true), h("div", state.signing
    ? [h("h1", T("Підтвердьте на сайті")), h("ol.how", h("li", T("У браузері на цьому комп'ютері відкрився сайт Beagle Family. Увійдіть там через Discord, якщо ще не ввійшли.")), h("li", T("Натисніть «Підключити». Планшет запрацює сам за кілька секунд."))),
      h("div.rowed", h("button.btn.second", { onclick: () => ask("signIn") }, T("Відкрити сайт ще раз")), h("button.link", { onclick: () => call("cancelSignIn") }, T("Скасувати")))]
    : [h("h1", T("Планшет чекає на вхід")), h("p", T("Щоб він запрацював, увійдіть на сайті Beagle Family:")), h("ol.how", h("li", T("Натисніть кнопку нижче, і в браузері відкриється сайт.")), h("li", T("Увійдіть там через Discord.")), h("li", T("Підтвердьте, що планшет ваш."))),
      h("button.btn.enter", { onclick: () => ask("signIn") }, T("Увійти на сайті")), h("p.hint", T("Це потрібно зробити один раз. Планшет бачить лише ваше ім'я та аватар."))],
    h("p.hint", T`Версія ${state.version}`)));
}

// ---- Binder
const pictureUrl = (id) => `picture://file/${id}`;
function binderPage() {
  const folders = [...new Set(state.binds.map((b) => b.folder))].filter(Boolean);
  if (at.folder && !folders.includes(at.folder)) at.folder = "";
  // Inside a category the binds stand under the headings their set came with, those without one first.
  const groupsOf = (list) => at.folder ? [...new Set(["", ...list.map((b) => b.group ?? "")])].flatMap((g) => list.filter((b) => (b.group ?? "") === g)) : list;
  const shown = groupsOf(state.binds.filter((b) => !at.folder || b.folder === at.folder));
  const tab = (name, label) => h("button", { "aria-pressed": String(at.folder === name), onclick: () => { at.folder = name; render(true); } }, label);
  // The first press asks, the second deletes. Only this person's own copy goes.
  const drop = (b) => {
    const name = T`Видалити: ${b.title}`, calm = () => { delete go.dataset.sure; go.setAttribute("aria-label", name); go.replaceChildren(icon("trash")); };
    const go = h("button.tool.drop", { title: T("Видалити"), "aria-label": name, onclick: async () => {
      if (!go.dataset.sure) { go.dataset.sure = "1"; go.setAttribute("aria-label", T("Точно видалити?")); go.replaceChildren(T("Видалити?")); setTimeout(calm, 4000); return; }
      if (await ask("deleteBind", b.id)) say(T`Бінд «${b.title}» видалено.`);
    } }, icon("trash"));
    return go;
  };
  const row = (b) => {
    const next = state.scheduled[b.id], timed = b.flags?.includes("schedulable") && !b.image;
    const live = state.running === b.id || state.shown === b.id, go = live ? (b.image ? T("Сховати") : T("Зупинити")) : b.image ? T("Показати поверх гри") : T("Надіслати в гру"), bad = state.failedKeys.includes(b.hotkey);
    const li = h("li.bind", h("h2", b.title), b.image ? h("div.thumb", h("img", { src: pictureUrl(b.image), alt: "" })) : h("p", b.text.split("\n").map((l) => l.trim()).filter(Boolean).join("  ")),
      h("div.foot", h("div.keys", bad ? { title: T("Цю клавішу зайняла інша програма. Оберіть іншу.") } : {}, b.hotkey ? keysOf(b.hotkey).map((k) => h(`kbd.key${bad ? ".bad" : ""}`, k)) : h("span.key.none", T("Без клавіші")), next && h("span.hint", T`далі о ${clockOf(next)}`)),
        h("div.acts", timed && h("button.tool.timed", { onclick: () => ask("schedule", b.id), "aria-pressed": String(Boolean(next)), title: next ? T("Зупинити розклад") : T`Надсилати кожні ${b.every ?? 10} хв`, "aria-label": `${next ? T("Зупинити розклад") : T("Надсилати за розкладом")}: ${b.title}` }, icon("clock")), h("button.tool", { onclick: () => ask("fire", b.id), title: go, "aria-label": `${go}: ${b.title}` }, icon(live ? "stop" : "play")),
          h("button.tool", { onclick: () => { at.edit = { ...b, wheel: b.flags?.includes("showInWheel"), scheduled: b.flags?.includes("schedulable") }; render(true); }, title: T("Змінити"), "aria-label": T`Змінити: ${b.title}` }, icon("edit")), drop(b))));
    li.classList.toggle("live", live);
    return li;
  };
  return h(`section.page${state.settings.on ? "" : ".off"}`, h("div.head", h("h1", T("Біндер")), h("div.rowed.push", h("button.shop", { onclick: openShop, title: T("Готові профілі від інших гравців") }, icon("cart"), T("Магазин")),
      h("button.shop", { onclick: loadFile, title: T("Додати бінди з файлу .protocol або .json") }, icon("down"), T("З файлу")),
      h("button.shop", { onclick: saveFile, disabled: !state.binds.length, title: at.folder ? T`Зберегти категорію «${at.folder}» у файл .protocol` : T("Зберегти всі бінди у файл .protocol") }, icon("up"), T("У файл")),
      h("button.btn", { onclick: () => { at.edit = { folder: at.folder, enter: true }; render(true); } }, icon("plus"), T("Новий бінд")))),
    !state.settings.on && h("div.alert", h("p", T("Біндер вимкнено, клавіші в грі не діють.")), h("button.btn", { onclick: () => call("power") }, T("Увімкнути"))),
    state.game.needsAdmin && h("div.alert", h("p", T("Гру запущено від імені адміністратора, тому Windows не пропускає до неї текст. Найкраще закрити гру й відкрити її звичайним запуском. Якщо не допоможе, перезапустіть Dodatok так само, але тоді він не оновлюватиметься.")), h("button.btn.second", { onclick: () => call("asAdmin") }, T("Перезапустити Dodatok так само"))),
    Object.keys(state.scheduled).length > 0 && h("div.alert", h("p", T`За розкладом надсилаються: ${plural(Object.keys(state.scheduled).length, T("бінд"), T("бінди"), T("біндів"))}. Вони чекають, доки гра на екрані й ви не пишете в чаті.`), h("button.btn", { onclick: () => call("scheduleStop") }, T("Зупинити всі"))),
    at.loaded && h("div.alert", h("p", at.loaded), h("button.btn", { onclick: () => { at.loaded = ""; render(true); } }, T("Зрозуміло"))),
    h("div.tabs", tab("", T("Усі")), folders.map((f) => tab(f, f))),
    shown.length ? h("ul.binds.scroll", shown.map((b, i) => [at.folder && b.group && b.group !== shown[i - 1]?.group && h("li.group", b.group), row(b)])) : h("div.empty", h("p", T("Тут ще немає біндів. Додайте фразу або команду, оберіть клавішу, і вона піде в чат одним натисканням."))));
}

// ---- The same binds as a .protocol file
async function saveFile() {
  const r = await call("bindsSave", at.folder);
  if (r?.error) say(r.error, "error"); else if (r?.name) say(T`Збережено: ${r.name}`);
}
async function loadFile() {
  const r = await call("bindsLoad");
  if (r?.error) return say(r.error, "error");
  if (!r?.offer) return;
  at.offer = { ...r.offer, keys: false, links: false }; render(true);
}
/** The texts of somebody else's binds; commands other than /me and /do stand out. */
const strangeLines = (b) => h("p.lines", b.text.split("\n").map((l, i) => [i > 0 && "\n", risky(l) ? h("mark.cmd", l) : l]));
const strangeKeys = (b) => h("div.keys", b.hotkey ? [keysOf(b.hotkey).map((k) => h("kbd.key", k)), !b.keeps && h("span.hint", T("не призначиться, бо потрібна в грі"))] : h("span.key.none", T("Без клавіші")));
const strangeHint = (binds) => binds.some((b) => b.text.split("\n").some(risky)) && h("p.hint.warn", T("Кольором виділено команди гри, крім /me і /do. Перевірте, що вони роблять, перш ніж додавати."));
/** A box that is off until the person agrees. */
const consent = (o, name, label) => { const box = h("input", { type: "checkbox", onchange: () => { o[name] = box.checked; } }); box.checked = Boolean(o[name]); return h("label.check", box, h("span", label)); };
function offerPage() {
  const o = at.offer, back = () => { at.offer = null; render(true); }, withKeys = o.items.filter((b) => b.hotkey).length;
  const pictures = o.items.filter((b) => b.host).length, hosts = [...new Set(o.items.map((b) => b.host).filter(Boolean))];
  const go = h("button.btn", { onclick: async () => { go.disabled = true; await addOffer(o); go.disabled = false; } }, T`Додати ${plural(o.items.length, T("бінд"), T("бінди"), T("біндів"))}`);
  return h("section.page", h("div.head", h("div.rowed", h("button.tool", { onclick: back, title: T("Назад"), "aria-label": T("Назад") }, icon("back")), h("h1", o.name)), go),
    h("p.hint", T("Перегляньте бінди з файлу. Поки ви їх не додасте, нічого не зміниться.")), strangeHint(o.items),
    (withKeys > 0 || pictures > 0) && h("div.consents", withKeys > 0 && consent(o, "keys", T`Призначити клавіші з файлу: ${withKeys}`),
      pictures > 0 && consent(o, "links", T`Завантажити зображення (${o.far}) з ${hosts.slice(0, 3).join(", ")}${hosts.length > 3 ? T(" та інших") : ""}. Ці сайти побачать вашу IP-адресу.`)),
    h("ul.binds.scroll.whole", o.items.map((b) => h("li.bind", h("h2", b.title || T("Без назви")), b.picture && !b.text ? h("p.lines", b.host ? T`Зображення з ${b.host}` : T("Зображення у файлі")) : strangeLines(b), h("div.foot", strangeKeys(b), b.folder && h("span.hint", b.folder))))));
}
async function addOffer(o) {
  const r = await call("bindsAdd", { keys: o.keys, links: o.links });
  at.offer = null;
  if (r?.error) { render(true); return say(r.error, "error"); }
  if (!r || r.canceled) return render(true);
  // What did not come over is said on the page and stays until it is read.
  at.loaded = [r.unasked > 0 && T`Зображень не завантажено: ${r.unasked}. Щоб додати їх, відкрийте файл ще раз і дозвольте завантаження, до 20 за раз.`, r.failed?.length && T`Не вдалося завантажити зображення: ${r.failed.join(", ")}. Перевірте інтернет і відкрийте файл ще раз: додасться лише те, чого бракує.`, r.left?.length && T`Dodatok цього не вміє, тож не перенесено: ${r.left.join(", ")}. Самі бінди працюють.`].filter(Boolean).join(" ");
  if (!r.added) { render(true); return say(r.failed?.length ? T("Нових біндів не додано.") : T("Усі бінди з цього файлу вже є в біндері.")); }
  state = await call("state");
  say(T`Додано ${plural(r.added, T("бінд"), T("бінди"), T("біндів"))}.${r.skipped ? T` Уже були: ${r.skipped}.` : ""}${bareWords(r)}`);
  at.folder = r.folder; render(true);
}
const bareWords = (r) => `${r.lost ? T` Без клавіші: ${r.lost}, бо її вже зайнято.` : ""}${r.bare ? T` Без клавіші: ${r.bare}, бо вона потрібна в грі.` : ""}`;

// ---- The shop: ready sets of binds from other people, by faction
const FACTIONS = ["EMS", "FIB", "USSS", "GOV", "BCSD", "NG", "LSPD", "Інше"];
let shop = { list: null, error: "", version: 0 };
async function openShop() {
  at.shop = { faction: at.shop?.faction ?? "" }; at.edit = null; shop.error = ""; render(true);
  const r = await call("shop");
  if (Array.isArray(r)) shop.list = r; else shop.error = r?.error ?? T("Магазин не відповідає.");
  shop.version++; render();
}
const sure = (label, question, act, kind = "btn.second") => {
  const b = h(`button.${kind}`, { type: "button", onclick: async () => {
    if (b.dataset.sure) return act();
    b.dataset.sure = "1"; b.textContent = question; setTimeout(() => { delete b.dataset.sure; b.textContent = label; }, 4000);
  } }, label);
  return b;
};
const setLine = (s) => `${s.author}, ${plural(s.count, T("бінд"), T("бінди"), T("біндів"))}${s.takes ? T`, встановили ${plural(s.takes, T("людина"), T("людини"), T("людей"))}` : ""}`;
function shopPage() {
  const S = at.shop, list = shop.list ?? [], back = () => { if (S.set || S.draft) { S.set = S.draft = null; render(true); } else { at.shop = null; render(true); } };
  const head = (title, ...rest) => h("div.head", h("div.rowed", h("button.tool", { onclick: back, title: T("Назад"), "aria-label": T("Назад") }, icon("back")), h("h1", title)), ...rest);
  if (S.draft) return shareForm(S.draft, head, back);
  if (S.set) {
    const s = S.set, have = state.binds.some((b) => b.from === s.id);
    const get = async () => {
      const r = await call("shopInstall", s.id, S.keys === true);
      if (r?.error) return say(r.error, "error");
      state = await call("state");
      say(T`Додано ${plural(r.added, T("бінд"), T("бінди"), T("біндів"))} у категорію «${r.folder}».${bareWords(r)}`);
      at.shop = null; at.folder = r.folder; render(true);
    };
    return h("section.page", head(s.title, have ? sure(T("Встановити ще раз"), T("Замінити ваші зміни?"), get) : h("button.btn", { onclick: get }, T("Встановити"))),
      h("p.hint", T`${s.faction}. ${setLine(s)}. Оновлено ${day.format(s.at)}`), s.about && h("p.about", s.about), strangeHint(s.binds), s.binds.some((b) => b.hotkey) && h("div.consents", consent(S, "keys", T`Призначити клавіші з профілю: ${s.binds.filter((b) => b.hotkey).length}`)),
      h("ul.binds.scroll.whole", s.binds.map((b) => h("li.bind", h("h2", b.title), strangeLines(b), h("div.foot", strangeKeys({ ...b, keeps: safeKey(b.hotkey ?? "") }))))),
      (have || s.mine || s.canDelete) && h("div.rowed.under", have && h("button.btn.second", { onclick: async () => { await call("shopUninstall", s.id); say(T("Профіль прибрано з біндера.")); } }, T("Прибрати з біндера")),
        s.mine && h("button.btn.second", { onclick: () => { S.draft = s; render(true); } }, T("Оновити в магазині")),
        s.canDelete && sure(T("Видалити з магазину"), T("Точно видалити?"), async () => { if (await ask("shopDelete", s.id)) { S.set = null; openShop(); } }, "btn.danger")));
  }
  const tab = (f, label) => { const n = list.filter((s) => !f || s.faction === f).length; return h("button", { "aria-pressed": String(S.faction === f), onclick: () => { S.faction = f; render(true); } }, label, n > 0 && h("span.n", String(n))); };
  const shown = list.filter((s) => !S.faction || s.faction === S.faction);
  const look = async (s) => { const r = await call("shopSet", s.id); if (r?.error) return say(r.error, "error"); S.set = r; S.keys = false; render(true); };
  return h("section.page", head(T("Магазин"), h("button.btn", { onclick: () => { S.draft = { faction: S.faction }; render(true); } }, icon("plus"), T("Викласти свій профіль"))),
    h("div.tabs", tab("", T("Усі")), FACTIONS.map((f) => tab(f, T(f)))),
    shop.error ? h("div.alert", h("p", shop.error), h("button.btn", { onclick: openShop }, T("Спробувати ще раз")))
      : !shop.list ? h("p.hint", T("Відкриваю магазин"))
        : shown.length ? h("ul.binds.scroll", shown.map((s) => h("li.bind.set-card", { onclick: () => look(s) }, h("h2", h("button.link", { onclick: (e) => { e.stopPropagation(); look(s); } }, s.title)), h("p", s.about || T("Без опису")),
          h("div.foot", h("span.hint", setLine(s)), state.binds.some((b) => b.from === s.id) ? h("span.key", T("Встановлено")) : h("span.key", T(s.faction))))))
          : h("div.empty", h("p", S.faction ? T`Для ${S.faction === "Інше" ? T("цього розділу") : S.faction} профілів ще немає. Викладіть свій, і він з'явиться тут першим.` : T("Магазин ще порожній. Викладіть свій профіль, і він з'явиться тут першим."))));
}
function shareForm(d, head, back) {
  // Pictures are not given to the shop, only texts.
  const texts = state.binds.filter((b) => !b.image), folders = [...new Set(texts.map((b) => b.folder))];
  const faction = h("select", { required: true }, h("option", { value: "", selected: !d.faction }, T("Оберіть")), FACTIONS.map((f) => h("option", { value: f, selected: f === d.faction }, T(f))));
  const title = h("input", { value: d.title ?? "", maxlength: "60", required: true, placeholder: T("Патруль і трафік-стоп") }), about = h("input", { value: d.about ?? "", maxlength: "300", placeholder: T("Для кого і що всередині") });
  const boxes = folders.map((f) => { const c = h("input", { type: "checkbox", value: f }); c.checked = folders.length === 1; return c; });
  return h("section.page", head(d.id ? T("Оновити профіль") : T("Викласти свій профіль")), h("form.form.scroll", { onsubmit: async (e) => {
    e.preventDefault();
    const r = await call("shopShare", { id: d.id, faction: faction.value, title: title.value, about: about.value, folders: boxes.filter((c) => c.checked).map((c) => c.value) });
    if (r?.error) return say(r.error, "error");
    say(d.id ? T("Профіль оновлено.") : T("Профіль у магазині. Його вже бачать усі.")); at.shop = { faction: faction.value }; openShop();
  } },
    h("div.two", h("label", T("Фракція"), faction), h("label", T("Назва профілю"), title)), h("label", T("Опис"), about),
    h("div.field", T("Які категорії викласти"), folders.length ? folders.map((f, i) => h("label.check", boxes[i], h("span", f || T("Без категорії"), " ", h("span.hint", plural(texts.filter((b) => b.folder === f).length, T("бінд"), T("бінди"), T("біндів")))))) : h("p.hint", T("У вас ще немає біндів."))),
    texts.length < state.binds.length && h("p.hint", T("Бінди-зображення в магазин не потрапляють. Передати їх можна файлом .protocol: «Біндер», кнопка «У файл».")),
    h("p.hint", T("Усі побачать тексти, клавіші та ваше ім'я на сайті. Дані з «Профілю» (ім'я в грі й жетон) не викладаються: замість {ім'я} кожен побачить своє.")),
    h("div.rowed", h("button.btn", d.id ? T("Оновити") : T("Викласти")), h("button.btn.second", { type: "button", onclick: back }, T("Скасувати")))));
}

let capturing;
const MOUSE = { 1: "Mouse3", 3: "Mouse4", 4: "Mouse5" };
/** A button that takes one pressed key or two pressed together; they count once a finger is lifted. `everywhere`: the key must work outside the game too. */
function capture(value, except, onpick, { clear = true, everywhere = false } = {}) {
  let hotkey = value ?? "", down = [];
  const b = h("button.capture", { type: "button" }), off = h("button.link", { type: "button", onclick: () => { hotkey = ""; draw(); onpick(""); } }, T("Прибрати"));
  const draw = (now) => { b.classList.toggle("now", Boolean(now)); b.replaceChildren(...(now ? [T("Натисніть одну кнопку або дві разом")] : hotkey ? keysOf(hotkey).flatMap((k) => [h("kbd.key", k), " "]) : [T("Обрати клавішу")])); off.hidden = !hotkey || !clear; };
  const EVENTS = { keydown: press, keyup: lift, mousedown: press, mouseup: lift, blur: stop };
  function stop() { if (capturing !== stop) return; capturing = null; for (const [name, fn] of Object.entries(EVENTS)) removeEventListener(name, fn, true); call("choosing", false); draw(); }
  function press(e) {
    if (e.type === "mousedown" && !MOUSE[e.button]) return stop();
    e.preventDefault(); e.stopPropagation();
    if (e.code === "Escape") return stop();
    const code = MOUSE[e.button] ?? e.code;
    if (!e.repeat && !down.includes(code)) down.push(code);
  }
  async function lift(e) {
    e.preventDefault(); e.stopPropagation();
    const codes = down; down = [];
    if (!codes.length) return;
    const r = await call("hotkey", codes, except, everywhere);
    if (capturing !== stop) return;
    if (r.error) return say(r.error, "error");
    if (r.hotkey) { const before = hotkey; hotkey = r.hotkey; stop(); if (await onpick(hotkey) === false) { hotkey = before; draw(); } }
  }
  b.addEventListener("click", () => { capturing?.(); down = []; capturing = stop; call("choosing", true); for (const [name, fn] of Object.entries(EVENTS)) addEventListener(name, fn, true); draw(true); });
  draw();
  return h("div.rowed", b, off);
}
const ONE_OF = lang === "en" ? "{?yes|no}" : "{?так|ні}";
const PAUSE = lang === "en" ? "[pause 2]" : "[пауза 2]";
// ---- The small window above the game where a bind asks which words to write
const PIECES = /(\{\?[^{}]*\})/;
function askPage({ title, text }) {
  const picks = [], send = h("button.btn", T("Надіслати"));
  const lines = text.split("\n").filter((l) => l.trim()).map((line) => h("p", line.split(PIECES).filter(Boolean).map((piece) => {
    if (!PIECES.test(piece)) return piece.replaceAll("{|}", "…");
    const list = h("select", { "aria-label": T`Варіант ${picks.length + 1}` }, piece.slice(2, -1).split("|").map((o, i) => h("option", { value: String(i) }, o.trim())));
    picks.push(list); return list;
  })));
  return h("form.asking", { onsubmit: (e) => { e.preventDefault(); call("askDone", picks.map((s) => Number(s.value))); }, onkeydown: (e) => { if (e.key === "Enter" && e.target.tagName === "SELECT") { e.preventDefault(); e.currentTarget.requestSubmit(); } } },
    h("h1", title), h("div.scroll.lines", lines), h("div.rowed", send, h("button.btn.second", { type: "button", onclick: () => call("askClose") }, T("Скасувати")), h("p.hint", T("Стрілки змінюють варіант, Tab переходить далі, Enter надсилає."))));
}

// ---- The wheel of binds above the game
function wheelPage({ items }) {
  return h("div.wheel", h("p.hub"), items.map((b, i) => { const { x, y } = spokeAt(i, items.length); return h("div.spoke", { style: `left:calc(50% + ${x.toFixed(1)}px);top:calc(50% + ${y.toFixed(1)}px)` }, b.image && icon("picture"), h("span", b.title)); }));
}
function turnWheel(w) {
  document.querySelectorAll(".spoke").forEach((e, i) => e.classList.toggle("on", i === w.pick));
  document.querySelector(".hub").textContent = w.items[w.pick]?.title ?? T("Наведіть і відпустіть");
}

// ---- A bind that shows a picture
const PICTURES = "image/*,.tif,.tiff,.heic,.heif,.jxl,.jxr,.wdp,.dds,.psd";
const wantsPicture = () => !closed("binder") && at.page === "binder" && !at.shop && at.edit?.image !== undefined;
async function takePicture(file) {
  const b = at.edit;
  if (!file || !b) return;
  if (file.size > 25 * 1024 * 1024) return say(T("Зображення завелике. Оберіть файл до 25 МБ."), "error");
  const r = await call("pictureKeep", new Uint8Array(await file.arrayBuffer()), file.name);
  if (!r?.id) return say(r?.error, "error");
  const img = new Image(); img.src = pictureUrl(r.id);
  try { await img.decode(); } catch { return say(T("Не вдалося відкрити це зображення. Збережіть його як PNG або JPG і спробуйте ще раз."), "error"); }
  if (at.edit !== b) return;
  b.image = r.id; b.title ||= /^image\.png$/i.test(file.name) ? "" : file.name.replace(/\.[^.]+$/, "").slice(0, 60);
  capturing?.(); render(true);
}
addEventListener("paste", (e) => { const f = wantsPicture() && e.clipboardData.files[0]; if (f) { e.preventDefault(); takePicture(f); } });
addEventListener("dragover", (e) => { e.preventDefault(); e.dataTransfer.dropEffect = wantsPicture() ? "copy" : "none"; });
addEventListener("drop", (e) => { e.preventDefault(); if (wantsPicture()) takePicture(e.dataTransfer.files[0]); });
/** A small screen with the picture where it will stand in the game. A press on one of the nine spots moves it. */
function pictureField(b) {
  b.place ??= 4; b.scale ??= .5; b.opacity ??= 1;
  const PLACES = [T("Угорі ліворуч"), T("Угорі"), T("Угорі праворуч"), T("Ліворуч"), T("Посередині"), T("Праворуч"), T("Унизу ліворуч"), T("Унизу"), T("Унизу праворуч")];
  const file = h("input", { type: "file", accept: PICTURES, hidden: true, onchange: () => takePicture(file.files[0]) });
  const pick = (label, kind) => h(`button.${kind}`, { type: "button", onclick: () => file.click() }, label);
  if (!b.image) return h("div.field.full", T("Зображення"), file, h("div.nopicture", pick(T("Обрати файл"), "btn"), h("p.hint", T("Або перетягніть його сюди чи вставте скопійоване через Ctrl+V. Підійде PNG, JPG, GIF, WEBP, SVG та інші, до 25 МБ."))));
  const img = h("img", { src: pictureUrl(b.image), alt: "" }), size = h("output"), spots = PLACES.map((name, i) => h("button", { type: "button", title: name, "aria-label": name, onclick: () => { b.place = i; set(); keep(); } }));
  const scale = h("input", { type: "range", min: ".1", max: "1", step: ".05", "aria-label": T("Розмір на екрані"), oninput: () => { b.scale = Number(scale.value); set(); } }); scale.value = String(b.scale);
  const clear = h("input", { type: "range", min: ".2", max: "1", step: ".05", "aria-label": T("Непрозорість"), oninput: () => { b.opacity = Number(clear.value); set(); } }), seen = h("output"); clear.value = String(b.opacity);
  const set = () => {
    const col = b.place % 3, line = Math.floor(b.place / 3), free = (1 - b.scale) * 50;
    Object.assign(img.style, { width: `${b.scale * 100}%`, height: `${b.scale * 100}%`, left: `${free * col}%`, top: `${free * line}%`, objectPosition: `${col * 50}% ${line * 50}%`, opacity: b.opacity });
    seen.textContent = `${Math.round(b.opacity * 100)}%`;
    size.textContent = `${Math.round(b.scale * 100)}%`; spots.forEach((s, i) => s.setAttribute("aria-pressed", String(i === b.place)));
  };
  set();
  return h("div.picture", file, h("div.stage", img, h("div.spots", spots)), h("div.beside", h("div.field.full", T("Розмір на екрані"), h("div.rowed.sizer", scale, size)), h("div.field.full", T("Непрозорість"), h("div.rowed.sizer", clear, seen)), h("p.hint", T("Натисніть на місце на екрані, де має з'явитися зображення.")), pick(T("Обрати інше"), "btn.second")));
}
function editPage() {
  const b = at.edit, close = () => { capturing?.(); at.edit = null; render(true); };
  let hotkey = b.hotkey ?? "";
  const title = h("input", { value: b.title ?? "", maxlength: "60", placeholder: T("Кайданки") }), folder = h("input", { value: b.folder ?? "", maxlength: "30", list: "folders", placeholder: T("Стане вкладкою біля «Усі»") });
  const text = h("textarea", { maxlength: "4000", spellcheck: "false", placeholder: T("/me дістає кайданки\n[пауза 2]\n/do Кайданки застібнуті.") }); text.value = b.text ?? "";
  const enter = h("input", { type: "checkbox" }); enter.checked = b.enter !== false;
  const wheel = h("input", { type: "checkbox" }), timed = h("input", { type: "checkbox" }), every = h("input.short", { type: "number", min: "1", max: "180", value: String(b.every ?? 10), "aria-label": T("Скільки хвилин між надсиланнями") }); wheel.checked = Boolean(b.wheel); timed.checked = Boolean(b.scheduled);
  const marks = () => ({ wheel: wheel.checked, scheduled: timed.checked, every: Number(every.value) || 10 });
  const add = (s) => () => { text.setRangeText(s, text.selectionStart, text.selectionEnd, "end"); text.focus(); text.dispatchEvent(new Event("input", { bubbles: true })); };
  const remove = h("button.btn.danger.push", { type: "button", onclick: async () => { if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = T("Точно видалити?"); setTimeout(() => { delete remove.dataset.sure; remove.textContent = T("Видалити"); }, 4000); return; } await call("deleteBind", b.id); close(); } }, T("Видалити"));
  const shows = b.image !== undefined;
  const kind = (label, on, turn) => h("button", { type: "button", "aria-pressed": String(on), onclick: () => { if (on) return; capturing?.(); turn(); render(true); } }, label);
  return h("section.page", h("div.head", h("h1", b.id ? T("Змінити бінд") : T("Новий бінд"))),
    !b.id && h("div.tabs", kind(T("Текст у чат"), !shows, () => { b.kept = b.image; delete b.image; }), kind(T("Зображення"), shows, () => { b.image = b.kept ?? ""; })),
    h("form.form.scroll", { oninput: () => { Object.assign(b, { title: title.value, folder: folder.value, text: text.value, enter: enter.checked, ...marks() }); keep(); }, onsubmit: async (e) => {
    e.preventDefault(); if (await ask("saveBind", { id: b.id ?? "", title: title.value, folder: folder.value, group: b.group, text: text.value, hotkey, enter: enter.checked, ...marks(), ...shows && { image: b.image, place: b.place, scale: b.scale, opacity: b.opacity } })) {
      state = await call("state"); if (at.folder) at.folder = folder.value.trim(); close();
    }
  } },
    h("div.two", h("label", T("Назва"), title), h("label", T("Категорія"), folder, h("datalist", { id: "folders" }, [...new Set(state.binds.map((x) => x.folder))].filter(Boolean).map((f) => h("option", { value: f }))))),
    shows ? pictureField(b) : [h("label", T("Що надіслати в чат"), text), h("div.rowed", h("span.hint", T("Кожен рядок окреме повідомлення. Вставити:")), h("div.chips", (lang === "en" ? ["{name}", "{badge}", "{time}", "{date}"] : ["{ім'я}", "{жетон}", "{час}", "{дата}"]).map((v) => h("button", { type: "button", onclick: add(v) }, v)), h("button", { type: "button", onclick: add(`\n${PAUSE}\n`) }, PAUSE), h("button", { type: "button", onclick: add(ONE_OF), title: T("Запитає варіант перед надсиланням") }, ONE_OF), h("button", { type: "button", onclick: add("{|}"), title: T("Тут стане курсор, якщо не надсилати одразу") }, "{|}")))],
    h("div.field", T("Клавіша"), capture(hotkey, b.id ?? "", (k) => { hotkey = b.hotkey = k; keep(); }), h("p.hint", shows ? T("Перше натискання в грі показує зображення, друге ховає. Бачите його лише ви, а мишка й клавіші працюють у грі, як завжди.") : T("Будь-яка кнопка клавіатури чи миші або дві разом. Поки ви пишете в чаті гри, такі бінди мовчать. Кнопку, якою ви керуєте в грі, краще не брати: гра її теж побачить."))),
    !shows && h("label.check", enter, T("Надсилати одразу. Без позначки текст лишиться в чаті, і Enter натиснете ви")),
    h("label.check", wheel, h("span", T("Показувати в колесі"), " ", h("span.hint", state.settings.wheelKey ? T`Затисніть у грі ${keysOf(state.settings.wheelKey).join(" + ")}, наведіть на бінд і відпустіть.` : T("Клавішу колеса оберіть у налаштуваннях, «Клавіші та гра».")))),
    !shows && h("div.check", h("label.check", timed, T("Можна надсилати за розкладом, кожні")), every, T("хв"), h("span.hint", T("Запускаєте ви самі, годинником на картці бінда."))),
    h("div.rowed", h("button.btn", T("Зберегти")), h("button.btn.second", { type: "button", onclick: close }, T("Скасувати")), b.id && remove)));
}

// ---- Laws
const MARK = { new: T("Нове"), changed: T("Є зміни"), gone: T("Прибрано з форуму") };
async function openLaw(id, hit = -1) {
  const from = book; at.law = id; at.hit = hit;
  const text = await call("law", from, id);
  if (from === book && at.law === id) { lawText = text; render(true); }
}
/** The open text may have changed on the forum. */
async function freshen() {
  if (!lawText || state[book].list.find((l) => l.id === lawText.id)?.changedAt === lawText.changedAt) return false;
  const from = book, text = await call("law", from, lawText.id);
  if (from === book) lawText = text;
  return from === book;
}
let seek = () => {};
const ALL = "laws-found", HERE = "laws-here";
let relist = () => {};
/** A favourite is the text of a paragraph: it is found again wherever the paragraph moves. */
const isStar = (from, id, text) => state.stars.some((s) => s.book === from && s.id === id && s.text === text);
function starButton(from, id, text) {
  const b = h("button.tool.star", { type: "button", onclick: async () => { const r = await ask("star", from, id, text); if (!r) return; state.stars = r.stars; draw(); relist(); } }, icon("star"));
  const draw = () => { const on = isStar(from, id, text); b.setAttribute("aria-pressed", String(on)); b.title = on ? T("Прибрати з обраного") : T("Додати в обране"); b.setAttribute("aria-label", b.title); };
  draw(); return b;
}
const sendLaw = (from, id, text) => h("button.tool", { type: "button", onclick: () => ask("lawSend", from, id, text), title: T("Надіслати в чат гри"), "aria-label": T("Надіслати в чат гри") }, icon("chat"));
function lawsPage() {
  const L = state[book], from = book;
  const input = h("input", { type: "search", value: at.query, placeholder: T("Слово, число чи символ"), "aria-label": BOOKS[book].search, title: T("Enter: наступний збіг, Shift+Enter: попередній") });
  const items = h("ul.scroll"), total = h("p.total", { role: "status" });
  const marked = (text) => h("span.found", snippet(text, wordsOf(at.query)).map(([hit, t]) => hit ? h("mark", t) : t));
  const topic = (l) => h("li", h("button.name", { onclick: () => openLaw(l.id), "aria-current": at.law === l.id && "true" }, l.title, l.kind && h("span.mark", MARK[l.kind])));
  const partName = (part) => ({ general: T("Загальні правила"), crime: T("Крайм дії"), state: T("Держ. структури"), other: T("Інше") })[part];
  const starred = (s) => { const title = L.list.find((l) => l.id === s.id)?.title ?? T("Закону вже немає"), short = s.text.replace(/\s+/g, " ").slice(0, 160);
    return h("li.fav", h("button", { onclick: () => { at.goto = s.text; openLaw(s.id); }, title: s.text.slice(0, 600) }, h("small", title), h("span.found", short)), h("div.favs", sendLaw(from, s.id, s.text), starButton(from, s.id, s.text))); };
  const fillList = relist = () => {
    const stars = state.stars.filter((s) => s.book === from), favourites = stars.length ? [h("li.group", h("h2", T("Обране")), h("span.count", String(stars.length))), ...stars.map(starred), from === "laws" && h("li.group", h("h2", T("Усі закони")))].filter(Boolean) : [];
    const words = at.query.trim();
    total.hidden = !words;
    total.textContent = found.total ? T`Знайдено ${plural(found.total, T("місце"), T("місця"), T("місць"))}${found.total > found.found.length ? T`, тут перші ${found.found.length}` : ""}` : T("Нічого не знайдено");
    let last;
    items.replaceChildren(...(words ? found.found.flatMap((f) => [
      f.id !== last && h("li.group", h("h2", f.title), h("span.count", String(found.counts[last = f.id]))),
      h("li", h("button", { onclick: () => openLaw(f.id, f.at), "aria-current": at.law === f.id && at.hit === f.at && "true" }, marked(f.text)))]).filter(Boolean)
      : favourites.concat(from === "rules" && L.list.length ? PARTS.flatMap((part) => { const own = L.list.filter((l) => partOf(l.title) === part); return [h("li.group", h("h2", partName(part)), h("span.count", String(own.length))), ...own.map(topic)]; })
        : L.list.map(topic))));
  };
  input.addEventListener("input", async () => {
    const q = at.query = input.value; at.hit = -1;
    const r = await call("searchLaws", from, q);
    if (from !== book || q !== at.query) return;
    found = r; fillList(); seek(0); keep();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !found.total) return;
    e.preventDefault();
    if (!lawText || !found.counts[lawText.id]) { const f = found.found[0]; openLaw(f.id, f.at); } else seek(e.shiftKey ? -1 : 1);
  });
  fillList();
  const sync = L.busy ? (L.total ? T`Перевіряю: ${L.done} з ${L.total}` : T("Перевіряю форум")) : L.checkedAt ? T`Звірено ${when.format(L.checkedAt)}` : T("Ще не звірено");
  const inGame = !ALONE && h("div.ingame", h("span", T("Відкривати в грі")), capture(state.settings.lawsKey, state.settings.lawsKey, (k) => ask("set", "lawsKey", k), { everywhere: true }));
  return h("section.laws", h("div.index", input, total, items, inGame, h("div.sync", h("span", sync))), reader(L));
}
/** The ranges of the open text where the search hits, paragraph by paragraph. Removed words do not count. */
function hitRanges(text, words) {
  return [...text.children].flatMap((p) => {
    const nodes = [], walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let whole = "";
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest("del")) { nodes.push([whole.length, walk.currentNode]); whole += walk.currentNode.data; }
    const spot = (i, end) => { const [from, node] = nodes.findLast(([from]) => end ? from < i : from <= i); return [node, i - from]; };
    const ranges = hits(whole, words).map(([a, b]) => { const r = new Range(); r.setStart(...spot(a)); r.setEnd(...spot(b, true)); return r; });
    return ranges.length ? [{ p, ranges }] : [];
  });
}
function reader(L) {
  CSS.highlights.delete(ALL); CSS.highlights.delete(HERE); seek = () => {};
  const trouble = L.problem === "person" ? h("div.alert", h("p", T("Форум просить підтвердити, що ви людина. Відкриється вікно форуму: пройдіть перевірку, далі планшет упорається сам.")), h("button.btn", { onclick: () => call("checkBook", book, true) }, T("Відкрити форум")))
    : L.problem === "offline" ? h("div.alert", h("p", T("Не вдалося прочитати форум. Планшет спробує ще раз за пів години.")), h("button.btn", { onclick: () => call("checkBook", book) }, T("Спробувати зараз")))
      : L.problem === "part" ? h("div.alert", h("p", T("Кілька тем прочитати не вдалося, для них показано попередній текст."))) : null;
  if (!lawText) return h("div.reader", h("div.blank", trouble, h("h1", L.list.length ? BOOKS[book].choose : L.busy ? BOOKS[book].loading : BOOKS[book].none),
    h("p.hint", L.list.length ? BOOKS[book].often : T("Перше завантаження з форуму триває кілька хвилин. Планшетом уже можна користуватися."))));
  const text = h("div.law.scroll", lawText.paragraphs.map((p) => { const kept = p.filter(([k]) => k !== "-").map(([, v]) => v).join(""); return h("p", p.map(([k, v]) => k === "=" ? v : h(k === "+" ? "ins" : "del", v)), kept.trim() && h("span.does", sendLaw(book, lawText.id, kept), starButton(book, lawText.id, kept))); }));
  const wantedText = at.goto; at.goto = "";
  const where = h("span", { role: "status" }), finds = h("div.finds", where, h("button.tool", { onclick: () => seek(-1), title: T("Попередній збіг (Shift+Enter)"), "aria-label": T("Попередній збіг") }, icon("up")), h("button.tool", { onclick: () => seek(1), title: T("Наступний збіг (Enter)"), "aria-label": T("Наступний збіг") }, icon("down")));
  let places = [], now = -1;
  const showPlace = () => {
    where.textContent = places.length ? T`${now + 1} з ${places.length}` : T("Тут збігів немає");
    CSS.highlights.set(HERE, new Highlight(...(places[now]?.ranges ?? [])));
    places[now]?.p.scrollIntoView({ block: "center" });
  };
  /** 0 looks for the words again, 1 and -1 go to the next and the previous place. */
  seek = (step) => {
    if (step) { if (places.length) { now = (now + step + places.length) % places.length; showPlace(); } return; }
    const words = wordsOf(at.query);

    places = words.length ? hitRanges(text, words) : [];
    finds.hidden = !words.length;
    CSS.highlights.set(ALL, new Highlight(...places.flatMap((x) => x.ranges)));
    // The search counts the paragraphs of the text as it is now, without the removed ones.
    const wanted = at.hit < 0 ? null : text.children[lawText.paragraphs.map((p, i) => [p, i]).filter(([p]) => p.some(([k]) => k !== "-"))[at.hit]?.[1]];
    now = places.length ? Math.max(0, places.findIndex(({ p }) => p === wanted)) : -1;
    showPlace();
  };
  requestAnimationFrame(() => {
    if (!text.isConnected) return;
    seek(0);
    if (!wantedText) return;
    const i = lawText.paragraphs.findIndex((p) => p.filter(([k]) => k !== "-").map(([, v]) => v).join("") === wantedText);
    if (i < 0) return say(T("Цей пункт на форумі змінився або зник. В обраному лишився його попередній текст."));
    text.children[i].scrollIntoView({ block: "center" }); text.children[i].classList.add("here");
  });
  let step = -1;
  const next = () => { const all = [...text.children].filter((p) => p.querySelector("ins, del")); if (all.length) all[step = (step + 1) % all.length].scrollIntoView({ block: "center", behavior: "smooth" }); };
  const n = plural(lawText.changes, T("місце"), T("місця"), T("місць"));
  finds.hidden = !at.query.trim();
  return h("div.reader", trouble, h("header", h("h1", lawText.title), finds, h("button.link", { onclick: () => call("openLaw", book, lawText.id) }, T("На форумі"))), text,
    lawText.kind && h("div.ack", h("p", lawText.kind === "new" ? BOOKS[book].fresh : lawText.kind === "gone" ? BOOKS[book].gone : [T("Змінено "), n, ": ", h("ins", T("додане")), T(" і "), h("del", T("вилучене")), "."]),
      lawText.kind === "changed" && h("button.btn.second", { onclick: next }, icon("down"), T("До зміни")),
      h("button.btn", { onclick: async () => { const { id, kind } = lawText; await call("acknowledge", book, id); if (kind === "gone") { lawText = null; at.law = null; render(true); } else openLaw(id); } }, T("Ознайомився"))));
}

// ---- The rest
function profilePage() {
  if (!state.user.admin) at.desk = "me";
  const tab = (id, name, n) => h("button", { type: "button", "aria-pressed": String(at.desk === id), onclick: () => { at.desk = id; at.block = null; render(true); if (id !== "me") openDesk(); } }, name, n > 0 && h("span.n", String(n)));
  return h("section.page", h("div.head", h("h1", T("Профіль")), state.user.admin && h("span.key", T("Адміністратор"))),
    state.user.admin && h("div.tabs.many", tab("me", T("Профіль")), tab("stats", T("Статистика")), tab("ideas", T("Скринька ідей"), state.user.ideas), tab("blocked", T("Чорний список")), tab("sections", T("Розділи")), tab("notices", T("Оголошення")), tab("user", T("Логи користувача")), tab("app", T("Логи Dodatok"))),
    at.desk === "me" ? myProfile() : at.desk in logs ? logTab(at.desk) : desk.error ? h("div.alert", h("p", desk.error), h("button.btn", { onclick: openDesk }, T("Спробувати ще раз"))) : !desk.data ? h("p.hint", T("Завантажую")) : { stats: statsTab, ideas: ideasTab, blocked: blockedTab, sections: sectionsTab, notices: noticesTab }[at.desk]());
}
/** The owner's account is signed in, but on this computer the administrator's code has not been entered yet. */
function codeBox() {
  if (state.user.code === "set") return h("div.alert", h("p", T("Права адміністратора вимкнено: спершу задайте код адміністратора на сайті.")), h("button.btn", { type: "button", onclick: () => call("adminSite") }, T("Відкрити сайт")));
  const code = h("input", { type: "password", maxlength: "100", autocomplete: "off", "aria-label": T("Код адміністратора"), placeholder: T("Код адміністратора"), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } } });
  const send = async () => { if (!code.value) return code.focus(); if (await ask("adminCode", code.value)) { say(T("Права адміністратора ввімкнено. На цьому комп'ютері код більше не питатиметься.")); render(true); } else { code.value = ""; code.focus(); } };
  return h("div.alert", h("p", T("Введіть код адміністратора. Це треба зробити один раз на цьому комп'ютері.")), code, h("button.btn", { type: "button", onclick: send }, T("Увімкнути права")));
}
function myProfile() {
  const p = state.profile, field = (k, label, placeholder) => { const i = h("input", { value: p[k], maxlength: "60", placeholder, name: k }); return h("label", label, i); };
  let later; const save = (e) => { const data = Object.fromEntries(new FormData(e.currentTarget)); clearTimeout(later); later = setTimeout(() => call("saveProfile", data), 200); };
  return h("form.form.scroll", { oninput: save, onsubmit: async (e) => { e.preventDefault(); if (await ask("saveProfile", Object.fromEntries(new FormData(e.target)))) say(T("Збережено.")); } },
    state.user.code && codeBox(),
    h("p.hint", T("Ці дані підставляються в бінди замість {ім'я} та {жетон}.")), h("div.two", field("name", T("Ім'я в грі"), T("Іван Коваль")), field("badge", T("Номер жетона"), "77")), h("div", h("button.btn", T("Зберегти"))),
    h("div.set", h("div", h("h2", T`Ви увійшли як ${state.user.name}`), h("p.hint", T`Після виходу бінди залишаться на цьому комп'ютері.${state.user.admin ? "" : T(" Адміністратор бачить ваше ім'я, версію програми, час користування й журнал дій у Dodatok, зокрема назви біндів і пошукові запити. Тексти біндів, дані профілю й написане в грі до журналу не потрапляють.")}`)), h("button.btn.second", { type: "button", onclick: () => call("signOut") }, T("Вийти"))));
}

// ---- The administrator's desk: statistics, ideas, the black list
let desk = { data: null, error: "", version: 0 };
async function openDesk() {
  const r = await call("desk");
  if (r?.totals) desk = { data: r, error: "", version: desk.version + 1 }; else desk = { data: null, error: r?.error ?? T("Сайт не відповідає."), version: desk.version + 1 };
  if (at.page === "profile") render();
}
/** Asks the site to change something and shows the desk anew. */
const change = async (done, ...what) => { if (await ask(...what)) { say(done); at.block = null; await openDesk(); render(true); } };
const personOf = (p) => p.name ? h("div.who", h("button.link", { type: "button", onclick: () => call("discord", p.id), title: T("Відкрити в Discord, щоб написати") }, p.name), h("span.hint", `@${p.username}`)) : h("div.who", h("strong", p.id), h("span.hint", T("ще не було на сайті")));
const spent = (ms) => { const m = Math.floor(ms / 60_000), hours = Math.floor(m / 60); return hours ? T`${hours} год ${m % 60} хв` : T`${m} хв`; };
function statsTab() {
  const { totals: t, people } = desk.data, box = (n, label) => h("div.stat", h("strong", String(n)), h("span", label));
  const about = (p) => [p.online ? T("Зараз онлайн") : T`Офлайн, востаннє ${when.format(p.seen)}`, p.version ? T`версія ${p.version}` : T("стара версія")].join(", ");
  return h("div.scroll.desk", h("div.stats", box(t.online, T("зараз онлайн")), box(t.people, T("усього людей")), box(t.day, T("були за добу")), box(t.fresh, T("нові за тиждень")), box(t.sets, T("профілів у магазині")), box(t.takes, T("встановлень із магазину"))),
    h("p.hint", T("Час іде, поки планшет на екрані або запущено гру.")),
    h("ul.lines-list", people.map((p) => h("li", h(`span.dot${p.online ? ".on" : ""}`), personOf(p), h("div.times", h("span", T`Сьогодні ${spent(p.today)}, усього ${spent(p.total)}`), h("span.hint", about(p))),
      p.id === state.user.id ? h("span.key", T("Це ви")) : p.blocked ? h("span.key.bad", T("У чорному списку")) : h("div.acts", p.tablets > 0 && sure(T("Вигнати"), T("Точно вигнати?"), () => change(T`${p.name}: сеанс завершено.`, "kick", p.id)),
        h("button.btn.danger", { type: "button", onclick: () => { at.desk = "blocked"; at.block = p.id; render(true); document.querySelector(".desk input:last-of-type")?.focus(); } }, T("У чорний список")))))));
}
// While the statistics are open they stay fresh; a lost connection leaves what is already there.
setInterval(async () => {
  if (at.page !== "profile" || at.desk !== "stats" || !state.user?.admin || document.hidden || document.querySelector("[data-sure]")) return;
  const r = await call("desk");
  if (r?.totals) { desk = { data: r, error: "", version: desk.version + 1 }; render(); }
}, 30_000);
function ideasTab() {
  const { ideas } = desk.data;
  return ideas.length ? h("ul.scroll.desk.ideas", ideas.map((i) => h(`li${i.done ? ".done" : ""}`, h("p.lines", i.text), h("div.rowed", h("span.hint", `${i.name} (@${i.username}), ${when.format(i.at)}`), h("div.rowed.push",
    h("button.btn.second", { onclick: () => change(i.done ? T("Ідея знову серед нових.") : T("Ідею розглянуто."), "ideaDone", i.id, !i.done) }, i.done ? T("Повернути до нових") : T("Розглянуто")), sure(T("Видалити"), T("Точно видалити?"), () => change(T("Ідею видалено."), "ideaDrop", i.id), "btn.danger"))))))
    : h("div.empty", h("p", T("Ідей ще немає. Щойно хтось надішле свою, вона з'явиться тут, а біля вашої аватарки буде позначка.")));
}
function blockedTab() {
  const who = h("input", { value: at.block ?? "", maxlength: "40", required: true, placeholder: T("Нік або Discord ID") }), why = h("input", { maxlength: "200", placeholder: T("Людина побачить цей текст") });
  const { blocked } = desk.data;
  return h("div.scroll.desk", h("form.form", { onsubmit: (e) => { e.preventDefault(); change(T("Доступ закрито."), "block", who.value, why.value); } }, h("div.two", h("label", T("Кого заблокувати"), who), h("label", T("Причина"), why)),
    h("div.rowed", h("button.btn.danger", T("Заблокувати")), h("span.hint", T("Dodatok закриється для людини протягом хвилини. На сайті сім'ї нічого не зміниться.")))),
    blocked.length ? h("ul.lines-list", blocked.map((p) => h("li", personOf(p), h("span.hint.wide-hint", p.reason || T("Без причини")), h("span.hint", when.format(p.at)), h("button.btn.second", { onclick: () => change(T("Доступ відкрито."), "unblock", p.id) }, T("Розблокувати"))))) : h("p.hint", T("Список порожній.")));
}

/** Which sections everybody has. */
function sectionsTab() {
  return h("div.scroll.desk", h("p.hint", T("Прихований розділ лишається в меню, але користувачі бачать у ньому «В розробці...». Їхні дані зберігаються, а вам він і далі відкривається. Зміна дійде до всіх приблизно за хвилину.")),
    h("ul.lines-list", NAV.map(([id, name, i]) => { const off = hidden(id); return h("li", icon(i), h("div.who", h("strong", name)), h("button.power", { type: "button", "aria-pressed": String(!off), "aria-label": `${name}: ${off ? T("приховано") : T("відкрито")}`, onclick: () => openSection(id, !off) }, off ? T("Приховано") : T("Відкрито для всіх"), h("span.switch.small", h("span")))); })));
}
function noticesTab() {
  const { notices = [] } = desk.data, text = h("textarea", { rows: "3", maxlength: "500", required: true, placeholder: T("Що мають знати всі?") }); text.value = at.notice ?? ""; text.addEventListener("input", () => { at.notice = text.value; });
  return h("div.scroll.desk", h("form.form", { onsubmit: async (e) => { e.preventDefault(); if (await ask("noticeSend", text.value)) { at.notice = ""; say(T("Оголошення надіслано.")); await openDesk(); render(true); } } }, h("label", T("Нове оголошення"), text),
    h("div.rowed", h("button.btn", T("Надіслати всім")), h("span.hint", T("Стоятиме вгорі Dodatok, доки людина не натисне «Прочитано». Показується лише найновіше, до 14 днів.")))),
    notices.length ? h("ul.lines-list", notices.map((n) => h("li", h("p.lines.wide-hint", n.text), h("span.hint", when.format(n.at)), sure(T("Видалити"), T("Прибрати для всіх?"), () => change(T("Оголошення прибрано."), "noticeDrop", n.id), "btn.danger")))) : h("p.hint", T("Оголошень ще не було.")));
}

// ---- The logs: what people do in Dodatok, and how the program itself works
const logs = { user: { q: "" }, app: { q: "" } };
const moment = new Intl.DateTimeFormat(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
let refreshLog = () => {};
function logTab(kind) {
  const mine = logs[kind], list = h("ul.log"), more = h("button.btn.second", { type: "button", onclick: () => load(true) }, T("Показати давніші")), hint = h("p.hint", T("Завантажую")), box = h("div.scroll.desk", hint, list, h("div.rowed", more));
  const input = h("input", { type: "search", value: mine.q, maxlength: "100", placeholder: T("Нік, дія, версія чи дата"), "aria-label": T("Пошук у логах") });
  let last = null, asked = 0, later;
  const line = (e) => h("li", h("time", moment.format(e.at)), e.who ? h("button.link", { type: "button", title: `@${e.username}`, onclick: () => { input.value = e.username; search(); } }, e.name) : h("span.hint", T("Сервер")), h("p", h("strong", T(e.what)), e.detail && ` ${e.detail}`), h("small", e.version));
  more.hidden = true;
  async function load(older) {
    const now = ++asked, r = await call("log", kind, input.value.trim(), older && last ? `${last.at}-${last.id}` : "");
    if (now !== asked) return;
    if (!r?.events) { hint.hidden = false; hint.textContent = r?.error ?? T("Сайт не відповідає."); return; }
    if (older) list.append(...r.events.map(line)); else list.replaceChildren(...r.events.map(line));
    last = r.events.at(-1) ?? last; more.hidden = !r.more;
    hint.hidden = list.children.length > 0; hint.textContent = input.value.trim() ? T("Нічого не знайдено.") : T("Записів ще немає.");
  }
  const search = () => { mine.q = input.value; clearTimeout(later); later = setTimeout(load, 250); };
  input.addEventListener("input", search);
  // New entries come by themselves while the top of the list is on the screen and nothing older was opened.
  refreshLog = () => { if (box.isConnected && !document.hidden && box.scrollTop < 40 && list.children.length <= 100) load(); };
  load();
  return h("div.logs", input, h("p.hint", kind === "user" ? T("Що люди роблять у Dodatok. Записи надсилає сама програма на їхньому комп'ютері, тож це підказка, а не доказ. Зберігаються 90 днів.") : T("Запуски, оновлення, звірка з форумом і помилки. Записи зберігаються 90 днів.")), box);
}
setInterval(() => refreshLog(), 10_000);

// ---- Ideas for the administrator
function ideaPage() {
  const text = h("textarea", { rows: "7", maxlength: "1000", required: true, placeholder: T("Чого бракує в Dodatok або що зробити зручнішим?") }), go = h("button.btn", T("Надіслати")); text.value = at.idea;
  text.addEventListener("input", () => { at.idea = text.value; keep(); });
  return h("section.page", h("div.head", h("h1", T("Поділитись ідеєю"))), h("form.form.scroll", { onsubmit: async (e) => {
    e.preventDefault(); go.disabled = true;
    const sent = await ask("idea", text.value); go.disabled = false;
    if (sent) { at.idea = ""; say(T("Дякуємо! Ідею надіслано адміністратору.")); open(at.before); }
  } }, h("label", T("Ваша ідея"), text), h("p.hint", T("Адміністратор побачить текст і ваше ім'я.")), h("div.rowed", go, h("button.btn.second", { type: "button", onclick: () => open(at.before) }, T("Скасувати")))));
}
/** What a person changed on top of the look. The wallpaper decides the colour of the text, so it is always readable. */
function dress(s) {
  const look = lookOf(s.look), root = document.documentElement, own = {}, from = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  Object.assign(root.dataset, { look: look.id, nav: state.user && !ALONE ? s.nav || look.nav : "", binds: s.binds || look.binds });
  for (const k of ["--wall", "--ink", "--scheme", "--pen", "--on-pen", "--good", "--bad", "--lamp", "--mark", "--on-mark", "--law-name", "--metal", "--font", "--head", "--big", "--r", "--pill"]) root.style.removeProperty(k);
  root.style.setProperty("--text", s.text); root.style.setProperty("--icons", s.icons);
  if (s.wall || s.pen) {
    const wall = s.wall || from("--wall"), ink = s.wall ? inkOn(wall) : "", pen = penOn(s.pen || from("--pen"), wall);
    if (ink) { const dark = ink === "#f6f7f9"; Object.assign(own, { "--wall": wall, "--ink": ink, "--scheme": dark ? "dark" : "light", "--good": dark ? "#4cd08a" : "#1a8a4a", "--bad": dark ? "#ff8f88" : "#b92c25", "--lamp": dark ? "#ffd23f" : "#a06a00", "--metal": `color-mix(in srgb, ${ink} 22%, ${wall})` }); }
    Object.assign(own, { "--pen": pen, "--on-pen": inkOn(pen), "--mark": `color-mix(in srgb, ${pen} 32%, transparent)`, "--on-mark": ink || "var(--ink)", "--law-name": `color-mix(in srgb, ${pen} 58%, var(--ink))` });
  }
  if (s.font) Object.assign(own, { "--font": `${FONTS[s.font]}, sans-serif`, "--head": `${FONTS[s.font]}, sans-serif`, "--big": 1 });
  if (s.corners) Object.assign(own, { "--r": { sharp: .12, soft: .6, round: 1.2 }[s.corners], "--pill": { sharp: .02, soft: .12, round: 1 }[s.corners] });
  for (const [k, v] of Object.entries(own)) root.style.setProperty(k, v);
  root.style.setProperty("--now", from("--pen"));
}
const row = (title, hint, control) => h("div.set", h("div", h("h2", title), hint && h("p.hint", hint)), control);
/** A slider; what `live` does is seen while it is still being dragged. */
function range(key, min, max, step, show, live) {
  const o = h("output", show(state.settings[key])), i = h("input", { type: "range", min: String(min), max: String(max), step: String(step), oninput: () => { o.textContent = show(Number(i.value)); live?.(Number(i.value)); }, onchange: () => call("set", key, Number(i.value)) });
  i.value = state.settings[key];
  return h("div", i, o);
}
const percent = (v) => `${Math.round(v * 100)}%`;
/** The interfaces a person saved: one press puts one on, with all its colours and sizes. */
function savedLooks(s) {
  const name = h("input", { maxlength: "30", placeholder: T("Назва, як-от «Нічний»"), "aria-label": T("Назва інтерфейсу") });
  const saved = s.saved ?? [];
  return h("div.saved", h("div", h("h2", T("Мої інтерфейси")), h("p.hint", T("Усе, що ви змінюєте тут, запам'ятовується одразу. Збережіть під назвою, щоб перемикатися одним натисканням."))),
    h("form", { onsubmit: async (e) => { e.preventDefault(); const r = await ask("keepInterface", name.value); if (r.name) say(T`Інтерфейс «${r.name}» збережено.`); } }, name, h("button.btn", T("Зберегти"))),
    saved.length > 0 && h("ul", saved.map((one) => h("li", { "data-look": one.look, "aria-current": isWorn(s, one) && "true" },
      h("button.wear", { type: "button", onclick: () => call("useInterface", one.name), title: T`Увімкнути «${one.name}»` }, h("i", { style: `background:${one.pen || "var(--pen)"}; box-shadow: 0 0 0 4px ${one.wall || "var(--wall)"}` }), h("span", one.name)),
      h("button.drop", { type: "button", onclick: () => call("dropInterface", one.name), title: T("Видалити"), "aria-label": T`Видалити «${one.name}»` }, "×")))));
}
function interfaceTab() {
  const s = state.settings, now = lookOf(s.look), css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const mini = (l) => h(`span.mini.at-${l.nav}`, { "data-look": l.id }, h("span", h("span.m-nav", h("i"), h("i"), h("i")), h(`span.m-main.${l.binds}`, h("b", T("Біндер")), Array.from({ length: l.binds === "rows" ? 3 : l.binds === "small" ? 6 : 4 }, () => h("i")))));
  const pick = (key, names) => { const el = h("select", { onchange: () => call("set", key, el.value) }, h("option", { value: "", selected: !s[key] }, T("Як у вигляді")), Object.entries(names).map(([v, name]) => h("option", { value: v, selected: s[key] === v }, T(name)))); return el; };
  const colours = (key, list, what) => {
    const own = h("input", { type: "color", value: s[key] || css(`--${key}`), title: T("Свій колір"), "aria-label": T`${what}: свій колір`, oninput: () => dress({ ...s, [key]: own.value }), onchange: () => call("set", key, own.value) });
    return h("div.rowed", h("div.swatches", list.map((c) => h("button", { type: "button", style: `background:${c}`, "aria-pressed": String(s[key] === c), "aria-label": `${what}: ${c}`, onclick: () => call("set", key, c) })), h("span.own", { "aria-pressed": String(Boolean(s[key]) && !list.includes(s[key])) }, own)));
  };
  const wide = (el) => { el.classList.add("wide"); return el; };
  return [
    h("div.looks", LOOKS.map((l) => h("button", { type: "button", "aria-pressed": String(l === now), onclick: () => call("set", "look", l.id) }, mini(l), h("span", T(l.name))))),
    savedLooks(s),
    row(T("Розмір шрифту"), null, range("text", .85, 1.3, .05, percent, (text) => dress({ ...s, text }))), row(T("Розмір іконок"), null, range("icons", .8, 1.6, .1, percent, (icons) => dress({ ...s, icons }))),
    wide(row(T("Колір обоїв"), null, colours("wall", WALLS, T("Обої")))), wide(row(T("Колір акценту"), null, colours("pen", PENS, T("Акцент")))),
    row(T("Шрифт"), null, pick("font", FONTS)), row(T("Меню"), null, pick("nav", NAVS)), row(T("Список біндів"), null, pick("binds", LISTS)), row(T("Кути"), null, pick("corners", CORNERS)),
    row(T("Розмір планшета"), null, range("size", .7, 1.4, .05, percent)), row(T("Непрозорість"), null, range("opacity", .4, 1, .05, percent)),
    row(T("Повернути початковий вигляд"), T("Скине все, що ви змінили в цьому розділі, крім обраного вигляду."), h("button.btn.second", { type: "button", onclick: () => call("plainInterface") }, T("Скинути"))),
  ];
}
/** Only for the administrator: reads the forum anew on everybody's computer. */
function forumTab() {
  const line = (name, title, often) => {
    const L = state[name], now = L.busy ? (L.total ? T`Перевіряю: ${L.done} з ${L.total}` : T("Перевіряю форум")) : L.problem ? T("Форум не прочитано, планшет спробує ще раз.") : L.checkedAt ? T`У вас звірено ${when.format(L.checkedAt)}` : T("Ще не звірено");
    const go = h("button.btn", { type: "button", disabled: L.busy, onclick: async () => { go.disabled = true; if (await ask("refreshAll", name)) say(T("Готово. Програми всіх користувачів звіряться з форумом.")); go.disabled = false; } }, T("Оновити для всіх"));
    return row(title, `${often} ${now}`, go);
  };
  return [h("p.hint", T("Кнопка оновлює тексти в усіх користувачів: у тих, хто онлайн, приблизно за хвилину, в інших під час запуску.")),
    line("laws", T("Законодавча база"), T("Сама оновлюється щодня о 00:01.")), line("rules", T("Правила сервера"), T("Самі оновлюються раз на тиждень, у понеділок о 00:01."))];
}
function settingsPage() {
  const s = state.settings, u = state.update;
  const seconds = (v) => T`${(v / 1000).toLocaleString(locale(), { maximumFractionDigits: 2 })} с`;
  const chat = h("select", { onchange: () => ask("set", "chatKey", chat.value) }, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => h("option", { value: c, selected: c === s.chatKey }, c)));
  const mode = h("select", { onchange: () => call("set", "mode", mode.value) }, h("option", { value: "type", selected: s.mode === "type" }, T("Друкувати по літерах")), h("option", { value: "paste", selected: s.mode === "paste" }, T("Вставляти через Ctrl+V")));
  const notify = h("input", { type: "checkbox", onchange: () => call("set", "notifyLaws", notify.checked) }); notify.checked = s.notifyLaws;
  const UPDATE = { none: T("Нові версії завантажуються самі."), latest: T("У вас найновіша версія."), loading: T`Завантажую версію ${u.version}.`, ready: T`Версія ${u.version} готова. Вона встановиться сама, коли ви не граєте.`, failed: T("Не вдалося перевірити оновлення. Планшет спробує ще раз."), elevated: T("Dodatok запущено від імені адміністратора, тож оновлення вимкнено. Закрийте його й відкрийте звичайним запуском.") };
  const add = h("button.link", { type: "button", onclick: async () => { add.textContent = T("Перейдіть у вікно гри"); const r = await ask("addGame"); if (r.name) say(T`Додано ${r.name}.`); render(true); } }, T("Додати іншу програму"));
  const tab = (id, name) => h("button", { type: "button", "aria-pressed": String(at.tab === id), onclick: () => { at.tab = id; render(true); } }, name);
  return h("section.page", h("div.head", h("h1", T("Налаштування"))), h("div.tabs", tab("interface", T("Інтерфейс")), tab("game", T("Клавіші та гра")), tab("cloud", T("Копія в хмарі")), state.user.admin && tab("forum", T("Оновлення з форуму"))), h("div.form.scroll", at.tab === "interface" ? interfaceTab() : at.tab === "cloud" ? cloudTab() : at.tab === "forum" && state.user.admin ? forumTab() : [
    row(T("Показати або приховати планшет"), null, capture(s.showKey, s.showKey, (k) => ask("set", "showKey", k), { clear: false, everywhere: true })), row(T("Увімкнути або вимкнути біндер"), T("Діє в грі та коли планшет відкрито."), capture(s.powerKey, s.powerKey, (k) => ask("set", "powerKey", k), { everywhere: true })),
    row(T("Відкрити закони в грі"), T("Окреме вікно поверх гри, лише для читання законів і правил."), capture(s.lawsKey, s.lawsKey, (k) => ask("set", "lawsKey", k), { everywhere: true })),
    !closed("binder") && row(T("Колесо біндів"), T`Затисніть клавішу в грі, наведіть мишку на бінд і відпустіть. У колесі до ${WHEEL_MOST} біндів, які ви позначили.`, capture(s.wheelKey, s.wheelKey, (k) => ask("set", "wheelKey", k))),
    row(T("Клавіша чату в грі"), null, chat), row(T("Як вводити текст"), T("Якщо в чаті бракує літер, спробуйте інший спосіб."), mode),
    row(T("Пауза після відкриття чату"), T("Збільште, якщо зникає початок фрази."), range("openDelay", 50, 1000, 50, seconds)), row(T("Пауза між повідомленнями"), T("Замала пауза схожа на флуд у чаті."), range("lineDelay", 300, 5000, 100, seconds)),
    row(T("Сповіщати Windows про зміни в законах і правилах"), null, notify),
    row(T("Програми гри"), T("Бінди діють лише в цих програмах. Щоб планшет був видно поверх гри, оберіть у її налаштуваннях графіки вікно без рамки."), h("div.field", s.games.map((g) => h("div.rowed", g, h("button.link", { type: "button", onclick: () => call("removeGame", g) }, T("Прибрати")))), add)),
    row(T`Версія ${state.version}`, UPDATE[u.status], u.status === "ready" ? h("button.btn", { onclick: () => call("update") }, T("Оновити зараз")) : h("button.btn.second", { onclick: () => call("checkUpdate"), disabled: u.status === "loading" || u.status === "elevated" }, T("Перевірити"))),
    row(T("Вийти з програми"), T("Якщо лише приховати планшет, він і далі працює біля годинника Windows."), h("button.btn.danger", { onclick: () => call("quit") }, T("Вийти")))]));
}
let unread = "";
function newsPage() {
  // The administrator takes an entry away for everyone: the first press asks, the second does it.
  const cross = (n) => {
    const b = h("button.cross", { type: "button", title: T("Прибрати запис для всіх"), "aria-label": T`Прибрати запис: ${T(n.title)}`, onclick: async () => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.append(T("Прибрати для всіх?")); setTimeout(() => { delete b.dataset.sure; b.replaceChildren(icon("cross")); }, 4000); return; }
      b.disabled = true; if (await ask("hideNews", n.version)) say(T("Запис прибрано для всіх.")); else b.disabled = false;
    } }, icon("cross"));
    return b;
  };
  return h("section.page", h("div.head", h("h1", T("Що нового?"))), state.news.length ? h("ul.news.form.scroll", state.news.map((n) => h("li", h("div.rowed", h("h2", T(n.title), n.version === unread && h("span.count", T("нове"))), state.user.admin && cross(n)), h("p", T(n.text)), h("small", T`Версія ${n.version}, ${day.format(new Date(n.at))}`)))) : h("div.empty", h("p", T("Поки що нічого нового."))));
}

// ---- Timers
const left = (end) => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)), two = (n) => String(n).padStart(2, "0"); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const lasts = (s) => left(Date.now() + s * 1000);
const countdown = (end) => h("strong.count-down", { "data-end": String(end) }, left(end));
setInterval(() => { for (const e of document.querySelectorAll("[data-end]")) e.textContent = left(Number(e.dataset.end)); }, 250);
/** Three soft notes, louder than the game's birds and quieter than its shots. */
function chime() {
  const audio = new AudioContext();
  [0, .28, .56].forEach((at, i) => {
    const tone = audio.createOscillator(), volume = audio.createGain(), t = audio.currentTime + at;
    tone.frequency.value = [660, 880, 1100][i]; volume.gain.setValueAtTime(0, t); volume.gain.linearRampToValueAtTime(.3, t + .02); volume.gain.exponentialRampToValueAtTime(.001, t + .5);
    tone.connect(volume).connect(audio.destination); tone.start(t); tone.stop(t + .52);
  });
  setTimeout(() => audio.close(), 1500);
}
const timersOver = () => h(`ul.over${state.settings.timerPlace.startsWith("bottom") ? ".low" : ""}`, state.timersOn.map((t) => h(`li${t.end ? "" : ".done"}`, h("span", t.title), t.end ? countdown(t.end) : h("strong", T("Час вийшов")))));
function timersPage() {
  if (at.timer) return timerForm(at.timer);
  const s = state.settings, make = (t) => { at.timer = { ...t }; render(true); };
  const sound = h("input", { type: "checkbox", onchange: () => call("set", "timerSound", sound.checked) }); sound.checked = s.timerSound;
  const PLACES = { "top-left": T("Угорі ліворуч"), top: T("Угорі"), "top-right": T("Угорі праворуч"), "bottom-left": T("Унизу ліворуч"), "bottom-right": T("Унизу праворуч") };
  const place = h("select", { "aria-label": T("Де показувати в грі"), onchange: () => call("set", "timerPlace", place.value) }, Object.entries(PLACES).map(([id, name]) => h("option", { value: id, selected: id === s.timerPlace }, name)));
  return h("section.page", h("div.head", h("h1", T("Таймери")), h("button.btn", { onclick: () => make({ title: "", seconds: 600, hotkey: "" }) }, icon("plus"), T("Новий таймер"))),
    state.timers.length ? h("ul.binds.scroll", state.timers.map((t) => h(`li.bind.timer${t.end ? ".live" : ""}`, h("h2", t.title), t.end ? countdown(t.end) : h("strong.count-down", lasts(t.seconds)),
      h("div.foot", h("span.keys", t.hotkey ? keysOf(t.hotkey).map((k) => h("kbd.key", k)) : h("span.key.none", T("Без клавіші"))), h("div.acts", h("button.tool", { onclick: () => call("timer", t.id), title: t.end ? T("Зупинити") : T("Запустити"), "aria-label": `${t.end ? T("Зупинити") : T("Запустити")}: ${t.title}` }, icon(t.end ? "stop" : "play")), h("button.tool", { onclick: () => make(t), title: T("Змінити"), "aria-label": `${T("Змінити")}: ${t.title}` }, icon("edit")))))))
      : h("div.empty", h("p", T("Створіть таймер для затримання, хвилі чи перерви. Відлік буде видно поверх гри, а коли час вийде, пролунає звук."))),
    state.timers.length > 0 && h("div.rowed.under", h("label.check", sound, T("Звук")), h("label.check", T("Де показувати в грі"), place)));
}
function timerForm(t) {
  const back = () => { capturing?.(); at.timer = null; render(true); };
  const title = h("input", { value: t.title, maxlength: "40", placeholder: T("Затримання") }), min = h("input.short", { type: "number", min: "0", max: "1440", value: String(Math.floor(t.seconds / 60)), "aria-label": T("Хвилини") }), sec = h("input.short", { type: "number", min: "0", max: "59", value: String(t.seconds % 60), "aria-label": T("Секунди") });
  let hotkey = t.hotkey;
  return h("section.page", h("div.head", h("h1", t.id ? T("Змінити таймер") : T("Новий таймер"))),
    h("form.form.scroll", { onsubmit: async (e) => { e.preventDefault(); if (await ask("timerSave", { id: t.id, title: title.value, seconds: Number(min.value) * 60 + Number(sec.value), hotkey })) { state = await call("state"); back(); } } },
      h("label", T("Назва"), title), h("div.field", T("Час"), h("div.rowed", min, T("хв"), sec, T("с"))),
      h("div.field", T("Клавіша"), capture(hotkey, t.id ?? "", (k) => { hotkey = k; }), h("p.hint", T("Натискання в грі запускає таймер, друге зупиняє."))),
      h("div.rowed", h("button.btn", T("Зберегти")), h("button.btn.second", { type: "button", onclick: back }, T("Скасувати")), t.id && sure(T("Видалити"), T("Точно видалити?"), async () => { await call("timerDrop", t.id); state = await call("state"); back(); }, "btn.danger.push"))));
}

// ---- Notes. The first line is the title; everything is saved as it is written.
function notesPage() {
  const search = h("input", { type: "search", value: at.find, placeholder: T("Пошук у нотатках"), "aria-label": T("Пошук у нотатках") }), items = h("ul.scroll");
  const area = h("textarea.pad", { maxlength: "20000", spellcheck: "false", "aria-label": T("Нотатка"), placeholder: T("Імена, номери авто, справи… Перший рядок стане назвою.") });
  const current = () => state.notes.find((n) => n.id === at.note), titleOf = (n) => n.text.trim().split("\n")[0].slice(0, 80) || T("Порожня нотатка");
  const status = h("span"), drop = sure(T("Видалити"), T("Точно видалити?"), async () => { const id = at.note; clearTimeout(timer); await call("noteDrop", id); state = await call("state"); at.note = ""; render(true); }, "link");
  const fill = () => {
    const words = wordsOf(at.find), all = state.notes.filter((n) => !words.length || hits(n.text, words).length).sort((a, b) => b.at - a.at);
    items.replaceChildren(...all.length ? all.map((n) => h("li", h("button.name", { onclick: () => pick(n.id), "aria-current": n.id === at.note && "true" }, titleOf(n), h("span.found", when.format(n.at))))) : [h("li.hint", words.length ? T("Нічого не знайдено") : T("Нотаток ще немає"))]);
    drop.hidden = !current(); status.textContent = current() ? T`Збережено ${when.format(current().at)}` : "";
  };
  let timer, saving = Promise.resolve();
  const save = () => { clearTimeout(timer); timer = 0; const id = at.note, text = area.value; if (!id && !text.trim()) return saving; return saving = saving.then(async () => { const r = await ask("noteSave", id || made, text); if (r) { if (!id) { made = r.id; if (!at.note) at.note = r.id; } state = await call("state"); if (area.isConnected) fill(); } }); };
  let made = "";
  const pick = async (id) => { if (timer) await save(); at.note = id; made = ""; area.value = current()?.text ?? ""; fill(); area.focus(); keep(); };
  area.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(save, 300); });
  area.addEventListener("blur", () => { if (timer) save(); });
  search.addEventListener("input", () => { at.find = search.value; fill(); });
  if (!current()) at.note = ""; area.value = current()?.text ?? ""; fill();
  return h("section.laws.notes-page", h("div.index", search, h("button.btn.second", { onclick: () => pick("") }, icon("plus"), T("Нова нотатка")), items), h("div.reader", area, h("div.sync", status, drop)));
}

// ---- The copy in the cloud
function cloudTab() {
  const c = state.cloud, busy = (label, name, kind = "btn") => { const b = h(`button.${kind}`, { type: "button", onclick: async () => { b.disabled = true; if (await ask(name) && name === "cloudTake") { say(T("Ваші бінди, нотатки й налаштування відновлено.")); sideKey = null; } state = await call("state"); render(true); } }, label); return b; };
  return [
    h("p.hint", T("Копія зберігає бінди, профіль, нотатки, таймери, обране й налаштування. Увійдіть у Dodatok на іншому комп'ютері, і їх можна буде повернути. Зображення з біндів у копію не входять.")),
    !c?.on ? row(T("Копія в хмарі"), T("Зараз усе зберігається лише на цьому комп'ютері."), busy(T("Увімкнути"), "cloudOn"))
      : c.newer ? h("div.alert", h("p", T`У хмарі є інша копія, від ${when.format(c.newer)}. Яку залишити? Інша зникне.`), busy(T("Узяти з хмари"), "cloudTake"), busy(T("Залишити з цього комп'ютера"), "cloudMine", "btn.second"))
        : row(T("Копія в хмарі"), c.problem || (c.at ? T`Збережено ${when.format(c.at)}. Зміни зберігаються самі.` : T("Зберігаю першу копію.")), c.at ? sure(T("Відновити з хмари"), T("Замінити те, що тут?"), async () => { if (await ask("cloudTake")) say(T("Ваші бінди, нотатки й налаштування відновлено.")); state = await call("state"); sideKey = null; render(true); }) : null),
    c?.on && row(T("Вимкнути копію"), T("Копія на сайті видалиться. На комп'ютері все лишиться."), sure(T("Вимкнути й видалити"), T("Точно видалити?"), async () => { if (await ask("cloudOff")) say(T("Копію в хмарі видалено.")); state = await call("state"); render(true); }, "btn.danger")),
    h("p.hint", T("Отримати копію можна лише з вашого облікового запису. У Dodatok її не бачить ніхто інший, навіть адміністратор. Вона лежить у базі сайту незашифрованою, тож паролів туди не пишіть.")),
  ].filter(Boolean);
}

// ---- The home page. Every open section tells what is going on in it, in the order of the menu.
function homePage() {
  const hour = new Date().getHours(), hello = hour < 5 ? T("Доброї ночі") : hour < 12 ? T("Доброго ранку") : hour < 18 ? T("Доброго дня") : T("Доброго вечора");
  const open_ = (id) => !closed(id), nav = inOrder(NAV, state.settings.order).filter(([id]) => open_(id));
  const line = (text, go, ...rest) => h("li", h("button.go", { onclick: go }, h("span", text), ...rest));
  const none = (text) => h("p.hint", text);
  const shelfOf = (id) => {
    const L = state[id], news = L.list.filter((l) => l.kind);
    return news.length ? h("ul", news.slice(0, 4).map((l) => line(l.title, () => follow(`${id}:${l.id}`), h("span.mark", MARK[l.kind]))), news.length > 4 && line(T`Ще ${news.length - 4}`, () => open(id)))
      : none(L.busy ? T("Перевіряю форум") : L.checkedAt ? T`Змін немає. Звірено ${when.format(L.checkedAt)}` : T("Ще не звірено"));
  };
  const INSIDE = {
    laws: () => shelfOf("laws"), rules: () => shelfOf("rules"),
    binder: () => none(state.binds.length ? T`У вас ${plural(state.binds.length, T("бінд"), T("бінди"), T("біндів"))}` : T("Біндів ще немає")),
    timers: () => state.timers.length ? h("ul", [...state.timers].sort((a, b) => Boolean(b.end) - Boolean(a.end)).slice(0, 4).map((t) => h("li.clocked", h("span", t.title), t.end ? countdown(t.end) : h("strong.count-down", lasts(t.seconds)),
      h("button.tool", { onclick: () => call("timer", t.id), title: t.end ? T("Зупинити") : T("Запустити"), "aria-label": `${t.end ? T("Зупинити") : T("Запустити")}: ${t.title}` }, icon(t.end ? "stop" : "play"))))) : none(T("Таймерів ще немає")),
    notes: () => state.notes.length ? h("ul", [...state.notes].sort((a, b) => b.at - a.at).slice(0, 3).map((n) => { const [title, ...rest] = n.text.trim().split("\n"); return line(title.slice(0, 80) || T("Порожня нотатка"), () => { at.note = n.id; open("notes"); }, rest.length > 0 && h("small", rest.join(" ").slice(0, 120))); })) : none(T("Нотаток ще немає")),
  };
  const tile = (title, i, go, inside) => h("section.tile", h("h2", h("button", { onclick: go }, icon(i), h("span", title))), inside);
  const stars = state.stars.filter((s) => open_(s.book)).slice(0, 4), told = state.told, [latest] = state.news;
  return h("section.page", h("div.head", h("h1", `${hello}, ${state.user.name}!`)), h("div.home.scroll",
    told && h("section.tile.wide", h("h2", T("Оголошення"), h("small", when.format(told.at))), h("p.lines", told.text)),
    nav.map(([id, name, i]) => tile(name, i, () => open(id), INSIDE[id]())),
    stars.length > 0 && h("section.tile", h("h2", icon("star"), h("span", T("Обране"))), h("ul", stars.map((s) => h("li.clocked", h("button.go", { onclick: () => { at.goto = s.text; follow(`${s.book}:${s.id}`); }, title: s.text.slice(0, 600) }, h("span", s.text.replace(/\s+/g, " ").slice(0, 160))), sendLaw(s.book, s.id, s.text))))),
    latest && h("button.latest", { onclick: () => open("news") }, h("strong", T("Що нового?")), T(latest.title))));
}

const soonPage = () => h("section.page", h("div.soon", icon(NAV.find(([id]) => id === at.page)[2]), h("h1", T("В розробці..."))));
const binder = () => at.offer ? offerPage() : at.shop ? shopPage() : at.edit ? editPage() : binderPage();
const PAGES = { home: homePage, binder, laws: lawsPage, rules: lawsPage, timers: timersPage, notes: notesPage, profile: profilePage, settings: settingsPage, news: newsPage, idea: ideaPage };
/** The page itself, "В розробці..." where the administrator closed it, or for the administrator the page with a word about that. */
function pageNow() {
  if (closed(at.page)) return soonPage();
  const page = PAGES[at.page]();
  if (!hidden(at.page)) return page;
  const told = h("div.alert.closed", icon("hide"), h("p", T("Цей розділ прихований від користувачів. Вони бачать лише «В розробці...», а відкрито його тільки для вас.")), h("button.btn.second", { onclick: () => openSection(at.page, false) }, T("Відкрити для всіх"))), head = page.querySelector(":scope > .head");
  if (head) { head.after(told); return page; }
  return h("div.told", told, page);
}
async function openSection(id, close) {
  const name = NAV.find(([n]) => n === id)[1];
  if (await ask("closeSection", id, close)) say(close ? T`Розділ «${name}» приховано від користувачів.` : T`Розділ «${name}» відкрито для всіх.`);
}
// What each page shows: it is drawn again only when that changes, so nobody loses a half-written text.
const NEEDS = { home: () => [new Date().getHours(), state.user, state.told, state.laws, state.rules, state.timers, state.notes, state.stars, state.binds.length, state.news[0]?.version], binder: () => at.shop ? (at.shop.draft ? "draft" : [shop.version, state.binds]) : at.edit ? 0 : [state.binds, state.running, state.shown, state.failedKeys, state.settings.on, state.scheduled, state.game], laws: () => state.laws, rules: () => state.rules, timers: () => at.timer ? 0 : [state.timers, state.settings.timerSound, state.settings.timerPlace], notes: () => 0, profile: () => [state.user.id, state.user.name, state.user.admin, at.desk === "sections" && state.user.closed, at.desk !== "me" && !(at.desk in logs) && [desk.version, state.user.ideas]], idea: () => 0, settings: () => [state.settings, state.update, at.tab === "forum" && [state.laws, state.rules], at.tab === "cloud" && state.cloud], news: () => state.news };
/** What the administrator wants everybody to know stands above any page until it is read. */
function showNotice() {
  const box = $("notice");
  if (!ALONE && !state.notice && state.cloudOffer) {
    if (box.dataset.id === "cloud") return;
    box.hidden = false; box.dataset.id = "cloud";
    const take = h("button.btn", { onclick: async () => { take.disabled = true; if (await ask("cloudTake")) { say(T("Ваші бінди, нотатки й налаштування відновлено.")); state = await call("state"); sideKey = null; render(true); } take.disabled = false; } }, T("Відновити"));
    return box.replaceChildren(h("p.lines", h("strong", T("У хмарі є ваша копія")), h("br"), T("Повернути з неї бінди, нотатки й налаштування? Те, що зараз тут, буде замінено.")), take, h("button.btn.second", { onclick: () => call("cloudLater") }, T("Не зараз")));
  }
  const n = ALONE ? null : state.notice;
  if ((n ? String(n.id) : "") === (box.dataset.id ?? "")) return;
  box.hidden = !n; box.dataset.id = n ? n.id : "";
  box.replaceChildren(...n ? [h("p.lines", h("strong", T("Оголошення")), h("br"), n.text), h("button.btn", { onclick: () => call("readNotice", n.id) }, T("Прочитано"))] : []);
}
let drawn;
function render(force) {
  dress(state.settings);
  if (!WHEEL) bar(); keep();
  if (TIMERS) { const key = JSON.stringify([state.timersOn, state.settings.timerPlace]); if (state.user && key !== drawn) { drawn = key; $("view").replaceChildren(timersOver()); } return; }
  if (WHEEL) {
    if (!state.wheel) return;
    if (state.wheel.n !== drawn) { drawn = state.wheel.n; $("view").replaceChildren(wheelPage(state.wheel)); }
    return turnWheel(state.wheel);
  }
  if (ASK) { if (state.asking && state.asking.n !== drawn) { drawn = state.asking.n; $("view").replaceChildren(askPage(state.asking)); $("view").querySelector("select")?.focus(); } return; }
  if (!state.user) { $("notice").hidden = true; $("notice").dataset.id = ""; const key = JSON.stringify([state.signing]); sideKey = null; if (key !== drawn) $("view").replaceChildren(gate()); drawn = key; return; }
  if (at.page === "news" && state.newsFresh) unread = state.news[0].version; else if (at.page !== "news") unread = "";
  showNotice();
  const key = at.page + (closed(at.page) ? "soon" : JSON.stringify([hidden(at.page), NEEDS[at.page]()]));
  const shell = document.querySelector(".shell"), s = ALONE ? null : sidebar();
  if (!force && key === drawn && shell) { if (s && shell.firstChild !== s) shell.firstChild.replaceWith(s); return; }
  drawn = key;
  if (capturing && !force) return;
  const same = !force && shell, places = same ? [...document.querySelectorAll(".scroll")].map((e) => e.scrollTop) : [];
  const typing = same && document.activeElement?.type === "search" ? document.activeElement.selectionStart : -1;
  const page = pageNow();
  if (shell) { if (s && shell.firstChild !== s) shell.firstChild.replaceWith(s); shell.lastChild.replaceWith(page); } else $("view").replaceChildren(h(ALONE ? "div.shell.alone" : "div.shell", s, page));
  document.querySelectorAll(".scroll").forEach((e, i) => { if (places[i]) e.scrollTop = places[i]; });
  if (typing >= 0) { const i = document.querySelector("input[type=search]"); i?.focus(); i?.setSelectionRange(typing, typing); }
}

onState(async (next) => {
  // Whoever comes for the first time begins by choosing a look.
  const came = !state.user && next.user;
  if (came) { at.page = next.settings.look ? "home" : "settings"; at.tab = "interface"; sideKey = null; }
  state = next;
  if (came) await restore();
  if (state.user && !WHEEL) await freshen();
  render();
});
onNote(({ text, kind, go, open: now, sound }) => sound ? chime() : now ? follow(go) : say(text, kind, go));
if (!WHEEL) setInterval(bar, 10_000);
if (ALONE) {
  document.title = T("Законодавча база"); document.documentElement.dataset.alone = "";
  if (ASK) document.title = T("Оберіть варіант");
  if (WHEEL) { document.title = T("Колесо біндів"); document.documentElement.dataset.wheel = ""; }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !WHEEL && (ASK || !e.target.value)) call(ASK ? "askClose" : "hideLaws"); });
}
if (state.user && !ASK && !WHEEL) await restore();
render(true);
