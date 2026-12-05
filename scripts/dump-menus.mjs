// A honlap-letöltés eredményéből (menus-raw/) csak az árat tartalmazó honlapok szövegét tömöríti
// (gzip + base64) és sorokra bontva kiírja, hogy a futás naplójából vissza lehessen olvasni.
// A napló a feldolgozás után törlendő (DELETE /repos/{owner}/{repo}/actions/runs/{id}/logs).
//
//   node scripts/dump-menus.mjs <menus-raw mappa>
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const dir = process.argv[2] ?? "menus-raw";
const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
const files = {};
for (const r of index.results) {
  if (r.status !== "van ár") continue;
  for (const p of r.pages) if (p.prices > 0) files[p.file] = readFileSync(join(dir, p.file), "utf8");
}
const payload = gzipSync(Buffer.from(JSON.stringify({ index, files }), "utf8"), { level: 9 }).toString("base64");
const CHUNK = 3000;
console.log(`MENUDUMP-BEGIN ${Object.keys(files).length} fájl, ${payload.length} karakter`);
for (let i = 0; i < payload.length; i += CHUNK) console.log(`MENUDUMP ${String(i / CHUNK).padStart(5, "0")} ${payload.slice(i, i + CHUNK)}`);
console.log("MENUDUMP-END");
