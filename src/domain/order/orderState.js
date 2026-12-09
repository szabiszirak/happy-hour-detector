import { applyTiming } from "./fulfillment";
/** Engedélyezett átmenetek. A fizetéshez kötött lépéseket csak a szerver (Barion Payment/State alapján) teheti meg. */
export const TRANSITIONS = {
    pending_payment: [
        { to: "paid", by: ["server"] },
        { to: "payment_failed", by: ["server"] },
        { to: "expired", by: ["server", "system"] },
        { to: "attention", by: ["server"] },
    ],
    paid: [
        { to: "accepted", by: ["staff"] },
        // egykattintásos „Kész” (2026-12-05): elfogadás nélkül is
        { to: "ready", by: ["staff"] },
        { to: "rejected", by: ["staff", "system"] },
    ],
    accepted: [
        { to: "ready", by: ["staff"] },
        { to: "rejected", by: ["staff"] },
    ],
    ready: [{ to: "served", by: ["staff"] }],
    // „Visszavonás” a pultnál – ugyanazon a pultos napon (a szabályt a service ellenőrzi: reopenBlock)
    served: [{ to: "paid", by: ["staff"] }],
    // ha lemondott / lejárt rendelésre mégis sikeres fizetés érkezik: kézi ellenőrzés (és visszatérítés)
    payment_failed: [{ to: "attention", by: ["server"] }],
    expired: [{ to: "attention", by: ["server"] }],
    rejected: [{ to: "refund_pending", by: ["server", "system"] }],
    refund_pending: [
        { to: "refunded", by: ["server"] },
        { to: "refund_failed", by: ["server"] },
    ],
    refund_failed: [{ to: "refund_pending", by: ["server", "system", "staff"] }],
    refunded: [],
    // kézi ellenőrzés után: ha a fizetés mégis rendben van → paid, különben visszatérítés
    attention: [
        { to: "paid", by: ["server"] },
        { to: "payment_failed", by: ["server"] },
        { to: "rejected", by: ["staff"] },
    ],
};
/** A „served” a pultos napon belül még visszavonható (staffAct „reopen”), utána végleges. */
export const FINAL_STATUSES = ["served", "payment_failed", "expired", "refunded"];
/** A pult-nézetben „élő” (teendős) rendelések. Fizetetlen rendelés SOHA nem jelenik meg a pultnál. */
export const BAR_ACTIVE_STATUSES = ["paid", "accepted", "ready"];
export function canTransition(from, to, by) {
    return TRANSITIONS[from].some((r) => r.to === to && r.by.includes(by));
}
export class TransitionError extends Error {
    constructor(from, to, by) {
        super(`Nem engedélyezett átmenet: ${from} → ${to} (${by})`);
        this.from = from;
        this.to = to;
        this.by = by;
    }
}
/** Új állapot + idővonal-bejegyzés. Nem engedélyezett átmenetnél kivételt dob. */
export function transition(order, to, by, now, note) {
    if (!canTransition(order.status, to, by))
        throw new TransitionError(order.status, to, by);
    // átfutási idő: a fizetés igazolásától a „Kész”-ig (az állapotváltással együtt, a szerver órája szerint)
    const prevTiming = order.fulfillment;
    const timing = applyTiming(prevTiming, to, now);
    return {
        ...order,
        status: to,
        updatedAt: now,
        timeline: [...order.timeline, { status: to, at: now, by, ...(note ? { note } : {}) }],
        ...(timing ? { fulfillment: timing } : {}),
    };
}
/** A vendég állapotoldalán megjelenő szöveg. */
export const GUEST_STATUS_TEXT = {
    pending_payment: "Fizetés ellenőrzése…",
    paid: "Kifizetve – a pult megkapta a rendelésed",
    accepted: "Készül",
    ready: "Kész – hozzuk!",
    served: "Kihozva. Egészségedre!",
    payment_failed: "A fizetés nem sikerült – nem terheltünk semmit",
    expired: "A fizetési idő lejárt – nem terheltünk semmit",
    rejected: "A pult nem tudja teljesíteni – a pénzed visszautaljuk",
    refund_pending: "Visszatérítés folyamatban",
    refunded: "Visszatérítve",
    refund_failed: "A visszatérítés elakadt – a személyzet intézi, szólj a pultnál",
    attention: "A fizetést kézzel ellenőrizzük – szólj a pultnál",
};
export const STAFF_STATUS_TEXT = {
    paid: "Új",
    accepted: "Készül",
    ready: "Kész",
    served: "Kihozva",
    rejected: "Elutasítva",
    refund_pending: "Visszatérítés…",
    refunded: "Visszatérítve",
    refund_failed: "Visszatérítés hibás",
    attention: "Ellenőrizendő fizetés",
};
