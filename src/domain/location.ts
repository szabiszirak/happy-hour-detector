import type { LatLng } from "./types";
import { AREA_CORNERS, AREAS, distanceToPolygonM, isInsidePolygon } from "./geo";

/** A területek középpontja (a sarkok átlaga). */
export const AREA_CENTER: LatLng = {
  lat: AREA_CORNERS.reduce((s, c) => s + c.at.lat, 0) / AREA_CORNERS.length,
  lng: AREA_CORNERS.reduce((s, c) => s + c.at.lng, 0) / AREA_CORNERS.length,
};

/**
 * Ha a legközelebbi területtől ennél messzebb vagy, a valódi helyet nem használjuk a távolságokhoz
 * (értelmetlen lenne „8,4 km”-t írni minden kocsma mellé) – helyette a Kálvin térhez mérünk, és ezt kiírjuk.
 * 2026-12-08 óta a területektől mérünk, nem egy középponttól: a terület már a Dráva utcától a Nagyvárad térig tart.
 */
export const NEARBY_LIMIT_M = 1500;

/** Távolság a legközelebbi területtől (0, ha valamelyiken belül van). */
export function distanceToAreasM(p: LatLng): number {
  let best = Infinity;
  for (const a of AREAS) {
    if (isInsidePolygon(p, a.polygon)) return 0;
    best = Math.min(best, distanceToPolygonM(p, a.polygon));
  }
  return best;
}

export type GeoStatus =
  | { kind: "idle" } // még nem kértük
  | { kind: "asking" } // a böngésző épp engedélyt kér
  | { kind: "tracking"; accuracy: number } // követjük, a helyzet a környéken van
  | { kind: "faraway"; distance: number; accuracy: number } // megvan, de messze van
  | { kind: "manual" } // a felhasználó a térképre koppintva adta meg
  | { kind: "denied" } // a felhasználó letiltotta
  | { kind: "unavailable" }; // nincs helymeghatározás / hiba / időtúllépés

/** Egy friss GPS-adatból: használjuk-e, és milyen állapotot mutatunk. */
export function classifyFix(fix: LatLng, accuracy: number): { usePosition: boolean; status: GeoStatus } {
  const d = distanceToAreasM(fix);
  if (d > NEARBY_LIMIT_M) return { usePosition: false, status: { kind: "faraway", distance: d, accuracy } };
  return { usePosition: true, status: { kind: "tracking", accuracy } };
}

/** GeolocationPositionError.code → állapot (1 = PERMISSION_DENIED). */
export function classifyError(code: number): GeoStatus {
  return code === 1 ? { kind: "denied" } : { kind: "unavailable" };
}
