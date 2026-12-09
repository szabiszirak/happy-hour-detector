#!/usr/bin/env node
// Budapest összes kocsmája kerületenként (Overpass), és hogy hol van sok a mostani területeken kívül.
// Csak a naplóba ír (GitHub Actions: „Bővítési felmérés”), semmit nem ment.
import { loadAreas } from "./areas.mjs";
import { summarize } from "./survey-lib.mjs";

const query = `
[out:json][timeout:240];
area["boundary"="administrative"]["name"="Budapest"]["admin_level"~"^(6|8)$"]->.bp;
rel(area.bp)["boundary"="administrative"]["admin_level"="9"]->.ds;
foreach.ds->.d(
  .d out tags;
  .d map_to_area->.a;
  (
    nwr["amenity"~"^(pub|bar|biergarten|nightclub)$"](area.a);
    nwr["craft"="brewery"](area.a);
    nwr["amenity"~"^(cafe|restaurant)$"]["name"~"(b[aá]r|pub|s[öo]r|bor[oó]z|kocsma|pince|presszó|taproom|tap ?house)",i](area.a);
  );
  out center tags;
);
`;
const ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
let json;
for (let attempt = 1; attempt <= 3 && !json; attempt++) {
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "happy-hour-detector/0.1" }, body: new URLSearchParams({ data: query }) });
      const text = await res.text();
      if (!res.ok || !text.startsWith("{")) throw new Error(`${res.status}: ${text.slice(0, 120)}`);
      json = JSON.parse(text);
      break;
    } catch (e) { console.error(`Overpass hiba (${url}): ${e.message}`); }
  }
  if (!json) await new Promise((r) => setTimeout(r, attempt * 20_000));
}
if (!json) process.exit(1);
const areas = await loadAreas("data");
const rows = summarize(json.elements, areas);
console.log(`Kerület | összes | területen kívül`);
for (const d of rows) {
  console.log(`${d.district} | ${d.total} | ${d.outside}`);
  for (const s of d.spots.slice(0, 5)) console.log(`   ${s.n} hely @ ${s.lat},${s.lng} – ${s.street}: ${s.names.join("; ")}`);
}
