// Reads the laws from the public forum in an ordinary hidden browser window, slowly, page after page.
// When the forum wants to check that a person is visiting, the window is shown and the person does it.
import { T } from "../ui/lang.js";
import { BrowserWindow, shell } from "electron";
import { setTimeout as sleep } from "node:timers/promises";
import { pageKind, readHome, readList, readRuleForums, readTopic, sameTopic } from "./forum-page.js";

export const LAWS_URL = "https://forum.quant5.com.ua/index.php?/forum/36-%D0%B7%D0%B0%D0%BA%D0%BE%D0%BD%D0%BE%D0%B4%D0%B0%D0%B2%D1%87%D0%B0-%D0%B1%D0%B0%D0%B7%D0%B0-%D1%88%D1%82%D0%B0%D1%82%D1%83/";
const RULES_TOPIC = "/index.php?/topic/17-%D0%B7%D0%B0%D0%B3%D0%B0%D0%BB%D1%8C%D0%BD%D1%96-%D0%BF%D1%80%D0%B0%D0%B2%D0%B8%D0%BB%D0%B0/";
const GAP = 2000, PAGES = 10;
export class NeedsPerson extends Error {}
class Refused extends Error {}
const forumOf = (url) => /\/forum\/(\d+)-/.exec(decodeURIComponent(url))?.[1] ?? url;

/** `rules`: reads the rules of the server instead of the laws; where they stand is found on the forum itself. */
export function createForum({ rules = false, listUrl = LAWS_URL, gap = GAP, patience = 20_000 } = {}) {
  const origin = new URL(listUrl).origin;
  const inside = (url) => { try { return new URL(url).origin === origin || new URL(url).hostname === "challenges.cloudflare.com"; } catch { return false; } };
  let win, shown = false;

  function open() {
    if (win && !win.isDestroyed()) return win;
    win = new BrowserWindow({
      show: false, width: 900, height: 700, title: T("Форум Quant RP"), autoHideMenuBar: true,
      webPreferences: { partition: "persist:forum", sandbox: true, contextIsolation: true, backgroundThrottling: false },
    });
    win.webContents.setAudioMuted(true);
    win.webContents.session.setPermissionRequestHandler((_, __, answer) => answer(false));
    for (const move of ["will-navigate", "will-redirect"]) win.webContents.on(move, (event, url) => { if (event.isMainFrame !== false && !inside(url)) event.preventDefault(); });
    win.webContents.setWindowOpenHandler(({ url }) => { /* Only a person who sees the window opens a link. */ if (shown && /^https:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
    win.on("closed", () => { win = undefined; shown = false; });
    return win;
  }
  const ask = (fn, ...args) => win.webContents.executeJavaScript(`(${fn})(${args.map((a) => JSON.stringify(a)).join(",")})`);

  async function visit(url) {
    if (!inside(url)) throw new Error("not a forum page");
    const page = open();
    // A page that sends the visitor on rejects the first load, though the next one arrives.
    await page.loadURL(url).catch((e) => { if (e.code !== "ERR_ABORTED") throw e; });
    for (const end = Date.now() + (shown ? 180_000 : patience); ;) {
      if (!win) throw new NeedsPerson();
      const kind = await ask(pageKind).catch(() => "wait");
      if (kind === "ready") return;
      if (kind === "error") throw new Refused(`forum refused ${url}`);
      if (Date.now() > end) throw new NeedsPerson();
      await sleep(500);
    }
  }

  /** The sections to read, by address, and the topics known beforehand. */
  async function* places() {
    if (!rules) { yield { list: listUrl }; return; }
    const seen = new Set();
    await visit(`${origin}/index.php`);
    const lists = await ask(readRuleForums);
    await sleep(gap);
    const url = origin + RULES_TOPIC;
    try { await visit(url); yield { topic: { id: "17", title: "Загальні правила", url } }; const home = await ask(readHome); if (home) lists.unshift(home); }
    catch (e) { if (!(e instanceof Refused)) throw e; }
    for (const list of lists) { if (seen.has(forumOf(list))) continue; seen.add(forumOf(list)); await sleep(gap); yield { list }; }
  }

  return {
    /** Yields the list first, then every topic. */
    async *read({ withPerson = false } = {}) {
      try {
        if (withPerson) { open().show(); shown = true; }
        const topics = new Map();
        for await (const { list, topic } of places()) {
          if (topic) topics.set(topic.id, topic);
          for (let url = list, n = 0; url && n < PAGES; n++) {
            if (n) await sleep(gap);
            // A section that is closed to guests is passed over.
            try { await visit(url); } catch (e) { if (rules && e instanceof Refused) break; throw e; }
            if (shown && win) { win.hide(); shown = false; }
            const page = await ask(readList);
            for (const t of page.topics) topics.set(t.id, t);
            url = page.next;
          }
        }
        if (!topics.size) throw new Error("no topics in the list");
        yield { list: [...topics.keys()] };
        for (const t of topics.values()) {
          const text = [];
          let author;
          for (let url = t.url, n = 0; url && n < PAGES; n++) {
            await sleep(gap);
            await visit(url);
            const page = await ask(readTopic, author ?? null);
            author ??= page.author;
            text.push(...page.text);
            url = page.more && sameTopic(page.next, t.id) ? page.next : null;
          }
          yield { topic: { ...t, text } };
        }
      } finally { if (win && !win.isDestroyed()) win.destroy(); }
    },
    showing: () => shown,
  };
}
