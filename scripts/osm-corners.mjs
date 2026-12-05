#!/usr/bin/env node
// A területek sarkainak pontos koordinátái OpenStreetMap-ből (a terek / a megálló középpontja).
// Kimenet: data/areas.json (minden terület) és data/corners.json (az összes sarok listája).
// Ha egy sarok nem található, az alap-koordinátája marad (scripts/areas.mjs).
import { mkdirSync, writeFileSync } from "node:fs";
import { CORNERS, buildAreas } from "./areas.mjs";

const OUT = process.argv[2] ?? "data";
const BBOX = "(47.47,19.04,47.51,19.09)";
// Ha az OSM-találat ennél messzebb van az alap-koordinátától, valószínűleg rossz elem: az alap marad.
const MAX_SHIFT_M = 200;
// Egyetlen lekérdezés minden sarokra (kíméli az Overpass szervert).
const query = `[out:json][timeout:60];
(
${Object.values(CORNERS).filter((c) => !c.fixed && !c.pinned).map((c) => `  ${c.query}${BBOX};`).join("\n")}
);
out center tags;`;

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
let els;
for (const url of ENDPOINTS) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "happy-hour-detector/0.1" },
      body: new URLSearchParams({ data: query }),
    });
    const text = await res.text();
    if (!res.ok || !text.startsWith("{")) throw new Error(`${res.status}: ${text.slice(0, 200)}`);
    els = JSON.parse(text).elements;
    break;
  } catch (e) {
    console.error(`Overpass hiba (${url}): ${e.message}`);
  }
}
if (!els) process.exit(1);

const coords = {};
const list = [];
for (const [name, c] of Object.entries(CORNERS).filter(([, c]) => !c.fixed && !c.pinned)) {
  const pts = els
    .filter((e) => c.match(e.tags ?? {}))
    .map((e) => [e.lat ?? e.center?.lat, e.lon ?? e.center?.lon])
    .filter(([a]) => a);
  if (!pts.length) {
    console.error(`Nincs találat: ${name} – az alap-koordináta marad.`);
    list.push({ name, lat: c.lat, lng: c.lng, elements: 0 });
    continue;
  }
  const lat = +(pts.reduce((s, p) => s + p[0], 0) / pts.length).toFixed(6);
  const lng = +(pts.reduce((s, p) => s + p[1], 0) / pts.length).toFixed(6);
  const shift = Math.hypot((lat - c.lat) * 111_320, (lng - c.lng) * 111_320 * Math.cos((lat * Math.PI) / 180));
  if (shift > MAX_SHIFT_M) {
    console.error(`${name}: az OSM-találat ${Math.round(shift)} m-re van az alap-koordinátától – az alap marad.`);
    list.push({ name, lat: c.lat, lng: c.lng, elements: 0 });
    continue;
  }
  coords[name] = { lat, lng };
  list.push({ name, lat, lng, elements: pts.length });
  console.log(name, lat, lng, `(${pts.length} elem)`);
}
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/corners.json`, JSON.stringify(list, null, 2) + "\n");
writeFileSync(`${OUT}/areas.json`, JSON.stringify(buildAreas(coords), null, 2) + "\n");
