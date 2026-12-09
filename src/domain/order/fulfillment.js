// Rendelési átfutási idő: a fizetés szerveroldali igazolásától (ekkor jelenik meg a pulton)
// a „Kész” gombig. A mezőket csak a szerver írja (az állapotgép átmeneteivel együtt); a vendég nem látja.
import { tx } from "../text";
/** Az átmenethez tartozó időmérési frissítés. Csak még üres mezőt tölt ki – ismételt lépés nem írja felül. */
export function applyTiming(prev, to, at) {
    if (to === "paid") {
        if (prev?.startedAt === undefined)
            return { startedAt: at };
        if (prev.endedAt === undefined)
            return prev;
        // visszavonás: a mérés újra fut az eredeti kezdéstől; a lezárás adatai törlődnek
        const { startedAt, acceptedAt } = prev;
        return { startedAt, ...(acceptedAt !== undefined ? { acceptedAt } : {}), reopened: (prev.reopened ?? 0) + 1 };
    }
    if (!prev)
        return prev; // fizetés nélkül nincs mérés
    if (to === "accepted")
        return prev.acceptedAt !== undefined ? prev : { ...prev, acceptedAt: at };
    if (to === "ready")
        return prev.endedAt !== undefined ? prev : { ...prev, readyAt: at, ...close(prev.startedAt, at, "completed") };
    if (to === "served")
        return prev.servedAt !== undefined ? prev : { ...prev, servedAt: at };
    if (to === "rejected")
        return prev.endedAt !== undefined ? prev : { ...prev, ...close(prev.startedAt, at, "rejected") };
    return prev;
}
function close(start, end, outcome) {
    const raw = end - start;
    return { endedAt: end, outcome, durationMs: Math.max(0, raw), ...(raw < 0 ? { clockSkew: true } : {}) };
}
/** Régi (mérés előtti) rendelésnél az eseménynaplóból számolja vissza ugyanezt. */
export function timingFromTimeline(timeline) {
    let f;
    for (const e of [...timeline].sort((a, b) => a.at - b.at))
        f = applyTiming(f, e.status, e.at);
    return f;
}
export function fulfillmentOf(order) {
    return order.fulfillment ?? timingFromTimeline(order.timeline);
}
/** Eltelt idő: lezárt mérésnél a rögzített érték, folyamatban lévőnél a kezdés óta (újratöltés után is pontos). */
export function elapsedMs(f, now) {
    if (!f)
        return null;
    if (f.endedAt !== undefined)
        return f.durationMs ?? Math.max(0, f.endedAt - f.startedAt);
    return Math.max(0, now - f.startedAt);
}
export const isTimingRunning = (f) => !!f && f.endedAt === undefined;
/** Részidők (ms), ahol értelmezhető. */
export function phaseDurations(f) {
    const d = (a, b) => (a !== undefined && b !== undefined ? Math.max(0, b - a) : undefined);
    return { waitMs: d(f.startedAt, f.acceptedAt), prepMs: d(f.acceptedAt, f.readyAt), deliveryMs: d(f.readyAt, f.servedAt) };
}
/** „8 p 16 mp”, „45 mp”, „1 ó 5 p” */
export function formatDuration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60)
        return `${s} mp`;
    const m = Math.floor(s / 60);
    if (m < 60)
        return s % 60 ? `${m} p ${s % 60} mp` : `${m} p`;
    const h = Math.floor(m / 60);
    return m % 60 ? tx("{h} ó {p1} p", { h, p1: m % 60 }) : tx("{h} ó", { h });
}
/** Számláló: „4:12”, „1:04:12” */
export function formatClock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
