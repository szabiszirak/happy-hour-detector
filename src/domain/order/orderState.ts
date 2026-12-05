// A rendelés állapotgépe. Ki melyik átmenetet hajthatja végre – a kliens (vendég) egyiket sem.
import type { Order, OrderStatus, TimelineEntry } from "./types";
import { applyTiming, type FulfillmentTiming } from "./fulfillment";

export type Actor = TimelineEntry["by"];

interface Rule {
  to: OrderStatus;
  by: Actor[];
}

/** Engedélyezett átmenetek. A fizetéshez kötött lépéseket csak a szerver (Barion Payment/State alapján) teheti meg. */
export const TRANSITIONS: Record<OrderStatus, Rule[]> = {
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
export const FINAL_STATUSES: readonly OrderStatus[] = ["served", "payment_failed", "expired", "refunded"];
/** A pult-nézetben „élő” (teendős) rendelések. Fizetetlen rendelés SOHA nem jelenik meg a pultnál. */
export const BAR_ACTIVE_STATUSES: readonly OrderStatus[] = ["paid", "accepted", "ready"];

export function canTransition(from: OrderStatus, to: OrderStatus, by: Actor): boolean {
  return TRANSITIONS[from].some((r) => r.to === to && r.by.includes(by));
}

export class TransitionError extends Error {
  constructor(
    public readonly from: OrderStatus,
    public readonly to: OrderStatus,
    public readonly by: Actor,
  ) {
    super(`Nem engedélyezett átmenet: ${from} → ${to} (${by})`);
  }
}

/** Új állapot + idővonal-bejegyzés. Nem engedélyezett átmenetnél kivételt dob. */
export function transition<T extends Pick<Order, "status" | "timeline" | "updatedAt">>(order: T, to: OrderStatus, by: Actor, now: number, note?: string): T {
  if (!canTransition(order.status, to, by)) throw new TransitionError(order.status, to, by);
  // átfutási idő: a fizetés igazolásától a „Kész”-ig (az állapotváltással együtt, a szerver órája szerint)
  const prevTiming = (order as { fulfillment?: FulfillmentTiming }).fulfillment;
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
export const GUEST_STATUS_TEXT: Record<OrderStatus, string> = {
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

export const STAFF_STATUS_TEXT: Partial<Record<OrderStatus, string>> = {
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
