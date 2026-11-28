import { describe, expect, it } from "vitest";
import { BAR_ACTIVE_STATUSES, canTransition, GUEST_STATUS_TEXT, transition, TransitionError, TRANSITIONS } from "./orderState";
import type { OrderStatus, TimelineEntry } from "./types";

describe("állapotgép", () => {
  it("fizetést csak a szerver igazolhat – a vendég és a pult nem", () => {
    expect(canTransition("pending_payment", "paid", "server")).toBe(true);
    expect(canTransition("pending_payment", "paid", "guest")).toBe(false);
    expect(canTransition("pending_payment", "paid", "staff")).toBe(false);
    expect(canTransition("pending_payment", "accepted", "staff")).toBe(false); // fizetetlen rendelés nem kerül a pultra
  });
  it("a vendég semmilyen átmenetet nem hajthat végre", () => {
    for (const rules of Object.values(TRANSITIONS)) for (const r of rules) expect(r.by).not.toContain("guest");
  });
  it("pult-folyamat és elutasítás → visszatérítés", () => {
    let o: { status: OrderStatus; timeline: TimelineEntry[]; updatedAt: number } = { status: "paid", timeline: [], updatedAt: 0 };
    o = transition(o, "accepted", "staff", 1);
    o = transition(o, "ready", "staff", 2);
    o = transition(o, "served", "staff", 3);
    expect(o.timeline.map((t) => t.status)).toEqual(["accepted", "ready", "served"]);
    expect(() => transition(o, "rejected", "staff", 4)).toThrow(TransitionError);
    let r: { status: OrderStatus; timeline: TimelineEntry[]; updatedAt: number } = { status: "accepted", timeline: [], updatedAt: 0 };
    r = transition(transition(r, "rejected", "staff", 1, "elfogyott"), "refund_pending", "system", 2);
    expect(r.timeline[0]).toMatchObject({ note: "elfogyott", by: "staff" });
    expect(canTransition("refund_failed", "refund_pending", "staff")).toBe(true);
    expect(canTransition("refunded", "refund_pending", "staff")).toBe(false);
  });
  it("minden állapotnak van vendégszövege; a pult csak fizetett rendelést lát", () => {
    for (const s of Object.keys(TRANSITIONS)) expect(GUEST_STATUS_TEXT[s as OrderStatus]).toBeTruthy();
    expect(BAR_ACTIVE_STATUSES).not.toContain("pending_payment");
  });
});
