// Where there is no Windows the tablet still opens, but nothing reaches a game.
export const createKeyboard = () => ({ inGame: () => false, frontName: () => "", found: () => false, down: () => new Set(), needsAdmin: () => false, focusGame: async () => false, press() {}, releaseModifiers: async () => {}, write: async () => {} });
