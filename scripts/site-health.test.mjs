import { describe, expect, it } from "vitest";
import { updateSiteHealth } from "./site-health.mjs";

const run = (results) => ({ results });

describe("honlapok elérhetősége (data/site-health.json)", () => {
  it("egymás utáni hibák számolása, siker után nullázás", () => {
    const r1 = updateSiteHealth({}, run([{ url: "https://a.hu", status: "nem elérhető", placeIds: ["p1"] }, { url: "https://b.hu", status: "van ár", placeIds: ["p2", "p3"] }]), "2026-12-05");
    expect(r1.p1).toEqual({ url: "https://a.hu", lastCheck: "2026-12-05", consecutiveFails: 1, firstFailAt: "2026-12-05" });
    expect(r1.p2).toEqual({ url: "https://b.hu", lastCheck: "2026-12-05", lastOk: "2026-12-05", consecutiveFails: 0 });
    const r2 = updateSiteHealth(r1, run([{ url: "https://a.hu", status: "nem elérhető", placeIds: ["p1"] }]), "2027-01-01");
    expect(r2.p1.consecutiveFails).toBe(2);
    expect(r2.p1.firstFailAt).toBe("2026-12-05");
    expect(r2.p2.lastCheck).toBe("2026-12-05"); // most nem volt ellenőrizve: marad
    const r3 = updateSiteHealth(r2, run([{ url: "https://a.hu", status: "nincs ár a szövegben", placeIds: ["p1"] }]), "2027-02-01");
    expect(r3.p1).toEqual({ url: "https://a.hu", lastCheck: "2027-02-01", lastOk: "2027-02-01", consecutiveFails: 0 });
  });
  it("ugyanazon a napon újrafuttatott letöltés nem számít újabb hibának", () => {
    const fail = run([{ url: "https://a.hu", status: "nem elérhető", placeIds: ["p1"] }]);
    const r1 = updateSiteHealth({}, fail, "2026-12-07");
    expect(updateSiteHealth(r1, fail, "2026-12-07").p1.consecutiveFails).toBe(1);
    expect(updateSiteHealth(r1, fail, "2027-01-01").p1.consecutiveFails).toBe(2);
  });
  it("a kihagyott (közösségi) honlap nem hiba", () => {
    expect(updateSiteHealth({}, run([{ url: "https://facebook.com/x", status: "kihagyva", placeIds: ["p1"] }]), "2026-12-05")).toEqual({});
  });
});
