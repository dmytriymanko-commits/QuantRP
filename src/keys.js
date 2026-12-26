// Everything that talks to Windows directly: which window is in front, and pressing keys in it.
import koffi from "koffi";
import { basename } from "node:path/win32";
import { setTimeout as sleep } from "node:timers/promises";
import { VIRTUAL, partsOf } from "./hotkeys.js";

const user = koffi.load("user32.dll"), kernel = koffi.load("kernel32.dll"), adv = koffi.load("advapi32.dll");
const GetForegroundWindow = user.func("intptr_t __stdcall GetForegroundWindow()");
const SetForegroundWindow = user.func("bool __stdcall SetForegroundWindow(intptr_t)");
const IsWindow = user.func("bool __stdcall IsWindow(intptr_t)");
const IsIconic = user.func("bool __stdcall IsIconic(intptr_t)");
const ShowWindow = user.func("bool __stdcall ShowWindow(intptr_t, int)");
const GetWindowThreadProcessId = user.func("uint32_t __stdcall GetWindowThreadProcessId(intptr_t, void*)");
const SendInput = user.func("uint32_t __stdcall SendInput(uint32_t, void*, int)");
const MapVirtualKeyW = user.func("uint32_t __stdcall MapVirtualKeyW(uint32_t, uint32_t)");
const GetAsyncKeyState = user.func("int16_t __stdcall GetAsyncKeyState(int)");
const OpenProcess = kernel.func("intptr_t __stdcall OpenProcess(uint32_t, bool, uint32_t)");
const CloseHandle = kernel.func("bool __stdcall CloseHandle(intptr_t)");
const QueryFullProcessImageNameW = kernel.func("bool __stdcall QueryFullProcessImageNameW(intptr_t, uint32_t, void*, void*)");
const OpenProcessToken = adv.func("bool __stdcall OpenProcessToken(intptr_t, uint32_t, void*)");
const GetTokenInformation = adv.func("bool __stdcall GetTokenInformation(intptr_t, int, void*, uint32_t, void*)");

const VIRTUALS = [...VIRTUAL];
const UP = 2, UNICODE = 4, EXTENDED = 1;
const INPUT = 40; // sizeof(INPUT) on 64-bit Windows
/** The bytes of keyboard INPUT structures. */
export function inputs(events) {
  const b = Buffer.alloc(INPUT * events.length);
  events.forEach(({ vk = 0, scan = 0, flags = 0 }, i) => {
    b.writeUInt32LE(1, i * INPUT); b.writeUInt16LE(vk, i * INPUT + 8); b.writeUInt16LE(scan, i * INPUT + 10); b.writeUInt32LE(flags, i * INPUT + 12);
  });
  return b;
}
export const send = (events) => {
  if (SendInput(events.length, inputs(events), INPUT) !== events.length) throw new Error("Windows did not accept the keys");
};
const VK = { Enter: 0x0d, Ctrl: 0x11, Left: 0x25 };
const code = (key) => VK[key] ?? key.toUpperCase().charCodeAt(0);
// Games read scan codes, ordinary windows read virtual keys, so both are given.
export const event = (key, up) => ({ vk: code(key), scan: MapVirtualKeyW(code(key), 0), flags: (up ? UP : 0) | (key === "Left" ? EXTENDED : 0) });
const MODIFIERS = [[0xa0, 0], [0xa1, 0], [0xa2, 0], [0xa3, EXTENDED], [0xa4, 0], [0xa5, EXTENDED], [0x5b, EXTENDED], [0x5c, EXTENDED]];
const held = () => MODIFIERS.filter(([vk]) => GetAsyncKeyState(vk) & 0x8000);

function pidOf(hwnd) { const b = Buffer.alloc(4); GetWindowThreadProcessId(hwnd, b); return b.readUInt32LE(); }
const names = new Map();
function exeOf(pid) {
  if (names.has(pid)) return names.get(pid);
  const h = OpenProcess(0x1000, false, pid);
  if (!h) return "";
  const text = Buffer.alloc(2048), size = Buffer.alloc(4); size.writeUInt32LE(1024);
  const ok = QueryFullProcessImageNameW(h, 0, text, size);
  CloseHandle(h);
  const name = ok ? basename(text.toString("utf16le", 0, size.readUInt32LE() * 2)) : "";
  if (names.size > 200) names.clear(); // process numbers are reused
  if (name) names.set(pid, name);
  return name;
}
/** Windows ignores keys sent from an ordinary program to one that runs as administrator. */
function elevated(pid) {
  const h = OpenProcess(0x1000, false, pid);
  if (!h) return true;
  const token = Buffer.alloc(8);
  const ok = OpenProcessToken(h, 8, token);
  CloseHandle(h);
  if (!ok) return true;
  const t = token.readBigInt64LE(), value = Buffer.alloc(4), size = Buffer.alloc(4);
  const read = GetTokenInformation(t, 20, value, 4, size);
  CloseHandle(t);
  return !read || value.readUInt32LE() !== 0;
}

export function createKeyboard({ games, clipboard }) {
  let game; // the last game window that was in front
  const isGame = (name) => games().some((g) => g.toLowerCase() === name.toLowerCase());
  const front = () => {
    const hwnd = GetForegroundWindow();
    if (!hwnd) return {};
    const pid = pidOf(hwnd);
    return { hwnd, pid, name: exeOf(pid) };
  };
  const self = elevated(process.pid);
  const inGame = () => {
    const f = front();
    if (!f.name || !isGame(f.name)) return false;
    if (game?.hwnd !== f.hwnd) game = { ...f, elevated: elevated(f.pid) };
    return true;
  };
  return {
    inGame, elevated: self,
    frontName: () => front().name ?? "",
    found: () => Boolean(game && IsWindow(game.hwnd)),
    /** The names of all keys and mouse buttons that are down now. */
    down: () => new Set(VIRTUALS.filter(([, vk]) => GetAsyncKeyState(vk) & 0x8000).map(([name]) => name)),
    needsAdmin: () => Boolean(game && IsWindow(game.hwnd) && game.elevated && !self),
    async focusGame() {
      if (!game || !IsWindow(game.hwnd)) return false;
      if (IsIconic(game.hwnd)) ShowWindow(game.hwnd, 9);
      SetForegroundWindow(game.hwnd);
      for (let i = 0; i < 20; i++) { if (inGame()) { await sleep(120); return true; } await sleep(40); }
      return false;
    },
    press(key) { send([event(key)]); send([event(key, true)]); },
    /** Waits until the fingers leave the keys of the bind, Ctrl, Alt and Shift, or lifts the last three for them. */
    async releaseModifiers(hotkey = "") {
      const own = partsOf(hotkey).map((k) => VIRTUAL.get(k)).filter(Boolean);
      // A letter that is still held would write itself into the chat.
      for (let i = 0; i < 150 && own.some((vk) => GetAsyncKeyState(vk) & 0x8000); i++) await sleep(20);
      for (let i = 0; i < 25 && held().length; i++) await sleep(20);
      const left = held();
      if (left.length) send(left.map(([vk, ext]) => ({ vk, scan: MapVirtualKeyW(vk, 0), flags: UP | ext })));
    },
    async write(text, mode) {
      if (mode === "paste") {
        const before = clipboard.readText();
        clipboard.writeText(text);
        send([event("Ctrl"), event("V")]); send([event("V", true), event("Ctrl", true)]);
        await sleep(150);
        clipboard.writeText(before);
        return;
      }
      for (let i = 0; i < text.length; i++) {
        const scan = text.charCodeAt(i);
        send([{ scan, flags: UNICODE }, { scan, flags: UNICODE | UP }]);
        // The game reads its messages once a frame; a long text sent at once loses letters.
        if (i % 4 === 3) await sleep(8);
      }
    },
  };
}
