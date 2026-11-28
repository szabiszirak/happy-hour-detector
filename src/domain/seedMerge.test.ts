import { describe, expect, it } from "vitest";
import { mergeSeedPlaces } from "./seedMerge";
import type { HappyHourSlot, Place } from "./types";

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
  it("happy hour nélküli mentett hely átveszi a beépített (becsült) sávot", () => {
    const { places } = mergeSeedPlaces([place("a")], [place("a", { happyHours: [hh] })]);
    expect(places[0].happyHours).toEqual([hh]);
  });
  it("a felhasználó által felvett, seedben nem szereplő hely megmarad", () => {
    const { places, added } = mergeSeedPlaces([place("p123")], [place("a")]);
    expect(places.map((p) => p.id)).toEqual(["p123", "a"]);
    expect(added).toBe(1);
  });
});
