import { isRankable } from "./priceSource";
import { distanceM } from "./geo";
import { currentPrice, pricePerLiter } from "./pricing";
import { happyHourStatus } from "./happyHour";
import { matchScore } from "./match";
import { matchesSelection } from "./drinkCatalog";
export const DEFAULT_FILTER = {
    category: null,
    styles: [],
    brand: null,
    brandQuery: "",
    maxPrice: undefined,
    maxDistanceM: 2000,
    hhOnly: false,
    sort: "perL",
};
const norm = (s) => s.toLocaleLowerCase("hu-HU").normalize("NFD").replace(/[̀-ͯ]/g, "");
/** A „Piák & árak” fül: ital-ajánlatok listája szűrve, rendezve. */
export function searchDrinks(places, filter, pos, now, profile) {
    const q = norm(filter.brandQuery.trim());
    const out = [];
    for (const place of places) {
        const distance = distanceM(pos, place.location);
        if (filter.maxDistanceM !== undefined && distance > filter.maxDistanceM)
            continue;
        const hhActive = happyHourStatus(place, now).kind === "active";
        if (filter.hhOnly && !hhActive)
            continue;
        const match = profile ? matchScore(place, profile, now) : undefined;
        for (const drink of place.drinks) {
            if (!isRankable(drink, now))
                continue; // a több mint egy éves honlapos ár nem számít
            if (!matchesSelection(drink, filter))
                continue;
            if (q && !norm(`${drink.name} ${drink.brand ?? ""}`).includes(q))
                continue;
            const { price, isHH } = currentPrice(drink, place, now);
            if (filter.maxPrice !== undefined && price > filter.maxPrice)
                continue;
            out.push({ place, drink, price, perL: pricePerLiter(price, drink.volumeL), isHH, distance, match });
        }
    }
    const cmp = {
        perL: (a, b) => a.perL - b.perL || a.distance - b.distance,
        price: (a, b) => a.price - b.price || a.distance - b.distance,
        distance: (a, b) => a.distance - b.distance || a.perL - b.perL,
        match: (a, b) => (b.match ?? 0) - (a.match ?? 0) || a.perL - b.perL,
    };
    // Fontos: a szponzoráció NEM szerepel a rendezésben – az organikus sorrend nem megvehető.
    return out.sort(cmp[filter.sort]);
}
/** A „Happy Hour” fül: most zajló, majd hamarosan induló akciók. */
export function happyHourList(places, pos, now) {
    const out = [];
    for (const place of places) {
        const status = happyHourStatus(place, now);
        if (status.kind === "none")
            continue;
        out.push({ place, status, distance: distanceM(pos, place.location) });
    }
    return out.sort((a, b) => {
        if (a.status.kind !== b.status.kind)
            return a.status.kind === "active" ? -1 : 1;
        return a.distance - b.distance;
    });
}
/**
 * Régi, hely-szintű kiemelés: a felület már NEM jeleníti meg (a kocsmák listája / térképe nem megvehető).
 * A fizetős kiemelés italokra szól – lásd pricing.ts rankDrinkOffers.
 */
export function activeSponsored(places, now) {
    return places.filter((p) => p.sponsored && p.sponsored.until > now.getTime());
}
