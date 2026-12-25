import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { NEWS } from "../src/news.js";
import { SignedOut, renew, signIn } from "../src/discord.js";
import { openStore } from "../src/store.js";

test("this version is described in «Що нового?»", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
  assert.equal(NEWS[0].version, version);
  for (const n of NEWS) assert.ok(n.title && n.text && /^\d{4}-\d\d-\d\d$/.test(n.at));
});

const json = (status, body) => new Response(JSON.stringify(body), { status });
test("signs in with PKCE, without a secret, and ignores a foreign state", async () => {
  const port = 47991, asked = []; let challenge;
  const got = await signIn({ clientId: "42", port, fetch: async (url, o) => { asked.push([url, o]); return url.includes("token") ? json(200, { access_token: "A", refresh_token: "R" }) : json(200, { id: "7", username: "u", global_name: "Марта", avatar: null }); },
    openBrowser: async (url) => {
      const q = new URL(url).searchParams; challenge = q.get("code_challenge");
      assert.equal((await fetch(`http://127.0.0.1:${port}/callback?code=x&state=bad`)).status, 400);
      fetch(`http://127.0.0.1:${port}/callback?code=good&state=${q.get("state")}`).then((r) => r.text());
    } });
  assert.deepEqual(got, { user: { id: "7", name: "Марта", username: "u", avatar: "" }, refresh: "R" });
  const sent = new URLSearchParams(asked[0][1].body);
  assert.equal(sent.get("code"), "good"); assert.equal(sent.has("client_secret"), false);
  assert.equal(createHash("sha256").update(sent.get("code_verifier")).digest("base64url"), challenge);
});
test("tells a refused sign-in from a lost connection", async () => {
  const again = (fetch) => renew({ clientId: "1", refresh: "r", keep() {}, fetch });
  await assert.rejects(again(async () => json(400, { error: "invalid_grant" })), SignedOut);
  await assert.rejects(again(async () => json(503, {})), (e) => !(e instanceof SignedOut));
  await assert.rejects(again(async () => json(401, { error: "invalid_client" })), (e) => !(e instanceof SignedOut) && /Client ID/.test(e.message));
});
test("keeps data and sets a broken file aside", () => {
  const dir = mkdtempSync(join(tmpdir(), "b-")), file = join(dir, "x.json");
  const s = openStore(file, () => ({ a: 1 })); s.data.a = 2; s.save(); assert.equal(openStore(file, () => ({ a: 1 })).data.a, 2);
  writeFileSync(file, "{oops"); assert.equal(openStore(file, () => ({ a: 1 })).data.a, 1); assert.ok(readdirSync(dir).some((f) => f.includes("broken")));
});
