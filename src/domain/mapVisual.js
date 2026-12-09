import { hasPrice } from "./priceSource";
import { happyHourStatus } from "./happyHour";
import { openState } from "./openingHours";
import { inRadius } from "./searchArea";
export function markerVisual(place, o) {
    const open = openState(place.info?.openingHours, o.now);
    const hh = happyHourStatus(place, o.now).kind === "active";
    const state = hh ? "active" : open.kind === "open" ? "open" : "closed";
    const inside = inRadius(place, o.center, o.radiusM);
    const openOk = !o.openOnly || open.kind === "open";
    const highlightOk = !o.highlightIds || o.highlightIds.has(place.id);
    const priceOk = !o.pricedOnly || hasPrice(place, o.now);
    const matches = inside && openOk && highlightOk && priceOk;
    let look;
    if (!inside)
        look = "dimmed";
    else if (!openOk || !highlightOk || !priceOk)
        look = "muted";
    else if (o.openOnly)
        look = "open-ring";
    else
        look = "normal";
    return { look, state, inRadius: inside, open, matches };
}
/** Csoport (közeli helyek) megjelenése: a „legjobb” tag számít. */
export function groupLook(visuals) {
    const order = ["open-ring", "normal", "muted", "dimmed"];
    return order.find((l) => visuals.some((v) => v.look === l)) ?? "dimmed";
}
/** A listába kerülő helyek (minden szűrőnek megfelelnek) és a körön kívül maradók száma. */
export function filterForList(places, o) {
    const shown = [];
    let outsideCount = 0;
    for (const p of places) {
        const v = markerVisual(p, o);
        if (v.matches)
            shown.push(p);
        else if (!v.inRadius && (!o.openOnly || v.open.kind === "open") && (!o.pricedOnly || hasPrice(p, o.now)))
            outsideCount++;
    }
    return { shown, outsideCount };
}
