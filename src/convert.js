// TIFF, HEIC and other pictures the program cannot draw: Windows makes a PNG of them if it can show them itself.
import { nativeImage } from "electron";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

export async function toPng(bytes, name) {
  const dir = await mkdtemp(join(tmpdir(), "dodatok-"));
  try {
    const file = join(dir, `picture${/^\.[a-z0-9]{2,5}$/i.exec(extname(name))?.[0] ?? ""}`);
    await writeFile(file, bytes);
    const image = await nativeImage.createThumbnailFromPath(file, { width: 1024, height: 1024 });
    return image.isEmpty() ? null : image.toPNG();
  } catch { return null; } finally { rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
