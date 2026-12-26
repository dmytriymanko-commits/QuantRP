// Sends one bind at a time. The keyboard and the clock are given, so this works the same in tests.
import { steps } from "./binds.js";
import { T } from "../ui/lang.js";

export function createSender({ keyboard, sleep, onState = () => {} }) {
  let running;
  const stop = () => { if (running) running.stopped = true; };

  async function type(job, settings) {
    for (const [i, step] of job.steps.entries()) {
      if (step.wait) { await pause(job, step.wait); if (job.stopped) return; continue; }
      // Whatever the player opened in the meantime must not receive the text.
      if (!keyboard.inGame()) return T("Гра вже не на екрані, тож біндер зупинився.");
      await keyboard.releaseModifiers(job.bind.hotkey);
      if (job.stopped) return;
      keyboard.press(settings.chatKey);
      await sleep(settings.openDelay);
      if (!keyboard.inGame()) return T("Гра вже не на екрані, тож біндер зупинився.");
      await keyboard.write(step.say, settings.mode);
      await sleep(60);
      if (!job.bind.enter) {
        for (let i = 0; i < (step.back ?? 0); i++) { keyboard.press("Left"); if (i % 4 === 3) await sleep(8); }
        return;
      }
      keyboard.press("Enter");
      if (job.steps.slice(i + 1).some((s) => s.say) && !job.steps[i + 1].wait) await pause(job, settings.lineDelay);
      if (job.stopped) return;
    }
  }
  /** Long waits end soon after someone stops the bind. */
  async function pause(job, ms) {
    for (let left = ms; left > 0 && !job.stopped; left -= 100) await sleep(Math.min(100, left));
  }

  return {
    stop,
    running: () => running?.bind.id ?? null,
    /** Pressing the same bind again stops it. Another bind takes its place. */
    async send(bind, profile, settings) {
      const before = running;
      if (before) { before.stopped = true; if (before.bind.id === bind.id) return; await before.done; }
      // While this one waited, someone may have pressed yet another.
      if (running) return;
      const job = running = { bind, steps: steps(bind.text, profile), stopped: false };
      onState({ id: bind.id });
      let problem;
      job.done = type(job, settings).then((p) => { problem = p; }, (e) => { console.error(e); problem = T("Не вдалося надіслати текст у гру."); });
      await job.done;
      if (running === job) running = undefined;
      onState({ id: null, problem, left: !problem && !job.stopped && !bind.enter });
      return problem;
    },
  };
}
