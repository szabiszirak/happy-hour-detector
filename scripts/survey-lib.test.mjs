import { describe, expect, it } from "vitest";
import { summarize } from "./survey-lib.mjs";

const sq = { id: "a", postcodes: ["1011"], corners: [{ lat: 47.5, lng: 19.0 }, { lat: 47.5, lng: 19.01 }, { lat: 47.51, lng: 19.01 }, { lat: 47.51, lng: 19.0 }] };
const rel = (name) => ({ type: "relation", id: name.length, tags: { admin_level: "9", name } });
const bar = (id, lat, lon, extra = {}) => ({ type: "node", id, lat, lon, tags: { amenity: "pub", name: `Kocsma ${id}`, ...extra } });

describe("felmérés: kocsmák a területeken kívül", () => {
  it("kerületenként összes / kívüli, a kívüliek sűrű foltjaival", () => {
    const out = summarize([
      rel("I. kerület"), bar(1, 47.505, 19.005), bar(2, 47.6, 19.2, { "addr:street": "Fő utca" }),
      rel("III. kerület"), bar(3, 47.6, 19.2, { "addr:street": "Fő utca" }), bar(4, 47.6001, 19.2001, { "addr:street": "Fő utca" }), bar(5, 47.6002, 19.2002),
      bar(3, 47.6, 19.2), // ugyanaz az elem kétszer
      { type: "node", id: 9, lat: 47.6, lon: 19.2, tags: { amenity: "cafe", name: "Kávézó" } }, // nem kocsma
    ], [sq], { minCell: 2 });
    expect(out.map((d) => [d.district, d.total, d.outside])).toEqual([["III. kerület", 3, 3], ["I. kerület", 2, 1]]);
    expect(out[0].spots).toHaveLength(1);
    expect(out[0].spots[0]).toMatchObject({ n: 3, street: "Fő utca" });
    expect(out[1].spots).toEqual([]); // 1 hely: nem folt
  });
});
