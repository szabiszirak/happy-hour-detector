import { describe, expect, it } from "vitest";
import { noticeText, parseCart, reconcileCart, serializeCart } from "./cartPersist";
const menu = [
    { id: "sor", venueId: "v", name: "Sör", category: "beer", priceHuf: 990, available: true },
    { id: "froccs", venueId: "v", name: "Fröccs", category: "wine", priceHuf: 890, available: true },
];
describe("kosár megőrzése", () => {
    it("mentés → visszatöltés", () => {
        const raw = serializeCart([{ itemId: "sor", qty: 2, note: "hideg" }], menu, "NYAR10");
        expect(parseCart(raw)).toEqual({ v: 1, lines: [{ itemId: "sor", qty: 2, note: "hideg" }], seenPrices: { sor: 990 }, code: "NYAR10" });
    });
    it("sérült vagy idegen tartalom → üres kosár, hibás sorok kiszűrve", () => {
        expect(parseCart("{nem json")).toEqual({ v: 1, lines: [], seenPrices: {} });
        expect(parseCart(null).lines).toEqual([]);
        expect(parseCart(JSON.stringify({ v: 1, lines: [{ itemId: "sor", qty: 99 }, { itemId: 5, qty: 1 }, { itemId: "froccs", qty: 1 }], seenPrices: { sor: "x" } }))).toEqual({
            v: 1,
            lines: [{ itemId: "froccs", qty: 1 }],
            seenPrices: {},
        });
    });
    it("egyeztetés az aktuális étlappal: elfogyott / megszűnt ki, árváltozás jelezve", () => {
        const saved = parseCart(serializeCart([{ itemId: "sor", qty: 1 }, { itemId: "froccs", qty: 1 }, { itemId: "regi", qty: 1 }], [...menu, { ...menu[0], id: "regi", name: "Régi sör" }]));
        const now = [{ ...menu[0], priceHuf: 1090 }, { ...menu[1], available: false }];
        const r = reconcileCart(saved, now, { regi: "Régi sör" });
        expect(r.lines.map((l) => l.itemId)).toEqual(["sor"]);
        expect(r.notices).toEqual([
            { kind: "price", name: "Sör", from: 990, to: 1090 },
            { kind: "removed", name: "Fröccs", reason: "unavailable" },
            { kind: "removed", name: "Régi sör", reason: "gone" },
        ]);
        expect(noticeText(r.notices[0])).toMatch(/Sör: az ára 990\sFt helyett most 1090\sFt/);
    });
});
