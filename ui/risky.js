/** Whether a line of a bind is a command of the game other than the usual /me and /do, also inside a choice. */
export const risky = (line) => /(?:^|\{\?|\||\})\s*\/(?!(?:me|do)(?![\w-]))/i.test(line.replace(/\p{Cf}/gu, "").trim());
