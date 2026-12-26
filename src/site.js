// The tablet works for whoever is signed in on the family's site. It keeps a secret; the person agrees on the site, the browser
// brings a ticket back to this computer (src/doorway.js), and from then on the site answers whose tablet this is.
// The address the browser opens holds only the secret's hash.
import { createHash, randomBytes } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { T } from "../ui/lang.js";

export const newSecret = () => randomBytes(32).toString("base64url");
export const keyOf = (secret) => createHash("sha256").update(secret).digest("base64url");

export function createSite({ url, version = "", using = () => false, fetch = globalThis.fetch }) {
  const ask = (secret, method = "GET") => fetch(`${url}/binder/me`, { method, redirect: "manual", headers: { authorization: `Bearer ${secret}`, "x-dodatok": version, "x-dodatok-use": using() ? "1" : "0" }, signal: AbortSignal.timeout(15_000) });
  /** The person; null when the site does not know this tablet; {blocked: reason} when the administrator closed the program to them. Throws when the site gave no clear answer. */
  async function who(secret) {
    const answer = await ask(secret);
    if (answer.status === 401) {
      const why = await answer.json().catch(() => null);
      return why?.error === "blocked" ? { blocked: String(why.reason ?? "") } : null;
    }
    if (!answer.ok) throw new Error(`the site answered ${answer.status}`);
    const u = await answer.json();
    if (typeof u.id !== "string" || typeof u.name !== "string" || !u.name) throw new Error("the site sent no person");
    return { id: u.id, name: u.name, username: String(u.username ?? ""), avatar: /^https:\/\/cdn\.discordapp\.com\//.test(u.avatar) ? u.avatar : "", ...(u.admin === true ? { admin: true, ideas: Number(u.ideas) || 0 } : {}), ...(["enter", "set"].includes(u.code) ? { code: u.code } : {}), ...(u.refresh ? { refresh: Object.fromEntries(["laws", "rules"].filter((b) => Number.isFinite(u.refresh[b])).map((b) => [b, u.refresh[b]])) } : {}), ...(Array.isArray(u.closed) ? { closed: u.closed.map(String) } : {}), ...(Number.isFinite(u.copy) ? { copy: u.copy } : {}), ...(u.notice?.text ? { notice: { id: Number(u.notice.id), text: String(u.notice.text), at: Number(u.notice.at) } } : {}), ...(Array.isArray(u.hidden) && u.hidden.length ? { hidden: u.hidden.map(String) } : {}) };
  }
  /** The shop, the ideas and the administrator's desk. Returns what the site sent, or {error} in words for the person. */
  async function api(secret, path, method = "GET", body) {
    let answer;
    try {
      answer = await fetch(`${url}/binder/${path}`, { method, redirect: "manual", signal: AbortSignal.timeout(20_000),
        headers: { authorization: `Bearer ${secret}`, "x-dodatok": version, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      if (answer.status === 204) return {};
      const data = await answer.json();
      if (answer.ok) return data;
      if (typeof data.error === "string" && answer.status !== 401) return { error: T(data.error) };
    } catch (e) { console.error("site:", e.message); }
    return { error: answer?.status === 401 ? T("Сайт не впізнав планшет. Увійдіть на сайті ще раз.") : T("Сайт не відповідає. Перевірте інтернет і спробуйте ще раз.") };
  }
  return {
    who, api,
    page: (secret, port) => `${url}/binder?key=${keyOf(secret)}&port=${port}`,
    home: `${url}/binder`,
    claim: (secret, ticket) => api(secret, "claim", "POST", { ticket }),
    forget: (secret) => ask(secret, "DELETE").then(() => {}, () => {}),
    /** Asks until the person agrees. A lost connection does not end the waiting, only `signal` or the time does. */
    async wait(secret, { signal, every = 3000, until = Date.now() + 10 * 60_000 }) {
      let trouble;
      while (!signal.aborted && Date.now() < until) {
        try { trouble = undefined; const user = await who(secret); if (user) return user; } catch (e) { trouble = e; }
        await sleep(every, undefined, { signal }).catch(() => {});
      }
      if (signal.aborted) return null;
      throw new Error(trouble ? T("Сайт не відповідає. Перевірте інтернет і спробуйте ще раз.") : T("Час на підключення вийшов. Спробуйте ще раз."));
    },
  };
}
