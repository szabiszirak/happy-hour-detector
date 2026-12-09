import { describe, expect, it } from "vitest";
import { applyPromoCode, canActivatePost, describeCode, normalizeCode, splitProportionally, validatePromoCode, validatePromoPost, visiblePosts } from "./promo";
const menu = [
    { id: "sor", venueId: "v", name: "Sör" },
    { id: "froccs", venueId: "v", name: "Fröccs" },
    { id: "szoda", venueId: "v", name: "Szóda" },
];
const lines = [
    { itemId: "sor", name: "Sör", unitPriceHuf: 990, qty: 3, lineTotalHuf: 2970 },
    { itemId: "froccs", name: "Fröccs", unitPriceHuf: 890, qty: 1, lineTotalHuf: 890 },
    { itemId: "szoda", name: "Szóda", unitPriceHuf: 250, qty: 1, lineTotalHuf: 250 },
];
const code = (c = {}) => ({ id: "c1", venueId: "v", code: "NYAR10", kind: "percent", value: 10, scope: { all: true }, active: true, usedCount: 0, createdAt: 0, ...c });
describe("kód beállítása", () => {
    it("normalizálás: kis/nagybetű, ékezet, szóköz", () => {
        expect(normalizeCode(" nyár 10 ")).toBe("NYAR10");
        expect(normalizeCode("Törzsvendég-5")).toBe("TORZSVENDEG-5");
    });
    it("ellenőrzés: kód, százalék, összeg, hatókör, dátumok", () => {
        expect(validatePromoCode(code(), menu, "v")).toEqual([]);
        expect(validatePromoCode(code({ code: "AB" }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ code: "ÁRVÍZTŰRŐ" }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ value: 0 }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ value: 95 }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ value: 12.5 }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ kind: "amount", value: 500 }), menu, "v")).toEqual([]);
        expect(validatePromoCode(code({ kind: "amount", value: 500.5 }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ scope: { all: false, itemIds: [] } }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ scope: { all: false, itemIds: ["masik-hely-itala"] } }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ startsAt: 10, endsAt: 5 }), menu, "v")).toHaveLength(1);
        expect(validatePromoCode(code({ maxUses: 0 }), menu, "v")).toHaveLength(1);
    });
    it("érthető leírás", () => {
        expect(describeCode(code(), menu)).toBe("−10% minden italra");
        expect(describeCode(code({ kind: "amount", value: 500, scope: { all: false, itemIds: ["sor", "froccs"] } }), menu)).toBe("−500\u00a0Ft: Sör, Fröccs");
    });
});
describe("kód alkalmazása", () => {
    it("10% minden italra – a kedvezmény soronként, egész forintban", () => {
        const r = applyPromoCode(lines, code(), 0);
        expect(r.ok).toBe(true);
        if (!r.ok)
            return;
        expect(r.discountHuf).toBe(411); // floor(4110 × 10%)
        expect(r.lines.map((l) => l.discountHuf ?? 0)).toEqual([297, 89, 25]);
        expect(r.lines.reduce((s, l) => s + (l.discountHuf ?? 0), 0)).toBe(411);
        expect(r.lines.map((l) => l.lineTotalHuf)).toEqual([2673, 801, 225]);
    });
    it("csak a kiválasztott italokra", () => {
        const r = applyPromoCode(lines, code({ value: 20, scope: { all: false, itemIds: ["froccs"] } }), 0);
        expect(r.ok && r.lines.map((l) => l.discountHuf ?? 0)).toEqual([0, 178, 0]);
    });
    it("fix összeg: nem lehet több a jogosult összegnél", () => {
        const r = applyPromoCode(lines, code({ kind: "amount", value: 500, scope: { all: false, itemIds: ["szoda"] } }), 0);
        expect(r.ok && r.discountHuf).toBe(250);
        expect(r.ok && r.lines[2].lineTotalHuf).toBe(0);
        const r2 = applyPromoCode(lines, code({ kind: "amount", value: 1000 }), 0);
        expect(r2.ok && r2.lines.reduce((s, l) => s + (l.discountHuf ?? 0), 0)).toBe(1000);
    });
    it("érvényesség: kikapcsolt, még nem / már nem érvényes, elhasznált, nincs jogosult tétel, minimum", () => {
        expect(applyPromoCode(lines, undefined, 0)).toEqual({ ok: false, error: "unknown" });
        expect(applyPromoCode(lines, code({ active: false }), 0)).toEqual({ ok: false, error: "inactive" });
        expect(applyPromoCode(lines, code({ startsAt: 100 }), 50)).toEqual({ ok: false, error: "not_started" });
        expect(applyPromoCode(lines, code({ endsAt: 100 }), 100)).toEqual({ ok: false, error: "expired" });
        expect(applyPromoCode(lines, code({ maxUses: 5, usedCount: 5 }), 0)).toEqual({ ok: false, error: "used_up" });
        expect(applyPromoCode(lines, code({ scope: { all: false, itemIds: ["nincs-a-kosarban"] } }), 0)).toEqual({ ok: false, error: "no_eligible_items" });
        expect(applyPromoCode(lines, code({ minEligibleHuf: 5000 }), 0)).toMatchObject({ ok: false, error: "below_minimum", minEligibleHuf: 5000 });
    });
    it("újraalkalmazva sem halmozódik (a régi kedvezményt eldobja)", () => {
        const once = applyPromoCode(lines, code(), 0);
        const twice = once.ok ? applyPromoCode(once.lines, code(), 0) : once;
        expect(twice.ok && twice.discountHuf).toBe(411);
    });
    it("arányos szétosztás pontos összeggel", () => {
        expect(splitProportionally(10, [1, 1, 1])).toEqual([4, 3, 3]);
        expect(splitProportionally(0, [5, 5])).toEqual([0, 0]);
        expect(splitProportionally(7, [0, 3, 0])).toEqual([0, 7, 0]);
    });
});
describe("akció-poszt", () => {
    const post = (p = {}) => ({ id: "p", venueId: "v", imageId: "img1", title: "Happy hour 17–19", itemIds: ["sor"], active: true, createdAt: 1, ...p });
    it("kép kötelező, cím, leírás, italok", () => {
        expect(validatePromoPost(post(), menu, "v", ["img1"])).toEqual([]);
        expect(validatePromoPost(post({ imageId: "nincs" }), menu, "v", ["img1"])).toHaveLength(1);
        expect(validatePromoPost(post({ title: "x" }), menu, "v", ["img1"])).toHaveLength(1);
        expect(validatePromoPost(post({ caption: "x".repeat(141) }), menu, "v", ["img1"])).toHaveLength(1);
        expect(validatePromoPost(post({ itemIds: ["idegen"] }), menu, "v", ["img1"])).toHaveLength(1);
    });
    it("kép nélkül csak rejtett akció menthető, és nem kapcsolható be", () => {
        expect(validatePromoPost(post({ imageId: undefined, active: false }), menu, "v", ["img1"])).toEqual([]);
        expect(validatePromoPost(post({ imageId: undefined, active: true }), menu, "v", ["img1"])).toHaveLength(1);
        expect(canActivatePost({ imageId: "img1" }, ["img1"], 0)).toBeNull();
        expect(canActivatePost({}, ["img1"], 0)).toMatch(/Kép nélkül/);
        expect(canActivatePost({ imageId: "torolt" }, ["img1"], 0)).toMatch(/Kép nélkül/);
        expect(canActivatePost({ imageId: "img1", endsAt: 10 }, ["img1"], 10)).toMatch(/lejárt/);
        expect(visiblePosts([post({ imageId: undefined })], 0)).toEqual([]);
    });
    it("csak az aktív, nem lejárt posztok látszanak, legújabb elöl", () => {
        const list = [post({ id: "a", createdAt: 1 }), post({ id: "b", createdAt: 3 }), post({ id: "c", active: false }), post({ id: "d", endsAt: 10 })];
        expect(visiblePosts(list, 20).map((p) => p.id)).toEqual(["b", "a"]);
        expect(visiblePosts(list, 5).map((p) => p.id)).toEqual(["b", "a", "d"]);
    });
});
