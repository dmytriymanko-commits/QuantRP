import test from "node:test";
import assert from "node:assert/strict";
import { STARTER, cleanBind, fill, hotkeyFrom, missing, steps } from "../src/binds.js";
import { compare, diff } from "../src/diff.js";
import * as L from "../src/laws.js";
import { createSender } from "../src/sender.js";

const at = new Date(2026, 11, 5, 9, 7);
test("fills the profile, the time and any apostrophe", () => {
  assert.equal(fill("{посада} {ім’я}, {Жетон}, {час} {дата} {хтось}", { name: "Іван Коваль", rank: "сержант", badge: "77" }, at), "сержант Іван Коваль, 77, 09:07 05.12.2026 {хтось}");
  assert.deepEqual(missing("{ім'я} {посада} {час}", { rank: "x" }), ["ім'я"]);
});
test("splits a bind into messages and pauses", () => {
  assert.deepEqual(steps("/me стоїть\n\n[пауза 1,5]\n  добре  "), [{ say: "/me стоїть" }, { wait: 1500 }, { say: "добре" }]);
});
test("takes safe hotkeys and explains the others", () => {
  assert.equal(hotkeyFrom({ code: "Digit1", altKey: true }).hotkey, "Alt+1");
  assert.equal(hotkeyFrom({ code: "Numpad7" }).hotkey, "num7");
  assert.equal(hotkeyFrom({ code: "KeyQ", ctrlKey: true, shiftKey: true }).hotkey, "Ctrl+Shift+Q");
  assert.deepEqual(hotkeyFrom({ code: "AltLeft", altKey: true }), {});
  for (const k of [{ code: "KeyW" }, { code: "KeyW", shiftKey: true }, { code: "F4", altKey: true }, { code: "Escape" }]) assert.ok(hotkeyFrom(k).error);
});
test("checks a bind before saving", () => {
  assert.ok(cleanBind({ text: " \n[пауза 2]" }).error);
  assert.match(cleanBind({ text: "а", hotkey: "F5" }, { F5: "Рація" }).error, /Рація/);
  assert.deepEqual(cleanBind({ id: "1", text: "привіт" }).bind, { id: "1", title: "привіт", folder: "Мої", text: "привіт", hotkey: "", enter: true });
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
  assert.equal(L.search(laws, "обов’язок ОФІЦЕРА")[0].at, 0); assert.equal(L.search(laws, "  ").length, 0);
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
