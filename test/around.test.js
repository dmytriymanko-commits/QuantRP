import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDue, isWeekDue } from "../src/laws.js";
import { NEWS } from "../src/news.js";
import { codeOf, createSite, keyOf, newSecret } from "../src/site.js";
import { ACTS, SERVER, SYSTEM, actOf, createJournal, movesOf, scrub } from "../src/journal.js";
import { EN } from "../ui/en.js";
import { CORNERS, LISTS, LOOKS, NAVS } from "../ui/looks.js";
import { T, setLang } from "../ui/lang.js";
import { openStore } from "../src/store.js";
import { PENS, WALLS, contrast, inkOn, interfaceValue, penOn } from "../ui/looks.js";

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
  assert.ok(!site.page(secret).includes(secret)); assert.match(site.page(secret), /\?key=[\w-]{43}$/);
  assert.equal(codeOf("a".repeat(43)), keyOf("a".repeat(43)).replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase());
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
