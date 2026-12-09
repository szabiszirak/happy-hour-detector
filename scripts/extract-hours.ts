// Nyitvatartás a helyek saját honlapjáról: npx vite-node scripts/extract-hours.ts -- <menus-raw mappa> <data mappa>
// A fetch-menus.mjs letöltött szövegéből (index.json + oldalak) a src/domain/websiteHours.ts szigorú értelmezője
// olvassa ki a nyitvatartást – modell nélkül, csak egyértelmű, mind a 7 napot megadó blokkból.
// Kimenet: data/website-opening-hours.json (helyazonosító → nyitvatartás, forrás-URL, dátum, forrásszöveg).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { hoursForSite, mergeWebsiteHours, placesPerHost, siteHost, type WebsiteHoursEntry } from "../src/domain/websiteHours";

const args = process.argv.slice(2).filter((a) => a !== "--");
const [rawDir = "menus-raw", dataDir = "data"] = args;
const indexPath = [join(rawDir, "index.json"), join(dirname(rawDir), "index.json")].find(existsSync);
if (!indexPath) {
  console.log("Nincs index.json – a nyitvatartás-kiolvasás kimarad.");
  process.exit(0);
}
const index = JSON.parse(readFileSync(indexPath, "utf8"));
const fetchedAt = String(index.fetchedAt ?? new Date().toISOString()).slice(0, 10);
const found: Record<string, WebsiteHoursEntry> = {};
const crawled = new Set<string>();
let sites = 0;
const perHost = placesPerHost(index.results ?? []);
for (const r of index.results ?? []) {
  const pages = (r.pages ?? [])
    .filter((p: { file: string }) => existsSync(join(rawDir, p.file)))
    .map((p: { file: string; url: string }) => ({ url: p.url, text: readFileSync(join(rawDir, p.file), "utf8") }));
  if (!pages.length) continue;
  sites++;
  for (const id of r.placeIds ?? []) crawled.add(id);
  const host = siteHost(r.url);
  const h = hoursForSite(pages, Math.max((r.placeIds ?? []).length, host ? (perHost.get(host) ?? 0) : 0));
  if (h) for (const id of r.placeIds) found[id] = { ...h, fetchedAt };
}
const file = join(dataDir, "website-opening-hours.json");
const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const { _info, ...prevEntries } = prev;
const merged = mergeWebsiteHours(prevEntries, found, crawled);
const out = {
  _info:
    _info ??
    "Nyitvatartás a helyek SAJÁT, nyilvános honlapjáról (scripts/extract-hours.ts, szigorú értelmező: csak a hét mind a 7 napját egyértelműen megadó blokk). 2026-12-09 óta az app ezt mutatja elsődlegesen (fél évnél nem régebbi letöltésből); az OSM-eltérés az Ellenőrző panelre kerül. Lánc-honlapról (több hely egy gazdagépen) nem veszünk nyitvatartást.",
  ...Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(`${sites} honlap → ${Object.keys(found).length} helynél nyitvatartás (összesen ${Object.keys(merged).length}).`);
