// Becsült (nem valós) happy hour idősávok pótlása azokhoz a területen belüli helyekhez,
// amelyeknek még nincs bejegyzésük a data/happy-hours.json-ban. Meglévőhöz nem nyúl.
// Logika és tesztek: src/domain/syntheticHappyHour.ts
// Futtatás: npm run hh:generate        (az import-osm workflow is futtatja az import után)
import { readFileSync, writeFileSync } from "node:fs";
import { fillMissingHappyHours } from "../src/domain/syntheticHappyHour";
import type { HappyHourSlot } from "../src/domain/types";

const places = JSON.parse(readFileSync("data/places.osm.json", "utf8")) as { id: string; name: string; osm: { inMvp: boolean } }[];
const existing = JSON.parse(readFileSync("data/happy-hours.json", "utf8")) as Record<string, HappyHourSlot[]>;
const inside = places.filter((p) => p.osm.inMvp);
const { result, added } = fillMissingHappyHours(existing, inside.map((p) => p.id));
writeFileSync("data/happy-hours.json", JSON.stringify(result, null, 2) + "\n");
for (const id of added) {
  const s = result[id][0];
  console.log(`+ ${inside.find((p) => p.id === id)?.name}: ${s.start}–${s.end}, napok ${s.days.join(",")}`);
}
console.log(`${added.length} hely kapott becsült idősávot (${inside.length} hely a területeken belül).`);
