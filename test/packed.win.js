// Runs only on Windows, after electron-builder: the packed program starts, draws its window, and has its switches as chosen in package.json.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import fuses from "@electron/fuses";

const { FuseV1Options, getCurrentFuseWire } = fuses, OFF = "0".charCodeAt(), ON = "1".charCodeAt();
const exe = join(import.meta.dirname, "../dist/win-unpacked/Dodatok.exe"), wire = await getCurrentFuseWire(exe);
for (const name of ["RunAsNode", "EnableNodeOptionsEnvironmentVariable", "EnableNodeCliInspectArguments"]) assert.equal(wire[FuseV1Options[name]], OFF, name);
assert.equal(wire[FuseV1Options.OnlyLoadAppFromAsar], ON);

const elsewhere = mkdtempSync(join(tmpdir(), "elsewhere-")), file = join(process.env.APPDATA, "Dodatok", "journal.json");
assert.ok(!existsSync(file), "a clean computer");
const program = spawn(exe, [], { env: { ...process.env, BINDER_DATA: elsewhere }, stdio: "inherit" });
try {
  let waiting = [];
  for (let i = 0; i < 60 && !waiting.some((e) => e.what === "Програму запущено"); i++) { await sleep(500); try { waiting = JSON.parse(readFileSync(file, "utf8")).waiting ?? []; } catch { /* Not written yet. */ } }
  await sleep(5000);
  waiting = JSON.parse(readFileSync(file, "utf8")).waiting;
  assert.equal(program.exitCode, null, "it is still running"); assert.ok(waiting.length, "it wrote that it started");
  // The window logs its own errors there, so silence means that the interface was drawn.
  assert.deepEqual(waiting.filter((e) => /помилк|збій/i.test(e.what)).map((e) => `${e.what}: ${e.detail}`), []);
  assert.deepEqual(readdirSync(elsewhere), [], "an installed program takes no folder from its surroundings");
  console.log("packed: ok", waiting.map((e) => e.what).join(", "));
} finally { program.kill(); }
