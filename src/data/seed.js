import raw from "../../data/places.osm.json";
import happyHoursByPlace from "../../data/happy-hours.json";
import websitePrices from "../../data/website-prices.json";
import websiteHH from "../../data/website-happy-hours.json";
import websiteHours from "../../data/website-opening-hours.json";
import { websiteDrinks, websiteHappyHours } from "../domain/priceSource";
import { hoursInfo } from "../domain/websiteHours";
import { realHappyHours } from "../domain/happyHour";
/** Csak a négyszögön belüli helyek kerülnek az MVP-be. */
/**
 * Havi ár-frissítés: a legutóbb változott helyek korábbi honlapos itallapja (data/website-prices.json `_previous`).
 * Kocsmárosú helyen ebből látszik, mi változott – a kocsmáros jóváhagyásáig ez marad érvényben.
 */
export const WEBSITE_PREVIOUS = Object.fromEntries(Object.entries((websitePrices._previous ?? {}))
    .map(([id, raw]) => [id, websiteDrinks(raw)])
    .filter(([, d]) => d.length));
export function seedPlaces() {
    return raw
        .filter((p) => p.osm.inMvp)
        .map((p) => ({
        id: p.id,
        osmId: p.osmId,
        name: p.name,
        address: p.address.startsWith("1") || !p.address ? p.address : `Budapest, ${p.address}`,
        location: p.location,
        vibes: p.vibes ?? [],
        info: {
            kind: p.osm.amenity,
            // OSM-nyitvatartás; ha hiányzik, a hely honlapjáról (forrással), eltérésnél OSM + jelzés
            ...hoursInfo(p.osm.openingHours || undefined, websiteHours[p.id]),
            website: p.osm.website || undefined,
            phone: p.osm.phone || undefined,
            source: p.osm.source,
            checkNeeded: p.osm.checkNeeded,
            ...(p.osm.missingSince ? { missingSince: p.osm.missingSince } : {}),
        },
        drinks: websiteDrinks(websitePrices[p.id]),
        // csak valódi idősáv: a honlapos, ha van; különben a kézzel rögzített, forrással ellátott sáv
        happyHours: (() => {
            const web = websiteHappyHours(websiteHH[p.id]);
            return web.length ? web : realHappyHours(happyHoursByPlace[p.id] ?? []);
        })(),
    }));
}
/** Valódi helyekhez nem találunk ki bejelentéseket. */
export function seedReports() {
    return [];
}
