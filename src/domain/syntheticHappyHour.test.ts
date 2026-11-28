import { describe, expect, it } from "vitest";
import { fillMissingHappyHours, SYNTHETIC_NOTE, syntheticHappyHour } from "./syntheticHappyHour";
import type { HappyHourSlot } from "./types";

const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const ids = Array.from({ length: 2000 }, (_, i) => `osm-node-${1000 + i * 7919}`);

describe("becsült happy hour", () => {
  it("determinisztikus: ugyanahhoz a helyhez mindig ugyanaz", () => {
    expect(syntheticHappyHour("osm-node-42")).toEqual(syntheticHappyHour("osm-node-42"));
  });
  it("jelölt: isSynthetic + „Becsült idősáv (nem valós adat)” megjegyzés, hh-<id> azonosító", () => {
    const s = syntheticHappyHour("osm-way-7");
    expect(s.isSynthetic).toBe(true);
    expect(s.note).toBe(SYNTHETIC_NOTE);
    expect(s.note).toContain("nem valós adat");
    expect(s.id).toBe("hh-osm-way-7");
  });
  it("határokon belül: kezdés 16:00–20:00, hossz 1,5–4 óra, félórás lépés, éjfél előtt vége", () => {
    for (const id of ids) {
      const s = syntheticHappyHour(id);
      const a = toMin(s.start), b = toMin(s.end);
      expect(a).toBeGreaterThanOrEqual(16 * 60);
      expect(a).toBeLessThanOrEqual(20 * 60);
      expect(b - a).toBeGreaterThanOrEqual(90);
      expect(b - a).toBeLessThanOrEqual(240);
      expect(a % 30).toBe(0);
      expect(b % 30).toBe(0);
      expect(b).toBeLessThan(24 * 60);
      expect([[1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5], [1, 2, 3, 4], [1, 2, 3, 4, 7]]).toContainEqual(s.days);
    }
  });
  it("az eloszlás hasonlít a meglévő becsült sávokéra (átlagos kezdés ~17:00, hossz ~2,5 óra)", () => {
    const starts = ids.map((id) => toMin(syntheticHappyHour(id).start));
    const durs = ids.map((id) => { const s = syntheticHappyHour(id); return toMin(s.end) - toMin(s.start); });
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(avg(starts)).toBeGreaterThan(16 * 60 + 45);
    expect(avg(starts)).toBeLessThan(17 * 60 + 30);
    expect(avg(durs)).toBeGreaterThan(135);
    expect(avg(durs)).toBeLessThan(175);
    const allWeek = ids.filter((id) => syntheticHappyHour(id).days.length === 7).length / ids.length;
    expect(allWeek).toBeGreaterThan(0.24);
    expect(allWeek).toBeLessThan(0.34);
  });
  it("csak a hiányzókat pótolja – meglévő (valódi vagy becsült) sávhoz nem nyúl", () => {
    const real: HappyHourSlot = { id: "hh-a", days: [5], start: "18:00", end: "20:00", note: "valódi", isSynthetic: false };
    const { result, added } = fillMissingHappyHours({ a: [real], b: [] }, ["a", "b", "c"]);
    expect(result.a).toEqual([real]);
    expect(result.b).toEqual([]); // üres lista = szándékosan nincs HH
    expect(result.c).toEqual([syntheticHappyHour("c")]);
    expect(added).toEqual(["c"]);
  });
});
