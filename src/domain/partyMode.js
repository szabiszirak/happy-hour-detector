import { distanceM } from "./geo";
import { inRadius } from "./searchArea";
import { openState } from "./openingHours";
import { matchScore } from "./match";
export const PARTY_EMPTY_TEXT = {
    noneInRadius: "A keresési körödön belül nincs hely – növeld a kört.",
    noneOpen: "A körön belül most semmi sincs nyitva.",
    noneTaste: "A körön belül nincs az ízlésedhez illő hely – kapcsold ki az ízlés szerinti szűrést.",
    allDrawn: "Ma este már minden szóba jöhető helyet kisorsoltál.",
};
export const PARTY_TASTE_MIN = 50;
/** Rejtett módban ennyi méteren belül derül ki a hely neve. */
export const PARTY_REVEAL_M = 50;
export function partyCandidates(places, o) {
    let list = places.filter((p) => inRadius(p, o.center, o.radiusM));
    if (!list.length)
        return { candidates: [], reason: "noneInRadius" };
    if (o.openOnly) {
        list = list.filter((p) => {
            const k = openState(p.info?.openingHours, o.now).kind;
            return k === "open" || (o.includeUnknownHours && k === "unknown");
        });
        if (!list.length)
            return { candidates: [], reason: "noneOpen" };
    }
    if (o.useTaste && o.profile.categories.length > 0) {
        list = list.filter((p) => matchScore(p, o.profile, o.now) >= PARTY_TASTE_MIN);
        if (!list.length)
            return { candidates: [], reason: "noneTaste" };
    }
    const ex = new Set(o.exclude);
    const fresh = list.filter((p) => !ex.has(p.id));
    if (!fresh.length)
        return { candidates: [], reason: "allDrawn" };
    return { candidates: [...fresh].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) };
}
/** Egyenletes véletlen választás (rand: 0 ≤ x < 1). */
export function drawPlace(candidates, rand) {
    if (!candidates.length)
        return null;
    const i = Math.min(candidates.length - 1, Math.floor(rand() * candidates.length));
    return candidates[i];
}
/** Irány fokban (0 = észak, óramutató szerint). */
export function bearingDeg(from, to) {
    const r = Math.PI / 180;
    const y = Math.sin((to.lng - from.lng) * r) * Math.cos(to.lat * r);
    const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos((to.lng - from.lng) * r);
    return ((Math.atan2(y, x) / r) % 360 + 360) % 360;
}
const COMPASS = ["É", "ÉK", "K", "DK", "D", "DNy", "Ny", "ÉNy"];
export function compassHu(deg) {
    return COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
/** Az „este” kulcsa: hajnali 6-ig az előző nap estéje számít. */
export function partyEveningKey(now) {
    const d = new Date(now.getTime() - 6 * 3600 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** A mentett „ma este már kisorsolt” lista – csak ha ugyanarra az estére szól. */
export function parseDrawn(raw, eveningKey) {
    if (!raw)
        return [];
    try {
        const v = JSON.parse(raw);
        if (v.key !== eveningKey || !Array.isArray(v.ids))
            return [];
        return v.ids.filter((x) => typeof x === "string").slice(0, 200);
    }
    catch {
        return [];
    }
}
export function serializeDrawn(eveningKey, ids) {
    return JSON.stringify({ key: eveningKey, ids: ids.slice(-200) });
}
/** Rejtett mód: a név akkor derül ki, ha közel vagy, vagy ha a felhasználó felfedi. */
export function isRevealed(hidden, revealedByUser, me, place) {
    return !hidden || revealedByUser || distanceM(me, place) <= PARTY_REVEAL_M;
}
/** Gyalogos útvonal az OpenStreetMapen – csak a két koordinátát adja át. */
export function walkingRouteUrl(from, to) {
    const f = (p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${f(from)}%3B${f(to)}`;
}
