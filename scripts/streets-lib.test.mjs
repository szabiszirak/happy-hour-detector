import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildStreetIndex, distM, mergeLines, simplify } from "./streets-lib.mjs";

describe("utcanév-index építése", () => {
  it("távolság: 0,001 fok szélesség ≈ 111 m", () => {
    expect(distM([47.5, 19.05], [47.501, 19.05])).toBeGreaterThan(110);
    expect(distM([47.5, 19.05], [47.501, 19.05])).toBeLessThan(112);
  });
  it("egyszerűsítés: az egyenesen lévő köztes pontok kiesnek, a kanyar marad", () => {
    const straight = [[47.5, 19.05], [47.5005, 19.05], [47.501, 19.05]];
    expect(simplify(straight, 5)).toEqual([[47.5, 19.05], [47.501, 19.05]]);
    const bend = [[47.5, 19.05], [47.5005, 19.052], [47.501, 19.05]];
    expect(simplify(bend, 5)).toHaveLength(3);
  });
  it("a csempehatáron kettévágott vonal összefűződik (fordított irányban is)", () => {
    const a = [[47.5, 19.05], [47.5005, 19.05]];
    const b = [[47.501, 19.05], [47.5005, 19.05]];
    const merged = mergeLines([a, b]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toHaveLength(3);
  });
  it("névenként egy bejegyzés, a kivágáson kívüli szakasz kimarad, a koordináták 5 tizedesre kerekítve", () => {
    const bbox = { minLat: 47.4, maxLat: 47.6, minLng: 19.0, maxLng: 19.2 };
    const idx = buildStreetIndex(
      [
        { name: "Ráday utca", line: [[47.4871234, 19.0621111], [47.4835, 19.0638]] },
        { name: "Ráday utca", line: [[47.4835, 19.0638], [47.481, 19.065]] },
        { name: "Messze utca", line: [[48.0, 20.0], [48.001, 20.0]] },
        { name: " ", line: [[47.5, 19.05], [47.501, 19.05]] },
      ],
      { bbox },
    );
    expect(idx.map((s) => s.n)).toEqual(["Ráday utca"]);
    expect(idx[0].l).toHaveLength(1);
    expect(idx[0].l[0].slice(0, 2)).toEqual([47.48712, 19.06211]);
  });
  it("a repóban lévő data/streets.json a térkép utcáit tartalmazza", () => {
    const d = JSON.parse(readFileSync("data/streets.json", "utf8"));
    const names = new Set(d.streets.map((s) => s.n));
    for (const n of ["Ráday utca", "Bartók Béla út", "Andrássy út", "Fő utca", "Kálvin tér"]) expect(names.has(n)).toBe(true);
    expect(d.streets.length).toBeGreaterThan(1500);
  });
});
