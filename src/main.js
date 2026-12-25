import { BrowserWindow, Menu, Notification, Tray, app, clipboard, globalShortcut, ipcMain, nativeImage, safeStorage, screen, shell } from "electron";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { STARTER, cleanBind, hotkeyFrom, missing } from "./binds.js";
import { DEFAULTS, DISCORD_CLIENT_ID } from "./config.js";
import { SignedOut, renew, signIn } from "./discord.js";
import { NeedsPerson, createForum } from "./forum.js";
import * as Laws from "./laws.js";
import { NEWS } from "./news.js";
import { createSender } from "./sender.js";
import { openStore } from "./store.js";
import { startUpdates } from "./updates.js";

const ROOT = app.getAppPath(), SIZE = { width: 1040, height: 700 };
const LAWS_EVERY = 30 * 60_000;
if (process.env.BINDER_DATA) app.setPath("userData", process.env.BINDER_DATA);
app.setAppUserModelId("ua.lilbeagle.quantbinder");
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(start);

async function start() {
  const store = openStore(join(app.getPath("userData"), "binder.json"), () => ({ settings: {}, people: {}, session: null, place: null, clientId: "" }));
  const library = openStore(join(app.getPath("userData"), "laws.json"), Laws.emptyLaws);
  const settings = store.data.settings = { ...DEFAULTS, ...store.data.settings };
  const clientId = () => DISCORD_CLIENT_ID || store.data.clientId;
  let user = store.data.session?.user ?? null, signing = null, win, tray, quitting = false, lastUse = Date.now();
  let inGame = false, failedKeys = [], registered = "";
  const lawState = { busy: false, problem: "", done: 0, total: 0 };

  const keyboard = process.platform === "win32"
    ? (await import("./keys.js")).createKeyboard({ games: () => settings.games, clipboard })
    : { inGame: () => false, frontName: () => "", found: () => false, needsAdmin: () => false, focusGame: async () => false, press() {}, releaseModifiers: async () => {}, write: async () => {} };
  const sender = createSender({ keyboard, sleep, onState: ({ problem }) => { if (problem) note(problem, "error"); push(); } });

  /** This person's binds and profile. */
  function mine() {
    if (!user) throw new Error("not signed in");
    return store.data.people[user.id] ??= { profile: { name: "", rank: "", badge: "" }, binds: STARTER.map((b) => ({ enter: true, ...b, id: randomUUID() })), newsRead: "" };
  }

  // ---- What the tablet shows
  function snapshot() {
    const base = { version: app.getVersion(), user, signing: Boolean(signing), needsClientId: !clientId(), settings };
    if (!user) return base;
    const me = mine();
    return {
      ...base, binds: me.binds, profile: me.profile, running: sender.running(), failedKeys,
      game: { active: inGame, found: keyboard.found(), needsAdmin: keyboard.needsAdmin() },
      news: NEWS, newsRead: me.newsRead, update: updates.state,
      laws: { ...lawState, checkedAt: library.data.checkedAt, list: Laws.list(library.data) },
    };
  }
  let pushing;
  function push() { clearTimeout(pushing); pushing = setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.send("state", snapshot()); }, 15); }
  function note(text, kind = "info", go) { win?.webContents.send("note", { text, kind, go }); }

  // ---- The window
  function createWindow(hidden) {
    const place = store.data.place;
    const seen = place && screen.getAllDisplays().some(({ workArea: a }) => place.x > a.x - 400 && place.x < a.x + a.width - 200 && place.y >= a.y - 20 && place.y < a.y + a.height - 100);
    win = new BrowserWindow({
      ...scaled(), ...(seen ? place : {}), frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false, show: false, title: "Quant Binder", hasShadow: false,
      icon: join(ROOT, "build/icon.png"), webPreferences: { preload: join(ROOT, "src/preload.cjs"), contextIsolation: true, sandbox: true },
    });
    // Above a game in a borderless window, not only above ordinary windows.
    win.setAlwaysOnTop(true, "screen-saver");
    win.setOpacity(settings.opacity);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.webContents.on("did-finish-load", () => { win.webContents.setZoomFactor(settings.size); push(); });
    win.on("moved", () => { const [x, y] = win.getPosition(); store.data.place = { x, y }; store.save(); });
    win.on("close", (event) => { if (!quitting) { event.preventDefault(); hide(); } });
    win.on("focus", () => { lastUse = Date.now(); hotkeys(); });
    win.on("blur", () => { lastUse = Date.now(); hotkeys(); });
    if (!hidden) win.once("ready-to-show", show);
    win.loadFile(join(ROOT, "ui/index.html"));
  }
  const scaled = () => ({ width: Math.round(SIZE.width * settings.size), height: Math.round(SIZE.height * settings.size) });
  function show() { win.show(); win.setAlwaysOnTop(true, "screen-saver"); win.focus(); }
  function hide() { const back = win.isFocused(); win.hide(); if (back) keyboard.focusGame(); }
  const toggle = () => win.isVisible() ? hide() : show();
  function power(on = !settings.on) { settings.on = on; if (!on) sender.stop(); store.save(); hotkeys(); trayMenu(); push(); }

  function trayMenu() {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "Показати або приховати планшет", accelerator: settings.showKey, click: toggle },
      { label: "Біндер увімкнено", type: "checkbox", checked: settings.on, click: () => power() },
      { type: "separator" }, { label: "Вийти з програми", click: () => app.quit() },
    ]));
  }

  // ---- Hotkeys. Those of the binds belong to the program only while the game is in front.
  function hotkeys(again = false) {
    const wanted = {};
    if (settings.showKey) wanted[settings.showKey] = toggle;
    if (user && settings.powerKey && (inGame || win?.isFocused())) wanted[settings.powerKey] = () => power();
    if (user && settings.on && inGame) for (const b of mine().binds) if (b.hotkey) wanted[b.hotkey] = () => fire(b.id);
    // While a new key is being chosen, the old ones must reach the form.
    if (choosing) for (const k of Object.keys(wanted)) delete wanted[k];
    const now = Object.keys(wanted).join("|");
    if (now === registered && !again) return;
    registered = now;
    globalShortcut.unregisterAll();
    const failed = Object.entries(wanted).filter(([k, fn]) => { try { return !globalShortcut.register(k, fn); } catch { return true; } }).map(([k]) => k);
    // Outside the game only two keys are tried, so what failed in the game stays known.
    if (inGame || failed.length) failedKeys = failed;
  }
  let choosing = false;
  function takenKeys(except) {
    const taken = { [settings.showKey]: "показати або приховати планшет", [settings.powerKey]: "увімкнути або вимкнути біндер" };
    for (const b of mine().binds) if (b.hotkey && b.id !== except) taken[b.hotkey] = `«${b.title}»`;
    delete taken[""]; delete taken[except];
    return taken;
  }
  function watchGame() {
    const now = keyboard.inGame();
    if (now) lastUse = Date.now();
    if (now === inGame) return;
    inGame = now; hotkeys(); push();
  }

  async function fire(id) {
    const bind = user && settings.on && mine().binds.find((b) => b.id === id);
    if (!bind) return;
    const empty = missing(bind.text, mine().profile);
    if (empty.length) return note(`Заповніть у профілі: ${empty.join(", ")}.`, "error", "profile");
    if (keyboard.needsAdmin()) return note("Гру запущено від імені адміністратора, тому Windows не пропускає текст. Перезапустіть біндер так само.", "error", "settings");
    await sender.send(bind, mine().profile, settings);
  }

  // ---- Laws
  const forum = createForum(process.env.BINDER_FORUM ? { listUrl: process.env.BINDER_FORUM, gap: 50, patience: 4000 } : {});
  async function checkLaws(withPerson = false) {
    if (lawState.busy || !user) return;
    Object.assign(lawState, { busy: true, problem: "", done: 0, total: 0 }); push();
    const news = [];
    let ids = [], missed = 0;
    try {
      for await (const step of forum.read({ withPerson })) {
        if (step.list) { ids = step.list; lawState.total = ids.length; push(); continue; }
        lawState.done++;
        try { const what = Laws.put(library.data, step.topic); if (what) news.push([what, step.topic]); }
        catch (e) { missed++; console.error("law:", step.topic.title, e.message); }
        push();
      }
      for (const title of Laws.finish(library.data, ids)) news.push(["gone", { title }]);
      if (missed) lawState.problem = "part";
    } catch (e) { console.error("laws:", e.message); lawState.problem = e instanceof NeedsPerson ? "person" : "offline"; }
    library.save(); lawState.busy = false; push();
    if (news.length) announce(news);
  }
  function announce(news) {
    const title = news.length === 1 ? { new: "Новий закон", changed: "Змінився закон", gone: "Закон прибрали з форуму" }[news[0][0]] : `Змінилися закони: ${news.length}`;
    const text = news.slice(0, 3).map(([, t]) => t.title).join(", ") + (news.length > 3 ? " та інші" : "");
    const go = news.length === 1 && news[0][1].id ? `law:${news[0][1].id}` : "laws";
    note(`${title}. ${text}`, "law", go);
    if (!settings.notifyLaws || !Notification.isSupported()) return;
    const n = new Notification({ title, body: text, icon: join(ROOT, "build/icon.png") });
    n.on("click", () => { show(); win.webContents.send("note", { go, open: true }); });
    n.show();
  }

  // ---- Discord
  const seal = (refresh) => safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(refresh).toString("base64") : "";
  function remember(refresh) { store.data.session = { user, refresh: seal(refresh) }; store.save(); }
  function leave() { sender.stop(); user = null; store.data.session = null; store.save(); hotkeys(); push(); }
  async function confirmSession() {
    if (!user) return;
    // The key opens only for the Windows account that locked it, so a copied file signs nobody in.
    let refresh = "";
    try { refresh = safeStorage.decryptString(Buffer.from(store.data.session.refresh, "base64")); } catch { /* stays empty */ }
    if (!refresh || !clientId()) return leave();
    try {
      let latest = refresh;
      const fresh = await renew({ clientId: clientId(), refresh, keep: (t) => { latest = t; remember(t); } });
      if (user) { user = fresh; remember(latest); push(); }
    } catch (e) {
      console.error("session:", e.message);
      // Without the internet the person stays in; Discord's own "no" signs them out.
      if (e instanceof SignedOut) { leave(); note("Увійдіть через Discord ще раз.", "error"); }
    }
  }

  // ---- What the tablet may ask for. Without a signed-in person only the first three work.
  const open = {
    state: () => snapshot(),
    hide,
    async signIn() {
      if (!clientId()) return { error: "Спершу вкажіть Client ID." };
      signing?.abort();
      const mineNow = signing = new AbortController(); push();
      try {
        const s = await signIn({ clientId: clientId(), openBrowser: (url) => shell.openExternal(url), signal: mineNow.signal });
        user = s.user; remember(s.refresh); mine(); store.save(); hotkeys(); show(); checkLaws();
      } catch (e) { if (!mineNow.signal.aborted) return { error: e.message === "fetch failed" ? "Немає зв'язку з Discord. Перевірте інтернет." : e.message }; }
      finally { if (signing === mineNow) signing = null; push(); }
    },
    cancelSignIn() { signing?.abort(); },
    setClientId(id) {
      if (DISCORD_CLIENT_ID) return;
      if (!/^\d{17,20}$/.test(String(id).trim())) return { error: "Client ID складається з 17–20 цифр." };
      store.data.clientId = String(id).trim(); store.save(); push();
    },
  };
  const LIMITS = { openDelay: [50, 2000], lineDelay: [300, 10_000], size: [0.7, 1.4], opacity: [0.4, 1] };
  const closed = {
    signOut: leave,
    power: () => power(),
    async fire(id) {
      if (sender.running() === id) return sender.stop();
      if (!settings.on) return { error: "Біндер вимкнено. Увімкніть його кнопкою вгорі." };
      if (!await keyboard.focusGame()) return { error: "Гру не знайдено. Відкрийте Quant RP, а потім поверніться до планшета." };
      await fire(id);
    },
    stop: () => sender.stop(),
    saveBind(input) {
      const me = mine(), { bind, error } = cleanBind(input, takenKeys(input.id));
      if (error) return { error };
      const at = me.binds.findIndex((b) => b.id === bind.id);
      if (at < 0) me.binds.push({ ...bind, id: randomUUID() }); else me.binds[at] = bind;
      store.save(); hotkeys(true); push();
    },
    deleteBind(id) { const me = mine(); me.binds = me.binds.filter((b) => b.id !== id); store.save(); hotkeys(true); push(); },
    choosing(on) { choosing = Boolean(on); hotkeys(true); },
    hotkey(event, except) {
      const got = hotkeyFrom(event);
      const by = got.hotkey && takenKeys(except)[got.hotkey];
      return by ? { error: `Ця клавіша вже зайнята: ${by}.` } : got;
    },
    saveProfile(p) {
      mine().profile = Object.fromEntries(["name", "rank", "badge"].map((k) => [k, String(p[k] ?? "").trim().slice(0, 60)]));
      store.save(); push();
    },
    set(key, value) {
      if (key in LIMITS) { const [min, max] = LIMITS[key]; if (!Number.isFinite(value)) return; settings[key] = Math.min(max, Math.max(min, value)); }
      else if (key === "mode") settings.mode = value === "paste" ? "paste" : "type";
      else if (key === "notifyLaws") settings.notifyLaws = Boolean(value);
      else if (key === "chatKey") { if (!/^[A-Z]$/.test(value)) return { error: "Оберіть одну літеру." }; settings.chatKey = value; }
      else if (key === "showKey" || key === "powerKey") {
        if (!value && key === "showKey") return;
        const by = value && takenKeys(settings[key])[value];
        if (by) return { error: `Ця клавіша вже зайнята: ${by}.` };
        settings[key] = String(value);
      } else return;
      store.save(); hotkeys(true); trayMenu();
      if (key === "size") { win.setResizable(true); win.setSize(...Object.values(scaled())); win.setResizable(false); win.webContents.setZoomFactor(settings.size); }
      if (key === "opacity") win.setOpacity(settings.opacity);
      push();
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
      return { error: "Нічого не вибрано. Натисніть ще раз і за 10 секунд перейдіть у вікно гри." };
    },
    removeGame(name) { settings.games = settings.games.filter((g) => g !== name); store.save(); push(); },
    asAdmin() {
      app.releaseSingleInstanceLock();
      execFile("powershell.exe", ["-NoProfile", "-Command", "Start-Process -FilePath $env:BINDER_EXE -Verb RunAs"], { env: { ...process.env, BINDER_EXE: process.execPath }, windowsHide: true }, (e) => {
        if (!e) return app.quit();
        app.requestSingleInstanceLock(); note("Windows не дала дозволу. Біндер працює, як і раніше.", "error");
      });
    },
    readNews() { mine().newsRead = NEWS[0].version; store.save(); push(); },
    checkLaws: () => { checkLaws(); },
    checkLawsWithPerson: () => { checkLaws(true); },
    law: (id) => Laws.read(library.data, id),
    searchLaws: (q) => Laws.search(library.data, String(q).slice(0, 200)),
    acknowledge(id) { Laws.acknowledge(library.data, id); library.save(); push(); },
    openLaw(id) { const url = library.data.topics[id]?.url; if (url?.startsWith("https://")) shell.openExternal(url); },
    update: () => updates.install(),
    checkUpdate: () => updates.check(),
    quit: () => app.quit(),
  };
  ipcMain.handle("call", async (event, name, ...args) => {
    if (event.sender !== win.webContents) return;
    lastUse = Date.now();
    if (Object.hasOwn(open, name)) return open[name](...args);
    if (user && Object.hasOwn(closed, name)) return closed[name](...args);
  });

  const updates = startUpdates({
    packaged: app.isPackaged, busyAt: () => lastUse, onState: push,
    beforeInstall() { quitting = true; store.data.hiddenOnce = !win.isVisible(); store.save(); },
  });
  const hidden = store.data.hiddenOnce; delete store.data.hiddenOnce;
  tray = new Tray(nativeImage.createFromPath(join(ROOT, "build/icon.png")).resize({ width: 32, height: 32 }));
  tray.setToolTip("Quant Binder"); tray.on("click", toggle); trayMenu();
  createWindow(hidden);
  app.on("second-instance", show);
  app.on("before-quit", () => { quitting = true; });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  hotkeys(true);
  setInterval(watchGame, 250);
  confirmSession();
  setTimeout(checkLaws, 5000); setInterval(() => checkLaws(), LAWS_EVERY);
}
