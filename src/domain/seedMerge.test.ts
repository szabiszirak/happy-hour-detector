import { describe, expect, it } from "vitest";
import { isLegacyGoogleMenuDrink, mergeDrinks, mergeSeedPlaces } from "./seedMerge";
import type { Drink, HappyHourSlot, Place } from "./types";

const hh: HappyHourSlot = { id: "hh-x", days: [1], start: "17:00", end: "19:00", note: "Becsült", isSynthetic: true };
const place = (id: string, extra: Partial<Place> = {}): Place => ({
  id, name: id, address: "", location: { lat: 47.49, lng: 19.06 }, vibes: [], drinks: [], happyHours: [], ...extra,
});

describe("mentett demó-helylista + bővült beépített lista", () => {
  it("az új beépített helyek bekerülnek a mentett lista mellé", () => {
    const { places, added } = mergeSeedPlaces([place("a")], [place("a"), place("b"), place("c")]);
    expect(places.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(added).toBe(2);
  });
  it("a felhasználó szerkesztései megmaradnak (név, itallap, saját happy hour)", () => {
    const own: HappyHourSlot = { ...hh, id: "own", isSynthetic: false, note: "saját" };
    const edited = place("a", { name: "Átnevezve", happyHours: [own] });
    const { places } = mergeSeedPlaces([edited], [place("a", { happyHours: [hh] })]);
    expect(places[0].name).toBe("Átnevezve");
    expect(places[0].happyHours).toEqual([own]);
  });
  it("happy hour nélküli mentett hely átveszi a beépített valódi sávot", () => {
    const real: HappyHourSlot = { ...hh, id: "w", isSynthetic: undefined, source: { kind: "website", url: "https://pelda.hu", fetchedAt: "2026-12-08" } };
    const { places } = mergeSeedPlaces([place("a")], [place("a", { happyHours: [real] })]);
    expect(places[0].happyHours).toEqual([real]);
  });
  it("becsült sáv sem a mentett, sem a beépített oldalról nem marad meg", () => {
    expect(mergeSeedPlaces([place("a")], [place("a", { happyHours: [hh] })]).places[0].happyHours).toEqual([]);
    expect(mergeSeedPlaces([place("a", { happyHours: [hh] })], [place("a")]).places[0].happyHours).toEqual([]);
  });
  it("a felhasználó által felvett, seedben nem szereplő hely megmarad", () => {
    const { places, added } = mergeSeedPlaces([place("p123")], [place("a")]);
    expect(places.map((p) => p.id)).toEqual(["p123", "a"]);
    expect(added).toBe(1);
  });
});

describe("itallap: régi Google-menüfotós italok ki, honlapos árak frissen, saját italok marad", () => {
  const legacy: Drink = { id: "d-osm-node-6403982785-1", name: "MONYO - Flying Rabbit", style: "ipa", volumeL: 0.4, price: 1500 };
  const legacyWeb: Drink = { id: "d-web-jedermanncafe-12", name: "Soproni", style: "lager", volumeL: 0.5, price: 990 };
  const own: Drink = { id: "d_k3j2", name: "Házi fröccs", style: "wine", volumeL: 0.3, price: 700, updatedBy: "u1", updatedAt: 1 };
  const web = (price: number, fetchedAt: string): Drink => ({
    id: "w-osm-node-1-0", name: "Dreher", style: "lager", volumeL: 0.5, price, source: { kind: "website", url: "https://pelda.hu/itallap", fetchedAt },
  });
  it("felismeri a régi Google-menüfotós italokat, a szerkesztettet és a sajátot nem", () => {
    expect(isLegacyGoogleMenuDrink(legacy)).toBe(true);
    expect(isLegacyGoogleMenuDrink(legacyWeb)).toBe(true);
    expect(isLegacyGoogleMenuDrink({ ...legacy, updatedAt: 5, updatedBy: "u1" })).toBe(false);
    expect(isLegacyGoogleMenuDrink(own)).toBe(false);
  });
  it("a mentett listából kikerülnek a régi italok, a saját marad", () => {
    expect(mergeDrinks([legacy, legacyWeb, own], [])).toEqual([own]);
  });
  it("a honlapos árat mindig a beépített (friss) lista adja", () => {
    expect(mergeDrinks([own, web(900, "2026-12-01")], [web(950, "2026-12-05")])).toEqual([own, web(950, "2026-12-05")]);
  });
  it("mergeSeedPlaces a mentett helyekre is alkalmazza", () => {
    const { places } = mergeSeedPlaces([place("a", { drinks: [legacy, own] })], [place("a", { drinks: [web(950, "2026-12-05")] })]);
    expect(places[0].drinks).toEqual([own, web(950, "2026-12-05")]);
  });
});
