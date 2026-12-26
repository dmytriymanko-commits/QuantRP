// The sign-in ends on the computer where it began: the browser brings the site's one-time ticket to this address,
// which only programs of the same computer can reach. A link opened on another computer leads nowhere.
import { createServer } from "node:http";
import { T } from "../ui/lang.js";

const page = (title, text) => `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Dodatok</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:2rem;background:#101318;color:#eef1f6;font:1.1rem/1.5 "Segoe UI",sans-serif;text-align:center}h1{margin:0 0 .5rem;font-size:1.6rem}p{margin:0;color:#aab3c2}</style><h1>${title}</h1><p>${text}</p></html>`;

/** Waits for the browser. `claim` takes the ticket to the site and answers {error} when it does not fit. */
export function openDoor(claim) {
  const server = createServer(async (req, res) => {
    const say = (status, title, text) => res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", connection: "close" }).end(page(title, text));
    // The name check keeps out pages whose own address was made to point here.
    const ticket = req.method === "GET" && req.headers.host === `127.0.0.1:${server.address()?.port}` && /^\/done\?ticket=([\w-]{43})$/.exec(req.url)?.[1];
    if (!ticket) return say(404, "Dodatok", T("Тут нічого немає."));
    const { error } = await claim(ticket).catch((e) => ({ error: e.message }));
    if (error) say(400, T("Не вдалося підключити планшет"), T("Поверніться до Dodatok і натисніть «Увійти на сайті» ще раз."));
    else say(200, T("Планшет підключено"), T("Цю сторінку можна закрити. Dodatok уже працює."));
  });
  return new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", () => done({ port: server.address().port, close: () => { server.close(); } })));
}
