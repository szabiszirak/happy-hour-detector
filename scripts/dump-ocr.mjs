// Az itallap-képek szövegfelismerésének eredményét (menus-ocr/) tömörítve a naplóba írja: a kiolvasott szöveget,
// és – a kézi ellenőrzéshez – azoknak a képeknek a kicsinyített változatát, amelyeken árnak látszó számok vannak
// (legalább 3 „Ft”-os ár, vagy legalább 6 háromjegyű / négyjegyű szám – sok itallapon nincs kiírva a „Ft”).
// A napló a feldolgozás után törlendő (DELETE /repos/{owner}/{repo}/actions/runs/{id}/logs).
//
//   node scripts/dump-ocr.mjs <menus-ocr mappa>
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const dir = process.argv[2] ?? "menus-ocr";
const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
const files = {};
const images = {};
for (const r of index.results)
  for (const i of r.images) {
    files[i.file] = readFileSync(join(dir, i.file), "utf8");
    if (i.prices >= 3 || (files[i.file].match(/(^|[^\d])[1-9]\d{2,3}(?!\d)/gm) ?? []).length >= 6) images[i.jpg] = readFileSync(join(dir, i.jpg)).toString("base64");
  }
const payload = gzipSync(Buffer.from(JSON.stringify({ index, files, images }), "utf8"), { level: 9 }).toString("base64");
const CHUNK = 3000;
console.log(`MENUDUMP-BEGIN ${Object.keys(files).length} szöveg, ${Object.keys(images).length} kép, ${payload.length} karakter`);
for (let i = 0; i < payload.length; i += CHUNK) console.log(`MENUDUMP ${String(i / CHUNK).padStart(5, "0")} ${payload.slice(i, i + CHUNK)}`);
console.log("MENUDUMP-END");
