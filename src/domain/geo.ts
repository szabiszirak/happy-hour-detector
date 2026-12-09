import { textLang } from "./text";
import type { LatLng } from "./types";
import areasJson from "../../data/areas.json";

export interface Area {
  id: string;
  name: string;
  /** a felirattal jelölt sarkok (a Dunában lévő segédpontok nélkül) */
  corners: { name: string; at: LatLng }[];
  polygon: LatLng[];
  /** határ-tűrés méterben (alapból AREA_EDGE_TOLERANCE_M) */
  edgeToleranceM?: number;
}

/**
 * Az app területei (konvex négyszögek): a sarkok az OpenStreetMap-ből jönnek
 * (data/areas.json ← scripts/osm-corners.mjs; definíció: scripts/areas.mjs).
 *  - ferencvaros: Fővám tér → Kálvin tér → Corvin negyed → Boráros tér
 *  - belvaros-del: Március 15. tér → Astoria → Kálvin tér → Fővám tér → (Duna) (2026-11-28; Duna-part 2026-12-02)
 *  - palotanegyed: Astoria → Blaha Lujza tér → Corvin negyed → Kálvin tér (2026-12-05)
 *  - belso-erzsebetvaros: Deák Ferenc tér → Király utca / Erzsébet körút → Blaha Lujza tér → Astoria (2026-12-05)
 *  - kozepso-ferencvaros: Corvin negyed → Nagyvárad tér → Haller utca / Soroksári út → Boráros tér (2026-12-05)
 *  - kozepso-jozsefvaros: Népszínház utca → Orczy tér → Nagyvárad tér → Corvin negyed (2026-12-05)
 *  - belvaros-eszak: Március 15. tér → Astoria → Deák tér → József Attila utca → Széchenyi tér → Duna (2026-12-08)
 *  - lipotvaros: Széchenyi tér → József Attila utca → Bajcsy-Zsilinszky út → Nyugati tér → Szent István körút → Duna (2026-12-08)
 *  - terezvaros: Deák tér → Bajcsy-Zsilinszky út → Nyugati tér → Teréz körút → Király utca (2026-12-08)
 *  - kulso-erzsebetvaros: Erzsébet körút → Király utca → Rottenbiller utca → Rákóczi út (2026-12-08)
 *  - ujlipotvaros: Szent István körút → Váci út → Dráva utca → Duna (2026-12-08)
 *  - 2026-12-08, a pesti gyűrűig: angyalfold, kulso-terezvaros, zuglo-belso, erzsebetvaros-fasor, nepszinhaz,
 *    kulso-jozsefvaros, kulso-ferencvaros; 2026-12-09: Buda Óbudától Albertfalváig és a Margitsziget – részletek: scripts/areas.mjs
 */
export const AREAS: Area[] = (areasJson as { id: string; name: string; edgeToleranceM?: number; corners: { name: string; lat: number; lng: number; hidden?: boolean }[] }[]).map((a) => ({
  id: a.id,
  name: a.name,
  ...(a.edgeToleranceM !== undefined ? { edgeToleranceM: a.edgeToleranceM } : {}),
  corners: a.corners.filter((c) => !c.hidden).map((c) => ({ name: c.name, at: { lat: c.lat, lng: c.lng } })),
  polygon: a.corners.map((c) => ({ lat: c.lat, lng: c.lng })),
}));

/** Minden sarok egyszer (a közös sarkok – Fővám tér, Kálvin tér – csak egyszer). */
export const AREA_CORNERS: { name: string; at: LatLng }[] = AREAS.flatMap((a) => a.corners).filter(
  (c, i, all) => all.findIndex((x) => x.name === c.name) === i,
);

/** Az összes terület befoglaló téglalapja: [[délnyugat], [északkelet]]. */
export const AREA_BOUNDS: [LatLng, LatLng] = [
  { lat: Math.min(...AREA_CORNERS.map((c) => c.at.lat)), lng: Math.min(...AREA_CORNERS.map((c) => c.at.lng)) },
  { lat: Math.max(...AREA_CORNERS.map((c) => c.at.lat)), lng: Math.max(...AREA_CORNERS.map((c) => c.at.lng)) },
];

/**
 * Határ-tűrés (méter): a sarkok a terek közepén vannak, így a határutca belső oldalán álló ház
 * pár méterrel a vonalon kívülre eshet. Az import ugyanezt a tűrést használja (scripts/areas.mjs),
 * ott az irányítószámot is ellenőrzi.
 */
export const AREA_EDGE_TOLERANCE_M = 50;

/** Egy pont távolsága (méter) a sokszög határától – kis területen síkbeli közelítéssel. */
export function distanceToPolygonM(p: LatLng, poly: LatLng[]): number {
  const mLat = 111_320;
  const mLng = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const xy = (q: LatLng) => ({ x: (q.lng - p.lng) * mLng, y: (q.lat - p.lat) * mLat });
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = xy(poly[j]);
    const b = xy(poly[i]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return best;
}

/** Melyik területen van a pont? Előbb a pontos határ, utána a tűréssel kitolt; null, ha egyiken sem. */
export function areaAt(p: LatLng): Area | null {
  const exact = AREAS.find((a) => isInsidePolygon(p, a.polygon));
  if (exact) return exact;
  return AREAS.find((a) => distanceToPolygonM(p, a.polygon) <= (a.edgeToleranceM ?? AREA_EDGE_TOLERANCE_M)) ?? null;
}

/** Benne van-e a pont valamelyik területben. */
export const isInsideArea = (p: LatLng) => areaAt(p) !== null;

/**
 * Az eredeti (első) MVP-négyszög sarkai: Fővám tér → Kálvin tér → Corvin negyed → Boráros tér.
 * A teszt-adatok (fixtures) ezen belül helyezkednek el.
 */
export const MVP_CORNERS: { name: string; at: LatLng }[] = AREAS[0].corners;

export const MVP_POLYGON: LatLng[] = MVP_CORNERS.map((c) => c.at);

/** Alapértelmezett „saját hely”, amíg a felhasználó nem ad meg mást. */
export const DEFAULT_POSITION: LatLng = { lat: 47.4888, lng: 19.0622 }; // Kálvin tér, a Ráday utca torkolata

const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Távolság méterben (haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ray casting: benne van-e a pont a sokszögben. */
export function isInsidePolygon(p: LatLng, poly: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    const crosses =
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng;
    if (crosses) inside = !inside;
  }
  return inside;
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  const km = (m / 1000).toFixed(1);
  return `${textLang() === "en" ? km : km.replace(".", ",")} km`;
}

/** Gyalogos idő percben (~80 m/perc). */
export function walkMinutes(m: number): number {
  return Math.max(1, Math.round(m / 80));
}

/**
 * Egymáshoz nagyon közeli helyek csoportosítása (pl. azonos címen két kocsma),
 * hogy a térképen ne csússzanak egymásra. Egyszerű, sorrendfüggetlen láncolás:
 * két hely egy csoportba kerül, ha `radiusM` méteren belül vannak (közvetve is).
 */
export function groupNearby<T extends { id: string; location: LatLng }>(items: T[], radiusM = 25): T[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++)
      if (distanceM(items[i].location, items[j].location) <= radiusM) parent[find(i)] = find(j);
  const groups = new Map<number, T[]>();
  items.forEach((it, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), it]);
  });
  // csoporton belül észak→dél sorrend, hogy a feliratok listája a térképhez illeszkedjen
  return [...groups.values()].map((g) => g.sort((a, b) => b.location.lat - a.location.lat));
}

/** Egy csoport középpontja. */
export function centroid(points: LatLng[]): LatLng {
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}
