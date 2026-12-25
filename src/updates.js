// New versions come from GitHub Releases. They download by themselves and are installed
// when the person agrees, when the program closes, or when nobody has been using it for a while.
import updater from "electron-updater";

const CHECK = 10 * 60_000, IDLE = 5 * 60_000;
export function startUpdates({ packaged, busyAt, onState, beforeInstall }) {
  const state = { status: "none", version: "" };
  const set = (status, version = state.version) => { Object.assign(state, { status, version }); onState(); };
  const install = () => { if (state.status !== "ready") return; beforeInstall(); updater.autoUpdater.quitAndInstall(true, true); };
  if (!packaged) return { state, install, check() {} };
  const { autoUpdater } = updater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", (i) => set("loading", i.version));
  autoUpdater.on("update-downloaded", (i) => set("ready", i.version));
  autoUpdater.on("update-not-available", () => { if (state.status !== "ready") set("latest"); });
  autoUpdater.on("error", (e) => { console.error("update:", e.message); if (state.status !== "ready") set("failed"); });
  const check = () => { if (state.status !== "loading") autoUpdater.checkForUpdates().catch(() => {}); };
  check();
  setInterval(check, CHECK);
  setInterval(() => { if (state.status === "ready" && Date.now() - busyAt() > IDLE) install(); }, 30_000);
  return { state, install, check };
}
