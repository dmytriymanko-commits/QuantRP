import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDue, isWeekDue } from "../src/laws.js";
import { NEWS } from "../src/news.js";
import { createSite, newSecret } from "../src/site.js";
import { ACTS, SERVER, SYSTEM, actOf, createJournal, movesOf, scrub } from "../src/journal.js";
import { EN } from "../ui/en.js";
import { CORNERS, LISTS, LOOKS, NAVS } from "../ui/looks.js";
import { EVERY, LONGEST, createSchedule, minutes } from "../src/schedule.js";
import { WHEEL_MOST, spokeAt, spokeOf } from "../ui/wheel.js";
import { T, setLang } from "../ui/lang.js";
import { openStore } from "../src/store.js";
import { PENS, WALLS, contrast, inkOn, interfaceValue, penOn } from "../ui/looks.js";
import { openDoor } from "../src/doorway.js";
import { preview, vetted } from "../src/stranger.js";
import { startUpdates } from "../src/updates.js";
import { safeKey } from "../ui/keys.js";
import { risky } from "../ui/risky.js";
import { partOf } from "../ui/rules.js";
import { copyOf, takeCopy } from "../src/copy.js";
import { messagesOf } from "../src/lawchat.js";
import { createTimers } from "../src/timers.js";
import { DEFAULTS } from "../src/config.js";

test("this version is described in «Що нового?»", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(NEWS[0].version, version);
  for (const n of NEWS) assert.ok(n.title && n.text && /^\d{4}-\d\d-\d\d$/.test(n.at));
});

const json = (status, body) => new Response(JSON.stringify(body), { status });
const marta = { id: "7", name: "Марта", username: "m", avatar: "" };
test("waits for the person to agree on the site, through a lost connection too", async () => {
  const answers = [() => json(401, {}), () => { throw new TypeError("fetch failed"); }, () => json(200, marta)], secret = newSecret();
  const site = createSite({ url: "https://s.test", fetch: async (url, o) => { assert.equal(url, "https://s.test/binder/me"); assert.equal(o.headers.authorization, `Bearer ${secret}`); return answers.shift()(); } });
  assert.deepEqual(await site.wait(secret, { signal: new AbortController().signal, every: 1 }), marta);
  assert.ok(!site.page(secret, 5123).includes(secret)); assert.match(site.page(secret, 5123), /\?key=[\w-]{43}&port=5123$/);
});
test("only the site's own no signs a person out", async () => {
  const who = (fetch) => createSite({ url: "https://s.test", fetch }).who("x");
  assert.equal(await who(async () => json(401, {})), null);
  for (const status of [303, 404, 503]) await assert.rejects(who(async () => new Response(null, { status })));
  assert.equal((await who(async () => json(200, { ...marta, avatar: "https://evil.test/x.png" }))).avatar, "");
});
test("a closed program says why, and only the administrator is one", async () => {
  const who = (code, body) => createSite({ url: "https://s.test", version: "1.3.0", using: () => true, fetch: async (_, o) => { assert.deepEqual([o.headers["x-dodatok"], o.headers["x-dodatok-use"]], ["1.3.0", "1"]); return json(code, body); } }).who("x");
  assert.deepEqual(await who(401, { error: "blocked", reason: "Спам" }), { blocked: "Спам" }); assert.equal(await who(401, { error: "not connected" }), null);
  const u = { id: "1", name: "Б", username: "b", avatar: "" };
  assert.deepEqual(await who(200, { ...u, admin: true, ideas: 3 }), { ...u, admin: true, ideas: 3 }); assert.deepEqual(await who(200, { ...u, admin: "yes", ideas: 3 }), u);
});
test("gives up when cancelled or too late", async () => {
  const site = createSite({ url: "https://s.test", fetch: async () => json(401, {}) }), stop = new AbortController();
  setTimeout(() => stop.abort(), 20); assert.equal(await site.wait("x", { signal: stop.signal }), null);
  await assert.rejects(site.wait("x", { signal: new AbortController().signal, every: 1, until: Date.now() + 10 }), /Час/);
});
test("keeps data and comes back from the spare copy when the file is broken", () => {
  const dir = mkdtempSync(join(tmpdir(), "b-")), file = join(dir, "x.json");
  const s = openStore(file, () => ({ a: 1 })); s.data.a = 2; s.save(); assert.equal(openStore(file, () => ({ a: 1 })).data.a, 2);
  writeFileSync(file, "{oops"); assert.equal(openStore(file, () => ({ a: 1 })).data.a, 2); assert.ok(readdirSync(dir).some((f) => f.includes("broken")));
});

test("the interface keeps only values that make sense, and text stays readable on any wallpaper", () => {
  assert.equal(interfaceValue("wall", "#AABBCC"), "#aabbcc");
  assert.equal(interfaceValue("wall", ""), "");
  for (const [k, v] of [["wall", "red;}"], ["font", "constructor"], ["nav", "top"], ["look", "none"], ["look", ""], ["other", "x"]]) assert.equal(interfaceValue(k, v), undefined);
  for (const wall of [...WALLS, "#808080", "#ff0000", "#777777"]) {
    assert.ok(contrast(inkOn(wall), wall) >= 4, wall);
    for (const pen of PENS) assert.ok(contrast(penOn(pen, wall), wall) >= 3, `${pen} on ${wall}`);
  }
});

test("every text has its English, with the same places for values", () => {
  const dirs = ["../src/", "../ui/"], keys = NEWS.flatMap((n) => [n.title, n.text]);
  for (const list of [LOOKS.map((l) => l.name), Object.values(NAVS), Object.values(LISTS), Object.values(CORNERS), Object.values(ACTS), Object.values(SYSTEM), SERVER, ["Інше"]]) keys.push(...list);
  for (const dir of dirs) for (const f of readdirSync(new URL(dir, import.meta.url))) {
    if (!f.endsWith(".js") || f === "en.js" || f === "lang.js") continue;
    const source = readFileSync(new URL(dir + f, import.meta.url), "utf8");
    for (const [, text] of source.matchAll(/\bT\(("(?:[^"\\]|\\.)*")\)/g)) keys.push(JSON.parse(text));
    // In a template the values may hold templates of their own, so the braces are counted.
    for (const { index } of source.matchAll(/\bT`/g)) {
      let key = "", i = index + 2;
      while (source[i] !== "`") {
        if (source.startsWith("${", i)) { let deep = 1; i += 2; while (deep) { if (source[i] === "{") deep++; if (source[i] === "}") deep--; i++; } key += "{}"; }
        else key += source[i++];
      }
      keys.push(key);
    }
  }
  assert.ok(keys.length > 300);
  assert.deepEqual(keys.filter((k) => !Object.hasOwn(EN, k)), []);
  for (const [k, v] of Object.entries(EN)) { assert.equal(v.split("{}").length, k.split("{}").length, k); assert.ok(!/[а-яіїєґ]/i.test(v.replace("“Підключити”", "")), v); }
  setLang("en"); assert.equal(T`Версія ${"2"}`, "Version 2"); assert.equal(T("Зберегти"), "Save"); setLang("uk"); assert.equal(T`Версія ${"2"}`, "Версія 2");
});
test("the laws are read once a day, at 00:01 in Kyiv", () => {
  const at = (s) => Date.parse(s);
  assert.ok(isDue(0)); assert.ok(!isDue(at("2026-12-26T00:01:05+02:00"), at("2026-12-26T23:59:00+02:00")));
  assert.ok(!isDue(at("2026-12-26T12:00:00+02:00"), at("2026-12-27T00:00:59+02:00"))); assert.ok(isDue(at("2026-12-26T12:00:00+02:00"), at("2026-12-27T00:01:00+02:00")));
  assert.ok(isDue(at("2026-07-01T23:50:00+03:00"), at("2026-07-02T00:01:00+03:00")));
});

test("the journal keeps entries until the site takes them, and the acts of one person never go under another name", async () => {
  let who = "1", now = 1e12, answer = { error: "offline" }, saved = 0; const sent = [], store = { data: {}, save: () => saved++ };
  const j = createJournal({ store, person: () => who, clock: () => now, send: async (e) => { if (!answer.error) sent.push(...e); return answer; } });
  await j.flush();
  j.sys("start", "Windows 11"); j.act("page", "Біндер"); j.act("nonsense");
  for (const v of ["1", "1.1", "1.2"]) { now += 1000; j.act("setting", `розмір шрифту: ${v}`); }
  j.act("setting", "прозорість: 1"); for (let i = 0; i < 5; i++) j.sys("error", "site: fetch failed");
  await j.flush(); assert.equal(store.data.waiting.length, 5);
  who = "2"; answer = {}; await j.flush();
  assert.deepEqual(sent.map((e) => e.what), [SYSTEM.start, SYSTEM.error]); assert.equal(store.data.waiting.length, 3);
  who = "1"; await j.flush(); assert.deepEqual(sent.slice(2).map((e) => e.detail), ["Біндер", "розмір шрифту: 1.2", "прозорість: 1"]); assert.deepEqual(Object.keys(sent[2]), ["kind", "at", "what", "detail"]);
  who = null; j.act("page", "Біндер"); assert.equal(store.data.waiting.length, 0); j.save(); assert.ok(saved);
  who = "1"; for (let i = 0; i < 2100; i++) j.act("fire", String(i)); assert.equal(store.data.waiting.length, 2000); await j.flush(); assert.equal(store.data.waiting.length, 0); j.save();
});
test("the journal names acts, without texts of binds, the profile or ideas", () => {
  const binds = [{ id: "a", title: "Привітання", text: "ТАЄМНИЦЯ" }], ctx = { binds, titleOf: () => "Кодекс" };
  assert.deepEqual(actOf("deleteBind", ["a"], ctx), ["bindDrop", "«Привітання»"]); assert.deepEqual(actOf("set", ["look", "neon"], ctx), ["setting", "вигляд: Неон"]); assert.equal(actOf("set", ["nonsense", 1], ctx), undefined);
  assert.deepEqual(actOf("saveBind", [{ title: "Нове", hotkey: "F5", text: "ТАЄМНИЦЯ" }], ctx), ["bindNew", "«Нове», клавіша F5"]);
  for (const call of [["saveProfile", { name: "ТАЄМНИЦЯ" }], ["idea", "ТАЄМНИЦЯ"], ["shopShare", { title: "x", faction: "EMS", about: "ТАЄМНИЦЯ" }], ["saveBind", { ...binds[0] }], ["hotkey", ["KeyA"]], ["view", "main", {}]]) assert.ok(!JSON.stringify(actOf(call[0], call.slice(1), ctx) ?? "").includes("ТАЄМНИЦЯ"));
  const before = { page: "laws", books: { laws: { law: "1", query: "" } } };
  assert.deepEqual(movesOf(before, before), []); assert.deepEqual(movesOf(before, { page: "binder", news: true, books: before.books }), [["page", "Що нового?"]]);
  assert.deepEqual(movesOf(before, { page: "laws", edit: { text: "ТАЄМНИЦЯ" }, books: { laws: { law: "2", query: "арешт" } } }, () => "Кодекс"), [["law", "«Кодекс»"], ["search", "Законодавча база: арешт"]]);
  assert.equal(scrub("ENOENT C:\\Users\\Іван Коваль\\x".replace(" Коваль", "")), "ENOENT ~\\x");
});
test("the rules are read once a week, from Monday 00:01 in Kyiv", () => {
  const due = (a, b) => isWeekDue(Date.parse(a), Date.parse(b));
  assert.ok(isWeekDue(0)); assert.ok(!due("2026-12-21T00:01:05+02:00", "2026-12-28T00:00:59+02:00")); assert.ok(due("2026-12-27T23:50:00+02:00", "2026-12-28T00:01:00+02:00")); assert.ok(due("2026-12-22T10:00:00+02:00", "2027-01-05T10:00:00+02:00"));
});
test("the site says which sections are closed and what everybody should read", async () => {
  const who = (body) => createSite({ url: "https://s.test", fetch: async () => json(200, { ...marta, ...body }) }).who("x");
  assert.deepEqual(await who({ closed: ["binder"], notice: { id: 3, text: "Увага", at: 5 } }), { ...marta, closed: ["binder"], notice: { id: 3, text: "Увага", at: 5 } });
  assert.deepEqual(await who({ closed: "binder", notice: { id: 3 } }), marta);
});

test("a scheduled bind goes at once and then every few minutes, but never while the player is busy", async () => {
  let now = 0, free = true; const sent = [], s = createSchedule({ ready: () => free, send: async (id) => sent.push([id, now]), clock: () => now });
  s.start("a", 10); await s.tick(); await s.tick(); assert.deepEqual(sent, [["a", 0]]);
  now = 9 * 60_000; await s.tick(); assert.equal(sent.length, 1);
  free = false; now = 35 * 60_000; await s.tick(); assert.equal(sent.length, 1); free = true; await s.tick(); await s.tick();
  assert.deepEqual(sent[1], ["a", now], "what was missed goes once"); assert.equal(s.list().a, now + 10 * 60_000);
  s.stop("a"); now *= 9; await s.tick(); assert.equal(sent.length, 2);
  assert.deepEqual([minutes(0), minutes("x"), minutes(5.4), minutes(999)], [EVERY, EVERY, 5, LONGEST]);
});
test("the wheel gives the bind the mouse points at", () => {
  for (const n of [1, 2, 5, WHEEL_MOST]) for (let i = 0; i < n; i++) { const { x, y } = spokeAt(i, n); assert.equal(spokeOf(x, y, n), i); assert.equal(spokeOf(x * .4, y * .4, n), i); }
  assert.equal(spokeOf(3, -3, 5), -1); assert.equal(spokeOf(100, 0, 0), -1);
});

test("the browser brings the ticket only to this computer, and nothing else opens the door", async () => {
  const got = [], door = await openDoor(async (t) => { got.push(t); return t.startsWith("b") ? { error: "old" } : {}; }), url = `http://127.0.0.1:${door.port}`, ticket = "a".repeat(43);
  try {
    const { get } = await import("node:http"), host = (name) => new Promise((done) => get(`${url}/done?ticket=${ticket}`, { headers: { host: name } }, (r) => { r.resume(); done(r.statusCode); }));
    for (const path of ["/", "/done", "/done?ticket=x", `/other?ticket=${ticket}`]) assert.equal((await fetch(url + path)).status, 404, path);
    assert.equal((await fetch(`${url}/done?ticket=${ticket}`, { method: "POST" })).status, 404); assert.equal(await host(`evil.test:${door.port}`), 404); assert.deepEqual(got, []);
    assert.match(await (await fetch(`${url}/done?ticket=${ticket}`)).text(), /підключено/); assert.equal((await fetch(`${url}/done?ticket=${"b".repeat(43)}`)).status, 400); assert.equal(got.length, 2);
  } finally { door.close(); }
});
test("other people's binds get no key without a word, and never one the player lives on", () => {
  for (const k of ["W", "5", "Space", "Shift+W", "E+R", "Enter", "Up"]) assert.equal(safeKey(k), false, k);
  for (const k of ["F5", "num1", "Insert", "PageDown", "Ctrl+5", "Alt+Q", "Shift+F2", "Mouse4"]) assert.equal(safeKey(k), true, k);
  const list = [{ text: "а", hotkey: "W" }, { text: "б", hotkey: "F5" }, { text: "в" }, null];
  assert.deepEqual(vetted(list, true), { binds: [{ text: "а", hotkey: "" }, list[1], list[2], null], bare: 1 }); assert.deepEqual(vetted(list, false).binds.map((b) => b?.hotkey), ["", "", undefined, undefined]);
  for (const l of ["/pay 5 1000", " /Transfer", "{?/me|/pay 1}", "/meow", "\u200b/pay", "{|}/pay"]) assert.equal(risky(l), true, l);
  for (const l of ["/me каже", "/do Двері", "привіт", "10/10", "https://a.b", "{?/me|/do} х"]) assert.equal(risky(l), false, l);
  assert.deepEqual(preview([{ title: "К", link: "https://i.a.com/x.png", hotkey: "Insert" }, 5])[0], { title: "К", folder: "", text: "", hotkey: "Insert", keeps: true, picture: true, host: "i.a.com" });
});
test("the rules of the server fall into four parts by their titles", () => {
  for (const [title, part] of [["Загальні правила", "general"], ["Правила крайм організацій", "crime"], ["Правила пограбування банку", "crime"], ["Правила викрадення держ. службовців", "crime"], ["Правила державних структур", "state"], ["Загальні правила держ. структур", "state"], ["Правила LSPD", "state"], ["Правила Discord", "other"], ["Правила торгівлі", "other"], ["Організація заходів", "other"]]) assert.equal(partOf(title), part, title);
});
test("nothing is installed with the rights of a Windows administrator", () => { assert.equal(startUpdates({ packaged: true, elevated: true, busyAt: Date.now, onState() {}, beforeInstall() {} }).state.status, "elevated"); });

test("an article goes to the chat as words, never as a command", () => {
  assert.deepEqual(messagesOf("Стаття 1.\n\n Текст"), ["Стаття 1. Текст"]); assert.deepEqual(messagesOf(" \n"), []); assert.equal(messagesOf("слово ".repeat(400)), null);
  assert.deepEqual(messagesOf("//pay 5"), ["pay 5"]); assert.deepEqual(messagesOf("\u200b/pay {ім'я} {|} [пауза 5]"), ["pay (ім'я) (|) (пауза 5)"]);
  const long = messagesOf(`${"а".repeat(118)} /pay 5 /tp ${"б".repeat(300)}/x`); assert.ok(long.every((m) => m.length <= 120 && !m.startsWith("/")), long.join("|"));
  assert.ok(messagesOf(`${"/".repeat(3)}${"в".repeat(120)}/quit`).every((m) => !m.startsWith("/")));
});
test("a timer ends at its moment, and one that ran out while the program was closed is told once", () => {
  let now = 1000; const ended = [], all = [{ id: "a", title: "А", seconds: 10 }, { id: "b", title: "Б", seconds: 5, end: 500 }];
  const t = createTimers({ list: () => all, onEnd: (x, late) => ended.push([x.id, late]), onChange() {}, clock: () => now });
  t.tick(); assert.deepEqual(ended, [["b", 500]]); t.toggle("a"); assert.equal(all[0].end, 11_000); now = 10_999; t.tick(); assert.equal(ended.length, 1); now = 11_000; t.tick(); t.tick(); assert.deepEqual(ended[1], ["a", 0]); assert.equal(t.shown().at(-1).end, 0);
  now += 8001; t.tick(); assert.deepEqual(t.shown(), []); t.toggle("a"); t.toggle("a"); assert.equal(all[0].end, undefined);
});
test("the copy brings everything back, and nothing senseless comes with it", () => {
  const me = { binds: [{ id: "1", title: "А", folder: "", text: "привіт", hotkey: "F5", enter: true }, { id: "2", title: "К", folder: "", text: "", image: "x", hotkey: "F6" }], profile: { name: "І", badge: "7" }, notes: [{ id: "n", text: "справа", at: 5 }], stars: [{ book: "laws", id: "153", text: "Стаття" }], timers: [{ id: "t", title: "Т", seconds: 60, hotkey: "F7", end: 9 }] }, settings = { ...DEFAULTS, look: "day", text: 1.2 };
  const copy = JSON.parse(JSON.stringify(copyOf(me, settings))); assert.equal(copy.binds.length, 1); assert.ok(!("end" in copy.timers[0]) && !("games" in copy.settings));
  const other = { binds: [{ id: "9", title: "Моє фото", image: "y", hotkey: "F5" }], profile: {} }, there = { ...DEFAULTS }; assert.equal(takeCopy(other, there, copy), true);
  assert.deepEqual([other.binds.map((b) => [b.title, b.hotkey]), other.profile, other.notes, other.stars, other.timers.map((t) => t.hotkey), there.look, there.text], [[["А", ""], ["Моє фото", "F5"]], me.profile, me.notes, me.stars, ["F7"], "day", 1.2]);
  takeCopy(other, there, { ...copy, settings: { ...copy.settings, chatKey: ["T"] } }); assert.equal(typeof there.chatKey, "string");
  const before = structuredClone(there); for (const bad of [null, {}, { v: 2, binds: [] }, { v: 1 }]) assert.equal(takeCopy(other, there, bad), false); assert.deepEqual(there, before);
  takeCopy(other, there, { v: 1, binds: [{ text: "" }, 5, { text: "ок", hotkey: "Nope" }], settings: { size: 99, look: "x", wall: "url(x)", showKey: "", order: [1, "laws"], own: { day: { wall: "red" } }, saved: [{ name: "a", look: "zzz" }], mode: "?" }, timers: [{ seconds: -1 }], stars: [{ book: "__proto__" }] });
  assert.deepEqual([other.binds.filter((b) => !b.image).map((b) => [b.text, b.hotkey]), there.size, there.look, there.wall, there.showKey, there.order, there.own.day.wall, there.saved, there.mode, other.timers, other.stars], [[["ок", ""]], 1.4, "day", "", before.showKey, ["laws"], "", [], "type", [], []]);
});
