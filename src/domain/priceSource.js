// Forrással ellátott árak (2026-12-05): valódi helyhez a beépített adatokban csak a hely SAJÁT, nyilvános
// honlapjáról kiolvasott ital-ár kerülhet (data/website-prices.json). Itt van, hogyan jelenik meg, mikor
// számít elavultnak, és mi kerülhet be egyáltalán.
import { tx } from "./text";
/** Ennyi nap után „lehet, hogy elavult” jelzést kap az ár. */
export const PRICE_STALE_DAYS = 120;
/** Ennyi nap után az ár kikerül az ár szerinti rangsorból és keresésből (a hely lapján jelölve még látszik). */
export const PRICE_EXPIRED_DAYS = 365;
/** Ésszerűségi határok egy ital árára (Ft) és kiszerelésére (l). */
export const PRICE_LIMITS = { minFt: 200, maxFt: 20000, minL: 0.01, maxL: 1.5 };
const DAY_MS = 86400000;
const MONTHS = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];
const dateOf = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m)
        return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    // a túlcsorduló dátum (pl. 13. hónap) érvénytelen
    return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
};
/** Hány napos az ár (a letöltés napjától). Érvénytelen dátum → Infinity (elavultnak számít). */
export function priceAgeDays(src, now) {
    const d = dateOf(src.fetchedAt);
    if (!d)
        return Infinity;
    return Math.max(0, Math.floor((now.getTime() - d.getTime()) / DAY_MS));
}
export function priceFreshness(src, now) {
    const age = priceAgeDays(src, now);
    if (age > PRICE_EXPIRED_DAYS)
        return "expired";
    if (age > PRICE_STALE_DAYS)
        return "stale";
    return "fresh";
}
/** Megjelenő felirat, pl. „A hely honlapjáról · 2026. dec.” (+ elavultság). */
export function priceSourceLabel(src, now) {
    const d = dateOf(src.fetchedAt);
    const when = d ? `${d.getFullYear()}. ${MONTHS[d.getMonth()]}` : tx("ismeretlen időpont");
    const f = priceFreshness(src, now);
    const note = f === "stale" ? " · lehet, hogy elavult" : f === "expired" ? tx(" · több mint egy éves, nem számít a rangsorba") : "";
    return tx("A hely honlapjáról · {when}{note}", { when, note });
}
/** Ésszerű-e az ital: pozitív, határok közötti ár és kiszerelés; a HH-ár nem drágább a normál árnál. */
export function isPlausibleDrink(d) {
    const { minFt, maxFt, minL, maxL } = PRICE_LIMITS;
    if (!Number.isFinite(d.price) || d.price < minFt || d.price > maxFt)
        return false;
    if (!Number.isFinite(d.volumeL) || d.volumeL < minL || d.volumeL > maxL)
        return false;
    if (d.hhPrice !== undefined && (!Number.isFinite(d.hhPrice) || d.hhPrice < minFt || d.hhPrice > d.price))
        return false;
    return true;
}
/** Van-e a helynek érvényes (nem lejárt) ára: honlapról, a kocsmárostól vagy felhasználótól. */
export function hasPrice(place, now) {
    return place.drinks.some((d) => isRankable(d, now));
}
/** Hány helynél van ár (a „X helynél van ár” jelzéshez). */
export function priceCoverage(places, now) {
    return { withPrice: places.filter((p) => hasPrice(p, now)).length, total: places.length };
}
/** Számít-e az ital az ár szerinti rangsorban / keresésben: a több mint egy éves honlapos ár nem. */
export function isRankable(d, now) {
    return !d.source || priceFreshness(d.source, now) !== "expired";
}
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** A data/website-happy-hours.json egy helyre vonatkozó listájából érvényes, forrással ellátott HH-sávok. */
export function websiteHappyHours(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const r of raw) {
        const src = r?.source;
        if (!src || src.kind !== "website" || typeof src.url !== "string" || !/^https?:\/\//.test(src.url))
            continue;
        if (typeof src.fetchedAt !== "string" || !dateOf(src.fetchedAt))
            continue;
        const days = Array.isArray(r.days) ? [...new Set(r.days.map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort() : [];
        if (typeof r.id !== "string" || days.length === 0 || !HHMM.test(String(r.start)) || !HHMM.test(String(r.end)) || r.start === r.end)
            continue;
        out.push({ id: r.id, days, start: String(r.start), end: String(r.end), note: typeof r.note === "string" ? r.note : "", source: { kind: "website", url: src.url, fetchedAt: src.fetchedAt } });
    }
    return out;
}
const STYLES = new Set([
    "pilsner", "lager", "ipa", "wheat", "dark", "craft", "cider", "wine", "spritzer", "longdrink", "shot", "nonalcoholic",
]);
/**
 * A data/website-prices.json egy helyre vonatkozó listájából érvényes italokat készít: csak ismert fajta,
 * ésszerű ár / kiszerelés, http(s) forrás és ÉÉÉÉ-HH-NN dátum mellett. A hibás tételt kihagyja.
 */
export function websiteDrinks(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const r of raw) {
        const src = r?.source;
        if (!src || src.kind !== "website" || typeof src.url !== "string" || !/^https?:\/\//.test(src.url))
            continue;
        if (typeof src.fetchedAt !== "string" || !dateOf(src.fetchedAt))
            continue;
        if (typeof r.id !== "string" || typeof r.name !== "string" || !r.name.trim() || !STYLES.has(String(r.style)))
            continue;
        const d = {
            id: r.id,
            name: r.name.trim(),
            style: r.style,
            volumeL: Number(r.volumeL),
            price: Number(r.price),
            source: { kind: "website", url: src.url, fetchedAt: src.fetchedAt },
        };
        if (typeof r.subtype === "string")
            d.subtype = r.subtype;
        if (r.hhPrice !== undefined)
            d.hhPrice = Number(r.hhPrice);
        if (isPlausibleDrink(d))
            out.push(d);
    }
    return out;
}
