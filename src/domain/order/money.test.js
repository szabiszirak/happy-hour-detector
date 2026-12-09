import { describe, expect, it } from "vitest";
import { commissionFor, describeFeeModel, formatHuf, feeBreakdown, planRefund, priceLines, roundHuf, sumLines, tipOptions, validateCart, validateTip } from "./money";
const menu = [
    { id: "sor", venueId: "v", name: "Sör", category: "beer", priceHuf: 990, volume: "0,5 l", available: true },
    { id: "froccs", venueId: "v", name: "Fröccs", category: "wine", priceHuf: 890, available: true },
    { id: "elfogyott", venueId: "v", name: "Cider", category: "beer", priceHuf: 1200, available: false },
    { id: "masik", venueId: "x", name: "Más hely söre", category: "beer", priceHuf: 1, available: true },
];
describe("kosár", () => {
    it("ellenőrzi a tételeket, darabszámot, megjegyzést", () => {
        expect(validateCart([], menu, "v")).toEqual([{ code: "empty" }]);
        expect(validateCart([{ itemId: "sor", qty: 2 }], menu, "v")).toEqual([]);
        const errs = validateCart([
            { itemId: "nincs", qty: 1 },
            { itemId: "elfogyott", qty: 1 },
            { itemId: "sor", qty: 0 },
            { itemId: "froccs", qty: 1.5 },
            { itemId: "masik", qty: 1 },
            { itemId: "sor", qty: 1, note: "x".repeat(141) },
        ], menu, "v").map((e) => e.code);
        expect(errs).toEqual(["unknown_item", "unavailable", "bad_qty", "bad_qty", "unknown_item", "note_too_long"]);
        expect(validateCart([{ itemId: "sor", qty: 1 }, { itemId: "sor", qty: 2 }], menu, "v")[0].code).toBe("duplicate_line");
        expect(validateCart([{ itemId: "sor", qty: 1 }, { itemId: "sor", qty: 2, note: "jéggel" }], menu, "v")).toEqual([]);
    });
    it("az árat az étlapból számolja, nem a klienstől", () => {
        const evil = [{ itemId: "sor", qty: 3, priceHuf: 1 }];
        const lines = priceLines(evil, menu);
        expect(lines[0]).toMatchObject({ unitPriceHuf: 990, lineTotalHuf: 2970, volume: "0,5 l" });
        expect(sumLines(lines)).toBe(2970);
    });
});
describe("borravaló és jutalék", () => {
    it("borravaló-lehetőségek 10 Ft-ra kerekítve, felső határ", () => {
        expect(tipOptions(2970).map((t) => t.huf)).toEqual([0, 150, 300, 450]);
        expect(validateTip(0, 1000)).toBeNull();
        expect(validateTip(500, 1000)).toBeNull();
        expect(validateTip(501, 1000)).toMatch(/fele/);
        expect(validateTip(-1, 1000)).toMatch(/egész/);
        expect(validateTip(10.5, 1000)).toMatch(/egész/);
    });
    it("mindhárom díjmodell", () => {
        expect(commissionFor(10000, { kind: "subscription", monthlyHuf: 9900 })).toBe(0);
        expect(commissionFor(10000, { kind: "commission", bps: 300 })).toBe(300);
        expect(commissionFor(990, { kind: "commission", bps: 300, minHuf: 50 })).toBe(50);
        expect(commissionFor(100000, { kind: "commission", bps: 300, maxHuf: 1500 })).toBe(1500);
        expect(commissionFor(10000, { kind: "hybrid", monthlyHuf: 4900, bps: 150 })).toBe(150);
        expect(commissionFor(30, { kind: "commission", bps: 300, minHuf: 50 })).toBe(30); // sosem több az alapnál
        expect(roundHuf(29.5)).toBe(30);
    });
    it("a borravalóból nem vonunk jutalékot", () => {
        expect(feeBreakdown(10000, 1000, { kind: "commission", bps: 300 })).toEqual({ baseHuf: 10000, platformCommissionHuf: 300, venueNetHuf: 10700 });
    });
    it("forint-formázás", () => {
        expect(formatHuf(990)).toBe("990\u00a0Ft");
        expect(formatHuf(2180)).toBe("2180\u00a0Ft");
        expect(formatHuf(12500)).toBe("12\u00a0500\u00a0Ft");
        expect(formatHuf(1234567)).toBe("1\u00a0234\u00a0567\u00a0Ft");
    });
    it("érthető leírás", () => {
        expect(describeFeeModel({ kind: "subscription", monthlyHuf: 9900 })).toMatch(/^Havidíj 9900\sFt/);
        expect(describeFeeModel({ kind: "commission", bps: 250, minHuf: 20 })).toMatch(/2,5% jutalék \(min\. 20\sFt\)/);
        expect(describeFeeModel({ kind: "hybrid", monthlyHuf: 4900, bps: 150 })).toMatch(/\+ rendelésenként 1,5%/);
    });
});
describe("visszatérítés", () => {
    const order = {
        lines: [
            { itemId: "sor", name: "Sör", unitPriceHuf: 990, qty: 2, lineTotalHuf: 1980 },
            { itemId: "froccs", name: "Fröccs", unitPriceHuf: 890, qty: 1, lineTotalHuf: 890 },
        ],
        subtotalHuf: 2870,
        tipHuf: 290,
        totalHuf: 3160,
        fee: { baseHuf: 2870, platformCommissionHuf: 86, venueNetHuf: 3074 },
        refunds: [],
    };
    it("teljes: a teljes összeg borravalóval, a jutalék is visszajár a kocsmának", () => {
        expect(planRefund(order)).toEqual({ amountHuf: 3160, commissionReversalHuf: 86, lineItemIds: [], full: true });
        expect(planRefund(order, ["sor", "froccs"]).full).toBe(true);
    });
    it("részleges: a kiesett tétel + arányos borravaló", () => {
        const p = planRefund(order, ["froccs"]);
        expect(p).toMatchObject({ full: false, lineItemIds: ["froccs"], amountHuf: 890 + 90, commissionReversalHuf: 27 });
    });
    it("sosem térít vissza többet, mint ami még megmaradt", () => {
        const after = { ...order, refunds: [{ amountHuf: 980, reason: "x", lineItemIds: ["froccs"], requestedAt: 1, completedAt: 2, attempts: 1 }] };
        expect(planRefund(after).amountHuf).toBe(3160 - 980);
        const failed = { ...order, refunds: [{ amountHuf: 980, reason: "x", lineItemIds: ["froccs"], requestedAt: 1, error: "hiba", attempts: 1 }] };
        expect(planRefund(failed).amountHuf).toBe(3160);
    });
});
