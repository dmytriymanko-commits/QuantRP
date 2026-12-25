// Runs only on Windows (npm run test:windows): types into a real window through the real keyboard code.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createKeyboard, event, send } from "../src/keys.js";
import { createSender } from "../src/sender.js";

const out = join(mkdtempSync(join(tmpdir(), "typing-")), "out.txt"), script = `${out}.ps1`;
writeFileSync(out, "");
// Like the chat of the game: T opens the line, Enter sends it.
writeFileSync(script, `\ufeffAdd-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.TopMost = $true; $f.KeyPreview = $true
$b = New-Object Windows.Forms.TextBox; $b.Width = 250; $b.Enabled = $false; $f.Controls.Add($b)
$f.Add_KeyDown({ param($s, $e)
  if (-not $b.Enabled -and $e.KeyCode -eq 'T') { $b.Enabled = $true; [void]$b.Focus(); $e.SuppressKeyPress = $true }
  elseif ($b.Enabled -and $e.KeyCode -eq 'Return') { [IO.File]::AppendAllText('${out}', $b.Text + [char]10); $b.Text = ''; $b.Enabled = $false; $e.SuppressKeyPress = $true } })
$f.Add_Shown({ $f.Activate() }); [void]$f.ShowDialog()`);
const chat = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { stdio: "inherit" });
let clip = "моє";
try {
  const keyboard = createKeyboard({ games: () => ["powershell.exe"], clipboard: { readText: () => clip, writeText: (t) => { clip = t; } } });
  for (let i = 0; i < 100 && !keyboard.inGame(); i++) await sleep(200);
  assert.ok(keyboard.inGame(), `the window in front is ${keyboard.frontName()}`);
  assert.equal(keyboard.needsAdmin(), false);
  const said = ["/me дістає кайданки, п'ять їх: €100 «ґ» Її", "Друге повідомлення! T t Enter"];
  await createSender({ keyboard, sleep }).send({ id: "1", enter: true, text: said.join("\n") }, {}, { chatKey: "T", openDelay: 200, lineDelay: 500, mode: "type" });
  await sleep(800);
  assert.deepEqual(readFileSync(out, "utf8").trim().split("\n"), said);
  console.log("typed:", said);
  assert.equal(keyboard.down().size, 0);
  send([event("E")]); send([event("R")]); await sleep(60);
  assert.deepEqual([...keyboard.down()].sort(), ["E", "R"], "sees two keys held together");
  send([event("E", true), event("R", true)]); await sleep(60);
  assert.equal(keyboard.down().size, 0);
} finally { chat.kill(); }
