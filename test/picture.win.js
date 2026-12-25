// Runs only on Windows (npm run test:windows), inside Electron: a TIFF becomes a PNG with the same colour.
import { app, nativeImage } from "electron";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toPng } from "../src/convert.js";

app.whenReady().then(async () => {
  try {
    const file = join(mkdtempSync(join(tmpdir(), "tiff-")), "a.tiff");
    execFileSync("powershell.exe", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Drawing; $b = New-Object Drawing.Bitmap 400, 200; $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(200, 30, 40)); $b.Save('${file}', [Drawing.Imaging.ImageFormat]::Tiff)`]);
    const image = nativeImage.createFromBuffer(await toPng(readFileSync(file), "a.tiff") ?? Buffer.alloc(0)), { width, height } = image.getSize();
    assert.ok(width >= 400 && Math.abs(width / height - 2) < 0.05, `size ${width}x${height}`);
    const [b, g, r] = image.toBitmap().subarray((Math.floor(height / 2) * width + Math.floor(width / 2)) * 4);
    assert.ok(r > 150 && g < 90 && b < 90, `colour ${r},${g},${b}`);
    assert.equal(await toPng(Buffer.from("not a picture"), "a.tiff"), null);
    console.log("TIFF: ok", width, height); app.exit(0);
  } catch (e) { console.error(e); app.exit(1); }
});
