// Pictures of the binds. Each lies in a folder beside the binder under the name of its own contents, so the same one is kept once.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PICTURE_LIMIT = 25 * 1024 * 1024;
export const TYPES = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", avif: "image/avif", ico: "image/x-icon", svg: "image/svg+xml" };
const ID = new RegExp(`^[0-9a-f]{32}\\.(${Object.keys(TYPES).join("|")})$`);
export const isPicture = (id) => typeof id === "string" && ID.test(id);
export const typeOf = (id) => TYPES[id.split(".")[1]];

/** What the bytes are, whatever the file is called. Empty for what the program cannot draw by itself. */
export function kindOf(bytes) {
  const b = Buffer.from(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, Math.min(bytes.byteLength, 4096)), at = (from, to) => b.toString("latin1", from, to);
  if (at(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (at(0, 3) === "\xff\xd8\xff") return "jpg";
  if (/^GIF8[79]a/.test(at(0, 6))) return "gif";
  if (at(0, 4) === "RIFF" && at(8, 12) === "WEBP") return "webp";
  if (at(4, 8) === "ftyp" && /^avi[fs]/.test(at(8, 12))) return "avif";
  if (at(0, 4) === "\0\0\x01\0") return "ico";
  if (at(0, 2) === "BM") return "bmp";
  return /^\s*</.test(b.toString("utf8").replace(/^\uFEFF/, "")) && /<svg[\s>]/i.test(b.toString("utf8")) ? "svg" : "";
}

export function createPictures(dir) {
  const path = (id) => join(dir, id);
  return {
    has: (id) => isPicture(id) && existsSync(path(id)),
    read: (id) => { if (!isPicture(id)) return null; try { return readFileSync(path(id)); } catch { return null; } },
    /** Keeps the picture and returns its name, or nothing if it is not one. */
    put(bytes) {
      const kind = bytes.byteLength && bytes.byteLength <= PICTURE_LIMIT && kindOf(bytes);
      if (!kind) return "";
      const id = `${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}.${kind}`;
      if (!existsSync(path(id))) { mkdirSync(dir, { recursive: true }); writeFileSync(path(id), bytes); }
      return id;
    },
    /** Removes the pictures nobody's binds mention. */
    tidy(used) { try { for (const id of readdirSync(dir)) if (!used.includes(id)) rmSync(path(id), { force: true }); } catch { /* No pictures yet. */ } },
  };
}

/** Where a picture stands: `place` counts the nine spots of the screen from its top left corner, `scale` is the share of the screen. */
export function spot(area, place, scale) {
  const width = Math.round(area.width * scale), height = Math.round(area.height * scale);
  return { x: area.x + Math.round((area.width - width) * (place % 3) / 2), y: area.y + Math.round((area.height - height) * Math.floor(place / 3) / 2), width, height };
}
/** The page above the game: one picture and nothing that could run. */
export const pageOf = (id, place, opacity) => `<!doctype html><title>Dodatok</title><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}img{display:block;width:100vw;height:100vh;opacity:${opacity};object-fit:contain;object-position:${place % 3 * 50}% ${Math.floor(place / 3) * 50}%}</style><img alt="" src="picture://file/${id}">`;
