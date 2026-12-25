import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** A JSON file. It is replaced whole, so a power cut leaves the old or the new one, never half. */
export function openStore(file, empty) {
  let data;
  try { data = JSON.parse(readFileSync(file, "utf8")); }
  catch { if (existsSync(file)) renameSync(file, `${file}.broken-${Date.now()}`); }
  data = { ...empty(), ...data };
  return {
    data,
    save() { mkdirSync(dirname(file), { recursive: true }); writeFileSync(`${file}.new`, JSON.stringify(data)); renameSync(`${file}.new`, file); },
  };
}
