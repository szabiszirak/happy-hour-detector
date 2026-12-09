import { describe, expect, it } from "vitest";
import { generateDemoSamples, isSampleOrder } from "./demoSamples";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE } from "./demoSeed";
import { advancedStats, isPaidOrder } from "../../domain/order/stats";
const NOW = Date.UTC(2026, 11, 5, 11, 0);
describe("minta-rendelések (csak a kitalált demó helyhez)", () => {
    it("valódi (nem demó) helyhez nem generál", () => {
        expect(() => generateDemoSamples({ ...DEMO_VENUE, demo: false }, DEMO_MENU, DEMO_TABLES, NOW)).toThrow();
    });
    it("„minta-” azonosító, kifizetett, mért átfutás, a jövőbe nem nyúlik", () => {
        const s = generateDemoSamples(DEMO_VENUE, DEMO_MENU, DEMO_TABLES, NOW);
        expect(s.length).toBeGreaterThan(200);
        expect(s.every(isSampleOrder)).toBe(true);
        expect(s.every(isPaidOrder)).toBe(true);
        expect(s.every((o) => o.createdAt < NOW && o.venueId === DEMO_VENUE.id)).toBe(true);
        const done = s.filter((o) => o.fulfillment?.outcome === "completed");
        expect(done.length / s.length).toBeGreaterThan(0.9);
        expect(done.every((o) => o.fulfillment.durationMs > 0 && o.fulfillment.servedAt > o.fulfillment.readyAt)).toBe(true);
    });
    it("determinisztikus, és a haladó statisztika értelmes eredményt ad belőle", () => {
        const a = generateDemoSamples(DEMO_VENUE, DEMO_MENU, DEMO_TABLES, NOW);
        expect(generateDemoSamples(DEMO_VENUE, DEMO_MENU, DEMO_TABLES, NOW)).toEqual(a);
        const st = advancedStats(a, [], { fromMs: NOW - 30 * 864e5, toMs: NOW });
        expect(st.totals.orders).toBeGreaterThan(200);
        expect(st.returning.rate).toBeGreaterThan(0);
        expect(st.heatmap.flat().reduce((x, y) => x + y, 0)).toBe(st.totals.orders);
    });
});
