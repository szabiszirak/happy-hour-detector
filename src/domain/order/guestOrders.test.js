import { describe, expect, it } from "vitest";
import { freshnessText, guestProgress, isActiveForGuest, isRepeatable, repeatOrder, summarizeLines } from "./guestOrders";
const menu = [
    { id: "sor", venueId: "v", name: "Sör", category: "beer", priceHuf: 1090, available: true },
    { id: "froccs", venueId: "v", name: "Fröccs", category: "wine", priceHuf: 890, available: false },
    { id: "szoda", venueId: "v", name: "Szóda", category: "soft", priceHuf: 250, available: true },
];
const prev = [
    { itemId: "sor", name: "Sör", qty: 2, unitPriceHuf: 990, note: "Hideg pohárba" },
    { itemId: "froccs", name: "Fröccs", qty: 1, unitPriceHuf: 890 },
    { itemId: "regi", name: "Régi koktél", qty: 1, unitPriceHuf: 2000 },
    { itemId: "szoda", name: "Szóda", qty: 19, unitPriceHuf: 250 },
];
describe("előző rendelés ismétlése", () => {
    it("a mostani étlap szerint: elfogyott / megszűnt kimarad, árváltozás jelezve, megjegyzés megmarad", () => {
        const r = repeatOrder([], prev, menu);
        expect(r.cart).toEqual([
            { itemId: "sor", qty: 2, note: "Hideg pohárba" },
            { itemId: "szoda", qty: 19 },
        ]);
        expect(r.added).toBe(21);
        expect(r.notices).toEqual([
            { kind: "price", name: "Sör", from: 990, to: 1090 },
            { kind: "removed", name: "Fröccs", reason: "unavailable" },
            { kind: "removed", name: "Régi koktél", reason: "gone" },
        ]);
    });
    it("a meglévő kosárhoz adja, max. 20 darab, a meglévő megjegyzés nem íródik felül", () => {
        const r = repeatOrder([{ itemId: "szoda", qty: 5, note: "Jéggel" }], prev, menu);
        expect(r.cart.find((l) => l.itemId === "szoda")).toEqual({ itemId: "szoda", qty: 20, note: "Jéggel" });
        expect(r.added).toBe(2 + 15);
    });
    it("csak kifizetett rendelés ismételhető; aktív rendelés felismerése", () => {
        for (const s of ["paid", "accepted", "ready", "served"])
            expect(isRepeatable(s)).toBe(true);
        for (const s of ["pending_payment", "payment_failed", "expired", "rejected", "refunded", "attention"])
            expect(isRepeatable(s)).toBe(false);
        expect(isActiveForGuest("accepted")).toBe(true);
        expect(isActiveForGuest("served")).toBe(false);
        expect(isActiveForGuest("payment_failed")).toBe(false);
        expect(summarizeLines(prev)).toBe("2× Sör, 1× Fröccs és még 2");
    });
});
describe("élő állapot", () => {
    const tl = [
        { status: "pending_payment", at: 100 },
        { status: "paid", at: 200 },
        { status: "accepted", at: 300 },
    ];
    it("elért lépések időponttal, a következő várt lépés aktív", () => {
        const p = guestProgress("accepted", tl);
        expect(p.steps.map((s) => s.state)).toEqual(["done", "done", "current", "todo"]);
        expect(p.steps.map((s) => s.at)).toEqual([200, 300, undefined, undefined]);
        expect(p.problem).toBeUndefined();
        expect(guestProgress("pending_payment", tl.slice(0, 1)).steps.map((s) => s.state)).toEqual(["current", "todo", "todo", "todo"]);
        expect(guestProgress("served", [...tl, { status: "ready", at: 400 }, { status: "served", at: 500 }]).steps.every((s) => s.state === "done")).toBe(true);
    });
    it("elutasítás és visszatérítés: kitérő ág az indoklással", () => {
        const p = guestProgress("refunded", [...tl, { status: "rejected", at: 350, note: "Elfogyott a fröccs" }, { status: "refund_pending", at: 351 }, { status: "refunded", at: 360 }]);
        expect(p.steps.map((s) => s.state)).toEqual(["done", "done", "todo", "todo"]);
        expect(p.problem).toEqual({ status: "refunded", at: 360, note: "Elfogyott a fröccs" });
        expect(guestProgress("payment_failed", [{ status: "pending_payment", at: 1 }, { status: "payment_failed", at: 2 }]).problem).toMatchObject({ status: "payment_failed", at: 2 });
    });
    it("frissesség", () => {
        expect(freshnessText(10000, 12000)).toBe("épp most frissítve");
        expect(freshnessText(10000, 22000)).toBe("frissítve 12 mp-e");
        expect(freshnessText(0, 125000)).toBe("frissítve 2 perce");
    });
});
