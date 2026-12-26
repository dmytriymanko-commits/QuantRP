/** Keys a player presses all the time: letters, digits, space, arrows and the like. Alone or with Shift they would send binds by accident. */
const QUIET = /^(F\d{1,2}|num.+|Insert|Home|End|PageUp|PageDown|Delete|Pause|ScrollLock|Mouse\d+)$/;
export const safeKey = (hotkey) => { const parts = hotkey.split(/\+(?=.)/); return parts.some((k) => QUIET.test(k)) || (parts.length > 1 && parts.some((k) => k === "Ctrl" || k === "Alt")); };
