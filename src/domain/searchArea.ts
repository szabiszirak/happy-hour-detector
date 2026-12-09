// Keresési kör: a referenciapont (a helyed, vagy messziről a Kálvin tér) körüli sugár.
import { tx } from "./text";
import type { LatLng, Place } from "./types";
import { distanceM, formatDistance } from "./geo";

/** A választható sugarak méterben (csúszka és −/+ léptetők). */
export const RADIUS_STEPS = [250, 500, 750, 1000, 1500, 2000, 3000] as const;
export const DEFAULT_RADIUS_M = 1000;
export const MIN_RADIUS_M = RADIUS_STEPS[0];
export const MAX_RADIUS_M = RADIUS_STEPS[RADIUS_STEPS.length - 1];

/** „Összes”: nincs kör, minden hely látszik (a csúszka utolsó állása). */
export const ALL_RADIUS_M = Number.POSITIVE_INFINITY;
export const isAllRadius = (m: number) => m === ALL_RADIUS_M;
/** A csúszka és a −/+ léptetők állásai: a sugarak, végül az „Összes”. */
export const RADIUS_OPTIONS: readonly number[] = [...RADIUS_STEPS, ALL_RADIUS_M];

/** A legközelebbi megengedett állásra igazít (végtelen → „Összes”, érvénytelen → alapérték). */
export function snapRadius(m: number): number {
  if (isAllRadius(m)) return ALL_RADIUS_M;
  if (!Number.isFinite(m)) return DEFAULT_RADIUS_M;
  return RADIUS_STEPS.reduce((best, s) => (Math.abs(s - m) < Math.abs(best - m) ? s : best), RADIUS_STEPS[0]);
}

/** Egy állással kisebb / nagyobb (a széleken megáll; a legnagyobb kör után az „Összes”). */
export function stepRadius(current: number, dir: -1 | 1): number {
  const i = RADIUS_OPTIONS.indexOf(snapRadius(current));
  return RADIUS_OPTIONS[Math.min(RADIUS_OPTIONS.length - 1, Math.max(0, i + dir))];
}

export const radiusIndex = (m: number) => RADIUS_OPTIONS.indexOf(snapRadius(m));

export const formatRadius = (m: number) => (isAllRadius(m) ? tx("Összes") : formatDistance(m));

/** Mondatba illő leírás: „a 1,0 km-es körben” / „a teljes területen”. */
export const radiusPhrase = (m: number) => (isAllRadius(m) ? tx("a teljes területen") : tx("a {p0}-es körben", { p0: formatDistance(m) }));

/** A kör szélén lévő helyet még belülinek tekintjük (≤). */
export function inRadius(place: Pick<Place, "location">, center: LatLng, radiusM: number): boolean {
  return distanceM(center, place.location) <= radiusM;
}

/** Helyek szétválogatása körön belülire és kívülire. */
export function splitByRadius<T extends Pick<Place, "location">>(places: T[], center: LatLng, radiusM: number) {
  const inside: T[] = [];
  const outside: T[] = [];
  for (const p of places) (inRadius(p, center, radiusM) ? inside : outside).push(p);
  return { inside, outside };
}

/** Mekkora sugár kell legalább ahhoz, hogy a megadott hely bekerüljön (a következő lépcső), vagy null (akkor csak az „Összes”). */
export function radiusToInclude(place: Pick<Place, "location">, center: LatLng): number | null {
  const d = distanceM(center, place.location);
  return RADIUS_STEPS.find((s) => s >= d) ?? null;
}
