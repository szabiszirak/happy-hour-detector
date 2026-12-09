import { describe, expect, it } from "vitest";
import { groupMenu, orderingBlocks, validateMenuItem } from "./menu";
const venue = { id: "v", name: "V", demo: true, barionPayee: "v@example.invalid", payeeVerified: true, fee: { kind: "subscription", monthlyHuf: 0 }, status: "active", orderingPaused: false };
const table = { id: "t", venueId: "v", label: "1", tokenHash: "h", active: true };
describe("étlap", () => {
    it("tétel ellenőrzése", () => {
        expect(validateMenuItem({ name: "Sör", category: "beer", priceHuf: 990 })).toEqual([]);
        expect(validateMenuItem({ name: "", category: "beer", priceHuf: 990 })).toHaveLength(1);
        expect(validateMenuItem({ name: "Sör", category: "beer", priceHuf: 9.9 })).toHaveLength(1);
        expect(validateMenuItem({ name: "Sör", category: "beer", priceHuf: 0 })).toHaveLength(1);
        expect(validateMenuItem({ name: "Sör", category: "x", priceHuf: 990 })).toHaveLength(1);
    });
    it("kategória-sorrend, elfogyott a csoport végén", () => {
        const items = [
            { id: "1", venueId: "v", name: "Üdítő", category: "soft", priceHuf: 1, available: true },
            { id: "2", venueId: "v", name: "B sör", category: "beer", priceHuf: 1, available: false },
            { id: "3", venueId: "v", name: "A sör", category: "beer", priceHuf: 1, available: true },
            { id: "4", venueId: "v", name: "C sör", category: "beer", priceHuf: 1, available: true },
        ];
        const g = groupMenu(items);
        expect(g.map((x) => x.label)).toEqual(["Sör", "Üdítő"]);
        expect(g[0].items.map((i) => i.id)).toEqual(["3", "4", "2"]);
    });
    it("mikor nem lehet rendelni", () => {
        expect(orderingBlocks(venue, table)).toEqual([]);
        expect(orderingBlocks({ ...venue, orderingPaused: true }, table)).toEqual(["ordering_paused"]);
        expect(orderingBlocks({ ...venue, payeeVerified: false }, table)).toEqual(["payee_unverified"]);
        expect(orderingBlocks({ ...venue, status: "draft" }, { ...table, active: false })).toEqual(["venue_draft", "table_inactive"]);
        expect(orderingBlocks(venue, { ...table, venueId: "masik" })).toEqual(["table_inactive"]);
    });
});
