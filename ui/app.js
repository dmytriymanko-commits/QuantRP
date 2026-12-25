import { CORNERS, FONTS, LISTS, LOOKS, NAVS, PENS, WALLS, inkOn, lookOf, penOn } from "./looks.js";
const { call, onState, onNote } = window.binder;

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
  gear: "M12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8",
  power: "M12 4v8M7 7.5a7 7 0 1 0 10 0", hide: "M4 4l16 16M10.5 6.2A9 9 0 0 1 12 6c4.5 0 7.5 3.5 9 6a14 14 0 0 1-2.5 3.2M6.5 8A14 14 0 0 0 3 12c1.5 2.5 4.5 6 9 6a9 9 0 0 0 3.5-.7",
  play: "M8 5.5v13l10.5-6.5z", stop: "M7 7h10v10H7z", edit: "M5 19h3.5L18 9.5 14.5 6 5 15.5z", plus: "M12 6v12M6 12h12", refresh: "M19 12a7 7 0 1 1-2-5M19 4v4h-4", down: "M12 5v14M7 14l5 5 5-5",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "i"); svg.setAttribute("aria-hidden", "true"); path.setAttribute("d", ICONS[name]); svg.append(path);
  return svg;
}
const $ = (id) => document.getElementById(id);
const plural = (n, one, few, many) => `${n} ${{ one, few }[new Intl.PluralRules("uk").select(n)] ?? many}`;
const KEY = { num: "Num ", numadd: "Num +", numsub: "Num −", nummult: "Num ×", numdiv: "Num ÷", numdec: "Num ." };
const keyName = (k) => KEY[k] ?? (/^num\d$/.test(k) ? `Num ${k[3]}` : k);
const keysOf = (hotkey) => hotkey.split(/\+(?=.)/).map(keyName);
const day = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" });
const when = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const penned = new DOMParser().parseFromString(await (await fetch("art/whats-new.svg")).text(), "text/html").querySelector("svg");

let state = await call("state");
const at = { page: "binder", folder: "", edit: null, law: null, query: "", hit: -1, tab: "interface" };
/** Runs a request and shows what went wrong. True when it went well. */
async function ask(name, ...args) { const r = await call(name, ...args); if (r?.error) { say(r.error, "error"); return false; } return r ?? true; }

function say(text, kind = "info", go) {
  if (kind === "law" && at.page === "laws" && document.hasFocus() && !go?.startsWith("law:")) return;
  const note = h(go ? "button.note" : "div.note", go ? { onclick: () => { note.remove(); follow(go); } } : {}, text);
  note.classList.add(kind);
  while ($("notes").children.length > 2) $("notes").firstChild.remove();
  $("notes").append(note);
  setTimeout(() => note.remove(), kind === "law" ? 15_000 : 6000);
}
function follow(go) { if (go.startsWith("law:")) { at.page = "laws"; openLaw(go.slice(4)); } else open(go); }
function open(page) {
  if (page === "laws") document.querySelectorAll(".note.law").forEach((n) => n.remove());
  Object.assign(at, { page, edit: null }); if (page === "news") call("readNews"); render(true);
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
  return h(big ? "div.brand" : "button.brand", { "aria-label": "Dodatok by Lil Beagle", onclick: tap }, logo(), h("span", "Dodatok"), h("small", "by Lil Beagle"));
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
function whatsNew(fresh) {
  const svg = penned.cloneNode(true);
  const b = h("button.whats-new", { onclick: () => open("news"), "aria-current": at.page === "news" && "page", title: fresh ? "Є оновлення" : "" }, h("span.bulb"), svg);
  b.classList.toggle("fresh", fresh);
  if (fresh && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const round = { duration: 6000, iterations: Infinity }, writing = 0.55;
    for (const s of svg.querySelectorAll("[data-at]")) {
      const [start, share] = s.dataset.at.split(" ").map(Number);
      s.style.strokeDasharray = "1 2";
      s.animate([{ strokeDashoffset: 1.1, offset: 0 }, { strokeDashoffset: 1.1, offset: start * writing }, { strokeDashoffset: 0, offset: Math.min(1, (start + share) * writing) }, { strokeDashoffset: 0, offset: 1 }], round);
    }
    svg.animate([{ opacity: 1 }, { opacity: 1, offset: .9 }, { opacity: 0, offset: .98 }, { opacity: 0 }], round);
  }
  return b;
}
const face = (u) => u.avatar ? h("img.face", { src: u.avatar, alt: "" }) : h("span.face", [...u.name][0].toLocaleUpperCase("uk"));
const NAV = [["binder", "Біндер", "binder"], ["laws", "Законка", "laws"], ["profile", "Профіль", "profile"]];
let sideKey, side;
function sidebar() {
  const changed = state.laws.list.filter((l) => l.kind).length, fresh = state.newsRead !== state.news[0].version;
  // Rebuilt only when it says something new, so the handwriting and the neon run on undisturbed.
  const key = JSON.stringify([at.page, changed, fresh, state.user]);
  if (key === sideKey) return side;
  sideKey = key;
  const item = ([page, name, i]) => h("button", { onclick: () => open(page), "aria-current": at.page === page && "page", title: name, "aria-label": name }, icon(i), h("span", name), page === "laws" && changed ? h("span.count", { title: "Законів зі змінами" }, String(changed)) : null);
  return side = h("aside.side", brand(), h("nav.nav", { "aria-label": "Розділи" }, NAV.map(item)), whatsNew(fresh),
    h("button.me", { onclick: () => open("profile") }, face(state.user), h("span", state.user.name, h("small", `@${state.user.username}`))));
}
function bar() {
  $("clock").textContent = new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
  const [dot, text] = !state.user ? ["", "Вхід не виконано"] : state.running ? ["on", "Надсилаю в чат"] : state.game.found ? ["on", "Гру знайдено"] : ["wait", "Чекаю на гру"];
  $("status").replaceChildren(h(`span.dot${dot && `.${dot}`}`), text);
  const on = state.settings.on;
  $("tools").replaceChildren(...[
    state.user && h("button.power", { onclick: () => call("power"), "aria-pressed": String(on), title: on ? "Вимкнути біндер" : "Увімкнути біндер" }, on ? "Увімкнено" : "Вимкнено", h("span.switch", h("span", icon("power")))),
    state.user && h("button.tool", { onclick: () => open("settings"), "aria-current": at.page === "settings" && "page", title: "Налаштування", "aria-label": "Налаштування" }, icon("gear")),
    h("button.tool", { onclick: () => call("hide"), title: `Приховати (${state.settings.showKey})`, "aria-label": "Приховати планшет" }, icon("hide")),
  ].filter(Boolean));
}

// ---- Sign-in
function gate() {
  return h("div.gate", brand(true), h("div", state.code
    ? [h("h1", "Підтвердьте на сайті"), h("ol.how", h("li", "У браузері відкрився сайт Beagle Family. Увійдіть там через Discord, якщо ще не ввійшли."), h("li", "Перевірте, що код на сторінці такий самий:", h("strong.code", state.code)), h("li", "Натисніть «Підключити». Планшет запрацює сам за кілька секунд.")),
      h("div.rowed", h("button.btn.second", { onclick: () => ask("signIn") }, "Відкрити сайт ще раз"), h("button.link", { onclick: () => call("cancelSignIn") }, "Скасувати"))]
    : [h("h1", "Планшет чекає на вхід"), h("p", "Щоб він запрацював, увійдіть на сайті Beagle Family:"), h("ol.how", h("li", "Натисніть кнопку нижче, і в браузері відкриється сайт."), h("li", "Увійдіть там через Discord."), h("li", "Підтвердьте, що планшет ваш.")),
      h("button.btn.enter", { onclick: () => ask("signIn") }, "Увійти на сайті"), h("p.hint", "Це потрібно зробити один раз. Планшет бачить лише ваше ім'я та аватар.")],
    h("p.hint", `Версія ${state.version}`)));
}

// ---- Binder
function binderPage() {
  const folders = [...new Set(state.binds.map((b) => b.folder))];
  if (at.folder && !folders.includes(at.folder)) at.folder = "";
  const shown = state.binds.filter((b) => !at.folder || b.folder === at.folder);
  const tab = (name, label) => h("button", { "aria-pressed": String(at.folder === name), onclick: () => { at.folder = name; render(true); } }, label);
  const row = (b) => {
    const live = state.running === b.id, bad = state.failedKeys.includes(b.hotkey);
    const li = h("li.bind", h("h2", b.title), h("p", b.text.split("\n").map((l) => l.trim()).filter(Boolean).join("  ")),
      h("div.foot", h("div.keys", bad ? { title: "Цю клавішу зайняла інша програма. Оберіть іншу." } : {}, b.hotkey ? keysOf(b.hotkey).map((k) => h(`kbd.key${bad ? ".bad" : ""}`, k)) : h("span.key.none", "Без клавіші")),
        h("div.acts", h("button.tool", { onclick: () => ask("fire", b.id), title: live ? "Зупинити" : "Надіслати в гру", "aria-label": `${live ? "Зупинити" : "Надіслати в гру"}: ${b.title}` }, icon(live ? "stop" : "play")),
          h("button.tool", { onclick: () => { at.edit = b; render(true); }, title: "Змінити", "aria-label": `Змінити: ${b.title}` }, icon("edit")))));
    li.classList.toggle("live", live);
    return li;
  };
  return h(`section.page${state.settings.on ? "" : ".off"}`, h("div.head", h("h1", "Біндер"), h("button.btn", { onclick: () => { at.edit = { folder: at.folder, enter: true }; render(true); } }, icon("plus"), "Новий бінд")),
    !state.settings.on && h("div.alert", h("p", "Біндер вимкнено, клавіші в грі не діють."), h("button.btn", { onclick: () => call("power") }, "Увімкнути")),
    state.game.needsAdmin && h("div.alert", h("p", "Гру запущено від імені адміністратора, тому Windows не пропускає до неї текст."), h("button.btn", { onclick: () => call("asAdmin") }, "Перезапустити біндер так само")),
    folders.length > 1 && h("div.tabs", tab("", "Усі"), folders.map((f) => tab(f, f))),
    shown.length ? h("ul.binds.scroll", shown.map(row)) : h("div.empty", h("p", "Тут ще немає біндів. Додайте фразу або команду, оберіть клавішу, і вона піде в чат одним натисканням.")));
}

let capturing;
/** A button that takes the next pressed key. */
function capture(value, except, onpick, clear = true) {
  let hotkey = value ?? "";
  const b = h("button.capture", { type: "button" }), off = h("button.link", { type: "button", onclick: () => { hotkey = ""; draw(); onpick(""); } }, "Прибрати");
  const draw = (now) => { b.classList.toggle("now", Boolean(now)); b.replaceChildren(...(now ? ["Натисніть клавіші, Esc скасує"] : hotkey ? keysOf(hotkey).flatMap((k) => [h("kbd.key", k), " "]) : ["Обрати клавішу"])); off.hidden = !hotkey || !clear; };
  const stop = () => { if (capturing !== stop) return; capturing = null; removeEventListener("keydown", key, true); removeEventListener("blur", stop); call("choosing", false); draw(); };
  const key = async (e) => {
    e.preventDefault(); e.stopPropagation();
    if (e.code === "Escape") return stop();
    const { code, ctrlKey, altKey, shiftKey, metaKey } = e;
    const r = await call("hotkey", { code, ctrlKey, altKey, shiftKey, metaKey }, except);
    if (r.error) return say(r.error, "error");
    if (r.hotkey) { const before = hotkey; hotkey = r.hotkey; stop(); if (await onpick(hotkey) === false) { hotkey = before; draw(); } }
  };
  b.addEventListener("click", () => { capturing?.(); capturing = stop; call("choosing", true); addEventListener("keydown", key, true); addEventListener("blur", stop); draw(true); });
  draw();
  return h("div.rowed", b, off);
}
function editPage() {
  const b = at.edit, close = () => { capturing?.(); at.edit = null; render(true); };
  let hotkey = b.hotkey ?? "";
  const title = h("input", { value: b.title ?? "", maxlength: "60", placeholder: "Кайданки" }), folder = h("input", { value: b.folder ?? "", maxlength: "30", list: "folders", placeholder: "Мої" });
  const text = h("textarea", { maxlength: "4000", spellcheck: "false", placeholder: "/me дістає кайданки\n[пауза 2]\n/do Кайданки застібнуті." }); text.value = b.text ?? "";
  const enter = h("input", { type: "checkbox" }); enter.checked = b.enter !== false;
  const add = (s) => () => { text.setRangeText(s, text.selectionStart, text.selectionEnd, "end"); text.focus(); };
  const remove = h("button.btn.danger.push", { type: "button", onclick: async () => { if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Точно видалити?"; setTimeout(() => { delete remove.dataset.sure; remove.textContent = "Видалити"; }, 4000); return; } await call("deleteBind", b.id); close(); } }, "Видалити");
  return h("section.page", h("div.head", h("h1", b.id ? "Змінити бінд" : "Новий бінд")), h("form.form.scroll", { onsubmit: async (e) => {
    e.preventDefault(); if (await ask("saveBind", { id: b.id ?? "", title: title.value, folder: folder.value, text: text.value, hotkey, enter: enter.checked })) close();
  } },
    h("div.two", h("label", "Назва", title), h("label", "Папка", folder, h("datalist", { id: "folders" }, [...new Set(state.binds.map((x) => x.folder))].map((f) => h("option", { value: f }))))),
    h("label", "Що надіслати в чат", text), h("div.rowed", h("span.hint", "Кожен рядок окреме повідомлення. Вставити:"), h("div.chips", ["{ім'я}", "{посада}", "{жетон}", "{час}", "{дата}"].map((v) => h("button", { type: "button", onclick: add(v) }, v)), h("button", { type: "button", onclick: add("\n[пауза 2]\n") }, "[пауза 2]"))),
    h("div.field", "Клавіша", capture(hotkey, b.id ?? "", (k) => { hotkey = k; })),
    h("label.check", enter, "Надсилати одразу. Без позначки текст лишиться в чаті, і Enter натиснете ви"),
    h("div.rowed", h("button.btn", "Зберегти"), h("button.btn.second", { type: "button", onclick: close }, "Скасувати"), b.id && remove)));
}

// ---- Laws
const MARK = { new: "Новий закон", changed: "Є зміни", gone: "Прибрано з форуму" };
let lawText = null;
async function openLaw(id, hit = -1) { at.law = id; at.hit = hit; lawText = await call("law", id); render(true); }
let found = [];
function lawsPage() {
  const L = state.laws;
  const input = h("input", { type: "search", value: at.query, placeholder: "Пошук у законах", "aria-label": "Пошук у законах" });
  const items = h("ul.scroll");
  const fillList = () => items.replaceChildren(...(at.query.trim() ? found.length ? found.map((f) => h("li", h("button", { onclick: () => openLaw(f.id, f.at) }, f.title, h("span.found", f.text.length > 130 ? `${f.text.slice(0, 130)}…` : f.text)))) : [h("li.hint", "Нічого не знайдено.")]
    : L.list.map((l) => h("li", h("button", { onclick: () => openLaw(l.id), "aria-current": at.law === l.id && "true" }, l.title, l.kind && h("span.mark", MARK[l.kind]))))));
  input.addEventListener("input", async () => { const q = at.query = input.value; const r = q.trim() ? await call("searchLaws", q) : []; if (q === at.query) { found = r; fillList(); } });
  fillList();
  const sync = L.busy ? (L.total ? `Перевіряю: ${L.done} з ${L.total}` : "Перевіряю форум") : L.checkedAt ? `Звірено ${when.format(L.checkedAt)}` : "Ще не звірено";
  return h("section.laws", h("div.index", input, items, h("div.sync", h("span", sync), h("button.tool", { onclick: () => call("checkLaws"), disabled: L.busy, title: "Звірити з форумом зараз", "aria-label": "Звірити з форумом зараз" }, icon("refresh")))), reader(L));
}
function reader(L) {
  const trouble = L.problem === "person" ? h("div.alert", h("p", "Форум просить підтвердити, що ви людина. Відкриється вікно форуму: пройдіть перевірку, далі планшет упорається сам."), h("button.btn", { onclick: () => call("checkLawsWithPerson") }, "Відкрити форум"))
    : L.problem === "offline" ? h("div.alert", h("p", "Не вдалося прочитати форум. Планшет спробує ще раз за пів години."), h("button.btn", { onclick: () => call("checkLaws") }, "Спробувати зараз"))
      : L.problem === "part" ? h("div.alert", h("p", "Кілька законів прочитати не вдалося, для них показано попередній текст.")) : null;
  if (!lawText) return h("div.reader", h("div.blank", trouble, h("h1", L.list.length ? "Оберіть закон зліва" : L.busy ? "Завантажую законодавчу базу" : "Законів ще немає"),
    h("p.hint", L.list.length ? "Планшет звіряє тексти з форумом кожні пів години. Зміни буде виділено кольором, доки ви не натиснете «Ознайомився»." : "Перше завантаження з форуму триває кілька хвилин. Планшетом уже можна користуватися.")));
  const text = h("div.law.scroll", lawText.paragraphs.map((p) => h("p", p.map(([k, v]) => k === "=" ? v : h(k === "+" ? "ins" : "del", v)))));
  if (at.hit >= 0) {
    // The search counts the paragraphs of the text as it is now, without the removed ones.
    const now = lawText.paragraphs.map((p, i) => [p, i]).filter(([p]) => p.some(([k]) => k !== "-")), el = text.children[now[at.hit]?.[1]];
    el?.classList.add("hit"); requestAnimationFrame(() => el?.scrollIntoView({ block: "center" }));
  }
  let step = -1;
  const next = () => { const all = [...text.children].filter((p) => p.querySelector("ins, del")); if (all.length) all[step = (step + 1) % all.length].scrollIntoView({ block: "center", behavior: "smooth" }); };
  const n = plural(lawText.changes, "місце", "місця", "місць");
  return h("div.reader", trouble, h("header", h("h1", lawText.title), h("button.link", { onclick: () => call("openLaw", lawText.id) }, "На форумі")), text,
    lawText.kind && h("div.ack", h("p", lawText.kind === "new" ? "Це новий закон." : lawText.kind === "gone" ? "Цей закон прибрали з форуму. Після ознайомлення він зникне зі списку." : ["Змінено ", n, ": ", h("ins", "додане"), " і ", h("del", "вилучене"), "."]),
      lawText.kind === "changed" && h("button.btn.second", { onclick: next }, icon("down"), "До зміни"),
      h("button.btn", { onclick: async () => { const { id, kind } = lawText; await call("acknowledge", id); if (kind === "gone") { lawText = null; at.law = null; render(true); } else openLaw(id); } }, "Ознайомився")));
}

// ---- The rest
function profilePage() {
  const p = state.profile, field = (k, label, placeholder) => { const i = h("input", { value: p[k], maxlength: "60", placeholder, name: k }); return h("label", label, i); };
  return h("section.page", h("div.head", h("h1", "Профіль")), h("form.form.scroll", { onsubmit: async (e) => { e.preventDefault(); if (await ask("saveProfile", Object.fromEntries(new FormData(e.target)))) say("Збережено."); } },
    h("p.hint", "Ці дані підставляються в бінди замість {ім'я}, {посада} та {жетон}."), field("name", "Ім'я в грі", "Іван Коваль"), h("div.two", field("rank", "Посада або звання", "сержант"), field("badge", "Номер жетона", "77")), h("div", h("button.btn", "Зберегти")),
    h("div.set", h("div", h("h2", `Ви увійшли як ${state.user.name}`), h("p.hint", "Після виходу бінди залишаться на цьому комп'ютері.")), h("button.btn.second", { type: "button", onclick: () => call("signOut") }, "Вийти"))));
}
/** What a person changed on top of the look. The wallpaper decides the colour of the text, so it is always readable. */
function dress(s) {
  const look = lookOf(s.look), root = document.documentElement, own = {}, from = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  Object.assign(root.dataset, { look: look.id, nav: state.user ? s.nav || look.nav : "", binds: s.binds || look.binds });
  for (const k of ["--wall", "--ink", "--scheme", "--pen", "--on-pen", "--good", "--bad", "--mark", "--on-mark", "--metal", "--font", "--head", "--big", "--r", "--pill"]) root.style.removeProperty(k);
  root.style.setProperty("--text", s.text); root.style.setProperty("--icons", s.icons);
  if (s.wall || s.pen) {
    const wall = s.wall || from("--wall"), ink = s.wall ? inkOn(wall) : "", pen = penOn(s.pen || from("--pen"), wall);
    if (ink) { const dark = ink === "#f6f7f9"; Object.assign(own, { "--wall": wall, "--ink": ink, "--scheme": dark ? "dark" : "light", "--good": dark ? "#4cd08a" : "#1a8a4a", "--bad": dark ? "#ff8f88" : "#b92c25", "--metal": `color-mix(in srgb, ${ink} 22%, ${wall})` }); }
    Object.assign(own, { "--pen": pen, "--on-pen": inkOn(pen), "--mark": `color-mix(in srgb, ${pen} 32%, transparent)`, "--on-mark": ink || "var(--ink)" });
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
function interfaceTab() {
  const s = state.settings, now = lookOf(s.look), css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const mini = (l) => h(`span.mini.at-${l.nav}`, { "data-look": l.id }, h("span", h("span.m-nav", h("i"), h("i"), h("i")), h(`span.m-main.${l.binds}`, h("b", "Біндер"), Array.from({ length: l.binds === "rows" ? 3 : l.binds === "small" ? 6 : 4 }, () => h("i")))));
  const pick = (key, names) => { const el = h("select", { onchange: () => call("set", key, el.value) }, h("option", { value: "", selected: !s[key] }, "Як у вигляді"), Object.entries(names).map(([v, name]) => h("option", { value: v, selected: s[key] === v }, name))); return el; };
  const colours = (key, list, what) => {
    const own = h("input", { type: "color", value: s[key] || css(`--${key}`), title: "Свій колір", "aria-label": `${what}: свій колір`, oninput: () => dress({ ...s, [key]: own.value }), onchange: () => call("set", key, own.value) });
    return h("div.rowed", h("div.swatches", list.map((c) => h("button", { type: "button", style: `background:${c}`, "aria-pressed": String(s[key] === c), "aria-label": `${what}: ${c}`, onclick: () => call("set", key, c) })), h("span.own", { "aria-pressed": String(Boolean(s[key]) && !list.includes(s[key])) }, own)));
  };
  const wide = (el) => { el.classList.add("wide"); return el; };
  return [
    h("div.looks", LOOKS.map((l) => h("button", { type: "button", "aria-pressed": String(l === now), onclick: () => call("set", "look", l.id) }, mini(l), h("span", l.name)))),
    row("Розмір шрифту", null, range("text", .85, 1.3, .05, percent, (text) => dress({ ...s, text }))), row("Розмір іконок", null, range("icons", .8, 1.6, .1, percent, (icons) => dress({ ...s, icons }))),
    wide(row("Колір обоїв", null, colours("wall", WALLS, "Обої"))), wide(row("Колір акценту", null, colours("pen", PENS, "Акцент"))),
    row("Шрифт", null, pick("font", FONTS)), row("Меню", null, pick("nav", NAVS)), row("Список біндів", null, pick("binds", LISTS)), row("Кути", null, pick("corners", CORNERS)),
    row("Розмір планшета", null, range("size", .7, 1.4, .05, percent)), row("Непрозорість", null, range("opacity", .4, 1, .05, percent)),
    row("Повернути початковий вигляд", "Скине все, що ви змінили в цьому розділі, крім обраного вигляду.", h("button.btn.second", { type: "button", onclick: () => call("plainInterface") }, "Скинути")),
  ];
}
function settingsPage() {
  const s = state.settings, u = state.update;
  const seconds = (v) => `${(v / 1000).toLocaleString("uk-UA", { maximumFractionDigits: 2 })} с`;
  const chat = h("select", { onchange: () => ask("set", "chatKey", chat.value) }, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => h("option", { value: c, selected: c === s.chatKey }, c)));
  const mode = h("select", { onchange: () => call("set", "mode", mode.value) }, h("option", { value: "type", selected: s.mode === "type" }, "Друкувати по літерах"), h("option", { value: "paste", selected: s.mode === "paste" }, "Вставляти через Ctrl+V"));
  const notify = h("input", { type: "checkbox", onchange: () => call("set", "notifyLaws", notify.checked) }); notify.checked = s.notifyLaws;
  const UPDATE = { none: "Нові версії завантажуються самі.", latest: "У вас найновіша версія.", loading: `Завантажую версію ${u.version}.`, ready: `Версія ${u.version} готова. Вона встановиться сама, коли ви не граєте.`, failed: "Не вдалося перевірити оновлення. Планшет спробує ще раз." };
  const add = h("button.link", { type: "button", onclick: async () => { add.textContent = "Перейдіть у вікно гри"; const r = await ask("addGame"); if (r.name) say(`Додано ${r.name}.`); render(true); } }, "Додати іншу програму");
  const tab = (id, name) => h("button", { type: "button", "aria-pressed": String(at.tab === id), onclick: () => { at.tab = id; render(true); } }, name);
  return h("section.page", h("div.head", h("h1", "Налаштування")), h("div.tabs", tab("interface", "Інтерфейс"), tab("game", "Клавіші та гра")), h("div.form.scroll", at.tab === "interface" ? interfaceTab() : [
    row("Показати або приховати планшет", null, capture(s.showKey, s.showKey, (k) => ask("set", "showKey", k), false)), row("Увімкнути або вимкнути біндер", "Діє в грі та коли планшет відкрито.", capture(s.powerKey, s.powerKey, (k) => ask("set", "powerKey", k))),
    row("Клавіша чату в грі", null, chat), row("Як вводити текст", "Якщо в чаті бракує літер, спробуйте інший спосіб.", mode),
    row("Пауза після відкриття чату", "Збільште, якщо зникає початок фрази.", range("openDelay", 50, 1000, 50, seconds)), row("Пауза між повідомленнями", "Замала пауза схожа на флуд у чаті.", range("lineDelay", 300, 5000, 100, seconds)),
    row("Сповіщати Windows про зміни в законах", null, notify),
    row("Програми гри", "Бінди діють лише в цих програмах. Щоб планшет був видно поверх гри, оберіть у її налаштуваннях графіки вікно без рамки.", h("div.field", s.games.map((g) => h("div.rowed", g, h("button.link", { type: "button", onclick: () => call("removeGame", g) }, "Прибрати"))), add)),
    row(`Версія ${state.version}`, UPDATE[u.status], u.status === "ready" ? h("button.btn", { onclick: () => call("update") }, "Оновити зараз") : h("button.btn.second", { onclick: () => call("checkUpdate"), disabled: u.status === "loading" }, "Перевірити")),
    row("Вийти з програми", "Якщо лише приховати планшет, він і далі працює біля годинника Windows.", h("button.btn.danger", { onclick: () => call("quit") }, "Вийти"))]));
}
let unread = "";
function newsPage() {
  return h("section.page", h("div.head", h("h1", "Що нового?")), h("ul.news.form.scroll", state.news.map((n) => h("li", h("h2", n.title, n.version === unread && h("span.count", "нове")), h("p", n.text), h("small", `Версія ${n.version}, ${day.format(new Date(n.at))}`)))));
}

const PAGES = { binder: () => at.edit ? editPage() : binderPage(), laws: lawsPage, profile: profilePage, settings: settingsPage, news: newsPage };
// What each page shows: it is drawn again only when that changes, so nobody loses a half-written text.
const NEEDS = { binder: () => at.edit ? 0 : [state.binds, state.running, state.failedKeys, state.settings.on, state.game], laws: () => state.laws, profile: () => state.user, settings: () => [state.settings, state.update], news: () => state.news };
let drawn;
function render(force) {
  dress(state.settings);
  bar();
  if (!state.user) { const key = JSON.stringify([state.code]); sideKey = null; if (key !== drawn) $("view").replaceChildren(gate()); drawn = key; return; }
  if (at.page === "news" && state.newsRead !== state.news[0].version) unread = state.news[0].version; else if (at.page !== "news") unread = "";
  const key = at.page + JSON.stringify(NEEDS[at.page]());
  const shell = document.querySelector(".shell"), s = sidebar();
  if (!force && key === drawn && shell) { if (shell.firstChild !== s) shell.firstChild.replaceWith(s); return; }
  drawn = key;
  if (capturing && !force) return;
  const same = !force && shell, places = same ? [...document.querySelectorAll(".scroll")].map((e) => e.scrollTop) : [];
  const typing = same && document.activeElement?.type === "search" ? document.activeElement.selectionStart : -1;
  const page = PAGES[at.page]();
  if (shell) { if (shell.firstChild !== s) shell.firstChild.replaceWith(s); shell.lastChild.replaceWith(page); } else $("view").replaceChildren(h("div.shell", s, page));
  document.querySelectorAll(".scroll").forEach((e, i) => { if (places[i]) e.scrollTop = places[i]; });
  if (typing >= 0) { const i = document.querySelector("input[type=search]"); i?.focus(); i?.setSelectionRange(typing, typing); }
}

onState(async (next) => {
  // Whoever comes for the first time begins by choosing a look.
  if (!state.user && next.user) { at.page = next.settings.look ? "binder" : "settings"; at.tab = "interface"; sideKey = null; }
  state = next;
  // The open law may have changed on the forum while it is on the screen.
  if (state.user && lawText && state.laws.list.find((l) => l.id === lawText.id)?.changedAt !== lawText.changedAt) lawText = await call("law", lawText.id);
  render();
});
onNote(({ text, kind, go, open: now }) => now ? follow(go) : say(text, kind, go));
setInterval(bar, 10_000);
render(true);
