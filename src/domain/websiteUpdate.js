const norm = (s) => s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
/** Összevetési kulcs: a zárójeles kiegészítés („(csapolt)”) és az írásjelek nem számítanak. */
export const baseKey = (d) => `${norm(d.name).replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, "")}@${Math.round(d.volumeL * 1000)}`;
const isWebsite = (d) => d.source?.kind === "website";
const fullKey = (d) => `${norm(d.name).replace(/[^a-z0-9]+/g, "")}@${Math.round(d.volumeL * 1000)}`;
const hasQualifier = (name) => /\(/.test(name);
/**
 * Ugyanaz-e az ital két listában: azonos név (+ kiszerelés), vagy azonos alapnév, ha legalább az egyiknél nincs
 * zárójeles kiegészítés („Soproni” ↔ „Soproni (csapolt)”). „Soproni (üveges)” ↔ „Soproni (csapolt)” nem ugyanaz.
 */
export function sameDrink(a, b) {
    if (fullKey(a) === fullKey(b))
        return true;
    return baseKey(a) === baseKey(b) && (!hasQualifier(a.name) || !hasQualifier(b.name));
}
/** Ár-változások két honlapos itallap között (új tétel, eltűnt tétel, más ár). */
export function websiteChanges(previous, current) {
    const used = new Set();
    const out = [];
    for (const d of current) {
        const o = previous.find((x) => !used.has(x) && fullKey(x) === fullKey(d)) ?? previous.find((x) => !used.has(x) && sameDrink(x, d));
        if (o)
            used.add(o);
        if (!o)
            out.push({ name: d.name, volumeL: d.volumeL, newPrice: d.price });
        else if (o.price !== d.price)
            out.push({ name: d.name, volumeL: d.volumeL, oldPrice: o.price, newPrice: d.price });
    }
    for (const o of previous)
        if (!used.has(o))
            out.push({ name: o.name, volumeL: o.volumeL, oldPrice: o.price });
    return out;
}
/** Vár-e jóváhagyásra a hely honlapjáról jött árváltozás (csak ellenőrzött kocsmárosú helyen). */
export function pendingWebsiteUpdate(place, hasOwner, previous) {
    if (!hasOwner || !previous?.length)
        return null;
    const current = place.drinks.filter(isWebsite);
    const fetchedAt = current.reduce((m, d) => (d.source.fetchedAt > m ? d.source.fetchedAt : m), "");
    if (!fetchedAt || (place.websiteReviewedAt && place.websiteReviewedAt >= fetchedAt))
        return null;
    const hidden = new Set(place.hiddenDrinkIds ?? []);
    const changes = websiteChanges(previous.filter((d) => !hidden.has(d.id)), current);
    return changes.length ? { placeId: place.id, fetchedAt, changes, previous } : null;
}
/** Amíg a kocsmáros nem döntött, a vendégek a korábbi (általa látott) honlapos árakat látják. */
export function withWebsiteReview(place, pending) {
    if (!pending)
        return place;
    const hidden = new Set(place.hiddenDrinkIds ?? []);
    return { ...place, drinks: [...place.drinks.filter((d) => !isWebsite(d)), ...pending.previous.filter((d) => !hidden.has(d.id))] };
}
/**
 * „Átveszem”: az új honlapos árak érvényesek lesznek. A kocsmáros korábbi, ugyanarra az italra vonatkozó
 * saját ára törlődik (különben az elsőbbség miatt az maradna látható).
 */
export function acceptWebsiteUpdate(place, pending) {
    return {
        ...place,
        drinks: place.drinks.filter((d) => !(d.byOwner && pending.changes.some((c) => sameDrink(c, d)))),
        websiteReviewedAt: pending.fetchedAt,
    };
}
/**
 * „Megtartom a mostanit”: a változott italok korábbi ára a kocsmáros saját áraként marad (elsőbbséget élvez a
 * honlapos árral szemben); az eltűnt italok is megmaradnak. Az új tételek honlapos árként jelennek meg.
 */
export function keepOwnPrices(place, pending, ctx) {
    const newId = ctx.newId ?? (() => `d-${globalThis.crypto.randomUUID()}`);
    const copies = [];
    for (const c of pending.changes) {
        if (c.oldPrice === undefined)
            continue;
        const o = pending.previous.find((x) => sameDrink(x, c) && x.price === c.oldPrice);
        if (!o)
            continue;
        const { source: _s, ...rest } = o;
        // a jelenlegi (honlapos) névvel, hogy az elsőbbség ugyanannak az italnak ismerje fel
        copies.push({ ...rest, name: c.name, id: newId(), byOwner: true, updatedAt: ctx.now, updatedBy: ctx.ownerName, confirmCount: 0 });
    }
    return {
        ...place,
        drinks: [...place.drinks.filter((d) => !(d.byOwner && copies.some((c) => sameDrink(c, d)))), ...copies],
        websiteReviewedAt: pending.fetchedAt,
    };
}
