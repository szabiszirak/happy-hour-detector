// „Most happy hour van” értesítés a kedvenc helyekre: csak az induláskor szól (nem ismétel).
import { tx } from "./text";
import { happyHourStatus } from "./happyHour";
/** A kedvencek közül azok, ahol most happy hour van. */
export function activeFavoriteHH(places, favorites, now) {
    const fav = new Set(favorites);
    return new Set(places.filter((p) => fav.has(p.id) && happyHourStatus(p, now).kind === "active").map((p) => p.id));
}
/** Az előző állapothoz képest most indult happy hourök. Az első méréskor (prev = null) nem szól. */
export function newlyStarted(prev, current) {
    if (!prev)
        return [];
    return [...current].filter((id) => !prev.has(id));
}
/** Értesítés szövege. */
export function hhNotificationText(place, now) {
    const st = happyHourStatus(place, now);
    if (st.kind !== "active")
        return `${place.name}: happy hour`;
    return tx("🍻 {name}: most indult a happy hour, {end}-ig", { name: place.name, end: st.slot.end });
}
