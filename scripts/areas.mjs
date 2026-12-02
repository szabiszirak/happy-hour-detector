// Az app területei: négyszögek, amelyek sarkait az OSM-ből pontosítjuk (scripts/osm-corners.mjs → data/areas.json).
// Hálózat nélkül is használható (a sarkok alap-koordinátái itt vannak, közelítőleg).
// A határoló körutak / utcák túloldala más irányítószámú, ezért a sokszög mellett az irányítószámot is nézzük.

/** Sarkok: OSM-keresés + közelítő alap-koordináta, ha az Overpass nem érhető el. */
export const CORNERS = {
  "Fővám tér": { lat: 47.486455, lng: 19.057664, query: `nwr["name"="Fővám tér"]["highway"]`, match: (t) => t.name === "Fővám tér" && t.highway },
  "Kálvin tér": { lat: 47.489432, lng: 19.061488, query: `nwr["name"="Kálvin tér"]["highway"]`, match: (t) => t.name === "Kálvin tér" && t.highway },
  "Corvin negyed": { lat: 47.485546, lng: 19.070905, query: `nwr["name"~"^Corvin-negyed"]["railway"~"station|stop|subway_entrance"]`, match: (t) => /^Corvin-negyed/.test(t.name ?? "") && t.railway },
  "Boráros tér": { lat: 47.480488, lng: 19.067308, query: `nwr["name"="Boráros tér"]["highway"]`, match: (t) => t.name === "Boráros tér" && t.highway },
  // Astoria: az M2 megálló (Kossuth Lajos utca – Múzeum körút sarka)
  Astoria: { lat: 47.49355, lng: 19.06095, query: `nwr["name"="Astoria"]["railway"~"station|stop|subway_entrance"]`, match: (t) => t.name === "Astoria" && t.railway },
  // Március 15. tér: maga a tér (az Erzsébet híd pesti hídfője mellett)
  "Március 15. tér": { lat: 47.4923, lng: 19.0518, query: `nwr["name"="Március 15. tér"]["highway"]`, match: (t) => t.name === "Március 15. tér" && t.highway },
  // Rögzített segédpontok a Dunában (nem OSM-ből, nincs felirat): a Belgrád rakpart házsora is a területbe esik.
  // A folyón nincs hely, ezért a víz bevonása nem hoz be helyet; a budai part ~150–250 m-re nyugatabbra van.
  "Duna (Szabadság híd)": { lat: 47.486, lng: 19.0552, fixed: true },
  "Duna (Erzsébet híd)": { lat: 47.4915, lng: 19.0495, fixed: true },
};

/** Területek – a sarkok körbejárási sorrendben (konvex sokszögek). */
export const AREAS = [
  {
    id: "ferencvaros",
    name: "Fővám – Kálvin – Corvin – Boráros",
    corners: ["Fővám tér", "Kálvin tér", "Corvin negyed", "Boráros tér"],
    postcodes: ["1091", "1092", "1093"], // Belső-Ferencváros
  },
  {
    id: "belvaros-del",
    name: "Astoria – Kálvin – Fővám – Március 15.",
    // a nyugati határ a Duna (2026-12-02): így a Belgrád rakpart házsora is bent van
    corners: ["Március 15. tér", "Astoria", "Kálvin tér", "Fővám tér", "Duna (Szabadság híd)", "Duna (Erzsébet híd)"],
    postcodes: ["1053", "1056"], // Belváros, a Kossuth Lajos utca – Szabad sajtó út vonalától délre
  },
];

/** Területek a megadott (vagy alap) sarok-koordinátákkal: [{id, name, postcodes, corners:[{name,lat,lng}]}]. */
export function buildAreas(coords = {}) {
  return AREAS.map((a) => ({
    id: a.id,
    name: a.name,
    postcodes: a.postcodes,
    corners: a.corners.map((n) => ({
      name: n,
      lat: CORNERS[n].fixed ? CORNERS[n].lat : (coords[n]?.lat ?? CORNERS[n].lat),
      lng: CORNERS[n].fixed ? CORNERS[n].lng : (coords[n]?.lng ?? CORNERS[n].lng),
      ...(CORNERS[n].fixed ? { hidden: true } : {}),
    })),
  }));
}

export function inside(p, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) ins = !ins;
  }
  return ins;
}

export const M_PER_LAT = 111_320;
export const mPerLng = (lat) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** Konvex sokszög kitolása a középpontjából kb. `m` méterrel (a lekérdezéshez). */
export function buffer(poly, m) {
  const c = poly.reduce((a, p) => ({ lat: a.lat + p.lat / poly.length, lng: a.lng + p.lng / poly.length }), { lat: 0, lng: 0 });
  const mx = mPerLng(c.lat);
  return poly.map((p) => {
    const dy = (p.lat - c.lat) * M_PER_LAT;
    const dx = (p.lng - c.lng) * mx;
    const k = (Math.hypot(dx, dy) + m) / Math.hypot(dx, dy);
    return { lat: c.lat + (dy * k) / M_PER_LAT, lng: c.lng + (dx * k) / mx };
  });
}

/**
 * Határ-tűrés: a sarkok a terek közepén vannak, így a határutca belső oldalán álló ház néha
 * pár méterrel a vonalon kívülre esik. Ha a hely irányítószáma a területé, ennyi méter belefér.
 */
export const EDGE_TOLERANCE_M = 50;

/** Melyik területen van a hely? Sokszög + (ha van) irányítószám alapján; ha egyiken sem: null. */
export function areaOf(place, areas) {
  const pc = (place.address?.match(/\b(1\d{3})\b/) ?? [])[1];
  const allPc = new Set(areas.flatMap((a) => a.postcodes));
  if (pc && !allPc.has(pc)) return null;
  const hit = areas.find((a) => inside(place.location, a.corners));
  if (hit) return hit.id;
  const near = pc && areas.find((a) => a.postcodes.includes(pc) && distanceToPolygonM(place.location, a.corners) <= EDGE_TOLERANCE_M);
  return near ? near.id : null;
}

/** Egy pont távolsága (méter) a sokszög határától – kis területen síkbeli közelítéssel. */
export function distanceToPolygonM(p, poly) {
  const mx = mPerLng(p.lat);
  const xy = (q) => ({ x: (q.lng - p.lng) * mx, y: (q.lat - p.lat) * M_PER_LAT });
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = xy(poly[j]), b = xy(poly[i]);
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return best;
}

/** data/areas.json beolvasása, ha van; különben az alap-koordináták. */
export async function loadAreas(dir) {
  const { existsSync, readFileSync } = await import("node:fs");
  const f = `${dir}/areas.json`;
  if (!existsSync(f)) return buildAreas();
  const saved = JSON.parse(readFileSync(f, "utf8"));
  const coords = Object.fromEntries(saved.flatMap((a) => a.corners).map((c) => [c.name, c]));
  return buildAreas(coords);
}

/** Ennyi napig tartjuk meg az előző importban még szereplő, most hiányzó OSM-helyet. */
export const MISSING_GRACE_DAYS = 30;

/**
 * Az Overpass tükörszerverek adatai néha eltérnek (késés, túlterhelés): egy hely nem tűnhet el
 * egyetlen hiányos import miatt. Az előző listában szereplő, most hiányzó OSM-helyet megtartjuk
 * „missingSince” jelöléssel, és csak MISSING_GRACE_DAYS nap folyamatos hiány után dobjuk el.
 * Ami újra megjelenik, annak a jelölése törlődik.
 */
export function mergeWithPrevious(fresh, previous, today) {
  const ids = new Set(fresh.map((p) => p.id));
  const out = fresh.map((p) => {
    if (!p.osm?.missingSince) return p;
    const { missingSince, ...osm } = p.osm;
    return { ...p, osm };
  });
  for (const p of previous) {
    if (ids.has(p.id) || !String(p.id).startsWith("osm-")) continue;
    const since = p.osm?.missingSince ?? today;
    const days = (Date.parse(today) - Date.parse(since)) / 86_400_000;
    if (days > MISSING_GRACE_DAYS) continue;
    out.push({ ...p, osm: { ...p.osm, missingSince: since } });
  }
  return out;
}
