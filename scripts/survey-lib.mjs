// Felmérés: hol van még sok kocsma a mostani területeken kívül? (scripts/survey-osm.mjs)
// Csak naplóba ír, adatot nem ment; az OSM-adatok ODbL licencűek.
import { isBarLike } from "./osm-filter.mjs";
import { areaOf } from "./areas.mjs";

const CELL_LAT = 0.006; // ~670 m
const CELL_LNG = 0.009; // ~680 m

/**
 * `elements`: Overpass-válasz, kerületenként: előbb a kerület relációja (admin_level=9, csak címkék),
 * utána a kerület helyei. Visszaad: kerületenként összes / területen kívüli hely, és a kívüli helyek
 * sűrű foltjai (~650 m-es cellák) a leggyakoribb utcával és néhány névvel.
 */
export function summarize(elements, areas, { minCell = 4 } = {}) {
  const byDistrict = new Map();
  const seen = new Set();
  let district = "?";
  for (const e of elements) {
    const t = e.tags ?? {};
    if (e.type === "relation" && t.admin_level === "9") { district = t.name ?? "?"; continue; }
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (!t.name || lat === undefined || !isBarLike(t)) continue;
    const key = `${e.type}/${e.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const d = byDistrict.get(district) ?? { district, total: 0, outside: 0, cells: new Map() };
    byDistrict.set(district, d);
    d.total++;
    const pc = t["addr:postcode"];
    if (areaOf({ address: pc ? `${pc} Budapest` : "", location: { lat, lng } }, areas)) continue;
    d.outside++;
    const ck = `${Math.floor(lat / CELL_LAT)}:${Math.floor(lng / CELL_LNG)}`;
    const c = d.cells.get(ck) ?? { n: 0, lat: 0, lng: 0, streets: new Map(), names: [] };
    d.cells.set(ck, c);
    c.n++; c.lat += lat; c.lng += lng;
    if (t["addr:street"]) c.streets.set(t["addr:street"], (c.streets.get(t["addr:street"]) ?? 0) + 1);
    c.names.push(t.name);
  }
  return [...byDistrict.values()]
    .map((d) => ({
      district: d.district,
      total: d.total,
      outside: d.outside,
      spots: [...d.cells.values()]
        .filter((c) => c.n >= minCell)
        .sort((a, b) => b.n - a.n)
        .map((c) => ({
          n: c.n,
          lat: +(c.lat / c.n).toFixed(4),
          lng: +(c.lng / c.n).toFixed(4),
          street: [...c.streets.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
          names: c.names.slice(0, 6),
        })),
    }))
    .sort((a, b) => b.outside - a.outside);
}
