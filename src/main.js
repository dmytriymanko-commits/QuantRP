import { BrowserWindow, Menu, Notification, Tray, app, clipboard, dialog, globalShortcut, ipcMain, nativeImage, protocol, safeStorage, screen, session, shell } from "electron";
import { randomUUID } from "node:crypto";
import { release } from "node:os";
import { format } from "node:util";
import { execFile } from "node:child_process";
import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openDoor } from "./doorway.js";
import { LINKS_MAX, LINK_KINDS, preview, vetted } from "./stranger.js";
import { FILE_LIMIT, addBinds, fileName, readBinds, toFile } from "./bindfile.js";
import { STARTER, choicesOf, choose, cleanBind, missing, ownFolders, withoutRank } from "./binds.js";
import { DEFAULTS, LIMITS, SITE } from "./config.js";
import { NOTES_MAX, NOTE_MAX, STARS_MAX, STAR_MAX, TIMER_PLACES, copyOf, printOf, takeCopy } from "./copy.js";
import { LAWS_URL, NeedsPerson, createForum } from "./forum.js";
import { createWatcher, hotkeyFrom, isGlobal, opensChat, partsOf } from "./hotkeys.js";
import { actOf, createJournal, movesOf } from "./journal.js";
import * as Laws from "./laws.js";
import { PIECES_MAX, messagesOf } from "./lawchat.js";
import { NEWS, hasFresh, visibleNews } from "./news.js";
import { PICTURE_LIMIT, createPictures, isPicture, kindOf, pageOf, spot, typeOf } from "./pictures.js";
import { toPng } from "./convert.js";
import { download } from "./protocol.js";
import { createSender } from "./sender.js";
import { install, packed } from "./shop.js";
import { createSite, newSecret } from "./site.js";
import { openStore } from "./store.js";
import { createSchedule, minutes } from "./schedule.js";
import { TIMERS_MAX, cleanTimer, createTimers } from "./timers.js";
import { startUpdates } from "./updates.js";
import { LANGS, T, setLang } from "../ui/lang.js";
import { WHEEL, WHEEL_MOST, spokeOf } from "../ui/wheel.js";
import { PLAIN, interfaceValue, keepInterface, useInterface, wear } from "../ui/looks.js";

const ROOT = app.getAppPath(), SIZE = { width: 1040, height: 700 }, LAWS_SIZE = { width: 900, height: 640 }, ASK_SIZE = { width: 680, height: 400 }, TIMERS_SIZE = { width: 250, height: 300 };
const setFiles = (...extensions) => [{ name: T("Профіль біндів"), extensions }];
const BOOK_AGAIN = 30 * 60_000, SITE_EVERY = 60_000, GLANCE = 5000;
// Only for the tests: an installed program takes no orders from its surroundings.
const testing = app.isPackaged ? {} : process.env;
if (testing.BINDER_DATA) app.setPath("userData", testing.BINDER_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: "picture", privileges: { standard: true, secure: true } }]);
app.setAppUserModelId("ua.lilbeagle.dodatok");
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(start);

async function start() {
  const store = openStore(join(app.getPath("userData"), "binder.json"), () => ({ settings: {}, people: {}, session: null, place: null }), (e) => { console.error("save:", e.message); note(T("Не вдалося зберегти зміни на диск. Перевірте, чи є на ньому місце."), "error"); });
  // Up to 1.2.4 the profile held a rank: what the person wrote there moves into the texts of their binds.
  for (const p of Object.values(store.data.people ?? {})) if (p.profile && "rank" in p.profile) {
    for (const b of p.binds ?? []) b.text = withoutRank(b.text, p.profile.rank ?? "") || b.text;
    delete p.profile.rank; store.save();
  }
  for (const p of Object.values(store.data.people ?? {})) if (!p.ownFolders) { p.binds = ownFolders(p.binds ?? []); p.ownFolders = true; store.save(); }
  // The windows of the program need neither the camera nor the place nor anything else a page may ask for.
  session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const settings = store.data.settings = { ...DEFAULTS, ...store.data.settings };
  setLang(settings.lang);
  const pictures = createPictures(join(app.getPath("userData"), "pictures"));
  pictures.tidy(JSON.stringify(store.data));
  protocol.handle("picture", ({ url }) => {
    const { host, pathname, searchParams } = new URL(url), id = pathname.slice(1), data = isPicture(id) && pictures.read(id);
    if (!data) return new Response(null, { status: 404 });
    if (host === "show") return new Response(pageOf(id, Number(searchParams.get("place")), Number(searchParams.get("opacity") ?? 1)), { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; img-src picture:; style-src 'unsafe-inline'" } });
    return new Response(data, { headers: { "content-type": typeOf(id) } });
  });
  const site = createSite({ url: SITE, version: app.getVersion(), using: () => Boolean(win?.isVisible() || lawsWin?.isVisible() || keyboard.found()) });
  // What the person is looking through before adding it: a file, a profile of the shop.
  let offered = null, looked = null;
  let user = store.data.session?.user ?? null, signing = null, win, lawsWin, askWin, wheelWin, timersWin, asking = null, tray, quitting = false, lastUse = Date.now();
  let inGame = false, failedKeys = [], registered = "", actions = {}, watched = new Set();
  // ---- The journal for the administrator
  const journal = createJournal({
    store: openStore(join(app.getPath("userData"), "journal.json"), () => ({ waiting: [] }), () => {}),
    person: () => user?.id, send: (events) => site.api(secretNow(), "log", "POST", { events }),
  });
  const { act, sys } = journal, complain = console.error;
  console.error = (...what) => { complain(...what); sys("error", format(...what.map((w) => w instanceof Error ? w.message : w))); };
  process.on("uncaughtExceptionMonitor", (e) => { sys("error", e.message); journal.save(); });
  process.on("unhandledRejection", (e) => console.error("promise:", e));
  if (store.data.awake) sys("broken", "збій, вимкнений комп'ютер або завершений процес");
  if (store.data.version && store.data.version !== app.getVersion()) sys("updated", `${store.data.version}, тепер ${app.getVersion()}`);
  sys("start", `${process.platform === "win32" ? "Windows" : process.platform} ${release()}`);
  Object.assign(store.data, { awake: true, version: app.getVersion() }); store.save();
  const titleOf = (book, id) => books[book]?.library.data.topics[id]?.title ?? "";

  // Two books come from the forum: the laws and the rules of the server.
  const place = testing.BINDER_FORUM ? { listUrl: testing.BINDER_FORUM, gap: 50, patience: 4000 } : {};
  const books = Object.fromEntries(["laws", "rules"].map((name) => [name, {
    library: openStore(join(app.getPath("userData"), `${name}.json`), Laws.emptyLaws), forum: createForum({ ...place, rules: name === "rules" }), lastTry: 0,
    state: { busy: false, problem: "", done: 0, total: 0 },
  }]));

  const keyboard = process.platform === "win32"
    ? (await import("./keys.js")).createKeyboard({ games: () => settings.games, clipboard })
    : (await import("./nokeys.js")).createKeyboard();
  const watcher = createWatcher();
  const sender = createSender({ keyboard, sleep, onState: ({ problem, left }) => { if (left) watcher.chatLeftOpen(Date.now()); if (problem) { note(problem, "error"); sys("bind", problem); } push(); } });

  // ---- Binds that go by themselves
  const schedule = createSchedule({
    ready: () => Boolean(user && settings.on && inGame && !asking && !wheel && !choosing && !sender.running() && !keyboard.needsAdmin() && !watcher.typing(Date.now())),
    async send(id) {
      const bind = mine().binds.find((b) => b.id === id);
      const why = !bind ? "" : missing(bind.text, mine().profile).length ? T("Заповніть профіль.") : unfit(bind);
      if (!bind || why || shutBinder()) { schedule.stop(id); if (why) note(T`Розклад «${bind.title}» зупинено. ${why}`, "error"); return push(); }
      act("fire", `«${bind.title}», за розкладом`); push();
      await sender.send(bind, mine().profile, settings);
    },
  });
  /** Why a bind cannot send itself, in words. */
  const unfit = (bind) => bind.image ? T("Зображення не надсилається в чат.") : choicesOf(bind.text).length ? T("Бінд із вибором варіанта сам не надсилається.") : bind.enter === false ? T("Увімкніть у бінді «Надсилати одразу».") : "";
  /** The administrator has hidden "Біндер": its new parts wait together with it. */
  const shutBinder = () => !user?.admin && (user?.closed ?? ["binder"]).includes("binder");

  /** This person's binds and profile. */
  function mine() {
    if (!user) throw new Error("not signed in");
    return store.data.people[user.id] ??= { profile: { name: "", badge: "" }, binds: STARTER.map((b) => ({ enter: true, ...b, id: randomUUID() })), ownFolders: true, newsRead: "" };
  }

  // ---- What the tablet shows
  function snapshot() {
    const base = { version: app.getVersion(), user, signing: Boolean(signing), settings };
    if (!user) return base;
    const me = mine();
    return {
      ...base, timers: me.timers ?? [], timersOn: timers.shown(), notes: me.notes ?? [], stars: me.stars ?? [], cloud: me.cloud ? { on: me.cloud.on, at: me.cloud.at, newer: me.cloud.newer, problem: me.cloud.problem } : null, cloudOffer: Boolean(user.copy && !me.cloud && !me.cloudAsked), view: me.view, binds: me.binds, profile: me.profile, running: sender.running(), shown: picture?.id ?? null, asking, scheduled: schedule.list(), wheel: wheel && { n: wheel.n, pick: wheel.pick, items: wheel.items.map(({ title, image }) => ({ title, image })) }, failedKeys,
      game: { active: inGame, found: keyboard.found(), needsAdmin: keyboard.needsAdmin() },
      told: user.notice && user.notice.id === me.noticeRead ? user.notice : null, notice: user.notice && user.notice.id !== me.noticeRead ? user.notice : null, news: visibleNews(user.hidden), newsFresh: hasFresh(visibleNews(user.hidden), me.newsRead), update: updates.state,
      ...Object.fromEntries(Object.entries(books).map(([name, { state, library }]) => [name, { ...state, checkedAt: library.data.checkedAt, list: Laws.list(library.data) }])),
    };
  }
  let pushing;
  function push() { clearTimeout(pushing); pushing = setTimeout(() => { const now = snapshot(); for (const w of windows()) w.webContents.send("state", now); }, 15); }
  const windows = () => [win, lawsWin, askWin, wheelWin, timersWin].filter((w) => w && !w.isDestroyed());
  function note(text, kind = "info", go) { win?.webContents.send("note", { text, kind, go }); }

  // ---- The window
  /** The place where a window stood, if a screen is still there. */
  function placeOf(key) {
    const place = store.data[key];
    const seen = place && screen.getAllDisplays().some(({ workArea: a }) => place.x > a.x - 400 && place.x < a.x + a.width - 200 && place.y >= a.y - 20 && place.y < a.y + a.height - 100);
    return seen ? place : {};
  }
  const sizes = new WeakMap();
  function makeWindow(size, key, title, hash) {
    const w = new BrowserWindow({
      ...scaled(size), ...(key ? placeOf(key) : {}), title, frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false, show: false, hasShadow: false,
      icon: join(ROOT, "build/icon.png"), webPreferences: { preload: join(ROOT, "src/preload.cjs"), contextIsolation: true, sandbox: true, autoplayPolicy: "no-user-gesture-required" },
    });
    sizes.set(w, size); w.setOpacity(settings.opacity);
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (event) => event.preventDefault());
    w.webContents.on("did-finish-load", () => { w.webContents.setZoomFactor(settings.size); push(); });
    w.webContents.on("render-process-gone", (_, d) => sys("window", `${title}: ${d.reason}`));
    w.webContents.on("console-message", (e) => { if (e.level === "error") sys("error", `${title}: ${e.message}`); });
    if (key) w.on("moved", () => { const [x, y] = w.getPosition(); store.data[key] = { x, y }; store.save(); });
    w.on("focus", () => { lastUse = Date.now(); hotkeys(); });
    w.on("blur", () => { lastUse = Date.now(); hotkeys(); });
    w.loadFile(join(ROOT, "ui/index.html"), { hash });
    return w;
  }
  function createWindow(hidden) {
    win = makeWindow(SIZE, "place", "Dodatok", "");
    // Above a game in a borderless window, not only above ordinary windows.
    stayOnTop();
    win.on("close", (event) => { if (!quitting) { event.preventDefault(); hide(); } });
    if (!hidden) win.once("ready-to-show", show);
  }
  const scaled = (size) => ({ width: Math.round(size.width * settings.size), height: Math.round(size.height * settings.size) });
  function resize() {
    for (const w of windows()) { w.setResizable(true); w.setSize(...Object.values(scaled(sizes.get(w)))); w.setResizable(false); w.webContents.setZoomFactor(settings.size); }
    placeTimers();
  }
  const fade = () => { for (const w of windows()) w.setOpacity(settings.opacity); };

  // ---- The laws alone, in a window above the game
  function openLaws() {
    const appear = () => { lawsWin.show(); lawsWin.setAlwaysOnTop(true, "screen-saver"); lawsWin.moveTop(); lawsWin.focus(); act("lawsOpen"); };
    if (lawsWin && !lawsWin.isDestroyed()) return appear();
    lawsWin = makeWindow(LAWS_SIZE, "lawsPlace", T("Законодавча база"), "laws");
    lawsWin.once("ready-to-show", appear);
    lawsWin.on("close", (event) => { if (!quitting && user) { event.preventDefault(); hideLaws(); } });
  }
  function hideLaws() { if (!lawsWin || lawsWin.isDestroyed()) return; const back = lawsWin.isFocused(); lawsWin.hide(); act("lawsClose"); if (back) keyboard.focusGame(); }
  const toggleLaws = () => lawsWin && !lawsWin.isDestroyed() && lawsWin.isVisible() ? hideLaws() : openLaws();

  // ---- A bind with "{?A|B}" asks first, in a small window above the game
  let askings = 0;
  function askFor(bind) {
    asking = { n: ++askings, id: bind.id, title: bind.title, text: bind.text }; push();
    const appear = () => { if (!asking) return; askWin.show(); askWin.setAlwaysOnTop(true, "screen-saver"); askWin.moveTop(); askWin.focus(); };
    if (askWin && !askWin.isDestroyed()) return appear();
    askWin = makeWindow(ASK_SIZE, "askPlace", T("Оберіть варіант"), "ask");
    askWin.once("ready-to-show", appear);
    askWin.on("close", (event) => { if (!quitting && user) { event.preventDefault(); closed.askClose(); } });
  }

  // ---- Timers, and the small list of them above the game
  const timers = createTimers({
    list: () => user ? mine().timers ?? [] : [], onChange() { store.save(); showTimers(); push(); },
    onEnd(t, late) {
      const text = late > 60_000 ? T`Таймер «${t.title}» закінчився, поки Dodatok був закритий.` : T`Час вийшов: ${t.title}`;
      note(text); if (settings.timerSound) win.webContents.send("note", { sound: true });
      if (inGame || win.isVisible() || !Notification.isSupported()) return;
      const n = new Notification({ title: "Dodatok", body: text, icon: join(ROOT, "build/icon.png"), silent: settings.timerSound }); n.on("click", show); n.show();
    },
  });
  function placeTimers() {
    if (!timersWin || timersWin.isDestroyed()) return;
    const { bounds: s } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), { width, height } = scaled(TIMERS_SIZE), [line, side = ""] = settings.timerPlace.split("-");
    timersWin.setBounds({ x: Math.round(side === "left" ? s.x + 16 : side === "right" ? s.x + s.width - width - 16 : s.x + (s.width - width) / 2), y: Math.round(line === "top" ? s.y + 16 : s.y + s.height - height - 16), width, height });
  }
  function showTimers() {
    if (!user || !inGame || !timers.shown().length) { if (timersWin && !timersWin.isDestroyed()) timersWin.hide(); return; }
    const appear = () => { if (!inGame || !timers.shown().length) return; placeTimers(); timersWin.showInactive(); timersWin.setAlwaysOnTop(true, "screen-saver"); timersWin.moveTop(); };
    if (timersWin && !timersWin.isDestroyed()) return timersWin.isVisible() ? undefined : appear();
    timersWin = makeWindow(TIMERS_SIZE, "", T("Таймери"), "timers");
    timersWin.setFocusable(false); timersWin.setIgnoreMouseEvents(true); timersWin.setSkipTaskbar(true);
    timersWin.once("ready-to-show", appear);
  }

  // ---- The copy in the cloud, for whoever turns it on. Nobody else's program can ask for it.
  let copying = false, copyFailed = 0;
  async function saveCopy() {
    const who = user?.id, me = user && mine(), { cloud } = me ?? {};
    if (!cloud?.on || cloud.newer || copying || Date.now() - copyFailed < 5 * 60_000) return;
    const data = copyOf(me, settings), print = printOf(data);
    if (print === cloud.print) return;
    copying = true;
    const r = await site.api(secretNow(), "copy", "POST", { base: cloud.base, data }).finally(() => { copying = false; });
    if (user?.id !== who || me.cloud !== cloud) return;
    cloud.problem = r.error ?? ""; copyFailed = r.error ? Date.now() : 0;
    if (r.newer) cloud.newer = r.newer; else if (r.at) Object.assign(cloud, { base: r.at, at: r.at, print });
    store.save(); push();
  }

  // ---- The wheel: hold its key, point with the mouse, let go
  let wheel = null, turns = 0;
  function makeWheel() { if (!wheelWin || wheelWin.isDestroyed()) wheelWin = makeWindow(WHEEL, "wheelPlace", T("Колесо біндів"), "wheel"); return wheelWin; }
  function openWheel() {
    if (wheel || asking) return;
    const items = mine().binds.filter((b) => b.flags?.includes("showInWheel")).slice(0, WHEEL_MOST);
    if (!items.length) return note(T("У колесі ще немає біндів. Відкрийте бінд і позначте «Показувати в колесі»."), "error", "binder");
    const w = makeWheel(), { width, height } = scaled(WHEEL), at = screen.getCursorScreenPoint(), { bounds: s } = screen.getDisplayNearestPoint(at);
    const x = Math.round(Math.min(s.x + s.width - width, Math.max(s.x, at.x - width / 2))), y = Math.round(Math.min(s.y + s.height - height, Math.max(s.y, at.y - height / 2)));
    w.setBounds({ x, y, width, height });
    wheel = { n: ++turns, items, pick: -1, keys: partsOf(settings.wheelKey), middle: { x: x + width / 2, y: y + height / 2 } }; push();
    // The game lets the mouse go only when it is not in front.
    w.show(); w.setAlwaysOnTop(true, "screen-saver"); w.moveTop(); w.focus();
    wheel.timer = setInterval(turnWheel, 15);
  }
  function turnWheel() {
    const down = keyboard.down(), at = screen.getCursorScreenPoint(), { middle, items, keys } = wheel;
    if (down.has("Escape")) return closeWheel(false);
    const pick = spokeOf((at.x - middle.x) / settings.size, (at.y - middle.y) / settings.size, items.length);
    if (pick !== wheel.pick) { wheel.pick = pick; push(); }
    if (!keys.every((k) => down.has(k))) closeWheel(true);
  }
  async function closeWheel(take) {
    const { timer, items, pick } = wheel; clearInterval(timer);
    wheel = null; wheelWin.hide(); push();
    const there = await keyboard.focusGame();
    if (take && there && items[pick]) await fire(items[pick].id);
  }

  // ---- A picture above the game. The mouse and the keys go through it.
  let picture = null;
  function hidePicture(id) {
    if (!picture || (id && picture.id !== id)) return;
    clearTimeout(picture.timer); const w = picture.win; picture = null;
    if (!w.isDestroyed()) w.destroy();
    push();
  }
  /** `glance` is for a look without the game: there is no key to close it then, so it goes by itself. */
  function showPicture(bind, glance) {
    hidePicture();
    if (!pictures.has(bind.image)) return note(T`Файл зображення «${bind.title}» зник. Оберіть його ще раз.`, "error");
    const w = new BrowserWindow({
      ...spot(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds, bind.place, bind.scale), title: "Dodatok", frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, show: false, hasShadow: false,
      webPreferences: { sandbox: true, contextIsolation: true, javascript: false },
    });
    const mine = picture = { id: bind.id, win: w, glance };
    w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, "screen-saver");
    w.once("ready-to-show", () => { if (picture === mine) { w.showInactive(); w.moveTop(); } });
    w.loadURL(`picture://show/${bind.image}?place=${bind.place}&opacity=${bind.opacity ?? 1}`).catch((e) => { if (picture === mine) console.error("picture:", e.message); });
    if (glance) mine.timer = setTimeout(() => hidePicture(bind.id), GLANCE);
    act("picture", `«${bind.title}»`); push();
  }

  function show() { if (!win.isVisible()) act("show"); win.show(); stayOnTop(); win.moveTop(); win.focus(); }
  function stayOnTop() { win.setAlwaysOnTop(settings.onTop, settings.onTop ? "screen-saver" : "normal"); }
  function pin() { settings.onTop = !settings.onTop; stayOnTop(); store.save(); trayMenu(); push(); act("pin", settings.onTop ? "поверх вікон" : "як звичайне вікно"); }
  function hide() { const back = win.isFocused(); win.hide(); act("hide"); if (back) keyboard.focusGame(); }
  /** When other windows may cover the tablet, the key first brings it to the front. */
  const toggle = () => win.isVisible() && (settings.onTop || win.isFocused()) ? hide() : show();
  function power(on = !settings.on) { settings.on = on; if (!on) { sender.stop(); schedule.stop(); hidePicture(); } store.save(); hotkeys(); trayMenu(); push(); act("power", on ? "увімкнув" : "вимкнув"); }

  function trayMenu() {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: T("Показати або приховати планшет"), accelerator: settings.showKey, click: toggle },
      { label: T("Біндер увімкнено"), type: "checkbox", checked: settings.on, click: () => power() },
      { label: T("Поверх інших вікон"), type: "checkbox", checked: settings.onTop, click: pin },
      { type: "separator" }, { label: T("Вийти з програми"), click: () => app.quit() },
    ]));
  }

  // ---- Hotkeys. Those of the binds belong to the program only while the game is in front.
  function hotkeys(again = false) {
    const wanted = {};
    if (settings.showKey) wanted[settings.showKey] = toggle;
    if (user && settings.lawsKey && (inGame || windows().some((w) => w.isFocused()))) wanted[settings.lawsKey] = toggleLaws;
    if (user && settings.powerKey && (inGame || win?.isFocused())) wanted[settings.powerKey] = () => power();
    if (user && settings.on && settings.wheelKey && inGame && !shutBinder()) { wanted[settings.wheelKey] = openWheel; makeWheel(); }
    if (user && settings.on && inGame) for (const b of mine().binds) if (b.hotkey) wanted[b.hotkey] = () => fire(b.id);
    if (user && settings.on && inGame) for (const t of mine().timers ?? []) if (t.hotkey) wanted[t.hotkey] = () => timers.toggle(t.id);
    // While a new key is being chosen, the old ones must reach the form.
    if (choosing) for (const k of Object.keys(wanted)) delete wanted[k];
    actions = wanted;
    const own = Object.keys(wanted).filter(isGlobal), now = Object.keys(wanted).join("|");
    if (now === registered && !again) return;
    registered = now;
    globalShortcut.unregisterAll();
    const failed = own.filter((k) => { try { return !globalShortcut.register(k, wanted[k]); } catch { return true; } });
    // Keys Windows does not hold for the program are watched for while the game is in front, and the game sees them too.
    watched = new Set(Object.keys(wanted).filter((k) => !isGlobal(k) || (inGame && failed.includes(k))));
    // Outside the game only two keys are tried, so what failed in the game stays known.
    if (inGame || failed.length) {
      const now = failed.filter((k) => !watched.has(k));
      if (now.length && now.join() !== failedKeys.join()) sys("keys", now.join(", "));
      failedKeys = now;
    }
  }
  let choosing = false;
  function watchKeys() {
    if (!inGame || (!watched.size && !schedule.size)) return;
    const hotkey = watcher.step(keyboard.down(), Object.keys(actions), { chatKey: settings.chatKey, sending: Boolean(sender.running()), now: Date.now() });
    if (watched.has(hotkey)) actions[hotkey]?.();
  }
  function takenKeys(except) {
    const taken = { [settings.showKey]: T("показати або приховати планшет"), [settings.powerKey]: T("увімкнути або вимкнути біндер"), [settings.lawsKey]: T("відкрити закони в грі"), [settings.wheelKey]: T("відкрити колесо біндів") };
    for (const b of mine().binds) if (b.hotkey && b.id !== except) taken[b.hotkey] = `«${b.title}»`;
    for (const t of mine().timers ?? []) if (t.hotkey && t.id !== except) taken[t.hotkey] = T`таймер «${t.title}»`;
    delete taken[""]; delete taken[except];
    return taken;
  }
  function watchGame() {
    const now = keyboard.inGame();
    if (now) lastUse = Date.now();
    if (now === inGame) return;
    if (picture && !picture.glance) now ? picture.win.showInactive() : picture.win.hide();
    inGame = now; watcher.reset(); hotkeys(); showTimers(); push();
  }

  let gameWas = false, rightsWas = false;
  function noteGame() {
    const now = keyboard.found(), rights = keyboard.needsAdmin();
    if (now !== gameWas) sys(now ? "gameOn" : "gameOff");
    if (rights && !rightsWas) sys("rights");
    gameWas = now; rightsWas = rights;
  }

  async function fire(id) {
    const bind = user && settings.on && mine().binds.find((b) => b.id === id);
    if (!bind) return;
    if (bind.image) return picture?.id === id ? hidePicture() : showPicture(bind);
    const empty = missing(bind.text, mine().profile);
    if (empty.length) sys("bind", `«${bind.title}»: порожній профіль`);
    if (empty.length) return note(T`Заповніть у профілі: ${empty.map((name) => T(name)).join(", ")}.`, "error", "profile");
    if (keyboard.needsAdmin()) return note(T("Гру запущено від імені адміністратора, тому Windows не пропускає текст. Перезапустіть біндер так само."), "error", "settings");
    if (sender.running() !== id && choicesOf(bind.text).length) return askFor(bind);
    await sendNow(bind);
  }
  async function sendNow(bind) {
    const { id } = bind;
    act(sender.running() === id ? "stop" : "fire", `«${bind.title}»${bind.hotkey ? `, клавіша ${bind.hotkey}` : ""}`);
    await sender.send(bind, mine().profile, settings);
  }

  // ---- Laws and rules
  let reading = Promise.resolve();
  /** The administrator asked everybody to read this book, and this computer has not done it yet. */
  const asked = (name) => { const at = user?.refresh?.[name]; return at && at !== books[name].library.data.asked ? at : 0; };
  /** The laws once a day, the rules once a week; when the forum did not open, again in half an hour. */
  const booksOnTime = () => { for (const [name, b] of Object.entries(books)) {
    const at = asked(name), due = (name === "rules" ? Laws.isWeekDue : Laws.isDue)(b.library.data.checkedAt);
    if ((at && at !== b.tried) || ((at || due) && Date.now() - b.lastTry > BOOK_AGAIN)) checkBook(name);
  } };
  /** The books are read one after another, so the forum gets one page at a time. */
  function checkBook(name, withPerson = false) {
    const book = Object.hasOwn(books, name) && books[name];
    if (!book || book.state.busy || !user) return;
    book.lastTry = Date.now(); book.tried = user.refresh?.[name];
    Object.assign(book.state, { busy: true, problem: "", done: 0, total: 0 }); push();
    reading = reading.then(() => readBook(name, book, withPerson)).catch((e) => console.error("book:", e));
  }
  async function readBook(name, { library, forum, state }, withPerson) {
    const news = [], called = name === "rules" ? "Правила сервера" : "Законодавча база";
    let ids = [], missed = 0;
    const answers = user?.refresh?.[name];
    try {
      for await (const step of forum.read({ withPerson })) {
        if (step.list) { ids = step.list; state.total = ids.length; push(); continue; }
        state.done++;
        try { const what = Laws.put(library.data, step.topic); if (what) news.push([what, step.topic]); }
        catch (e) { missed++; console.error("law:", step.topic.title, e.message); }
        push();
      }
      for (const title of Laws.finish(library.data, ids)) news.push(["gone", { title }]);
      if (missed) state.problem = "part";
      library.data.asked = answers;
      sys("forum", `${called}: тем ${ids.length}, змін ${news.length}${missed ? `, не прочитано ${missed}` : ""}`);
    } catch (e) { console.error(`${name}:`, e.message); state.problem = e instanceof NeedsPerson ? "person" : "offline"; sys("forumFailed", `${called}: ${state.problem === "person" ? "форум просить підтвердити, що це людина" : e.message}`); }
    library.save(); state.busy = false; push();
    if (news.length) announce(name, news);
  }
  function announce(name, news) {
    const one = name === "rules" ? { new: T("Нові правила"), changed: T("Змінилися правила"), gone: T("Правила прибрали з форуму") } : { new: T("Новий закон"), changed: T("Змінився закон"), gone: T("Закон прибрали з форуму") };
    const title = news.length === 1 ? one[news[0][0]] : name === "rules" ? T`Зміни в правилах сервера: ${news.length}` : T`Змінилися закони: ${news.length}`;
    const text = news.slice(0, 3).map(([, t]) => t.title).join(", ") + (news.length > 3 ? T(" та інші") : "");
    const go = news.length === 1 && news[0][1].id ? `${name}:${news[0][1].id}` : name;
    note(`${title}. ${text}`, "law", go);
    if (!settings.notifyLaws || !Notification.isSupported()) return;
    const n = new Notification({ title, body: text, icon: join(ROOT, "build/icon.png") });
    n.on("click", () => { show(); win.webContents.send("note", { go, open: true }); });
    n.show();
  }

  // ---- The site
  const seal = (secret) => safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(secret).toString("base64") : "";
  /** The key opens only for the Windows account that locked it, so a copied file connects nobody. */
  function secretNow() { try { return safeStorage.decryptString(Buffer.from(store.data.session.secret, "base64")); } catch { return ""; } }
  function leave() { sender.stop(); schedule.stop(); hidePicture(); if (wheel) { clearInterval(wheel.timer); wheel = null; } wheelWin?.destroy(); wheelWin = null; timersWin?.destroy(); timersWin = null; timers.forget(); user = null; lawsWin?.destroy(); lawsWin = null; askWin?.destroy(); askWin = asking = null; store.data.session = null; offered = looked = null; store.save(); hotkeys(); push(); }
  /** An announcement of the administrator: it stands on the tablet until it is read, and Windows shows it once when the tablet is hidden. */
  function tell(before) {
    const { notice } = user;
    if (!notice || notice.id === before.notice?.id || notice.id === mine().noticeRead || win.isVisible() || !Notification.isSupported()) return;
    const n = new Notification({ title: T("Оголошення Dodatok"), body: notice.text, icon: join(ROOT, "build/icon.png") });
    n.on("click", show); n.show();
  }
  function shut(reason) { leave(); note(T`Адміністратор закрив вам доступ до Dodatok.${reason ? T` Причина: ${reason}` : ""}`, "error"); }
  async function confirmSession() {
    if (!user) return;
    const secret = secretNow();
    if (!secret) return leave();
    try {
      const now = await site.who(secret);
      if (!user) return;
      if (now?.blocked !== undefined) return shut(now.blocked);
      if (!now) { leave(); return note(T("Сайт більше не знає цього планшета. Увійдіть на сайті ще раз."), "error"); }
      if (JSON.stringify(now) !== JSON.stringify(user)) { const before = user; user = store.data.session.user = now; store.save(); push(); booksOnTime(); tell(before); }
    } catch (e) { console.error("site:", e.message); /* Without the internet the person stays in. */ }
  }

  // ---- What the tablet may ask for. Without a signed-in person only these work.
  const open = {
    state: () => snapshot(),
    hide, pin, hideLaws,
    quit: () => app.quit(),
    language(to) {
      if (!Object.hasOwn(LANGS, to) || to === settings.lang) return;
      settings.lang = to; setLang(to); store.save(); trayMenu();
      for (const w of windows()) w.webContents.reload();
    },
    async signIn() {
      signing?.abort();
      const secret = newSecret(), mineNow = signing = new AbortController();
      let door; push();
      try {
        door = await openDoor((ticket) => site.claim(secret, ticket));
        if (mineNow.signal.aborted) return;
        await shell.openExternal(site.page(secret, door.port));
        const who = await site.wait(secret, { signal: mineNow.signal });
        if (!who) return;
        if (who.blocked !== undefined) return shut(who.blocked);
        user = who; store.data.session = { user, secret: seal(secret) }; mine(); store.save(); hotkeys(); act("signIn"); show(); booksOnTime();
      } catch (e) { return { error: e.message }; }
      finally { door?.close(); if (signing === mineNow) signing = null; push(); }
    },
    cancelSignIn() { signing?.abort(); },
  };
  const closed = {
    async signOut() { const secret = secretNow(); act("signOut"); await Promise.race([journal.flush(), sleep(3000)]); leave(); if (secret) site.forget(secret); },
    power: () => power(),
    async fire(id) {
      if (sender.running() === id) return sender.stop();
      if (!settings.on) return { error: T("Біндер вимкнено. Увімкніть його кнопкою вгорі.") };
      const bind = mine().binds.find((b) => b.id === id);
      if (bind?.image) return picture?.id === id ? hidePicture() : showPicture(bind, !await keyboard.focusGame());
      if (!await keyboard.focusGame()) return { error: T("Гру не знайдено. Відкрийте Quant RP, а потім поверніться до планшета.") };
      await fire(id);
    },
    stop: () => sender.stop(),
    askClose() { if (!asking) return; asking = null; askWin?.hide(); push(); keyboard.focusGame(); },
    async askDone(picks) {
      const bind = asking && mine().binds.find((b) => b.id === asking.id);
      asking = null; askWin?.hide(); push();
      if (!bind || !Array.isArray(picks)) return;
      if (!await keyboard.focusGame()) return note(T("Гру не знайдено. Відкрийте Quant RP, а потім поверніться до планшета."), "error");
      await sendNow({ ...bind, text: choose(bind.text, picks.map(Number)) });
    },
    saveBind(input) {
      const me = mine(), { bind, error } = cleanBind(input, takenKeys(input.id), settings.chatKey);
      if (error) return { error };
      if (bind.image && !pictures.has(bind.image)) return { error: T("Оберіть зображення.") };
      const flags = (on, name) => on ? [name] : [], marks = [...flags(input.wheel, "showInWheel"), ...flags(input.scheduled && !bind.image, "schedulable")];
      if (input.wheel && me.binds.filter((b) => b.id !== bind.id && b.flags?.includes("showInWheel")).length >= WHEEL_MOST) return { error: T`У колесі вже ${WHEEL_MOST} біндів. Приберіть звідти зайвий.` };
      if (marks.includes("schedulable") && unfit(bind)) return { error: unfit(bind) };
      if (marks.includes("schedulable")) bind.every = minutes(input.every);
      schedule.stop(bind.id); hidePicture(bind.id);
      const at = me.binds.findIndex((b) => b.id === bind.id);
      if (at < 0) me.binds.push({ ...bind, id: randomUUID(), ...marks.length && { flags: marks } }); else {
        if (me.binds[at].folder !== bind.folder) delete bind.group;
        const { from, flags: old = [], link, image } = me.binds[at], flags = [...old.filter((f) => !["showInWheel", "schedulable"].includes(f)), ...marks];
        me.binds[at] = { ...bind, from, ...flags.length && { flags }, ...image === bind.image && { link } };
      }
      store.save(); hotkeys(true); push();
    },
    /** Takes a picture of any format: as it is, or as Windows draws it. */
    async pictureKeep(bytes, name) {
      if (!(bytes instanceof Uint8Array)) return;
      if (bytes.byteLength > PICTURE_LIMIT) return { error: T("Зображення завелике. Оберіть файл до 25 МБ.") };
      try {
        const png = kindOf(bytes) ? null : await toPng(bytes, String(name)), id = pictures.put(png ?? bytes);
        return id ? { id } : { error: T("Не вдалося відкрити це зображення. Збережіть його як PNG або JPG і спробуйте ще раз.") };
      } catch (e) { console.error("picture:", e.message); return { error: T("Не вдалося зберегти зображення на диск.") }; }
    },
    deleteBind(id) { hidePicture(id); schedule.stop(id); if (sender.running() === id) sender.stop(); const me = mine(); me.binds = me.binds.filter((b) => b.id !== id); store.save(); hotkeys(true); push(); },
    schedule(id) {
      const bind = mine().binds.find((b) => b.id === id);
      if (!bind) return;
      if (schedule.has(id)) { schedule.stop(id); return push(); }
      if (!settings.on) return { error: T("Біндер вимкнено. Увімкніть його кнопкою вгорі.") };
      const why = unfit(bind) || (missing(bind.text, mine().profile).length ? T("Заповніть профіль.") : "");
      if (why) return { error: why };
      schedule.start(id, bind.every); push();
    },
    scheduleStop() { schedule.stop(); push(); },
    choosing(on) { choosing = Boolean(on); hotkeys(true); },
    hotkey(codes, except, everywhere) {
      const got = hotkeyFrom(codes, everywhere);
      if (opensChat(got.hotkey, settings.chatKey)) return { error: T`Клавіша ${settings.chatKey} відкриває чат гри. Оберіть іншу.` };
      const by = got.hotkey && takenKeys(except)[got.hotkey];
      return by ? { error: T`Ця клавіша вже зайнята: ${by}.` } : got;
    },
    async bindsSave(folder) {
      const text = toFile(mine().binds, folder, pictures);
      if (text.length > FILE_LIMIT) return { error: T("Зображень забагато для одного файлу. Збережіть категорії окремо.") };
      const { canceled, filePath } = await dialog.showSaveDialog(win, { title: T("Зберегти профіль біндів"), defaultPath: join(app.getPath("documents"), fileName(folder)), filters: setFiles("protocol") });
      if (canceled || !filePath) return { canceled: true };
      try { await writeFile(filePath, text); } catch (e) { console.error("bind file:", e.message); return { error: T("Не вдалося зберегти файл. Оберіть інше місце.") }; }
      return { name: basename(filePath) };
    },
    async bindsLoad() {
      const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: T("Завантажити профіль біндів"), properties: ["openFile"], filters: setFiles("protocol", "json") });
      if (canceled || !filePaths[0]) return { canceled: true };
      let text;
      try {
        if ((await stat(filePaths[0])).size > FILE_LIMIT) return { error: T("Файл завеликий для профілю біндів.") };
        text = await readFile(filePaths[0], "utf8");
      } catch (e) { console.error("bind file:", e.message); return { error: T("Не вдалося прочитати файл.") }; }
      const file = readBinds(text);
      if (file.error) return file;
      offered = { ...file, name: basename(filePaths[0]) };
      const items = preview(file.list);
      return { offer: { name: offered.name, items, far: Math.min(items.filter((b) => b.host).length, LINKS_MAX), left: file.left ?? [] } };
    },
    /** Adds the file the person has just looked through; its keys and the pictures from other sites only with their word. */
    async bindsAdd({ keys, links } = {}) {
      const file = offered;
      offered = null;
      if (!file) return { canceled: true };
      const { binds: list, bare } = vetted(file.list, keys === true), pictured = list.filter((b) => b?.link), failed = [];
      const near = pictured.filter((b) => b.link.startsWith("data:")), far = pictured.filter((b) => !b.link.startsWith("data:")), wanted = links === true ? far.slice(0, LINKS_MAX) : [];
      if (wanted.length) note(T`Завантажую зображення: ${wanted.length}`);
      await Promise.all([...near, ...wanted].map(async (b) => {
        const bytes = await download(b.link), kind = bytes && kindOf(bytes);
        if (!kind || (wanted.includes(b) && !LINK_KINDS.includes(kind))) return void failed.push(b.title);
        // As large as it was drawn, if the screen has the room: small print must stay readable.
        const image = nativeImage.createFromBuffer(bytes).getSize(), { bounds, scaleFactor } = screen.getPrimaryDisplay();
        Object.assign(b, { picture: bytes, scale: b.scale ?? (image.width ? Math.max(image.width / scaleFactor / bounds.width, image.height / scaleFactor / bounds.height) : 0.6) });
      }));
      if (!user) return { canceled: true };
      const me = mine(), { binds, ...done } = addBinds(list, me.binds, { pictures, taken: takenKeys(), chatKey: settings.chatKey });
      const spokes = binds?.filter((b) => b.flags?.includes("showInWheel")).length ?? 0, unasked = far.length - wanted.length;
      Object.assign(done, { failed, bare, unasked, left: spokes > WHEEL_MOST ? [...file.left ?? [], T`у колесі лише перші ${WHEEL_MOST} біндів з ${spokes}`] : file.left });
      if (done.error) return failed.length ? { error: T`Не вдалося завантажити зображення: ${failed.join(", ")}.` } : unasked ? { error: T("У файлі лише зображення за посиланнями. Дозвольте їх завантажити.") } : done;
      me.binds = binds; store.save(); hotkeys(true); push();
      return done;
    },
    shop: () => site.api(secretNow(), "shop"),
    async shopSet(id) { const set = await site.api(secretNow(), `shop/${Number(id)}`); looked = set.error ? null : { ...set, id: Number(id) }; return set; },
    /** Installs exactly what the person looked through, even if its author has changed it since. */
    async shopInstall(id, keys) {
      if (looked?.id !== Number(id)) return { error: T("Відкрийте профіль ще раз.") };
      const secret = secretNow(), { binds: list, bare } = vetted(looked.binds, keys === true);
      const me = mine(), { binds, ...done } = install(me.binds, { ...looked, binds: list }, { taken: takenKeys(), chatKey: settings.chatKey });
      me.binds = binds; store.save(); hotkeys(true); push();
      site.api(secret, `shop/${Number(id)}/take`, "POST");
      return { ...done, bare };
    },
    shopUninstall(id) { const me = mine(); me.binds = me.binds.filter((b) => b.from !== id); store.save(); hotkeys(true); push(); },
    shopShare: ({ id, faction, title, about, folders }) => site.api(secretNow(), "shop", "POST", { id: id || undefined, faction, title, about, binds: packed(mine().binds, folders) }),
    shopDelete: (id) => site.api(secretNow(), `shop/${Number(id)}`, "DELETE"),
    idea: (text) => site.api(secretNow(), "idea", "POST", { text: String(text) }),
    // The site itself checks that only the administrator gets these.
    async desk() {
      const got = await site.api(secretNow(), "admin");
      if (user?.admin && Number.isInteger(got.waiting) && got.waiting !== user.ideas) { user = store.data.session.user = { ...user, ideas: got.waiting }; store.save(); push(); }
      return got;
    },
    block: (who, reason) => site.api(secretNow(), "admin/block", "POST", { who: String(who), reason: String(reason) }),
    async hideNews(version) {
      const r = await site.api(secretNow(), `admin/news/${encodeURIComponent(version)}`, "DELETE");
      if (r.error || !user) return r;
      user = store.data.session.user = { ...user, hidden: [...new Set([...(user.hidden ?? []), String(version)])] }; store.save(); push();
      return r;
    },
    async refreshAll(name) {
      const r = await site.api(secretNow(), `admin/refresh/${encodeURIComponent(name)}`, "POST", {});
      if (!r.error) { await confirmSession(); booksOnTime(); }
      return r;
    },
    /** The administrator's rights open on this computer after the code. It goes only to the site and is kept nowhere. */
    async adminCode(code) { const r = await site.api(secretNow(), "code", "POST", { code: String(code) }); if (!r.error) await confirmSession(); return r; },
    adminSite: () => shell.openExternal(site.home),
    readNotice(id) { mine().noticeRead = Number(id); store.save(); push(); },
    async closeSection(id, closed) {
      const r = await site.api(secretNow(), `admin/section/${encodeURIComponent(id)}`, "POST", { closed: closed === true });
      if (!r.error) await confirmSession();
      return r;
    },
    async noticeSend(text) { const r = await site.api(secretNow(), "admin/notice", "POST", { text: String(text) }); if (!r.error) await confirmSession(); return r; },
    async noticeDrop(id) { const r = await site.api(secretNow(), `admin/notice/${Number(id)}`, "DELETE"); if (!r.error) await confirmSession(); return r; },
    kick: (id) => site.api(secretNow(), `admin/kick/${encodeURIComponent(id)}`, "POST", {}),
    /** Opens the person in Discord: the program if there is one, or the browser. */
    async discord(id) {
      if (!/^\d{17,20}$/.test(id)) return;
      try { await shell.openExternal(`discord://-/users/${id}`); } catch { await shell.openExternal(`https://discord.com/users/${id}`); }
    },
    unblock: (id) => site.api(secretNow(), `admin/block/${encodeURIComponent(id)}`, "DELETE"),
    ideaDone: (id, done) => site.api(secretNow(), `admin/idea/${Number(id)}`, "POST", { done: done === true }),
    ideaDrop: (id) => site.api(secretNow(), `admin/idea/${Number(id)}`, "DELETE"),
    saveProfile(p) {
      mine().profile = Object.fromEntries(["name", "badge"].map((k) => [k, String(p[k] ?? "").trim().slice(0, 60)]));
      store.save(); push();
    },
    set(key, value) {
      if (key in LIMITS) { const [min, max] = LIMITS[key]; if (!Number.isFinite(value)) return; settings[key] = Math.min(max, Math.max(min, value)); }
      else if (key === "mode") settings.mode = value === "paste" ? "paste" : "type";
      else if (key === "look" || key in PLAIN) {
        const kept = interfaceValue(key, value);
        if (kept === undefined) return;
        if (key === "look") wear(settings, kept); else settings[key] = kept;
      }
      else if (key === "order") { if (!Array.isArray(value) || value.length > 20 || !value.every((v) => typeof v === "string" && /^[a-z]{1,20}$/.test(v))) return; settings.order = value; }
      else if (key === "notifyLaws" || key === "timerSound") settings[key] = Boolean(value);
      else if (key === "timerPlace") { if (!TIMER_PLACES.includes(value)) return; settings.timerPlace = value; placeTimers(); }
      else if (key === "chatKey") { if (!/^[A-Z]$/.test(value)) return { error: T("Оберіть одну літеру.") }; const b = mine().binds.find((x) => opensChat(x.hotkey, value)); if (b) return { error: T`Цю клавішу вже має бінд «${b.title}».` }; settings.chatKey = value; }
      else if (["showKey", "powerKey", "lawsKey", "wheelKey"].includes(key)) {
        if (!value && key === "showKey") return;
        const by = value && takenKeys(settings[key])[value];
        if (by) return { error: T`Ця клавіша вже зайнята: ${by}.` };
        settings[key] = String(value);
      } else return;
      store.save(); hotkeys(true); trayMenu();
      if (key === "size") resize();
      if (key === "opacity") fade();
      push();
    },
    keepInterface(name) {
      const kept = keepInterface(settings, name);
      if (!kept) return { error: T("Збережено вже 12 інтерфейсів. Видаліть зайвий.") };
      store.save(); push();
      return { name: kept };
    },
    useInterface(name) { if (useInterface(settings, name)) { store.save(); resize(); fade(); push(); } },
    dropInterface(name) { settings.saved = (settings.saved ?? []).filter((s) => s.name !== name); store.save(); push(); },
    plainInterface() {
      const { size, opacity, text, icons } = DEFAULTS;
      Object.assign(settings, PLAIN, { size, opacity, text, icons });
      store.save(); resize(); fade(); push();
    },
    /** Remembers whichever program the person switches to in the next seconds. */
    async addGame() {
      const own = keyboard.frontName();
      for (let i = 0; i < 40; i++) {
        await sleep(250);
        const name = keyboard.frontName();
        if (!name || name === own || /^(explorer|searchhost|shellexperiencehost)\.exe$/i.test(name)) continue;
        if (!settings.games.some((g) => g.toLowerCase() === name.toLowerCase())) settings.games.push(name);
        store.save(); push();
        return { name };
      }
      return { error: T("Нічого не вибрано. Натисніть ще раз і за 10 секунд перейдіть у вікно гри.") };
    },
    removeGame(name) { settings.games = settings.games.filter((g) => g !== name); store.save(); push(); },
    asAdmin() {
      app.releaseSingleInstanceLock();
      execFile("powershell.exe", ["-NoProfile", "-Command", "Start-Process -FilePath $env:BINDER_EXE -Verb RunAs"], { env: { ...process.env, BINDER_EXE: process.execPath }, windowsHide: true }, (e) => {
        if (!e) return app.quit();
        app.requestSingleInstanceLock(); note(T("Windows не дала дозволу. Біндер працює, як і раніше."), "error");
      });
    },
    timerSave(input) {
      const me = mine(), all = me.timers ??= [], old = all.find((t) => t.id === input?.id), { timer, error } = cleanTimer(input, takenKeys(old?.id));
      if (error) return { error };
      if (opensChat(timer.hotkey, settings.chatKey)) return { error: T`Клавіша ${settings.chatKey} відкриває чат гри. Оберіть іншу.` };
      if (!old && all.length >= TIMERS_MAX) return { error: T`Таймерів уже ${TIMERS_MAX}. Видаліть зайвий.` };
      if (old) Object.assign(old, timer); else all.push({ ...timer, id: randomUUID() });
      store.save(); hotkeys(true); push();
    },
    timerDrop(id) { const me = mine(); me.timers = (me.timers ?? []).filter((t) => t.id !== id); store.save(); hotkeys(true); showTimers(); push(); },
    timer: (id) => timers.toggle(id),
    /** Saved as it is written. Returns the id: a new note gets one with its first letter. */
    noteSave(id, text) {
      const me = mine(), all = me.notes ??= [], old = all.find((n) => n.id === id), now = { text: String(text ?? "").slice(0, NOTE_MAX), at: Date.now() };
      if (!old && all.length >= NOTES_MAX) return { error: T`Нотаток уже ${NOTES_MAX}. Видаліть зайві.` };
      const n = old ?? { id: randomUUID() }; Object.assign(n, now); if (!old) all.push(n);
      store.save(); push(); return { id: n.id };
    },
    noteDrop(id) { const me = mine(); me.notes = (me.notes ?? []).filter((n) => n.id !== id); store.save(); push(); },
    star(book, id, text) {
      if (!Object.hasOwn(books, book)) return;
      const me = mine(), all = me.stars ??= [], one = { book, id: String(id), text: String(text).slice(0, STAR_MAX) }, at = all.findIndex((s) => s.book === one.book && s.id === one.id && s.text === one.text);
      if (at < 0 && all.length >= STARS_MAX) return { error: T`В обраному вже ${STARS_MAX} пунктів. Приберіть зайві.` };
      if (at < 0) all.push(one); else all.splice(at, 1);
      store.save(); push(); return { stars: all };
    },
    async lawSend(_book, _id, text) {
      const say = messagesOf(text), id = `law:${say?.[0] ?? ""}`;
      if (sender.running() === id) return sender.stop();
      if (!say) return { error: T`Пункт задовгий для чату: понад ${PIECES_MAX} повідомлень. Скопіюйте потрібну частину.` };
      if (!say.length) return;
      if (!settings.on) return { error: T("Біндер вимкнено. Увімкніть його кнопкою вгорі.") };
      if (!await keyboard.focusGame()) return { error: T("Гру не знайдено. Відкрийте Quant RP, а потім поверніться до планшета.") };
      if (keyboard.needsAdmin()) return { error: T("Гру запущено від імені адміністратора, тому Windows не пропускає текст. Перезапустіть біндер так само.") };
      await sender.send({ id, title: "", text: say.join("\n"), hotkey: "", enter: true }, {}, settings);
    },
    async cloudOn() { mine().cloud = { on: true, ...user.copy && { newer: user.copy } }; mine().cloudAsked = true; store.save(); push(); await saveCopy(); },
    async cloudTake() {
      const who = user.id, r = await site.api(secretNow(), "copy");
      if (r.error || user?.id !== who) return r;
      const me = mine();
      if (!r.at) { me.cloud = { on: true }; store.save(); push(); return { error: T("Копії в хмарі вже немає.") }; }
      sender.stop(); schedule.stop(); hidePicture();
      if (!takeCopy(me, settings, r.data)) return { error: T("Копію не вдалося прочитати. Ваші дані лишилися, як були.") };
      me.cloudAsked = true; me.cloud = { on: true, base: r.at, at: r.at, print: printOf(copyOf(me, settings)) };
      store.save(); resize(); fade(); trayMenu(); hotkeys(true); showTimers(); push();
    },
    async cloudMine() { const { cloud } = mine(); if (!cloud?.newer) return; cloud.base = cloud.newer; delete cloud.newer; store.save(); push(); await saveCopy(); },
    async cloudOff() { const who = user.id, r = await site.api(secretNow(), "copy", "DELETE"); if (r.error) return r; if (user?.id === who) { mine().cloud = null; delete user.copy; store.save(); push(); } },
    cloudLater() { mine().cloudAsked = true; store.save(); push(); },
    readNews() { mine().newsRead = NEWS[0].version; store.save(); push(); },
    checkBook: (name, withPerson) => checkBook(name, withPerson === true),
    law: (name, id) => Laws.read(books[name].library.data, id),
    searchLaws: (name, q) => Laws.search(books[name].library.data, String(q).slice(0, 200)),
    acknowledge(name, id) { const { library } = books[name]; Laws.acknowledge(library.data, id); library.save(); push(); },
    openLaw(name, id) { const url = books[name].library.data.topics[id]?.url; if (url?.startsWith(`${new URL(LAWS_URL).origin}/`)) shell.openExternal(url); },
    update: () => updates.install(),
    checkUpdate: () => updates.check(),
    /** Where the person is: the section, the category, the open law, a half-written bind. The next start begins there. */
    view(which, what) { if (!["main", "laws"].includes(which) || JSON.stringify(what ?? null).length > 20_000) return; const me = mine(); for (const [code, detail] of movesOf(me.view?.[which], what, titleOf)) act(code, detail); me.view = { ...me.view, [which]: what }; store.save(); },
    log: (kind, q, before) => site.api(secretNow(), `admin/log?${new URLSearchParams({ kind: String(kind), q: String(q), before: String(before ?? "") })}`),
  };
  ipcMain.handle("call", async (event, name, ...args) => {
    if (!windows().some((w) => w.webContents === event.sender)) return;
    lastUse = Date.now();
    const run = Object.hasOwn(open, name) ? open[name] : user && Object.hasOwn(closed, name) ? closed[name] : null;
    if (!run) return;
    const what = actOf(name, args, { binds: user ? mine().binds : [], titleOf });
    if (Array.isArray(what) && name === "quit") act(...what);
    const result = await run(...args);
    if (what && result?.error) sys("refused", `${name}: ${result.error}`);
    else if (what && !result?.canceled && name !== "quit") act(...(typeof what === "function" ? what(result) : what));
    return result;
  });

  let updateWas = "none";
  function noteUpdate() {
    const { status, version } = updates?.state ?? {};
    if (status && status !== updateWas && status !== "failed") { updateWas = status; sys("update", { latest: "найновіша версія", loading: `завантажується ${version}`, ready: `${version} готова до встановлення` }[status]); }
    push();
  }
  const updates = startUpdates({
    packaged: app.isPackaged, elevated: keyboard.elevated, busyAt: () => lastUse, onState: noteUpdate,
    beforeInstall() { quitting = true; store.data.hiddenOnce = !win.isVisible(); store.save(); },
  });
  const hidden = store.data.hiddenOnce; delete store.data.hiddenOnce;
  tray = new Tray(nativeImage.createFromPath(join(ROOT, "build/icon.png")).resize({ width: 32, height: 32 }));
  tray.setToolTip("Dodatok"); tray.on("click", toggle); trayMenu();
  createWindow(hidden);
  app.on("second-instance", show);
  app.on("before-quit", () => { quitting = true; });
  app.on("will-quit", () => { globalShortcut.unregisterAll(); sys("stop"); journal.save(); store.data.awake = false; store.save(); });
  hotkeys(true);
  setInterval(watchGame, 250); setInterval(watchKeys, 15); setInterval(schedule.tick, 1000); setInterval(timers.tick, 250); setInterval(saveCopy, 20_000);
  setInterval(noteGame, 5000); setTimeout(journal.flush, 3000); setInterval(journal.flush, 20_000);
  confirmSession(); setInterval(confirmSession, SITE_EVERY);
  setTimeout(() => { booksOnTime(); setInterval(booksOnTime, 20_000); }, 5000);
}
