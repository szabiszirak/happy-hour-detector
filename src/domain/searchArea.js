// Keresési kör: a referenciapont (a helyed, vagy messziről a Kálvin tér) körüli sugár.
import { tx } from "./text";
import { distanceM, formatDistance } from "./geo";
/** A választható sugarak méterben (csúszka és −/+ léptetők). */
export const RADIUS_STEPS = [250, 500, 750, 1000, 1500, 2000, 3000];
export const DEFAULT_RADIUS_M = 1000;
export const MIN_RADIUS_M = RADIUS_STEPS[0];
export const MAX_RADIUS_M = RADIUS_STEPS[RADIUS_STEPS.length - 1];
/** „Összes”: nincs kör, minden hely látszik (a csúszka utolsó állása). */
export const ALL_RADIUS_M = Number.POSITIVE_INFINITY;
export const isAllRadius = (m) => m === ALL_RADIUS_M;
/** A csúszka és a −/+ léptetők állásai: a sugarak, végül az „Összes”. */
export const RADIUS_OPTIONS = [...RADIUS_STEPS, ALL_RADIUS_M];
/** A legközelebbi megengedett állásra igazít (végtelen → „Összes”, érvénytelen → alapérték). */
export function snapRadius(m) {
    if (isAllRadius(m))
        return ALL_RADIUS_M;
    if (!Number.isFinite(m))
        return DEFAULT_RADIUS_M;
    return RADIUS_STEPS.reduce((best, s) => (Math.abs(s - m) < Math.abs(best - m) ? s : best), RADIUS_STEPS[0]);
}
/** Egy állással kisebb / nagyobb (a széleken megáll; a legnagyobb kör után az „Összes”). */
export function stepRadius(current, dir) {
    const i = RADIUS_OPTIONS.indexOf(snapRadius(current));
    return RADIUS_OPTIONS[Math.min(RADIUS_OPTIONS.length - 1, Math.max(0, i + dir))];
}
export const radiusIndex = (m) => RADIUS_OPTIONS.indexOf(snapRadius(m));
export const formatRadius = (m) => (isAllRadius(m) ? tx("Összes") : formatDistance(m));
/** Mondatba illő leírás: „a 1,0 km-es körben” / „a teljes területen”. */
export const radiusPhrase = (m) => (isAllRadius(m) ? tx("a teljes területen") : tx("a {p0}-es körben", { p0: formatDistance(m) }));
/** A kör szélén lévő helyet még belülinek tekintjük (≤). */
export function inRadius(place, center, radiusM) {
    return distanceM(center, place.location) <= radiusM;
}
/** Helyek szétválogatása körön belülire és kívülire. */
export function splitByRadius(places, center, radiusM) {
    const inside = [];
    const outside = [];
    for (const p of places)
        (inRadius(p, center, radiusM) ? inside : outside).push(p);
    return { inside, outside };
}
/** Mekkora sugár kell legalább ahhoz, hogy a megadott hely bekerüljön (a következő lépcső), vagy null (akkor csak az „Összes”). */
export function radiusToInclude(place, center) {
    const d = distanceM(center, place.location);
    return RADIUS_STEPS.find((s) => s >= d) ?? null;
}
