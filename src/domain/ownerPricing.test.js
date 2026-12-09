import { describe, expect, it } from "vitest";
import { drinkKey, drinkOrigin, drinksForSave, editableDrinks, menuItemsToDrinks, menuVolumeL, prioritizeDrinks, withOwnerPriority } from "./ownerPricing";
import { ownerNotices, unreadNotices } from "./ownerInbox";
import { mergeDrinks } from "./seedMerge";
const web = (id, name, price, volumeL = 0.5) => ({ id, name, style: "lager", volumeL, price, source: { kind: "website", url: "https://x.hu/itallap", fetchedAt: "2026-12-01" } });
const own = (id, name, price, volumeL = 0.5) => ({ id, name, style: "lager", volumeL, price, byOwner: true, updatedAt: 1 });
const guest = (id, name, price, volumeL = 0.5) => ({ id, name, style: "lager", volumeL, price, updatedBy: "Kati" });
const place = (drinks, extra = {}) => ({ id: "p1", name: "Kocsma", lat: 0, lng: 0, address: "", vibes: [], drinks, happyHours: [], ...extra });
const venue = (over = {}) => ({ id: "v1", name: "Kocsma", demo: false, hhdPlaceId: "p1", payeeVerified: true, fee: { kind: "subscription", monthlyHuf: 0 }, status: "active", orderingPaused: false, ...over });
const item = (over) => ({ id: "i1", venueId: "v1", name: "Soproni", category: "beer", priceHuf: 990, volume: "0,5 l", available: true, ...over });
describe("ár eredete és elsőbbsége", () => {
    it("a kocsmáros jelzés csak ellenőrzött kocsmárosú helyen számít", () => {
        expect(drinkOrigin(own("a", "Soproni", 900), true)).toBe("owner");
        expect(drinkOrigin(own("a", "Soproni", 900), false)).toBe("community");
        expect(drinkOrigin(web("b", "Soproni", 900), true)).toBe("website");
        expect(drinkOrigin({ ...guest("c", "X", 1), menuOf: { venueId: "v", syncedAt: 1 } }, false)).toBe("menu");
    });
    it("ugyanarra az italra a magasabb rangú ár marad; ékezet és írásjel nem számít, a kiszerelés igen", () => {
        expect(drinkKey({ name: "Arany Ászok!", volumeL: 0.5 })).toBe(drinkKey({ name: "arany aszok", volumeL: 0.5 }));
        expect(drinkKey({ name: "Arany Ászok", volumeL: 0.3 })).not.toBe(drinkKey({ name: "Arany Ászok", volumeL: 0.5 }));
        const out = prioritizeDrinks([web("w", "Arany Ászok", 800), guest("g", "Dreher", 700), own("o", "Arany ászok", 850), web("w2", "Dreher", 750)], true);
        expect(out.map((d) => d.id)).toEqual(["o", "w2"]);
        // kocsmáros nélkül a byOwner nem ad elsőbbséget: honlap > vendég
        expect(prioritizeDrinks([guest("g", "Dreher", 700), web("w", "Dreher", 750)], false).map((d) => d.id)).toEqual(["w"]);
    });
    it("gazdátlan, étlap nélküli hely változatlan marad", () => {
        const p = place([web("w", "Dreher", 750)]);
        expect(withOwnerPriority(p, false)).toBe(p);
    });
});
describe("QR-étlap → itallap", () => {
    it("kiszerelés értelmezése", () => {
        expect(menuVolumeL("0,5 l")).toBe(0.5);
        expect(menuVolumeL("3 dl")).toBe(0.3);
        expect(menuVolumeL("4 cl")).toBe(0.04);
        expect(menuVolumeL("330 ml")).toBe(0.33);
        expect(menuVolumeL("0.33l")).toBe(0.33);
        expect(menuVolumeL("pohár")).toBeUndefined();
        expect(menuVolumeL(undefined)).toBeUndefined();
    });
    it("csak aktív, nem demó, helyhez kötött rendelési hely elérhető, kiszereléses, ésszerű árú italai", () => {
        const items = [
            item({}),
            item({ id: "i2", name: "Nachos", category: "snack", volume: "1 adag" }),
            item({ id: "i3", name: "Unicum", category: "shot", volume: "4 cl", priceHuf: 1200 }),
            item({ id: "i4", name: "Kékfrankos", category: "wine", volume: "1 dl", available: false }),
            item({ id: "i5", name: "Rejtély", category: "beer", volume: undefined }),
            item({ id: "i6", name: "Ingyen", category: "beer", priceHuf: 10 }),
            item({ id: "i7", venueId: "masik" }),
        ];
        const d = menuItemsToDrinks(venue(), items, 42);
        expect(d.map((x) => [x.name, x.volumeL, x.price])).toEqual([["Soproni", 0.5, 990], ["Unicum", 0.04, 1200]]);
        expect(d[0]).toMatchObject({ id: "m-v1-i1", menuOf: { venueId: "v1", syncedAt: 42 } });
        expect(d[1].style).toBe("shot");
        expect(menuItemsToDrinks(venue({ demo: true }), items, 1)).toEqual([]);
        expect(menuItemsToDrinks(venue({ status: "paused" }), items, 1)).toEqual([]);
        expect(menuItemsToDrinks(venue({ hhdPlaceId: undefined }), items, 1)).toEqual([]);
    });
    it("az étlap ára elsőbbséget kap, de nem tárolódik a helyen", () => {
        const menu = menuItemsToDrinks(venue(), [item({ name: "Arany Ászok", priceHuf: 950 })], 1);
        const p = withOwnerPriority(place([own("o", "Arany Ászok", 900), web("w", "Kozel", 800)]), true, menu);
        expect(p.drinks.map((d) => d.id)).toEqual(["m-v1-i1", "w"]);
        expect(editableDrinks(p.drinks).map((d) => d.id)).toEqual(["w"]);
        // a böngészőben mentett listából is kimarad
        expect(mergeDrinks(p.drinks, []).map((d) => d.id)).toEqual([]);
    });
});
describe("mentés", () => {
    it("a kocsmáros módosítása „kocsmáros” árrá válik, a honlap-forrás lekerül; a változatlan marad", () => {
        const before = [web("w1", "Dreher", 750), web("w2", "Kozel", 800)];
        const after = [{ ...before[0], price: 790 }, before[1], { id: "n", name: "Pálinka", style: "shot", volumeL: 0.04, price: 900 }];
        const { drinks, removedSeedIds } = drinksForSave(before, after, { owner: true, userName: "Kocsmáros", now: 5 });
        expect(drinks[0]).toMatchObject({ id: "w1", price: 790, byOwner: true, updatedAt: 5, confirmCount: 0 });
        expect(drinks[0].source).toBeUndefined();
        expect(drinks[1]).toBe(after[1]);
        expect(drinks[2]).toMatchObject({ id: "n", byOwner: true });
        expect(removedSeedIds).toEqual([]);
    });
    it("vendég mentése nem kap kocsmáros jelzést; a törölt honlapos ital rejtett lesz és nem jön vissza", () => {
        const before = [web("w1", "Dreher", 750), web("w2", "Kozel", 800)];
        const { drinks, removedSeedIds } = drinksForSave(before, [{ ...before[0], price: 760 }], { owner: false, userName: "Kati", now: 5 });
        expect(drinks[0].byOwner).toBeUndefined();
        expect(drinks[0].source).toBeUndefined();
        expect(removedSeedIds).toEqual(["w2"]);
        // a beépített adat a felülírt (w1) és a törölt (w2) honlapos italt nem hozza vissza
        expect(mergeDrinks(drinks, before, removedSeedIds).map((d) => [d.id, d.price])).toEqual([["w1", 760]]);
    });
});
describe("kocsmáros értesítések", () => {
    const owners = { p1: { placeId: "p1", uid: "u-owner", claimId: "c", businessName: "Kft", verifiedAt: 1000 } };
    const DAY = 86400000;
    const now = Date.parse("2026-12-07T12:00:00");
    const report = (over) => ({ id: "r1", placeId: "p1", userId: "u-guest", userName: "Kati", text: "Ma 690 a Soproni", drinkName: "Soproni", price: 690, createdAt: now - 3600000, expiresAt: now + 3600000, confirms: [], denies: [], ...over });
    it("vendég ár-jelzés, régi árak, hiányzó itallap – csak a saját helyeknél", () => {
        const p1 = place([{ ...own("o", "Soproni", 900), updatedAt: now - 200 * DAY }, own("o2", "Kozel", 900)]);
        p1.drinks[1].updatedAt = now - DAY;
        const p2 = { ...place([], { id: "p2", name: "Másé" }) };
        const n = ownerNotices({ uid: "u-owner", owners, places: [p1, p2], reports: [report({}), report({ id: "r2", placeId: "p2" }), report({ id: "r3", expiresAt: now - 1 })], now });
        expect(n.map((x) => x.kind)).toEqual(["guest_report", "stale_prices"]);
        expect(n[0].title).toBe("Vendég szerint Soproni: 690 Ft");
        expect(n[1].title).toBe("1 ár 120 napnál régebbi");
        const empty = ownerNotices({ uid: "u-owner", owners, places: [place([])], reports: [], now });
        expect(empty.map((x) => x.kind)).toEqual(["no_prices"]);
        // más nem látja a kocsmáros értesítéseit
        expect(ownerNotices({ uid: "u-guest", owners, places: [p1], reports: [report({})], now })).toEqual([]);
    });
    it("olvasatlan: az utolsó megnyitás óta keletkezettek; az időpont stabil", () => {
        const p1 = place([{ ...own("o", "Soproni", 900), updatedAt: now - 200 * DAY }]);
        const a = ownerNotices({ uid: "u-owner", owners, places: [p1], reports: [report({})], now });
        const b = ownerNotices({ uid: "u-owner", owners, places: [p1], reports: [report({})], now: now + 60000 });
        expect(a.map((x) => [x.id, x.at])).toEqual(b.map((x) => [x.id, x.at]));
        expect(unreadNotices(a, 0)).toBe(2);
        expect(unreadNotices(a, Math.max(...a.map((x) => x.at)))).toBe(0);
    });
});
