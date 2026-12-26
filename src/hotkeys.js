// Which keys send a bind: any key or mouse button, or any two pressed together. Nothing here touches Windows.
import { T } from "../ui/lang.js";

/** The browser's name of a key: our name (Electron's, where it has one) and the Windows virtual key. */
const KEYS = {
  ControlLeft: ["Ctrl", 0x11], ControlRight: ["Ctrl", 0x11], AltLeft: ["Alt", 0x12], AltRight: ["Alt", 0x12], ShiftLeft: ["Shift", 0x10], ShiftRight: ["Shift", 0x10],
  NumpadAdd: ["numadd", 0x6b], NumpadSubtract: ["numsub", 0x6d], NumpadMultiply: ["nummult", 0x6a], NumpadDivide: ["numdiv", 0x6f], NumpadDecimal: ["numdec", 0x6e],
  Insert: ["Insert", 0x2d], Delete: ["Delete", 0x2e], Home: ["Home", 0x24], End: ["End", 0x23], PageUp: ["PageUp", 0x21], PageDown: ["PageDown", 0x22],
  ArrowUp: ["Up", 0x26], ArrowDown: ["Down", 0x28], ArrowLeft: ["Left", 0x25], ArrowRight: ["Right", 0x27], Space: ["Space", 0x20],
  Backquote: ["`", 0xc0], Minus: ["-", 0xbd], Equal: ["=", 0xbb], BracketLeft: ["[", 0xdb], BracketRight: ["]", 0xdd], Backslash: ["\\", 0xdc], IntlBackslash: ["<", 0xe2],
  Semicolon: [";", 0xba], Quote: ["'", 0xde], Comma: [",", 0xbc], Period: [".", 0xbe], Slash: ["/", 0xbf],
  Tab: ["Tab", 0x09], CapsLock: ["CapsLock", 0x14], Backspace: ["Backspace", 0x08], Enter: ["Enter", 0x0d], NumpadEnter: ["Enter", 0x0d],
  ScrollLock: ["ScrollLock", 0x91], Pause: ["Pause", 0x13], NumLock: ["NumLock", 0x90],
  Mouse3: ["Mouse3", 0x04], Mouse4: ["Mouse4", 0x05], Mouse5: ["Mouse5", 0x06],
};
for (let i = 0; i < 26; i++) { const c = String.fromCharCode(65 + i); KEYS[`Key${c}`] = [c, 65 + i]; }
for (let i = 0; i < 10; i++) { KEYS[`Digit${i}`] = [String(i), 48 + i]; KEYS[`Numpad${i}`] = [`num${i}`, 0x60 + i]; }
for (let i = 1; i <= 24; i++) KEYS[`F${i}`] = [`F${i}`, 0x6f + i];

/** Our name of a key and its Windows number, for reading the keyboard. */
export const VIRTUAL = new Map([...Object.values(KEYS), ["Escape", 0x1b]]);
const MODIFIERS = ["Ctrl", "Alt", "Shift"];
const isModifier = (k) => MODIFIERS.includes(k);
export const partsOf = (hotkey) => hotkey ? hotkey.split(/\+(?=.)/) : [];

/** Windows itself can keep these from the game: a key nobody types with, or one pressed with Ctrl or Alt. All others the program watches for. */
export function isGlobal(hotkey) {
  const keys = partsOf(hotkey).filter((k) => !isModifier(k)), mods = partsOf(hotkey).filter(isModifier);
  if (keys.length !== 1 || !/^([A-Z0-9`=-]|num.+|F\d+|Insert|Delete|Home|End|PageUp|PageDown|Up|Down|Left|Right|Space)$/.test(keys[0])) return false;
  return /^(F\d+|num.+|Insert|Home|End|PageUp|PageDown)$/.test(keys[0]) || mods.includes("Ctrl") || mods.includes("Alt");
}

/** Turns pressed keys into one name, the same whichever was pressed first. `everywhere` asks for keys that also work outside the game. */
export function hotkeyFrom(codes, everywhere = false) {
  if (!Array.isArray(codes) || !codes.length) return {};
  if (codes.some((c) => /^Meta/.test(c))) return { error: T("Клавіша Windows зайнята системою.") };
  const names = [...new Set(codes.map((c) => Object.hasOwn(KEYS, c) ? KEYS[c][0] : ""))];
  if (names.includes("")) return { error: T("Цю кнопку планшет не розпізнає. Оберіть іншу.") };
  if (names.length > 2) return { error: T("Оберіть одну кнопку або дві разом.") };
  const hotkey = [...MODIFIERS.filter((m) => names.includes(m)), ...names.filter((k) => !isModifier(k)).sort()].join("+");
  if (["Alt+F4", "Alt+Space", "Alt+Tab"].includes(hotkey)) return { error: T("Це поєднання зайняте Windows.") };
  if (everywhere && !isGlobal(hotkey)) return { error: T("Для цієї дії підійде F1–F24, цифровий блок або будь-яка кнопка разом із Ctrl чи Alt.") };
  return { hotkey };
}

/** A hotkey that came with someone else's bind, or "" when it is not one. */
export function knownHotkey(hotkey) {
  const parts = partsOf(String(hotkey ?? ""));
  return parts.length <= 3 && new Set(parts).size === parts.length && parts.every((p) => p !== "Escape" && VIRTUAL.has(p)) ? parts.join("+") : "";
}
/** Ctrl, Alt and Shift first, as the program itself writes them. */
export const orderedHotkey = (hotkey) => { const p = partsOf(hotkey); return [...MODIFIERS.filter((m) => p.includes(m)), ...p.filter((k) => !isModifier(k)).sort()].join("+"); };
/** The key that opens the chat cannot send a bind: the game would open the chat too. */
export const opensChat = (hotkey, chatKey) => Boolean(hotkey) && !isGlobal(hotkey) && partsOf(hotkey).includes(chatKey);

const SILENCE = 30_000;
/**
 * Watches which keys are down and tells which hotkey was just pressed. While the player writes in the chat
 * it stays quiet: from the chat key until Enter or Escape.
 */
export function createWatcher() {
  let before = null, typing = false, touched = 0, waiting = new Map(); // a single key that is also half of a pair waits until it is let go
  return {
    /** The game has just come to the front: what is held already is not a press. */
    reset() { before = null; typing = false; waiting.clear(); },
    /** Whether the player is writing in the chat of the game. */
    typing: (now) => typing && now - touched <= SILENCE,
    /** A bind left its text in the chat for the player to finish. */
    chatLeftOpen(now) { typing = true; touched = now; },
    /** `down`: a set of names; `hotkeys`: all in use; `sending`: the program itself is pressing keys. */
    step(down, hotkeys, { chatKey, sending = false, now }) {
      const pressed = before ? [...down].filter((k) => !before.has(k)) : [], released = before ? [...before].filter((k) => !down.has(k)) : [];
      before = new Set(down);
      if (typing && now - touched > SILENCE) typing = false;
      if (pressed.length) touched = now;
      if (!sending) {
        if (typing) { if (pressed.includes("Enter") || pressed.includes("Escape")) typing = false; waiting.clear(); return ""; }
        if (pressed.includes(chatKey) && !down.has("Ctrl") && !down.has("Alt")) { typing = true; waiting.clear(); return ""; }
      }
      const able = sending ? hotkeys.filter((h) => !partsOf(h).some((k) => k === chatKey || k === "Enter")) : hotkeys;
      const groups = able.map((h) => [h, partsOf(h)]).filter(([, p]) => p.length > 1).sort((a, b) => b[1].length - a[1].length);
      for (const [hotkey, parts] of groups) {
        if (!parts.every((k) => down.has(k)) || !parts.some((k) => pressed.includes(k))) continue;
        for (const k of parts) waiting.delete(k);
        return hotkey;
      }
      for (const k of pressed) if (able.includes(k)) { if (!groups.some(([, p]) => p.includes(k))) return k; waiting.set(k, true); }
      for (const k of released) if (waiting.delete(k)) return k;
      return "";
    },
  };
}
