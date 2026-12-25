import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NEWS } from "../src/news.js";
import { codeOf, createSite, keyOf, newSecret } from "../src/site.js";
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
