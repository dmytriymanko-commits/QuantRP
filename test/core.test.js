import test from "node:test";
import assert from "node:assert/strict";
import { STARTER, choicesOf, choose, cleanBind, fill, missing, ownFolders, withoutRank, steps } from "../src/binds.js";
import { createWatcher, hotkeyFrom, isGlobal, knownHotkey } from "../src/hotkeys.js";
import { addBinds, fileName, fromFile, readBinds, toFile } from "../src/bindfile.js";
import { download, publicLink, theirHotkey } from "../src/protocol.js";
import { hasFresh, visibleNews } from "../src/news.js";
import { inOrder, moved } from "../ui/order.js";
import { install, packed } from "../src/shop.js";
import { PLAIN, isWorn, keepInterface, useInterface, wear } from "../ui/looks.js";
import { createPictures, kindOf, spot } from "../src/pictures.js";
import { openStore } from "../src/store.js";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hits, snippet, wordsOf } from "../ui/find.js";
import { compare, diff } from "../src/diff.js";
import * as L from "../src/laws.js";
import { createSender } from "../src/sender.js";

const at = new Date(2026, 11, 5, 9, 7);
test("fills the profile, the time and any apostrophe", () => {
  assert.equal(fill("{ім’я}, {Жетон}, {час} {дата} {хтось}", { name: "Іван Коваль", badge: "77" }, at), "Іван Коваль, 77, 09:07 05.12.2026 {хтось}");
  assert.deepEqual(missing("{ім'я} {жетон} {час}", { badge: "7" }), ["ім'я"]);
  assert.equal(withoutRank("Вітаю, {посада} {ім'я}, жетон 7", "сержант $&"), "Вітаю, сержант $& {ім'я}, жетон 7");
  const gone = (t) => withoutRank(t);
  assert.deepEqual(["Вітаю, {посада} {ім'я}, жетон", "{посада}, {ім'я}", "Це {ім'я}, {Посада}.\nдалі", "{ім'я}, {посада}", "я {посада}, чую", "{посада}\nпривіт", "без"].map(gone),
    ["Вітаю, {ім'я}, жетон", "{ім'я}", "Це {ім'я}.\nдалі", "{ім'я}", "я чую", "\nпривіт", "без"]);
  assert.equal(cleanBind({ text: "Я {посада} {ім'я}" }).bind.text, "Я {ім'я}"); assert.ok(!STARTER.some((b) => /посада/.test(b.text)));
});
test("splits a bind into messages and pauses", () => {
  assert.deepEqual(steps("/me стоїть\n\n[пауза 1,5]\n  добре  "), [{ say: "/me стоїть" }, { wait: 1500 }, { say: "добре" }]);
});
test("takes any key or any two together, and names them the same in any order", () => {
  const name = (...codes) => hotkeyFrom(codes).hotkey;
  assert.equal(name("Digit1", "AltLeft"), "Alt+1"); assert.equal(name("Numpad7"), "num7"); assert.equal(name("KeyE"), "E"); assert.equal(name("ShiftLeft"), "Shift");
  assert.equal(name("KeyR", "KeyE"), "E+R"); assert.equal(name("KeyE", "KeyR"), "E+R"); assert.equal(name("Mouse4", "ControlRight"), "Ctrl+Mouse4"); assert.equal(name("Equal"), "=");
  for (const k of [["AltLeft", "F4"], ["MetaLeft"], ["Escape"], ["constructor"], ["KeyA", "KeyB", "KeyC"]]) assert.ok(hotkeyFrom(k).error, k.join());
  assert.ok(hotkeyFrom(["KeyE"], true).error); assert.equal(hotkeyFrom(["F9"], true).hotkey, "F9");
  assert.deepEqual(["Alt+1", "F5", "Ctrl+Shift+Q", "Shift+F5", "num1"].map(isGlobal), Array(5).fill(true));
  assert.deepEqual(["E", "E+R", "Shift+W", "Delete", "Alt", "Alt+Mouse4", "Alt+["].map(isGlobal), Array(7).fill(false));
  assert.equal(knownHotkey("Ctrl+Shift+Q"), "Ctrl+Shift+Q");
  for (const bad of ["E+E", "Escape", "x", "A+B+C+D", {}, null]) assert.equal(knownHotkey(bad), "");
});
test("watches for the keys Windows does not hold", () => {
  const keys = ["E", "E+R", "Q", "Alt", "Alt+1"]; let w, now = 0;
  const go = (...downs) => downs.map((d) => w.step(new Set(d ? d.split(" ") : []), keys, { chatKey: "T", now: ++now, sending: go.sending }));
  const fresh = () => { w = createWatcher(); go(""); };
  fresh(); assert.deepEqual(go("Q", "Q", ""), ["Q", "", ""], "fires once, at once");
  fresh(); assert.deepEqual(go("W", "W Q", "W"), ["", "Q", ""], "walking does not get in the way");
  fresh(); assert.deepEqual(go("E", "", "E", "E R", "R", ""), ["", "E", "", "E+R", "", ""], "half of a pair waits until it is let go");
  fresh(); assert.deepEqual(go("Alt", "Alt 1", "Alt", ""), ["", "Alt+1", "", ""]);
  fresh(); assert.deepEqual(go("T", "", "Q", "", "Enter", "", "Q"), ["", "", "", "", "", "", "Q"], "silent while the player writes");
  fresh(); go("T", ""); now += 60_000; assert.deepEqual(go("Q"), ["Q"], "a chat closed some other way does not silence it for good");
  w = createWatcher(); assert.deepEqual(go("Q", "", "Q"), ["", "", "Q"], "a key held while the game opens is not a press");
  fresh(); go.sending = true; assert.deepEqual(go("T", "Enter", "", "Q"), ["", "", "", "Q"], "its own typing opens no chat, and the bind can be stopped"); go.sending = false;
});
test("a set from the shop comes as one folder and never takes a busy key", () => {
  const mineBinds = [{ id: "a", folder: "Мої", title: "Моє", text: "х", hotkey: "Q", enter: true }];
  const set = { id: 7, title: "Патруль", binds: [{ title: "А", text: "/me раз", hotkey: "Q" }, { title: "Б", text: "/me два", hotkey: "E+R", enter: false }, { title: "В", text: "три", hotkey: "T" }, { title: "Г", text: "4", hotkey: "E+R" }, { title: "порожній", text: "[пауза 1]" }] };
  const opts = { taken: { Q: "«Моє»" }, chatKey: "T" }, one = install(mineBinds, set, opts);
  assert.deepEqual([one.added, one.lost, one.folder], [4, 3, "Патруль"]);
  assert.deepEqual(one.binds.map((b) => [b.folder, b.hotkey, b.enter]), [["Мої", "Q", true], ["Патруль", "", true], ["Патруль", "E+R", false], ["Патруль", "", true], ["Патруль", "", true]]);
  const two = install(one.binds, set, { ...opts, taken: { Q: "«Моє»", "E+R": "«Б»" } });
  assert.equal(two.binds.length, 5, "the second time it replaces its own copy"); assert.equal(two.binds[2].hotkey, "E+R");
  assert.deepEqual(packed(two.binds, ["Мої"]), [{ folder: "Мої", title: "Моє", text: "х", hotkey: "Q", enter: true }]);
});
test("binds go to a file and come back", () => {
  const binds = [{ id: "a", folder: "Мої", title: "Моє", text: "х", hotkey: "Q", enter: true, from: 7 }, { id: "b", folder: "Рація", title: "Б", text: "/me два", hotkey: "E+R", enter: false }];
  const opts = { taken: {}, chatKey: "T" }, file = toFile(binds), back = fromFile(`\uFEFF${file}`, [], opts);
  assert.deepEqual(back.binds.map(({ id, ...b }) => b), [{ folder: "Мої", title: "Моє", text: "х", hotkey: "Q", enter: true }, { folder: "Рація", title: "Б", text: "/me два", hotkey: "E+R", enter: false }]);
  const old = JSON.stringify({ app: "Dodatok", kind: "binds", version: 1, binds: [{ folder: "Мої", title: "Моє", text: "х", hotkey: "Q", enter: true }] }); assert.equal(fromFile(old, [], opts).added, 1, "files of earlier versions open");
  assert.ok(!file.includes("from")); assert.equal(JSON.parse(toFile(binds, "Рація")).sets.length, 1);
  const again = fromFile(file, binds, opts); assert.deepEqual([again.added, again.skipped, again.binds.length], [0, 2, 2], "nothing doubles");
  const busy = fromFile(JSON.stringify([{ text: "а", hotkey: "Q" }, { text: "б", hotkey: "T" }, { text: 5 }, null, { text: "в", hotkey: { x: 1 } }]), binds, { ...opts, taken: { Q: "«Моє»" } });
  assert.deepEqual([busy.added, busy.lost], [3, 2]);
  for (const bad of ["{", "null", "5", "{}", "[]", '{"binds":[{}]}', JSON.stringify(Array(501).fill({ text: "а" }))]) assert.ok(fromFile(bad, binds, opts).error, bad.slice(0, 20));
  assert.equal(fileName('A/B: "1"'), "Dodatok A B 1.protocol");
});
test("finds words, numbers and signs", () => {
  const at = (text, q) => hits(text, wordsOf(q)).map(([a, b]) => text.slice(a, b));
  assert.deepEqual(at("Штраф $5.000 або 5 000 доларів", "5000"), ["5.000", "5 000"]); assert.deepEqual(at("Штраф $5.000", "$5"), ["$5"]);
  assert.deepEqual(at("Стаття 18.2 і 8.2", "8.2"), ["8.2"]); assert.deepEqual(at("50% (п. 1)", "%"), ["%"]); assert.deepEqual(at("а.б*в", "*"), ["*"]);
  assert.deepEqual(at("Обов’язок ОФІЦЕРА", "офіцера обов'я"), ["Обов’я", "ОФІЦЕРА"]); assert.deepEqual(at("офіцер", "офіцер суд"), []);
  const cut = snippet(`${"слово ".repeat(60)}арешт ${"кінець ".repeat(40)}`, wordsOf("арешт"));
  assert.deepEqual(cut.filter(([h]) => h), [[true, "арешт"]]); assert.ok(cut.map(([, t]) => t).join("").length < 140);
  assert.equal(snippet("коротко про арешт", wordsOf("арешт")).map(([, t]) => t).join(""), "коротко про арешт");
});
test("checks a bind before saving", () => {
  assert.ok(cleanBind({ text: " \n[пауза 2]" }).error);
  assert.match(cleanBind({ text: "а", hotkey: "F5" }, { F5: "Рація" }).error, /Рація/);
  assert.deepEqual(cleanBind({ id: "1", text: "привіт" }).bind, { id: "1", title: "привіт", folder: "", text: "привіт", hotkey: "", enter: true });
  const keys = STARTER.map((b) => b.hotkey).filter(Boolean);
  assert.equal(new Set(keys).size, keys.length);
});

test("marks only the changed words", () => {
  assert.deepEqual(compare(["Стаття 1", "Штраф $5.000 або арешт.", "Кінець"], ["Стаття 1", "Штраф $7.000 або арешт.", "Кінець"]),
    [[["=", "Стаття 1"]], [["=", "Штраф $"], ["-", "5"], ["+", "7"], ["=", ".000 або арешт."]], [["=", "Кінець"]]]);
});
test("shows added and removed paragraphs whole", () => {
  assert.deepEqual(compare(["а", "старе слово"], ["а", "цілком інший рядок"]), [[["=", "а"]], [["+", "цілком інший рядок"]], [["-", "старе слово"]]]);
});
test("a comparison always gives back both texts", () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    const make = () => Array.from({ length: rnd(9) }, () => Array.from({ length: 1 + rnd(6) }, () => "абвг"[rnd(4)] + rnd(3)).join(" "));
    const a = make(), b = make(), side = (skip) => compare(a, b).map((p) => p.filter(([k]) => k !== skip).map(([, v]) => v).join("")).filter(Boolean);
    assert.deepEqual(side("-"), b);
    assert.deepEqual(side("+").sort(), [...a].sort());
    assert.deepEqual(diff(a, b).filter(([k]) => k !== "+").map(([, v]) => v), a);
  }
});

const law = (id, ...text) => ({ id, title: `Кодекс ${id}`, url: "u", text });
test("the first reading marks nothing, a change stays marked until read", () => {
  const laws = L.emptyLaws();
  assert.equal(L.put(laws, law("1", "а", "б")), ""); L.finish(laws, ["1"], 10);
  assert.equal(L.read(laws, "1").changes, 0);
  assert.equal(L.put(laws, law("1", "а", "в"), 20), "changed");
  assert.equal(L.put(laws, law("1", "а", "в"), 30), "", "one change is announced once");
  assert.equal(L.list(laws)[0].kind, "changed");
  assert.equal(L.put(laws, law("1", "г", "в"), 40), "changed");
  assert.deepEqual(laws.topics["1"].seen, ["а", "б"], "compared with what was read, not with the last check");
  L.acknowledge(laws, "1");
  assert.equal(L.list(laws)[0].kind, ""); assert.equal(L.read(laws, "1").changes, 0);
});
test("a change that was taken back is no longer marked", () => {
  const laws = L.emptyLaws(); L.put(laws, law("1", "а")); L.finish(laws, ["1"]);
  L.put(laws, law("1", "б")); assert.equal(L.put(laws, law("1", "а")), ""); assert.equal(L.list(laws)[0].kind, "");
});
test("new and removed laws", () => {
  const laws = L.emptyLaws(); L.put(laws, law("1", "а")); L.finish(laws, ["1"]);
  assert.equal(L.put(laws, law("2", "б")), "new"); assert.equal(L.read(laws, "2").kind, "new");
  assert.deepEqual(L.finish(laws, ["2"]), [], "one miss is not enough");
  assert.deepEqual(L.finish(laws, ["2"]), ["Кодекс 1"]); assert.deepEqual(L.finish(laws, ["2"]), []);
  assert.equal(L.read(laws, "1").kind, "gone"); L.acknowledge(laws, "1"); assert.equal(laws.topics["1"], undefined);
  assert.throws(() => L.put(laws, law("2")));
  assert.deepEqual(laws.topics["2"].now, ["б"]);
});
test("searches every law", () => {
  const laws = L.emptyLaws(); L.put(laws, law("1", "Обов'язок офіцера", "інше")); 
  const r = L.search(laws, "обов’язок ОФІЦЕРА"); assert.equal(r.found[0].at, 0); assert.deepEqual([r.total, r.counts], [1, { 1: 1 }]); assert.equal(L.search(laws, "  ").total, 0);
});

function rig(over = {}) {
  const log = []; let clock = 0, game = true;
  const sender = createSender({ sleep: async (ms) => { clock += ms; await null; }, onState: (s) => log.push(["state", s.id, s.problem]), keyboard: {
    inGame: () => game, releaseModifiers: async () => {}, press: (k) => log.push(k), write: async (t) => { log.push(t); over.after?.(t, sender, (v) => (game = v)); },
  } });
  return { log, sender, clock: () => clock };
}
const set = { chatKey: "T", openDelay: 100, lineDelay: 1000, mode: "type" };
const bind = (id, text, enter = true) => ({ id, text, enter });
test("opens the chat, types and sends every line", async () => {
  const r = rig(); await r.sender.send(bind("1", "раз\nдва"), {}, set);
  assert.deepEqual(r.log.filter((x) => typeof x === "string"), ["T", "раз", "Enter", "T", "два", "Enter"]);
  assert.ok(r.clock() >= 1000 && r.clock() < 2000);
});
test("without Enter it leaves the text in the chat", async () => {
  const r = rig(); await r.sender.send(bind("1", "раз\nдва", false), {}, set);
  assert.deepEqual(r.log.filter((x) => typeof x === "string"), ["T", "раз"]);
});
test("stops when the game goes away and when the bind is pressed again", async () => {
  const a = rig({ after: (_, __, game) => game(false) });
  assert.match(await a.sender.send(bind("1", "раз\nдва"), {}, set), /зупинився/); assert.ok(!a.log.includes("два"));
  const b = rig({ after: (_, s) => void s.send(bind("1", "раз\nдва"), {}, set) });
  await b.sender.send(bind("1", "раз\nдва"), {}, set); assert.ok(!b.log.includes("два")); assert.equal(b.sender.running(), null);
});
test("another bind takes the place of the running one", async () => {
  let second; const r = rig({ after: (t, s) => { if (t === "раз") second = s.send(bind("2", "інше"), {}, set); } });
  await r.sender.send(bind("1", "раз\nдва"), {}, set); await second;
  assert.ok(!r.log.includes("два")); assert.ok(r.log.includes("інше"));
});

test("each look remembers its changes, and a saved interface comes back whole", () => {
  const s = { ...PLAIN, look: "", size: 1, opacity: 1, text: 1, icons: 1, wall: "#123456", nav: "rail" };
  wear(s, "ember"); assert.equal(s.wall, "#123456", "choosing the same look again loses nothing");
  wear(s, "neon"); assert.deepEqual([s.look, s.wall, s.nav], ["neon", "", ""]);
  s.pen = "#ffffff"; s.text = 1.2; wear(s, "ember"); assert.deepEqual([s.wall, s.nav, s.pen], ["#123456", "rail", ""]);
  assert.equal(keepInterface(s, " Нічний "), "Нічний"); assert.equal(keepInterface(s, ""), "Жар 1"); assert.ok(isWorn(s, s.saved[0]));
  s.text = .9; wear(s, "day"); assert.ok(!isWorn(s, s.saved[0]));
  assert.ok(useInterface(s, "Нічний")); assert.deepEqual([s.look, s.wall, s.text], ["ember", "#123456", 1.2]); assert.ok(!useInterface(s, "нема"));
  keepInterface(s, "Нічний"); assert.equal(s.saved.length, 2);
  for (let i = 0; i < 10; i++) assert.ok(keepInterface(s, "")); assert.equal(keepInterface(s, "ще"), ""); assert.ok(keepInterface(s, "Нічний"));
});
test("what was saved is there after a restart, even when the file is spoiled", () => {
  const file = join(mkdtempSync(join(tmpdir(), "store-")), "a", "binder.json"), open = () => openStore(file, () => ({ settings: {} }));
  const one = open(); one.data.settings.look = "neon"; one.save();
  assert.equal(open().data.settings.look, "neon");
  writeFileSync(file, "\0\0\0"); const two = open(); assert.equal(two.data.settings.look, "neon"); two.save();
  assert.equal(open().data.settings.look, "neon");
  let trouble; writeFileSync(join(file, "../x"), ""); openStore(join(file, "../x/y.json"), () => ({}), (e) => (trouble = e)).save(); assert.ok(trouble);
});

test("sections keep the person's order, and a new one comes last", () => {
  const nav = [["binder"], ["laws"], ["fresh"]], ids = (l) => l.map(([id]) => id).join();
  assert.equal(ids(inOrder(nav)), "binder,laws,fresh"); assert.equal(ids(inOrder(nav, ["laws", "gone", "binder"])), "laws,binder,fresh");
  assert.deepEqual([moved([1, 2, 3], 0, 2), moved([1, 2, 3], 2, 0), moved([1, 2, 3], 0, 1)], [[2, 3, 1], [3, 1, 2], [2, 1, 3]]);
});
test("an entry taken away lights no lamp", () => {
  const all = ["3", "2", "1"].map((version) => ({ version })), seen = (hidden, read) => hasFresh(visibleNews(hidden, all), read, all);
  assert.deepEqual([seen([], "3"), seen([], "2"), seen([], ""), seen(["3"], "3"), seen(["3"], "2"), seen(["3"], "1"), seen(["1", "2", "3"], "")], [false, true, true, false, false, true, false]);
});

test("only the categories a person made stay, and no bind is lost", () => {
  const b = (folder, title, from) => ({ folder, title, ...(from ? { from } : {}) }), names = (l) => ownFolders(l).map((x) => x.folder);
  assert.deepEqual(names([b("LSPD", "Кайданки"), b("Мої", "Щось"), b("Патруль", "А"), b("Рація", "Кайданки", 4)]), ["", "", "Патруль", "Рація"]);
  assert.deepEqual(names([b("LSPD", "Кайданки"), b("LSPD", "Моє"), b("Загальні", "Рація")]), ["LSPD", "LSPD", ""]);
  assert.ok(STARTER.every((x) => x.folder === ""));
});

test("the marks work in English too", () => {
  assert.equal(fill("{name}, {badge}", { name: "Ann", badge: "7" }), "Ann, 7"); assert.deepEqual(missing("{badge}", {}), ["жетон"]);
  assert.deepEqual(steps("a\n[pause 2]\nb")[1], { wait: 2000 });
});

test("a bind may show a picture instead of writing", async () => {
  const pics = createPictures(join(mkdtempSync(join(tmpdir(), "pics-")), "pictures")), png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const id = pics.put(png); assert.match(id, /^[0-9a-f]{32}\.png$/); assert.equal(pics.put(png), id); assert.ok(pics.has(id)); assert.deepEqual(pics.read(id), png);
  assert.equal(pics.put(Buffer.from("just words")), ""); assert.equal(pics.read("../binder.json"), null);
  for (const [head, kind] of [["GIF89a", "gif"], ["\xff\xd8\xff\xe0", "jpg"], ["RIFF0000WEBP", "webp"], ["BM", "bmp"], ["\0\0\0\x1cftypavif", "avif"], ["\0\0\0\x1cftypheic", ""], ["<?xml version='1.0'?>\n<svg xmlns=''/>", "svg"], ["<html>", ""]]) assert.equal(kindOf(Buffer.from(head, "latin1")), kind, head);
  assert.ok(cleanBind({ image: "" }).error); assert.ok(cleanBind({ image: "../../x.png" }).error);
  const { bind } = cleanBind({ image: id, title: "Карта", hotkey: "F6", place: 99, scale: 7, text: "зайве" });
  assert.deepEqual([bind.text, bind.place, bind.scale], ["", 4, 1]);
  const word = { folder: "", title: "Слово", text: "х", hotkey: "", enter: true };
  assert.equal(packed([{ ...bind, id: "1" }, word], [""]).length, 1, "pictures do not go to the shop");
  const other = createPictures(join(mkdtempSync(join(tmpdir(), "pics-")), "pictures")), file = toFile([{ ...bind, id: "1" }, word], "", pics), opts = { taken: {}, chatKey: "T", pictures: other };
  const come = async (f, have = []) => { const { list } = readBinds(f); for (const b of list) if (b.link) b.picture = await download(b.link, () => assert.fail("no network")); return addBinds(list, have, opts); };
  const got = await come(file); assert.equal(got.added, 2); assert.deepEqual([got.binds[0].image, got.binds[0].hotkey, got.binds[0].scale], [id, "F6", 1]); assert.ok(other.has(id));
  assert.equal((await come(file, got.binds)).skipped, 2); assert.equal(fromFile(JSON.stringify([{ text: "", picture: "AAAA" }, { text: "а" }]), [], opts).added, 1);
  assert.deepEqual(spot({ x: 100, y: 0, width: 1000, height: 600 }, 8, .5), { x: 600, y: 300, width: 500, height: 300 });
  other.tidy(id); assert.ok(other.has(id)); other.tidy("nothing"); assert.ok(!other.has(id));
});

test("a .protocol file of another binder comes over whole, and what cannot is named", async () => {
  const item = (o) => ({ type: "bind", label: "А", text: "/me раз", hotkey: "", autoSend: true, trigger: "press", imageSrc: "", ...o });
  const file = JSON.stringify({ format: "protocol-binds", version: 1, triggers: [], sets: [{ name: "Патруль", items: [
    { type: "divider", label: "Основне", text: "" }, item({ schedulable: true, hotkey: "ctrl+5" }), item({ label: "Б", text: "до {?LSPD|FIB} | {|} кінець", autoSend: false, hotkey: "Fn+Q" }),
    { type: "divider", label: "Шпаргалки" }, { type: "cheat", label: "КК", hotkey: "PgUp", imageSrc: "https://i.example.com/a.png", cheatPosition: "top-left", cheatOpacity: 90 }, { type: "macro" }, null] }] });
  const { list, left } = readBinds(file);
  assert.deepEqual(list.map((b) => [b.folder, b.group, b.title, b.hotkey]), [["Патруль", "Основне", "А", "Ctrl+5"], ["Патруль", "Основне", "Б", ""], ["Патруль", "Шпаргалки", "КК", "PageUp"]]);
  assert.deepEqual([list[1].enter, list[2].place, list[2].opacity], [false, 0, 0.9]);
  assert.deepEqual(left, ["надсилання за розкладом: 1", "невідомі клавіші: 1", "записи невідомого виду: 2"]);
  const pics = createPictures(join(mkdtempSync(join(tmpdir(), "pics-")), "p")), opts = { taken: {}, chatKey: "T", pictures: pics };
  const some = addBinds(list, [], opts); assert.equal(some.added, 2, "a picture that did not come is not added");
  list[2].picture = Buffer.from("GIF89a..."); const more = addBinds(list, some.binds, opts); assert.deepEqual([more.added, more.skipped], [1, 2]);
  assert.deepEqual([more.binds[2].group, more.binds[2].opacity, more.binds[2].hotkey], ["Шпаргалки", 0.9, "PageUp"]);
  assert.deepEqual(readBinds(toFile(more.binds, "", pics)).list.map((b) => b.group), ["Основне", "Основне", "Шпаргалки"]);
  assert.deepEqual([more.binds[0].flags, more.binds[2].link], [["schedulable"], "https://i.example.com/a.png"]);
  const again = JSON.parse(toFile(more.binds, "", pics)), was = JSON.parse(file).sets[0].items;
  assert.deepEqual(again.sets[0].items.map((i) => [i.type, i.label]), was.slice(0, 5).map((i) => [i.type, i.label]));
  assert.deepEqual([again.format, again.version, again.triggers, again.sets[0].items[1].schedulable, again.sets[0].items[4].imageSrc, again.sets[0].items[4].hotkey, again.sets[0].items[4].cheatPosition, again.sets[0].items[4].cheatOpacity], ["protocol-binds", 1, [], true, "https://i.example.com/a.png", "PgUp", "top-left", 90]);
  for (const [theirs, ours] of [["Ins", "Insert"], ["Home", "Home"], ["PgDn", "PageDown"], ["Q+Ctrl", "Ctrl+Q"], ["Numpad 5", "num5"], ["Чох", ""]]) assert.equal(theirHotkey(theirs), ours, theirs);
  for (const bad of ["http://a.com/x", "https://127.0.0.1/x", "https://localhost/x", "https://router.lan/x", "https://[::1]/x", "https://a.com:8080/x", "https://u:p@a.com/x", "file:///c:/x", "nonsense", "https://2130706433/x"]) assert.equal(publicLink(bad), "", bad);
  assert.equal(publicLink("https://i.ibb.co/a/b.png"), "https://i.ibb.co/a/b.png");
  assert.equal(await download("https://127.0.0.1/x", () => assert.fail("must not ask")), null);
  assert.equal((await download("https://a.com/x", async () => new Response("GIF89a"))).toString(), "GIF89a");
  assert.equal(await download("https://a.com/x", async () => new Response("no", { status: 404 })), null);
});
test("a choice is made before sending, and the cursor goes where the text asks", async () => {
  const text = "/d to {?LSPD|FIB|EMS} о {?12|13}:{?00|15}"; assert.deepEqual(choicesOf(text), [["LSPD", "FIB", "EMS"], ["12", "13"], ["00", "15"]]);
  assert.equal(choose(text, [1, 1, 9]), "/d to FIB о 13:00"); assert.deepEqual(choicesOf("{час} {|}"), []);
  assert.deepEqual(steps("/do Вага: {|}г."), [{ say: "/do Вага: г.", back: 2 }]); assert.deepEqual(steps("кінець {|}"), [{ say: "кінець " }]);
  const r = rig(); await r.sender.send(bind("1", "Вага: {|}г.", false), {}, set);
  assert.deepEqual(r.log.filter((x) => typeof x === "string"), ["T", "Вага: г.", "Left", "Left"]);
});
