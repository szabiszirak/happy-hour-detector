// Vevői figyelmeztetés összeg felett: ha a fizetendő végösszeg (kedvezmény után, borravalóval – amit a Barion
// levon) ELÉRI VAGY MEGHALADJA a küszöböt, fizetés előtt át kell néznie és pipával meg kell erősítenie.
// A küszöböt minden vendég maga állítja (a böngészőjében marad meg).
import { CART_LIMITS } from "./money";
export const AMOUNT_WARNING = {
    defaultHuf: 10000,
    minHuf: 1000,
    /** A rendelés felső határa – fölötte nincs értelme figyelmeztetni. */
    maxHuf: CART_LIMITS.maxTotalHuf,
    stepHuf: 100,
    presets: [5000, 10000, 20000],
};
/** Beírt / kiválasztott küszöb ellenőrzése: egész forint, 100-ra kerekítve, a határok között. */
export function normalizeThreshold(input) {
    const n = typeof input === "number" ? input : typeof input === "string" ? Number(input.replace(/[\s.]/g, "").replace(/ft$/i, "")) : NaN;
    if (!Number.isFinite(n))
        return { ok: false, error: "not_number" };
    const huf = Math.round(n / AMOUNT_WARNING.stepHuf) * AMOUNT_WARNING.stepHuf;
    if (huf < AMOUNT_WARNING.minHuf)
        return { ok: false, error: "too_low" };
    if (huf > AMOUNT_WARNING.maxHuf)
        return { ok: false, error: "too_high" };
    return { ok: true, huf };
}
export const THRESHOLD_ERROR_TEXT = {
    not_number: "Számot adj meg forintban.",
    too_low: `Legalább ${AMOUNT_WARNING.minHuf.toLocaleString("hu-HU")} Ft legyen.`,
    too_high: `Legfeljebb ${AMOUNT_WARNING.maxHuf.toLocaleString("hu-HU")} Ft lehet.`,
};
/** Mentett küszöb beolvasása – hibás vagy hiányzó érték helyett az alapértelmezett. */
export function parseStoredThreshold(raw) {
    if (raw === null || raw === undefined || raw.trim() === "")
        return AMOUNT_WARNING.defaultHuf;
    const r = normalizeThreshold(raw);
    return r.ok ? r.huf : AMOUNT_WARNING.defaultHuf;
}
/** Kell-e figyelmeztetni: a végösszeg eléri vagy meghaladja a küszöböt. */
export const needsAmountReview = (totalHuf, thresholdHuf) => totalHuf >= thresholdHuf;
export function canPayWithAmount(totalHuf, thresholdHuf, ack) {
    if (!needsAmountReview(totalHuf, thresholdHuf))
        return true;
    return !!ack && ack.totalHuf === totalHuf && ack.thresholdHuf === thresholdHuf;
}
/**
 * Mi történjen a „Fizetés” gomb megnyomásakor: a küszöb alatt (vagy érvényes megerősítéssel) mehet a fizetés,
 * különben felugró ablak kér megerősítést („Mégsem” / „Átnéztem, fizetek”).
 */
export function payClickAction(totalHuf, thresholdHuf, ack) {
    return canPayWithAmount(totalHuf, thresholdHuf, ack) ? "pay" : "review";
}
