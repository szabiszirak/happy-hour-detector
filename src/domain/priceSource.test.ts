import { describe, expect, it } from "vitest";
import { currentPrice, cheapestBeer } from "./pricing";
import { filterForList } from "./mapVisual";
import { hasPrice, isPlausibleDrink, isRankable, priceCoverage, priceAgeDays, priceFreshness, priceSourceLabel, websiteDrinks } from "./priceSource";
import type { Drink, HappyHourSlot, Place } from "./types";
import { seedPlaces as realPlaces } from "../data/seed";
import websitePrices from "../../data/website-prices.json";

const src = (fetchedAt: string) => ({ kind: "website" as const, url: "https://pelda.hu/itallap", fetchedAt });
const day = (iso: string) => new Date(`${iso}T12:00:00`);

describe("honlapos ár: kor, elavulás, felirat", () => {
  it("a letöltés napjától számol; érvénytelen dátum elavultnak számít", () => {
    expect(priceAgeDays(src("2026-12-05"), day("2026-12-05"))).toBe(0);
    expect(priceAgeDays(src("2026-12-05"), day("2027-01-04"))).toBe(30);
    expect(priceAgeDays(src("2026-13-40"), day("2026-12-05"))).toBe(Infinity);
    expect(priceFreshness(src("nem dátum"), day("2026-12-05"))).toBe("expired");
  });
  it("4 hónap után „lehet, hogy elavult”, 1 év után kikerül a rangsorból", () => {
    expect(priceFreshness(src("2026-12-05"), day("2027-04-04"))).toBe("fresh");
    expect(priceFreshness(src("2026-12-05"), day("2027-04-05"))).toBe("stale");
    expect(priceFreshness(src("2026-12-05"), day("2027-12-06"))).toBe("expired");
  });
  it("felirat a hónappal", () => {
    expect(priceSourceLabel(src("2026-12-05"), day("2026-12-20"))).toBe("A hely honlapjáról · 2026. dec.");
    expect(priceSourceLabel(src("2026-05-01"), day("2026-12-20"))).toBe("A hely honlapjáról · 2026. máj. · lehet, hogy elavult");
    expect(priceSourceLabel(src("2025-01-01"), day("2026-12-20"))).toMatch(/nem számít a rangsorba$/);
  });
});

describe("ésszerűségi szűrő és beolvasás", () => {
  it("ár 200–20 000 Ft, kiszerelés 0,01–1,5 l, a HH-ár nem drágább", () => {
    expect(isPlausibleDrink({ price: 990, volumeL: 0.5 })).toBe(true);
    expect(isPlausibleDrink({ price: 99, volumeL: 0.5 })).toBe(false);
    expect(isPlausibleDrink({ price: 25000, volumeL: 0.5 })).toBe(false);
    expect(isPlausibleDrink({ price: 990, volumeL: 0 })).toBe(false);
    expect(isPlausibleDrink({ price: 990, volumeL: 2 })).toBe(false);
    expect(isPlausibleDrink({ price: 990, volumeL: 0.5, hhPrice: 1200 })).toBe(false);
    expect(isPlausibleDrink({ price: 1490, volumeL: 0.4, hhPrice: 990 })).toBe(true);
  });
  it("hibás tételeket kihagy (forrás, dátum, fajta, ár)", () => {
    const ok = { id: "w-1", name: "Dreher", style: "lager", volumeL: 0.5, price: 990, source: src("2026-12-05") };
    const got = websiteDrinks([
      ok,
      { ...ok, id: "w-2", source: { kind: "google", url: "https://x", fetchedAt: "2026-12-05" } },
      { ...ok, id: "w-3", source: { ...src("2026-12-05"), url: "ftp://x" } },
      { ...ok, id: "w-4", source: src("tegnap") },
      { ...ok, id: "w-5", style: "kávé" },
      { ...ok, id: "w-6", price: 5 },
      { ...ok, id: "w-7", name: "  " },
    ]);
    expect(got.map((d) => d.id)).toEqual(["w-1"]);
    expect(websiteDrinks(null)).toEqual([]);
  });
});

describe("rangsor és Happy Hour", () => {
  const drink = (extra: Partial<Drink> = {}): Drink => ({ id: "d", name: "Pils", style: "pilsner", volumeL: 0.4, price: 1490, hhPrice: 990, source: src("2026-12-05"), ...extra });
  const slot = (isSynthetic: boolean): HappyHourSlot => ({ id: "h", days: [1, 2, 3, 4, 5, 6, 7], start: "00:00", end: "23:59", note: "", isSynthetic });
  const place = (drinks: Drink[], hh: HappyHourSlot[]): Place => ({ id: "p", name: "p", address: "", location: { lat: 47.49, lng: 19.06 }, vibes: [], drinks, happyHours: hh });
  it("a több mint egy éves honlapos ár nem rangsorolható; a forrás nélküli (kocsmáros) igen", () => {
    expect(isRankable(drink(), day("2026-12-20"))).toBe(true);
    expect(isRankable(drink({ source: src("2025-11-01") }), day("2026-12-20"))).toBe(false);
    expect(isRankable(drink({ source: undefined }), day("2030-01-01"))).toBe(true);
  });
  it("a honlapos HH-ár csak valódi (nem becsült) happy hour sávban él", () => {
    const now = day("2026-12-07");
    expect(currentPrice(drink(), place([drink()], [slot(true)]), now)).toEqual({ price: 1490, isHH: false });
    expect(currentPrice(drink(), place([drink()], [slot(false)]), now)).toEqual({ price: 990, isHH: true });
  });
  it("a legolcsóbb sörbe nem számít bele az elavult ár", () => {
    const old = drink({ id: "old", price: 500, hhPrice: undefined, source: src("2025-01-01") });
    const fresh = drink({ id: "new", hhPrice: undefined });
    expect(cheapestBeer(place([old, fresh], []), day("2026-12-20"))?.drink.id).toBe("new");
  });
});

describe("beépített honlapos árak (data/website-prices.json)", () => {
  it("minden tétel érvényes és forrással ellátott", () => {
    const entries = Object.entries(websitePrices).filter(([k]) => !k.startsWith("_") && k !== "fetchedAt");
    expect(entries.length).toBeGreaterThan(0);
    for (const [, list] of entries) expect(websiteDrinks(list)).toHaveLength((list as unknown[]).length);
  });
  it("a valódi helyek közül legalább 20-nak van honlapos ára", () => {
    const withPrices = realPlaces().filter((p) => p.drinks.length > 0);
    expect(withPrices.length).toBeGreaterThanOrEqual(20);
    for (const p of withPrices) for (const d of p.drinks) expect(d.source?.kind).toBe("website");
  });
});

describe("„Csak árral rendelkező helyek” szűrő és lefedettség", () => {
  const now = day("2026-12-20");
  const d = (fetchedAt?: string): Drink => ({ id: "x", name: "Sör", style: "lager", volumeL: 0.5, price: 990, ...(fetchedAt ? { source: src(fetchedAt) } : {}) });
  const pl = (id: string, drinks: Drink[], lat = 47.49): Place => ({ id, name: id, address: "", location: { lat, lng: 19.06 }, vibes: [], drinks, happyHours: [] });
  const places = [pl("honlap", [d("2026-12-05")]), pl("kocsmaros", [d()]), pl("lejart", [d("2025-01-01")]), pl("ures", []), pl("tavoli-arral", [d("2026-12-05")], 47.6)];
  it("ár: érvényes honlapos vagy forrás nélküli (kocsmáros) ital; a lejárt nem számít", () => {
    expect(places.map((p) => hasPrice(p, now))).toEqual([true, true, false, false, true]);
    expect(priceCoverage(places, now)).toEqual({ withPrice: 3, total: 5 });
  });
  it("a lista szűrője csak az árral rendelkező helyeket hagyja meg, a körön kívüli számlálóba is csak azok kerülnek", () => {
    const o = { center: { lat: 47.49, lng: 19.06 }, radiusM: 1000, openOnly: false, now };
    expect(filterForList(places, o).shown.map((p) => p.id)).toEqual(["honlap", "kocsmaros", "lejart", "ures"]);
    const r = filterForList(places, { ...o, pricedOnly: true });
    expect(r.shown.map((p) => p.id)).toEqual(["honlap", "kocsmaros"]);
    expect(r.outsideCount).toBe(1);
  });
});
