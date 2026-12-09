import { tx } from "./text";
import { happyHourStatus } from "./happyHour";
import { isRankable } from "./priceSource";
/**
 * Az ital ára most: Happy Hour alatt a kedvezményes ár, ha van (becsült sáv nem létezik: happyHourStatus kiszűri).
 */
export function currentPrice(drink, place, now) {
    const st = happyHourStatus(place, now);
    const hh = st.kind === "active";
    if (hh && drink.hhPrice !== undefined && drink.hhPrice < drink.price)
        return { price: drink.hhPrice, isHH: true };
    return { price: drink.price, isHH: false };
}
/** Ft/liter – enélkül a 0,3-as és a 0,5-ös korsó ára nem hasonlítható össze. */
export function pricePerLiter(price, volumeL) {
    return Math.round(price / volumeL);
}
export function formatFt(n, lang = "hu") {
    if (lang === "en")
        return `${n.toLocaleString("en-GB")} Ft`;
    return `${n.toLocaleString("hu-HU").replace(/ /g, " ")} Ft`;
}
export function formatVolume(l, lang = "hu") {
    if (l < 0.1)
        return `${Math.round(l * 100)} cl`;
    return lang === "en" ? `${l} l` : `${String(l).replace(".", ",")} l`;
}
/** A hely legolcsóbb söre most (korsó-egyenértékben, Ft/l alapján). */
export function cheapestBeer(place, now) {
    const beerStyles = new Set(["pilsner", "lager", "ipa", "wheat", "dark", "craft"]);
    let best = null;
    for (const d of place.drinks) {
        if (!beerStyles.has(d.style) || !isRankable(d, now))
            continue;
        const { price, isHH } = currentPrice(d, place, now);
        const perL = pricePerLiter(price, d.volumeL);
        if (!best || perL < best.perL)
            best = { drink: d, price, perL, isHH };
    }
    return best;
}
export const PROMOTION_STATUS_LABELS = {
    requested: "Jóváhagyásra vár",
    active: "Aktív",
    rejected: "Elutasítva",
};
export const PROMO_LIMITS = {
    /** Egy listában legfeljebb ennyi kiemelt ajánlat jelenik meg. */
    maxSponsoredSlots: 2,
    taglineMax: 60,
    minDays: 1,
    maxDays: 30,
    /** Egy helynek egyszerre ennyi élő (kért vagy aktív) kiemelése lehet. */
    maxOpenPerPlace: 3,
};
const DAY_MS = 86400000;
/** Lejárt-e (az aktív kiemelés is lejár az `until` után – ezt nem kell külön állapotba írni). */
export function promotionEnded(p, now) {
    return now >= p.until;
}
/** Felhasználónak szóló állapot: kért / aktív / lejárt / elutasítva. */
export function promotionStateLabel(p, now) {
    if (p.status === "rejected")
        return PROMOTION_STATUS_LABELS.rejected;
    if (promotionEnded(p, now))
        return tx("Lejárt");
    if (p.status === "active" && now < p.startsAt)
        return tx("Ütemezve");
    return PROMOTION_STATUS_LABELS[p.status];
}
/**
 * Kiemelés kérése. `isOwner`: a kérő ellenőrzött kocsmárosa-e a helynek (ownership.isVerifiedOwner).
 * Az eredmény mindig `requested` – aktív csak admin döntéssel lesz.
 */
export function buildPromotionRequest(input, place, isOwner, uid, existing, id, now) {
    if (!isOwner)
        throw new Error(tx("Kiemelést csak a hely ellenőrzött kocsmárosa kérhet."));
    if (input.placeId !== place.id)
        throw new Error(tx("Rossz hely."));
    const drink = place.drinks.find((d) => d.id === input.drinkId);
    if (!drink)
        throw new Error(tx("Ez az ital nincs a hely itallapján."));
    if (!Number.isInteger(input.days) || input.days < PROMO_LIMITS.minDays || input.days > PROMO_LIMITS.maxDays)
        throw new Error(tx("A futamidő {minDays}–{maxDays} nap lehet.", { minDays: PROMO_LIMITS.minDays, maxDays: PROMO_LIMITS.maxDays }));
    const tagline = input.tagline.trim();
    if (tagline.length > PROMO_LIMITS.taglineMax)
        throw new Error(tx("Az ajánlószöveg legfeljebb {taglineMax} karakter.", { taglineMax: PROMO_LIMITS.taglineMax }));
    if (input.startsAt < now - 60000)
        throw new Error(tx("A kezdés nem lehet a múltban."));
    const open = existing.filter((p) => p.placeId === place.id && p.status !== "rejected" && !promotionEnded(p, now));
    if (open.some((p) => p.drinkId === drink.id))
        throw new Error(tx("Erre az italra már van kért vagy futó kiemelés."));
    if (open.length >= PROMO_LIMITS.maxOpenPerPlace)
        throw new Error(tx("Egyszerre legfeljebb {maxOpenPerPlace} kiemelés lehet.", { maxOpenPerPlace: PROMO_LIMITS.maxOpenPerPlace }));
    return {
        id,
        placeId: place.id,
        drinkId: drink.id,
        drinkName: drink.name,
        tagline,
        startsAt: input.startsAt,
        until: input.startsAt + input.days * DAY_MS,
        status: "requested",
        requestedBy: uid,
        requestedAt: now,
    };
}
/** Admin döntés egy kiemelési kérésről (aktiválás a díj rendezése után, vagy elutasítás). */
export function decidePromotion(p, decision, reviewer, now, note = "") {
    if (!reviewer.isAdmin)
        throw new Error(tx("Kiemelést csak admin aktiválhat."));
    if (p.status !== "requested")
        throw new Error(tx("Ez a kérés már el van bírálva."));
    if (decision === "reject")
        return { ...p, status: "rejected", reviewNote: note.trim() || undefined };
    if (promotionEnded(p, now))
        throw new Error(tx("A kért időszak már lejárt."));
    return { ...p, status: "active", activatedAt: now, activatedBy: reviewer.uid };
}
/**
 * Élő-e most a kiemelés: admin aktiválta, időn belül van, a hely ellenőrzött kocsmárosa kérte,
 * és az ital még az itallapon van.
 */
export function isPromotionLive(p, place, ownerUid, now) {
    return (p.status === "active" &&
        p.activatedBy !== undefined &&
        now >= p.startsAt &&
        now < p.until &&
        ownerUid !== undefined &&
        ownerUid === p.requestedBy &&
        !!place &&
        place.id === p.placeId &&
        place.drinks.some((d) => d.id === p.drinkId));
}
/** A most élő kiemelések kulcsa: `placeId/drinkId` → kiemelés. */
export function livePromotionIndex(promos, places, owners, now) {
    const byId = new Map(places.map((p) => [p.id, p]));
    const out = new Map();
    for (const p of promos)
        if (isPromotionLive(p, byId.get(p.placeId), owners[p.placeId]?.uid, now))
            out.set(`${p.placeId}/${p.drinkId}`, p);
    return out;
}
/**
 * „Piák & árak”: a szűrt, organikusan rendezett ajánlatokból kiválasztja a kiemelteket egy külön blokkba.
 * - csak olyan ajánlat lehet kiemelt, ami a felhasználó szűrésének amúgy is megfelel (az organikus listában van);
 * - a kiemelt blokk sorrendje az organikus sorrend (nem a fizetett összeg), legfeljebb `slots` darab, helyenként 1;
 * - az organikus lista VÁLTOZATLAN (ugyanaz a tömb-tartalom és sorrend) – a kiemelt tétel ott is a helyén marad.
 */
export function rankDrinkOffers(organic, live, slots = PROMO_LIMITS.maxSponsoredSlots) {
    const sponsored = [];
    const usedPlaces = new Set();
    for (const o of organic) {
        if (sponsored.length >= slots)
            break;
        const promo = live.get(`${o.place.id}/${o.drink.id}`);
        if (!promo || usedPlaces.has(o.place.id))
            continue;
        usedPlaces.add(o.place.id);
        sponsored.push({ ...o, promo });
    }
    return { sponsored, organic };
}
/** A hely saját itallapja: az élő kiemelések felül („Szponzorált”), utána a többi eredeti sorrendben. */
export function orderPlaceMenu(place, live) {
    const rows = place.drinks.map((drink) => ({ drink, promo: live.get(`${place.id}/${drink.id}`) }));
    return [...rows.filter((r) => r.promo), ...rows.filter((r) => !r.promo)];
}
