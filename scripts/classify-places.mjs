#!/usr/bin/env node
// A letöltött helylista utófeldolgozása (hálózat nélkül):
//  - kiszűri a nevük alapján tévesen bekerült éttermeket/kávézókat (sushi bar, espresso bar…),
//  - eldönti, melyik területen van a hely (scripts/areas.mjs): a határoló körutak / utcák
//    túloldala más irányítószámú (VIII. ker. 108x, külső Ferencváros 1094/1095, 1052),
//    ezért a sokszög mellett az irányítószámot is figyelembe vesszük,
//  - a webes forrásból jövő helyeket „ellenőrizendő” jelzéssel látja el.
// Használat: node scripts/classify-places.mjs [data]
import { readFileSync, writeFileSync } from "node:fs";
import { areaOf, loadAreas } from "./areas.mjs";

const OUT = process.argv[2] ?? "data";

/** Nem kocsma, csak a nevében van „bar” – kiszűrjük. */
export const NOT_A_BAR = /(sushi|wok\b|ph[oở]\b|thai|espresso bar|salad bar|nail|beauty|szépség)/i;

/** `areas`: [{id, postcodes, corners:[{lat,lng}]}] – lásd scripts/areas.mjs. */
export function classify(places, areas) {
  return places
    .filter((p) => !NOT_A_BAR.test(p.name))
    .map((p) => {
      const area = areaOf(p, areas);
      const inMvp = area !== null;
      const checkNeeded = p.osm.source?.startsWith("web") || p.osm.amenity === "restaurant" || p.osm.amenity === "cafe";
      return { ...p, osm: { ...p.osm, inMvp, area: area ?? undefined, checkNeeded } };
    })
    .sort((a, b) => Number(b.osm.inMvp) - Number(a.osm.inMvp) || a.name.localeCompare(b.name, "hu"));
}

export function toCsv(places) {
  const esc = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  return [
    ["név", "típus", "cím", "lat", "lng", "területen belül", "ellenőrizendő", "nyitvatartás (OSM)", "weboldal", "telefon", "forrás", "link"].join(","),
    ...places.map((p) =>
      [
        p.name, p.osm.amenity, p.address, p.location.lat, p.location.lng,
        p.osm.inMvp ? `igen (${p.osm.area})` : "nem (szomszédos)", p.osm.checkNeeded ? "igen" : "",
        p.osm.openingHours, p.osm.website, p.osm.phone, p.osm.source,
        p.osmId ? `https://www.openstreetmap.org/${p.osmId}` : "",
      ].map(esc).join(","),
    ),
  ].join("\n") + "\n";
}

// Közvetlen futtatás: a meglévő data/places.osm.json újraosztályozása.
if (import.meta.url === `file://${process.argv[1]}`) {
  const places = classify(JSON.parse(readFileSync(`${OUT}/places.osm.json`, "utf8")), await loadAreas(OUT));
  writeFileSync(`${OUT}/places.osm.json`, JSON.stringify(places, null, 2) + "\n");
  writeFileSync(`${OUT}/places.osm.csv`, toCsv(places));
  console.log(`${places.length} hely, ebből ${places.filter((p) => p.osm.inMvp).length} a területeken belül.`);
}
