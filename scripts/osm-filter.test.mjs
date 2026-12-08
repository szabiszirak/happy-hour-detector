import { describe, expect, it } from "vitest";
import { isBarLike } from "./osm-filter.mjs";

describe("mely OSM-helyek kocsmák", () => {
  it("kocsma, bár, sörkert, klub mindig; kávézó / étterem csak bárra utaló névvel vagy italcímkével", () => {
    expect(isBarLike({ amenity: "pub", name: "Bármi" })).toBe(true);
    expect(isBarLike({ amenity: "restaurant", name: "Tulipán Étterem és Söröző" })).toBe(true);
    expect(isBarLike({ amenity: "cafe", name: "Szöszi Presszó" })).toBe(true);
    expect(isBarLike({ amenity: "restaurant", name: "Kiskakukk" })).toBe(false);
    expect(isBarLike({ amenity: "cafe", name: "Valami", "drink:beer": "yes" })).toBe(true);
  });
  it("az ételbár, a kollagénbár, a cukrászda nem kocsma (hacsak az OSM szerint nem bár, vagy nem mér italt)", () => {
    expect(isBarLike({ amenity: "restaurant", name: "Klapka ételbár" })).toBe(false);
    expect(isBarLike({ amenity: "restaurant", name: "M'Eating Food Bar" })).toBe(false);
    expect(isBarLike({ amenity: "cafe", name: "Dyra Kollagén bár" })).toBe(false);
    expect(isBarLike({ amenity: "cafe", name: "Pince Cukrászda" })).toBe(false);
    expect(isBarLike({ amenity: "bar", name: "Ételbár és Söröző" })).toBe(true);
    expect(isBarLike({ amenity: "restaurant", name: "Mini ételbár", "drink:beer": "yes" })).toBe(true);
  });
});
