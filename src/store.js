import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const read = (file) => { const data = JSON.parse(readFileSync(file, "utf8")); if (!data || typeof data !== "object") throw new Error("not a store"); return data; };
/**
 * A JSON file. It is replaced whole, so a power cut leaves the old or the new one, never half. The copy from the
 * last good start stands beside it: if the file is spoiled all the same, the person loses little instead of everything.
 */
export function openStore(file, empty, onTrouble = (e) => { throw e; }) {
  const spare = `${file}.bak`;
  let data;
  try { data = read(file); copyFileSync(file, spare); }
  catch {
    if (!data) {
      if (existsSync(file)) renameSync(file, `${file}.broken-${Date.now()}`);
      try { data = read(spare); } catch { /* The first start. */ }
    }
  }
  data = { ...empty(), ...data };
  return {
    data,
    save() {
      try {
        mkdirSync(dirname(file), { recursive: true });
        const f = openSync(`${file}.new`, "w");
        // Without this Windows may write the name before the contents, and a power cut leaves an empty file.
        try { writeFileSync(f, JSON.stringify(data)); fsyncSync(f); } finally { closeSync(f); }
        // An antivirus may hold the file for a moment.
        for (let i = 0; ; i++) {
          try { renameSync(`${file}.new`, file); break; }
          catch (e) { if (i === 9 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); }
        }
      } catch (e) { onTrouble(e); }
    },
  };
}
