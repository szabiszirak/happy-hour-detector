import { describe, expect, it } from "vitest";
import { closureReasons, closureWarning, isClosureSuspect, withoutClosed, type ClosureDecision, type SiteHealth } from "./closure";

const place = (missingSince?: string) => ({ id: "p", info: missingSince ? { missingSince } : {} });
const health = (consecutiveFails: number, lastCheck = "2027-01-01", firstFailAt = "2026-12-01"): SiteHealth => ({ url: "https://x.hu", lastCheck, consecutiveFails, ...(consecutiveFails ? { firstFailAt } : {}) });
const decision = (status: "closed" | "open", decidedAt: string): ClosureDecision => ({ placeId: "p", status, decidedAt: Date.parse(decidedAt), decidedBy: "admin" });

describe("„Lehet, hogy bezárt” jelzés", () => {
  it("jelzések: OSM-hiány, két egymás utáni elérhetetlen havi ellenőrzés", () => {
    expect(closureReasons(place(), health(1))).toEqual([]);
    expect(closureReasons(place(), health(2))).toEqual(["site_down"]);
    expect(closureReasons(place("2026-12-01"), undefined)).toEqual(["osm_missing"]);
    expect(closureReasons(place("2026-12-01"), health(3))).toEqual(["osm_missing", "site_down"]);
    expect(closureWarning(["osm_missing"])).toBe("Lehet, hogy bezárt: eltűnt az OpenStreetMapből.");
  });
  it("a honlap-hiba csak akkor jelez, ha az első és az utolsó hiba között legalább 25 nap telt el", () => {
    expect(closureReasons(place(), health(2, "2026-12-07", "2026-12-07"))).toEqual([]);
    expect(closureReasons(place(), health(2, "2026-12-25", "2026-12-01"))).toEqual([]);
    expect(closureReasons(place(), health(2, "2026-12-26", "2026-12-01"))).toEqual(["site_down"]);
  });
  it("gyanús, amíg nincs döntés; a „nyitva van” elrejti, de egy újabb hiba ismét jelez", () => {
    expect(isClosureSuspect(place(), health(2), undefined)).toBe(true);
    expect(isClosureSuspect(place(), health(2, "2027-01-01"), decision("open", "2027-01-05"))).toBe(false);
    expect(isClosureSuspect(place(), health(3, "2027-02-01"), decision("open", "2027-01-05"))).toBe(true);
    expect(isClosureSuspect(place(), health(0), undefined)).toBe(false);
    expect(isClosureSuspect(place("2026-12-01"), undefined, decision("closed", "2026-12-07"))).toBe(false);
  });
  it("a bezártnak jelölt hely kikerül, a többi marad", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(withoutClosed(list, { a: { ...decision("closed", "2026-12-07"), placeId: "a" }, b: { ...decision("open", "2026-12-07"), placeId: "b" } }).map((p) => p.id)).toEqual(["b", "c"]);
  });
});
