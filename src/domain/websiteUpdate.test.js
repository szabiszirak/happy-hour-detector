import { describe, expect, it } from "vitest";
import { acceptWebsiteUpdate, baseKey, keepOwnPrices, pendingWebsiteUpdate, websiteChanges, withWebsiteReview } from "./websiteUpdate";
import { ownerNotices } from "./ownerInbox";
import { withOwnerPriority } from "./ownerPricing";
const w = (id, name, price, fetchedAt, volumeL = 0.5) => ({ id, name, style: "lager", volumeL, price, source: { kind: "website", url: "https://k.hu", fetchedAt } });
const OLD = [w("w-p-0", "Soproni", 900, "2026-12-05"), w("w-p-1", "Kozel", 1000, "2026-12-05"), w("w-p-2", "Dreher", 800, "2026-12-05")];
const NEW = [w("w-p-0", "Soproni (csapolt)", 990, "2027-01-01"), w("w-p-1", "Kozel", 1000, "2027-01-01"), w("w-p-2", "Pilsner", 1300, "2027-01-01")];
const place = (drinks, extra = {}) => ({ id: "p", name: "Kocsma", drinks, happyHours: [], ...extra });
describe("honlap szerinti árváltozás kocsmárosú helyen", () => {
    it("változások: más ár, új és eltűnt tétel; a „(csapolt)” kiegészítés nem számít", () => {
        expect(baseKey({ name: "Soproni (csapolt)", volumeL: 0.5 })).toBe(baseKey({ name: "soproni", volumeL: 0.5 }));
        expect(websiteChanges(OLD, NEW)).toEqual([
            { name: "Soproni (csapolt)", volumeL: 0.5, oldPrice: 900, newPrice: 990 },
            { name: "Pilsner", volumeL: 0.5, newPrice: 1300 },
            { name: "Dreher", volumeL: 0.5, oldPrice: 800 },
        ]);
    });
    it("csak kocsmárosú helyen vár jóváhagyásra; döntés után nem", () => {
        expect(pendingWebsiteUpdate(place(NEW), false, OLD)).toBeNull();
        expect(pendingWebsiteUpdate(place(NEW), true, undefined)).toBeNull();
        const u = pendingWebsiteUpdate(place(NEW), true, OLD);
        expect(u.fetchedAt).toBe("2027-01-01");
        expect(u.changes).toHaveLength(3);
        expect(pendingWebsiteUpdate(place(NEW, { websiteReviewedAt: "2027-01-01" }), true, OLD)).toBeNull();
        // ár-változás nélküli új letöltés nem kér jóváhagyást
        expect(pendingWebsiteUpdate(place(OLD.map((d) => ({ ...d, source: { ...d.source, fetchedAt: "2027-01-01" } }))), true, OLD)).toBeNull();
    });
    it("döntésig a vendégek a korábbi árat látják", () => {
        const u = pendingWebsiteUpdate(place(NEW), true, OLD);
        expect(withWebsiteReview(place(NEW), u).drinks.map((d) => d.price)).toEqual([900, 1000, 800]);
        expect(withWebsiteReview(place(NEW), null).drinks.map((d) => d.price)).toEqual([990, 1000, 1300]);
    });
    it("„Átveszem”: új árak élnek, a kocsmáros ütköző saját ára törlődik", () => {
        const own = { id: "o", name: "Soproni", style: "lager", volumeL: 0.5, price: 950, byOwner: true };
        const p = place([...NEW, own]);
        const u = pendingWebsiteUpdate(p, true, OLD);
        const next = acceptWebsiteUpdate(p, u);
        expect(next.websiteReviewedAt).toBe("2027-01-01");
        expect(next.drinks.find((d) => d.id === "o")).toBeUndefined();
        expect(pendingWebsiteUpdate(next, true, OLD)).toBeNull();
        expect(withOwnerPriority(next, true).drinks.find((d) => baseKey(d) === baseKey(own))?.price).toBe(990);
    });
    it("„Megtartom”: a változott és eltűnt italok régi ára saját (kocsmáros) árként marad, elsőbbséggel", () => {
        const p = place(NEW);
        const u = pendingWebsiteUpdate(p, true, OLD);
        let n = 0;
        const next = keepOwnPrices(p, u, { now: 7, ownerName: "Kocsmáros", newId: () => `k${n++}` });
        expect(next.websiteReviewedAt).toBe("2027-01-01");
        const owned = next.drinks.filter((d) => d.byOwner).map((d) => [d.name, d.price, d.source]);
        expect(owned).toEqual([["Soproni (csapolt)", 900, undefined], ["Dreher", 800, undefined]]);
        const shown = withOwnerPriority(next, true).drinks.map((d) => [d.name, d.price]);
        expect(shown).toEqual([["Soproni (csapolt)", 900], ["Dreher", 800], ["Kozel", 1000], ["Pilsner", 1300]]);
    });
    it("értesítés a kocsmárosnak", () => {
        const owners = { p: { placeId: "p", uid: "o", claimId: "c", businessName: "K", verifiedAt: 1 } };
        const u = pendingWebsiteUpdate(place(NEW), true, OLD);
        const n = ownerNotices({ uid: "o", owners, places: [place(NEW)], reports: [], websiteUpdates: { p: u }, now: Date.parse("2027-01-02") });
        expect(n[0]).toMatchObject({ kind: "website_update", title: "A honlapod szerint 3 ár változott" });
    });
});
describe("ital-azonosítás", () => {
    it("kiegészítés nélküli név ↔ kiegészítéses: ugyanaz; két különböző kiegészítés: nem", async () => {
        const { sameDrink } = await import("./websiteUpdate");
        expect(sameDrink({ name: "Soproni", volumeL: 0.5 }, { name: "Soproni (csapolt)", volumeL: 0.5 })).toBe(true);
        expect(sameDrink({ name: "Soproni (üveges)", volumeL: 0.5 }, { name: "Soproni (csapolt)", volumeL: 0.5 })).toBe(false);
        expect(sameDrink({ name: "Soproni", volumeL: 0.3 }, { name: "Soproni", volumeL: 0.5 })).toBe(false);
        expect(websiteChanges([w("a", "Soproni (üveges)", 900, "x"), w("b", "Soproni (csapolt)", 990, "x")], [w("a", "Soproni (üveges)", 900, "y"), w("b", "Soproni (csapolt)", 1090, "y")])).toEqual([
            { name: "Soproni (csapolt)", volumeL: 0.5, oldPrice: 990, newPrice: 1090 },
        ]);
    });
});
