import { describe, expect, it } from "vitest";
import { applyTiming, elapsedMs, formatClock, formatDuration, fulfillmentOf, isTimingRunning, phaseDurations, timingFromTimeline } from "./fulfillment";
import { transition } from "./orderState";
import { advancedStats, basicDailyStats, hasProStats, localDay, localHourWeekday, median, ordersCsv, percentile, startOfLocalDay, } from "./stats";
const MIN = 60000;
// 2026-12-04 péntek 18:00 Budapest = 17:00 UTC
const T0 = Date.UTC(2026, 11, 4, 17, 0);
function order(id, o = {}) {
    return {
        id, venueId: "v1", tableId: "t1", tableLabel: "1-es asztal",
        lines: [{ itemId: "beer", name: "Csapolt világos", unitPriceHuf: 1000, qty: 2, lineTotalHuf: 2000 }],
        listSubtotalHuf: 2000, discountHuf: 0, subtotalHuf: 2000, tipHuf: 0, totalHuf: 2000,
        fee: { baseHuf: 2000, platformCommissionHuf: 100, venueNetHuf: 1900 },
        status: "pending_payment", pickupCode: id.toUpperCase().slice(0, 4), guestKeyHash: "x", ageConfirmed: true,
        payment: { barionPaymentId: `p-${id}`, barionStatus: "Succeeded" }, refunds: [],
        timeline: [{ status: "pending_payment", at: T0 - MIN, by: "server" }], createdAt: T0 - MIN, updatedAt: T0 - MIN, ...o,
    };
}
/** A rendelés végigvitele az állapotgépen, percben megadott időpontokkal (T0-tól). */
function run(o, steps) {
    const by = (s) => (s === "paid" || s === "attention" ? "server" : s === "refund_pending" ? "system" : "staff");
    return steps.reduce((x, [s, m]) => transition(x, s, by(s), T0 + m * MIN), o);
}
describe("átfutási idő mérése", () => {
    it("a fizetés igazolásakor indul, a „Kész”-nél áll meg; a „Kihozva” külön adat", () => {
        const o = run(order("a"), [["paid", 0], ["accepted", 1], ["ready", 7.5], ["served", 9]]);
        expect(o.fulfillment).toEqual({
            startedAt: T0, acceptedAt: T0 + MIN, readyAt: T0 + 7.5 * MIN, endedAt: T0 + 7.5 * MIN, servedAt: T0 + 9 * MIN, outcome: "completed", durationMs: 7.5 * MIN,
        });
        expect(phaseDurations(o.fulfillment)).toEqual({ waitMs: MIN, prepMs: 6.5 * MIN, deliveryMs: 1.5 * MIN });
    });
    it("fizetés előtt nincs mérés", () => {
        expect(order("a").fulfillment).toBeUndefined();
        expect(applyTiming(undefined, "accepted", T0)).toBeUndefined();
    });
    it("újratöltés: a folyamatban lévő idő a mentett kezdésből számolódik, bármikor", () => {
        const o = run(order("a"), [["paid", 0], ["accepted", 2]]);
        expect(isTimingRunning(o.fulfillment)).toBe(true);
        expect(elapsedMs(o.fulfillment, T0 + 4 * MIN + 12000)).toBe(4 * MIN + 12000);
        // egy új „oldalbetöltés” ugyanazt kapja
        expect(elapsedMs(structuredClone(o.fulfillment), T0 + 4 * MIN + 12000)).toBe(4 * MIN + 12000);
    });
    it("lezárás után nem fut tovább: mindig a rögzített érték", () => {
        const o = run(order("a"), [["paid", 0], ["accepted", 1], ["ready", 5]]);
        expect(isTimingRunning(o.fulfillment)).toBe(false);
        expect(elapsedMs(o.fulfillment, T0 + 60 * MIN)).toBe(5 * MIN);
    });
    it("negatív idő nem keletkezik: óraeltérésnél 0 és jelzés", () => {
        const f = applyTiming(applyTiming(undefined, "paid", T0), "ready", T0 - 30000);
        expect(f.durationMs).toBe(0);
        expect(f.clockSkew).toBe(true);
        expect(elapsedMs({ startedAt: T0 }, T0 - 5000)).toBe(0);
    });
    it("ismételt lépés nem írja felül a rögzített időpontot", () => {
        let f = applyTiming(undefined, "paid", T0);
        f = applyTiming(f, "ready", T0 + 3 * MIN);
        f = applyTiming(f, "ready", T0 + 9 * MIN);
        expect(f).toMatchObject({ startedAt: T0, readyAt: T0 + 3 * MIN, durationMs: 3 * MIN });
    });
    it("visszavonás (újra „paid”): a lezárás törlődik, a mérés az eredeti kezdéstől fut tovább", () => {
        let f = applyTiming(applyTiming(undefined, "paid", T0), "ready", T0 + 3 * MIN);
        f = applyTiming(f, "served", T0 + 4 * MIN);
        f = applyTiming(f, "paid", T0 + 10 * MIN);
        expect(f).toEqual({ startedAt: T0, reopened: 1 });
        expect(isTimingRunning(f)).toBe(true);
        expect(elapsedMs(f, T0 + 12 * MIN)).toBe(12 * MIN);
        // még nem lezárt mérésnél az ismételt „paid” nem változtat
        expect(applyTiming({ startedAt: T0 }, "paid", T0 + 5 * MIN)).toEqual({ startedAt: T0 });
    });
    it("elutasításkor „elutasítva” eredménnyel áll le", () => {
        const o = run(order("a"), [["paid", 0], ["rejected", 4], ["refund_pending", 4]]);
        expect(o.fulfillment).toMatchObject({ outcome: "rejected", durationMs: 4 * MIN });
    });
    it("kézi ellenőrzés után fizetett rendelésnél akkor indul, amikor a pultra kerül", () => {
        const o = run(order("a"), [["attention", 0], ["paid", 3], ["accepted", 4], ["ready", 6]]);
        expect(o.fulfillment).toMatchObject({ startedAt: T0 + 3 * MIN, durationMs: 3 * MIN });
    });
    it("régi (mérés előtti) rendelésnél az eseménynaplóból számol", () => {
        const o = run(order("a"), [["paid", 0], ["accepted", 1], ["ready", 8]]);
        const legacy = { ...o, fulfillment: undefined };
        expect(fulfillmentOf(legacy)).toEqual(o.fulfillment);
        expect(timingFromTimeline([])).toBeUndefined();
    });
    it("kijelzés", () => {
        expect(formatDuration(45000)).toBe("45 mp");
        expect(formatDuration(8 * MIN + 16000)).toBe("8 p 16 mp");
        expect(formatDuration(5 * MIN)).toBe("5 p");
        expect(formatDuration(65 * MIN)).toBe("1 ó 5 p");
        expect(formatDuration(-5)).toBe("0 mp");
        expect(formatClock(4 * MIN + 12000)).toBe("4:12");
        expect(formatClock(64 * MIN + 12000)).toBe("1:04:12");
    });
});
describe("statisztika – segédfüggvények", () => {
    it("medián és percentilis", () => {
        expect(median([])).toBeUndefined();
        expect(median([5, 1, 3])).toBe(3);
        expect(median([1, 2, 3, 4])).toBe(3); // 2,5 kerekítve
        expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
        expect(percentile([7], 90)).toBe(7);
    });
    it("budapesti nap, óra és a hét napja", () => {
        expect(localDay(T0)).toBe("2026-12-04");
        expect(localHourWeekday(T0)).toEqual({ hour: 18, weekday: 4 }); // péntek
        expect(localDay(Date.UTC(2026, 11, 4, 23, 30))).toBe("2026-12-05"); // éjfél után már másnap
        expect(new Date(startOfLocalDay(T0)).toISOString()).toBe("2026-12-03T23:00:00.000Z");
        // nyári időszámítás: 2026-07-01 00:00 Budapest = 2026-06-30 22:00 UTC
        expect(new Date(startOfLocalDay(Date.UTC(2026, 6, 1, 10, 0))).toISOString()).toBe("2026-06-30T22:00:00.000Z");
    });
});
describe("alap statisztika (a mai nap)", () => {
    const now = T0 + 30 * MIN;
    const a = run(order("a", { tipHuf: 200, totalHuf: 2200 }), [["paid", 0], ["accepted", 1], ["ready", 6]]);
    const b = run(order("b"), [["paid", 2], ["accepted", 3], ["ready", 12]]);
    const c = run(order("c", { lines: [{ itemId: "gin", name: "Gin tonic", unitPriceHuf: 2500, qty: 1, lineTotalHuf: 2500 }], totalHuf: 2500 }), [["paid", 20], ["accepted", 21]]);
    const d = run(order("d"), [["paid", 22]]);
    const rej = run(order("e"), [["paid", 4], ["rejected", 5], ["refund_pending", 5]]);
    rej.refunds = [{ amountHuf: 2000, reason: "Elfogyott", lineItemIds: [], requestedAt: T0 + 5 * MIN, completedAt: T0 + 6 * MIN, attempts: 1, commissionReversalHuf: 100 }];
    const yesterday = run(order("y", { createdAt: T0 - 24 * 60 * MIN }), [["paid", -24 * 60], ["accepted", -24 * 60 + 1], ["ready", -24 * 60 + 2]]);
    const unpaid = order("u", { payment: { barionPaymentId: "x", barionStatus: "Prepared" } });
    const s = basicDailyStats([a, b, c, d, rej, yesterday, unpaid], now);
    it("csak a mai, kifizetett rendelések", () => {
        expect(s.day).toBe("2026-12-04");
        expect(s.orders).toBe(5);
        expect(s.revenueHuf).toBe(2200 + 2000 + 2500 + 2000 + 0);
        expect(s.tipsHuf).toBe(200);
    });
    it("átfutás: átlag, medián, a leglassabb", () => {
        expect(s.completed).toBe(2);
        expect(s.avgMs).toBe(8 * MIN);
        expect(s.medianMs).toBe(8 * MIN);
        expect(s.slowest).toEqual({ orderId: "b", pickupCode: "B", ms: 10 * MIN });
    });
    it("folyamatban lévők és a legrégebben váró", () => {
        expect(s.inProgress).toBe(2);
        expect(s.oldestWaitingMs).toBe(10 * MIN);
    });
    it("top tételek, elutasítások, visszatérítések", () => {
        expect(s.topItems).toEqual([
            { name: "Csapolt világos", qty: 6 },
            { name: "Gin tonic", qty: 1 },
        ]);
        expect(s.rejected).toBe(1);
        expect(s.refunds).toEqual({ count: 1, huf: 2000 });
    });
});
describe("haladó statisztika", () => {
    const day = 24 * 60;
    const mk = (id, startMin, readyAfter, extra = {}) => run(order(id, { createdAt: T0 + startMin * MIN - MIN, ...extra }), [["paid", startMin], ["accepted", startMin + 1], ["ready", startMin + readyAfter], ["served", startMin + readyAfter + 1]]);
    const orders = [
        mk("a", 0, 5, { guestRef: "g1" }),
        mk("b", 1, 12, { guestRef: "g2", tableId: "t2", tableLabel: "Terasz" }),
        mk("c", 2, 8, { guestRef: "g1", promo: { codeId: "k", code: "HAPPY10", kind: "percent", value: 10 }, discountHuf: 200, totalHuf: 1800 }),
        mk("d", day, 6, { guestRef: "g3" }),
        mk("old", -7 * day, 20, { guestRef: "g2" }), // előző időszak
    ];
    const fb = [
        { id: "f1", venueId: "v1", orderId: "a", rating: 5, tags: [], createdAt: T0 + 10 * MIN },
        { id: "f2", venueId: "v1", orderId: "b", rating: 3, tags: [], createdAt: T0 + 20 * MIN },
    ];
    const st = advancedStats(orders, fb, { fromMs: T0 - 2 * MIN, toMs: T0 - 2 * MIN + 7 * day * MIN, targetMs: 10 * MIN, menu: [
            { id: "beer", venueId: "v1", name: "Csapolt világos", category: "beer", priceHuf: 1000, available: true },
            { id: "wine", venueId: "v1", name: "Fröccs", category: "wine", priceHuf: 900, available: true },
        ] });
    it("összesen, napi bontás és az előző időszak", () => {
        expect(st.totals.orders).toBe(4);
        expect(st.days.map((d) => [d.day, d.orders])).toEqual([["2026-12-04", 3], ["2026-12-05", 1]]);
        expect(st.previous.orders).toBe(1);
        expect(st.previous.avgMs).toBe(20 * MIN);
    });
    it("csúcsidők: hét napja × óra", () => {
        expect(st.heatmap[4][17]).toBe(1); // péntek 17:59 – az „a” 1 perccel korábban jött létre
        expect(st.heatmap[4][18]).toBe(2);
        expect(st.heatmap[5][17] + st.heatmap[5][18]).toBe(1); // szombat
    });
    it("részidők, P90, célidő", () => {
        expect(st.phases.waitMs).toBe(MIN);
        expect(st.p90Ms).toBe(12 * MIN);
        expect(st.target).toEqual({ targetMs: 10 * MIN, hit: 3, total: 4, rate: 0.75 });
        expect(st.phases.deliveryMs).toBe(MIN);
    });
    it("terhelés: lassabb, ha több rendelés fut egyszerre", () => {
        const busy = st.load.find((l) => l.label === "2–3 másik");
        expect(busy.count).toBe(1); // a „c” két másik mellett indult
        expect(st.load.reduce((s, l) => s + l.count, 0)).toBe(4);
    });
    it("termékek, akciók, asztalok", () => {
        expect(st.items.top[0]).toMatchObject({ name: "Csapolt világos", qty: 8 });
        expect(st.items.bottom[0]).toMatchObject({ name: "Fröccs", qty: 0 }); // sosem rendelték
        expect(st.promos.codes).toEqual([{ code: "HAPPY10", uses: 1, discountHuf: 200 }]);
        expect(st.promos.avgBasketWithHuf).toBe(1800);
        expect(st.tables[0]).toMatchObject({ label: "1-es asztal", orders: 3 });
    });
    it("vélemények: gyors vs. lassú rendelés", () => {
        expect(st.feedback.fast).toEqual({ avgStars: 5, count: 1 });
        expect(st.feedback.slow).toEqual({ avgStars: 3, count: 1 });
        expect(st.feedback.days).toEqual([{ day: "2026-12-04", avgStars: 4, count: 2 }]);
    });
    it("visszatérő vendégek (álnevesítve, helyen belül)", () => {
        // g1: a, c (c visszatérő); g2: korábban „old” → b visszatérő; g3: új
        expect(st.returning).toEqual({ guests: 3, returningGuests: 2, orders: 4, returningOrders: 2, rate: 0.5 });
    });
    it("előfizetés nélkül nincs haladó statisztika", () => {
        expect(hasProStats({ plan: "pro" })).toBe(true);
        expect(hasProStats({ plan: "basic" })).toBe(false);
        expect(hasProStats({})).toBe(false);
    });
    it("CSV: fejléc, sorok, képlet-injekció ellen védve", () => {
        const evil = mk("z", 3, 4, { tableLabel: "=HYPERLINK(\"x\")" });
        const csv = ordersCsv([orders[0], evil]);
        const lines = csv.trim().split("\n");
        expect(lines[0].split(";")[0]).toBe("rendelés");
        expect(lines).toHaveLength(3);
        expect(lines[1]).toContain(";300;"); // „a”: 5 perc = 300 mp
        expect(lines[2]).toContain(`"'=HYPERLINK(""x"")"`);
    });
});
