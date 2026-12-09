import { describe, expect, it } from "vitest";
import { MAX_FAVORITES, parseFavorites, toggleFavorite } from "./favorites";
import { parsePlaceHash, placeHash, placeShareText, placeShareUrl } from "./share";
import { bearingDeg, compassHu, drawPlace, isRevealed, parseDrawn, partyCandidates, partyEveningKey, serializeDrawn, walkingRouteUrl, } from "./partyMode";
import { activeFavoriteHH, hhNotificationText, newlyStarted } from "./hhNotify";
import { parseTheme, parseViewMode } from "./uiPrefs";
const P0 = { lat: 47.4888, lng: 19.0622 };
const place = (id, extra = {}) => ({
    id, name: id, address: "1092 Budapest, Ráday utca 1", location: { lat: 47.4885, lng: 19.0625 }, vibes: [], drinks: [], happyHours: [], ...extra,
});
const profile = { version: 3, categories: [], prefs: {}, budgets: {}, completedAt: 0 };
const friday20 = new Date(2026, 11, 4, 20, 0); // péntek 20:00
const opts = (o = {}) => ({
    center: P0, radiusM: 1000, now: friday20, openOnly: false, includeUnknownHours: false, useTaste: false, profile, exclude: [], ...o,
});
describe("kedvencek", () => {
    it("hibás mentés üres listát ad; csak érvényes, egyedi azonosítók", () => {
        expect(parseFavorites(null)).toEqual([]);
        expect(parseFavorites("nem json")).toEqual([]);
        expect(parseFavorites('{"a":1}')).toEqual([]);
        expect(parseFavorites('["osm-node-1","osm-node-1","<script>",5,"web-x"]')).toEqual(["osm-node-1", "web-x"]);
    });
    it("be/ki kapcsolás, a legutóbbi előre; felső korlát", () => {
        expect(toggleFavorite(["a"], "b")).toEqual(["b", "a"]);
        expect(toggleFavorite(["b", "a"], "b")).toEqual(["a"]);
        expect(toggleFavorite(["a"], "rossz id!")).toEqual(["a"]);
        const many = Array.from({ length: MAX_FAVORITES }, (_, i) => `p${i}`);
        expect(toggleFavorite(many, "uj")).toHaveLength(MAX_FAVORITES);
    });
});
describe("megosztás", () => {
    it("helylink oda-vissza; idegen vagy hibás hash → null", () => {
        expect(parsePlaceHash(placeHash("osm-node-2614135660"))).toBe("osm-node-2614135660");
        expect(parsePlaceHash("#/scan")).toBeNull();
        expect(parsePlaceHash("#/hely/")).toBeNull();
        expect(parsePlaceHash("#/hely/<img src=x>")).toBeNull();
    });
    it("teljes cím: a meglévő hash helyére kerül", () => {
        expect(placeShareUrl("https://x.io/app/#/scan", "web-a")).toBe("https://x.io/app/#/hely/web-a");
    });
    it("a szöveg csak név és cím (ár, HH, vélemény nélkül)", () => {
        expect(placeShareText(place("Csapszék", { name: "Csapszék", address: "1092 Budapest, Ráday utca 17" }))).toBe("Csapszék – Ráday utca 17");
    });
});
describe("Party Mode", () => {
    const open = (id, extra = {}) => place(id, { info: { openingHours: "Mo-Su 16:00-02:00" }, ...extra });
    const closed = (id) => place(id, { info: { openingHours: "Mo-Su 08:00-12:00" } });
    const far = place("far", { location: { lat: 47.51, lng: 19.1 } });
    it("csak a körön belül; üresen megmondja, miért", () => {
        expect(partyCandidates([far], opts()).reason).toBe("noneInRadius");
        expect(partyCandidates([far, open("a")], opts()).candidates.map((p) => p.id)).toEqual(["a"]);
    });
    it("„csak nyitva”: az ismeretlen nyitvatartás csak külön engedéllyel", () => {
        const list = [open("a"), closed("b"), place("c")];
        expect(partyCandidates(list, opts({ openOnly: true })).candidates.map((p) => p.id)).toEqual(["a"]);
        expect(partyCandidates(list, opts({ openOnly: true, includeUnknownHours: true })).candidates.map((p) => p.id)).toEqual(["a", "c"]);
        expect(partyCandidates([closed("b")], opts({ openOnly: true })).reason).toBe("noneOpen");
    });
    it("ízlés szerint csak bekapcsolva; ha semmi sem illik, megmondja", () => {
        const beerLover = { ...profile, categories: ["beer"] };
        expect(partyCandidates([open("a")], opts({ profile: beerLover })).candidates).toHaveLength(1);
        expect(partyCandidates([open("a")], opts({ profile: beerLover, useTaste: true })).reason).toBe("noneTaste");
    });
    it("a már kisorsolt helyeket nem hozza újra", () => {
        expect(partyCandidates([open("a"), open("b")], opts({ exclude: ["a"] })).candidates.map((p) => p.id)).toEqual(["b"]);
        expect(partyCandidates([open("a")], opts({ exclude: ["a"] })).reason).toBe("allDrawn");
    });
    it("a happy hour (becsült sem) és a szponzoráció nem számít", () => {
        const hh = { id: "h", days: [5], start: "19:00", end: "21:00", note: "", isSynthetic: true };
        const res = partyCandidates([open("a"), open("b", { happyHours: [hh], sponsored: { until: Date.now() + 1e9, tagline: "x" } })], opts());
        expect(res.candidates.map((p) => p.id)).toEqual(["a", "b"]);
    });
    it("egyenletes választás: minden jelölt egyforma eséllyel", () => {
        const c = ["a", "b", "c", "d"];
        const counts = {};
        for (let i = 0; i < 4000; i++) {
            const x = drawPlace(c, () => (i + 0.5) / 4000);
            counts[x] = (counts[x] ?? 0) + 1;
        }
        expect(Object.values(counts)).toEqual([1000, 1000, 1000, 1000]);
        expect(drawPlace([], Math.random)).toBeNull();
        expect(drawPlace(["x"], () => 0.9999999)).toBe("x");
    });
    it("irány és égtáj", () => {
        expect(Math.round(bearingDeg(P0, { lat: P0.lat + 0.01, lng: P0.lng }))).toBe(0);
        expect(Math.round(bearingDeg(P0, { lat: P0.lat, lng: P0.lng + 0.01 }))).toBe(90);
        expect(compassHu(0)).toBe("É");
        expect(compassHu(100)).toBe("K");
        expect(compassHu(225)).toBe("DNy");
        expect(compassHu(350)).toBe("É");
    });
    it("az este hajnali 6-ig tart; a kisorsolt lista csak ugyanarra az estére szól", () => {
        expect(partyEveningKey(new Date(2026, 11, 5, 2, 30))).toBe("2026-12-04");
        expect(partyEveningKey(new Date(2026, 11, 5, 7, 0))).toBe("2026-12-05");
        const raw = serializeDrawn("2026-12-04", ["a", "b"]);
        expect(parseDrawn(raw, "2026-12-04")).toEqual(["a", "b"]);
        expect(parseDrawn(raw, "2026-12-05")).toEqual([]);
        expect(parseDrawn("szemét", "2026-12-04")).toEqual([]);
    });
    it("rejtett mód: közel érve vagy felfedéskor látszik a név", () => {
        const target = { lat: P0.lat + 0.003, lng: P0.lng };
        expect(isRevealed(true, false, P0, target)).toBe(false);
        expect(isRevealed(true, true, P0, target)).toBe(true);
        expect(isRevealed(true, false, { lat: target.lat - 0.0002, lng: target.lng }, target)).toBe(true);
        expect(isRevealed(false, false, P0, target)).toBe(true);
    });
    it("útvonal-link csak a két koordinátát tartalmazza", () => {
        expect(walkingRouteUrl(P0, { lat: 47.49, lng: 19.06 })).toBe("https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=47.488800,19.062200%3B47.490000,19.060000");
    });
});
describe("HH-értesítés a kedvencekre", () => {
    const slot = (o = {}) => ({ id: "h", days: [5], start: "19:00", end: "21:00", note: "", ...o });
    it("csak a kedvencekre, és csak az induláskor szól", () => {
        const places = [place("a", { happyHours: [slot()] }), place("b", { happyHours: [slot()] })];
        const before = activeFavoriteHH(places, ["a"], new Date(2026, 11, 4, 18, 59));
        const after = activeFavoriteHH(places, ["a"], new Date(2026, 11, 4, 19, 1));
        expect([...after]).toEqual(["a"]);
        expect(newlyStarted(null, after)).toEqual([]); // első mérés: nem szól
        expect(newlyStarted(before, after)).toEqual(["a"]);
        expect(newlyStarted(after, after)).toEqual([]); // nem ismétel
    });
    it("becsült (régi, elmentett) idősávra nem szól, a valódira igen", () => {
        const t = new Date(2026, 11, 4, 19, 30);
        const synth = [place("a", { name: "Csapszék", happyHours: [slot({ isSynthetic: true })] })];
        expect([...activeFavoriteHH(synth, ["a"], t)]).toEqual([]);
        expect(hhNotificationText(place("a", { name: "Csapszék", happyHours: [slot()] }), t)).toContain("most indult");
    });
});
describe("megjelenés", () => {
    it("téma és nézet: ismeretlen érték → alapértelmezés", () => {
        expect(parseTheme("light")).toBe("light");
        expect(parseTheme("pink")).toBe("dark");
        expect(parseViewMode("map")).toBe("map");
        expect(parseViewMode(null)).toBe("split");
    });
});
