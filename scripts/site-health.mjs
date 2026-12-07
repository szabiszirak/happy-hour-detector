// A honlapok elérhetőségének nyilvántartása a havi letöltésekből (data/site-health.json).
// Csak állapotot tárol (elérhető-e, hányszor egymás után nem), a honlapok tartalmát nem.
//
//   node scripts/site-health.mjs <data-mappa> <menus-raw/index.json>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Előző állapot + egy letöltés eredménye → új állapot, helyenként:
 * { url, lastCheck, lastOk?, consecutiveFails, firstFailAt? }.
 * A közösségi oldalak / kihagyott honlapok nem számítanak hibának.
 */
export function updateSiteHealth(prev, crawlIndex, day) {
  const next = { ...(prev ?? {}) };
  for (const r of crawlIndex.results ?? []) {
    if (r.status === "kihagyva") continue;
    const failed = r.status === "nem elérhető";
    for (const id of r.placeIds ?? []) {
      const p = next[id] ?? { url: r.url, consecutiveFails: 0 };
      // ugyanazon a napon újrafuttatott letöltés nem számít újabb sikertelen ellenőrzésnek
      if (failed && p.lastCheck === day && p.consecutiveFails > 0) continue;
      if (failed) {
        next[id] = { ...p, url: r.url, lastCheck: day, consecutiveFails: (p.consecutiveFails ?? 0) + 1, firstFailAt: p.firstFailAt ?? day };
      } else {
        const { firstFailAt: _drop, ...rest } = p;
        next[id] = { ...rest, url: r.url, lastCheck: day, lastOk: day, consecutiveFails: 0 };
      }
    }
  }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dataDir = "data", indexPath = "menus-raw/index.json"] = process.argv.slice(2);
  const file = join(dataDir, "site-health.json");
  const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const index = JSON.parse(readFileSync(indexPath, "utf8"));
  const day = String(index.fetchedAt ?? new Date().toISOString()).slice(0, 10);
  const next = updateSiteHealth(prev, index, day);
  writeFileSync(file, JSON.stringify(next, null, 1) + "\n");
  const days = (h) => (Date.parse(h.lastCheck) - Date.parse(h.firstFailAt ?? h.lastCheck)) / 86_400_000;
  const bad = Object.values(next).filter((h) => h.consecutiveFails >= 2 && days(h) >= 25).length;
  console.log(`site-health: ${Object.keys(next).length} hely, ebből ${bad} honlap legalább 25 napja, többször egymás után elérhetetlen`);
}
