import { describe, expect, it } from "vitest";
import { buildPrompt, mergeWebsitePrices, numberedText, parseModelJson, priceForms, verifiedDrinks, verifyEntry } from "./price-extract-lib.mjs";

const TEXT = ["URL: https://kocsma.hu/itallap", "LETÖLTVE: 2027-01-01", "", "CSAPOLT SÖRÖK 0,5 l", "Soproni ........ 990 Ft", "Kozel Premium 1 190 Ft", "", "Pálinkák 4 cl", "Szilva 1.290", "Fröccs", "Nagyfröccs 3 dl 890"].join("\n");
const lines = TEXT.split("\n");
const files = [{ file: "01.txt", url: "https://kocsma.hu/itallap", lines }];

describe("forrás-ellenőrzés (a modell nem találhat ki árat)", () => {
  it("ár-alakok", () => expect(priceForms(1290)).toEqual(expect.arrayContaining(["1290", "1 290", "1.290", "1,290"])));
  it("angol ezres-elválasztó („Ft 1,490”) is igazol, de tizedes („1,49”) nem", () => {
    const lines = ["Soproni 1895", "(300 ml)", "Ft 1,490"];
    expect(verifyEntry(lines, { line: 2, name: "Soproni 1895", volumeL: 0.3, price: 1490 })).toBeNull();
    expect(verifyEntry(["Soproni 1895 (300 ml) 1,49"], { line: 0, name: "Soproni 1895", volumeL: 0.3, price: 1490 })).toBe("ár nincs a sorban");
  });
  it("elfogadja az alátámasztott tételt (szakaszcímben lévő kiszereléssel is)", () => {
    expect(verifyEntry(lines, { line: 4, name: "Soproni", volumeL: 0.5, price: 990 })).toBeNull();
    expect(verifyEntry(lines, { line: 5, name: "Kozel Premium", volumeL: 0.5, price: 1190 })).toBeNull();
    expect(verifyEntry(lines, { line: 8, name: "Szilvapálinka", match: "szilva", volumeL: 0.04, price: 1290 })).toBeNull();
    expect(verifyEntry(lines, { line: 10, name: "Nagyfröccs", volumeL: 0.3, price: 890 })).toBeNull();
  });
  it("elutasítja: más ár, rossz sor, ismeretlen név, nem kiírt kiszerelés, valószerűtlen érték", () => {
    expect(verifyEntry(lines, { line: 4, name: "Soproni", volumeL: 0.5, price: 1090 })).toBe("ár nincs a sorban");
    expect(verifyEntry(lines, { line: 9, name: "Soproni", volumeL: 0.5, price: 990 })).toBe("ár nincs a sorban");
    expect(verifyEntry(lines, { line: 4, name: "Dreher", volumeL: 0.5, price: 990 })).toBe("név nincs a közelben");
    expect(verifyEntry(lines, { line: 4, name: "Soproni", volumeL: 0.33, price: 990 })).toBe("kiszerelés nincs a forrásban");
    expect(verifyEntry(lines, { line: 4, name: "Soproni", volumeL: 0.5, price: 99000 })).toBe("valószerűtlen ár");
    expect(verifyEntry(lines, { line: 99, name: "Soproni", volumeL: 0.5, price: 990 })).toBe("nincs ilyen sor");
  });
});

describe("modell-válasz feldolgozása", () => {
  it("sorszámozott szöveg és prompt", () => {
    const n = numberedText([{ file: "01.txt", text: "a\nb" }]);
    expect(n).toBe("### 01.txt\n0| a\n1| b\n");
    expect(numberedText([{ file: "01.txt", text: "x".repeat(100) }], 20).length).toBe(20);
    expect(buildPrompt("Kocsma", n)).toContain("semmit ne találj ki");
  });
  it("JSON a válaszból; hibás válasz → üres", () => {
    expect(parseModelJson('Íme: [{"file":"01.txt","line":4}] kész')).toEqual([{ file: "01.txt", line: 4 }]);
    expect(parseModelJson("nem tudom")).toEqual([]);
    expect(parseModelJson("[{rossz json}]")).toEqual([]);
  });
  it("csak ellenőrzött, egyedi tételek kerülnek be, forrással", () => {
    const { drinks, rejected } = verifiedDrinks(
      "p1",
      [
        { file: "01.txt", line: 4, name: "Soproni", style: "lager", volumeL: 0.5, price: 990 },
        { file: "01.txt", line: 4, name: "soproni", style: "lager", volumeL: 0.5, price: 990 },
        { file: "01.txt", line: 5, name: "Kozel Premium", style: "lager", volumeL: 0.5, price: 1150 },
        { file: "02.txt", line: 1, name: "Bármi", style: "lager", volumeL: 0.5, price: 990 },
        { file: "01.txt", line: 8, name: "Szilva", style: "palinka", volumeL: 0.04, price: 1290 },
      ],
      files,
      "2027-01-01",
    );
    expect(drinks).toEqual([{ id: "w-p1-0", name: "Soproni", style: "lager", volumeL: 0.5, price: 990, source: { kind: "website", url: "https://kocsma.hu/itallap", fetchedAt: "2027-01-01" } }]);
    expect(rejected.map((r) => r.why)).toEqual(["ár nincs a sorban", "nincs ilyen fájl", "ismeretlen stílus"]);
  });
});

describe("összefésülés a meglévő árakkal", () => {
  const d = (name, price, fetchedAt = "2026-12-05") => ({ id: "x", name, style: "lager", volumeL: 0.5, price, source: { kind: "website", url: "u", fetchedAt } });
  it("változás → új ár + régi a _previous alatt; változatlan → friss dátum; sikertelen → régi marad", () => {
    const prev = { _info: "i", fetchedAt: "2026-12-05", _previous: { old: [] }, a: [d("Soproni", 900)], b: [d("Kozel", 1000)], c: [d("Dreher", 800)] };
    const { data, changed, added } = mergeWebsitePrices(prev, { a: [d("Soproni", 990, "2027-01-01")], b: [d("Kozel", 1000, "2027-01-01")], n: [d("Pilsner", 1100, "2027-01-01")] }, "2027-01-01");
    expect(changed).toBe(1);
    expect(added).toBe(1);
    expect(data.a[0].price).toBe(990);
    expect(data._previous).toEqual({ a: [d("Soproni", 900)] });
    expect(data.b[0].source.fetchedAt).toBe("2027-01-01");
    expect(data.c).toEqual(prev.c);
    expect(data.fetchedAt).toBe("2027-01-01");
  });
});
