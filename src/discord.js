// Sign-in through Discord in the person's own browser: authorization code with PKCE, so no secret is needed.
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { REDIRECT_PORT } from "./config.js";

const API = "https://discord.com/api/v10", TOKEN = "https://discord.com/api/oauth2/token";
const random = () => randomBytes(32).toString("base64url");
export const redirectUri = (port = REDIRECT_PORT) => `http://127.0.0.1:${port}/callback`;
/** Discord said that this sign-in is no longer valid. No answer at all is a different error. */
export class SignedOut extends Error {}

const done = (title, text) => `<!doctype html><html lang="uk"><meta charset="utf-8"><title>${title}</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#171614;color:#f0ebe3;font:18px system-ui"><h1>${title}</h1><p>${text}</p>`;

/** Waits for Discord to send the browser back. Resolves with the code. */
export function waitForCode({ state, port = REDIRECT_PORT, signal, minutes = 5 }) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const reply = (status, ...page) => res.writeHead(status, { "content-type": "text/html; charset=utf-8", connection: "close" }).end(done(...page));
      if (url.pathname !== "/callback") return reply(404, "Немає такої сторінки", "");
      // Someone else's link must neither sign the person in nor end their own attempt.
      if (url.searchParams.get("state") !== state) return reply(400, "Це посилання застаріло", "Почніть вхід із планшета ще раз.");
      const code = url.searchParams.get("code");
      if (code) { reply(200, "Вхід виконано", "Поверніться до планшета. Цю вкладку можна закрити."); end(() => resolve(code)); }
      else { reply(200, "Вхід скасовано", "Щоб спробувати ще раз, натисніть «Увійти через Discord» у планшеті."); end(() => reject(new Error("Вхід скасовано в Discord."))); }
    });
    const timer = setTimeout(() => end(() => reject(new Error("Час на вхід вийшов. Спробуйте ще раз."))), minutes * 60_000);
    const aborted = () => end(() => reject(new Error("Вхід скасовано.")));
    const end = (then) => { clearTimeout(timer); signal?.removeEventListener("abort", aborted); server.close(); then(); };
    signal?.addEventListener("abort", aborted);
    server.on("error", (e) => end(() => reject(new Error(e.code === "EADDRINUSE" ? `Порт ${port} зайнятий іншою програмою. Закрийте її або перезавантажте комп'ютер.` : "Не вдалося почати вхід."))));
    server.listen(port, "127.0.0.1");
  });
}

async function token(params, fetch) {
  const answer = await fetch(TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params).toString(), signal: AbortSignal.timeout(15_000) });
  if (answer.status === 400 || answer.status === 401) {
    const { error } = await answer.json().catch(() => ({}));
    if (error === "invalid_client") throw new Error("Discord не прийняв застосунок. Перевірте Client ID і чи увімкнено Public Client.");
    throw new SignedOut("Discord просить увійти ще раз.");
  }
  if (!answer.ok) throw new Error(`Discord не відповів як слід (${answer.status}).`);
  return answer.json();
}
async function profile(access, fetch) {
  const answer = await fetch(`${API}/users/@me`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(`Discord не показав профіль (${answer.status}).`);
  const u = await answer.json();
  return { id: u.id, name: u.global_name || u.username, username: u.username, avatar: u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=96` : "" };
}

export async function signIn({ clientId, openBrowser, signal, fetch = globalThis.fetch, port = REDIRECT_PORT }) {
  const state = random(), verifier = random();
  const waiting = waitForCode({ state, port, signal });
  await openBrowser(`https://discord.com/oauth2/authorize?${new URLSearchParams({
    response_type: "code", client_id: clientId, scope: "identify", redirect_uri: redirectUri(port), state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  })}`);
  const code = await waiting;
  const t = await token({ grant_type: "authorization_code", client_id: clientId, code, redirect_uri: redirectUri(port), code_verifier: verifier }, fetch);
  return { user: await profile(t.access_token, fetch), refresh: t.refresh_token };
}
/** `keep` receives the new refresh token at once: the old one no longer works. */
export async function renew({ clientId, refresh, keep, fetch = globalThis.fetch }) {
  const t = await token({ grant_type: "refresh_token", client_id: clientId, refresh_token: refresh }, fetch);
  keep(t.refresh_token);
  return profile(t.access_token, fetch);
}
