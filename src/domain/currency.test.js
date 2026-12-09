import { describe, expect, it } from "vitest";
import ratesJson from "../../data/exchange-rates.json";
import { convertHuf, formatForeign, fxLine, ratesNote, ratesUsable } from "./currency";
const R = { date: "2026-12-08", rates: { EUR: 368.57, USD: 339.79 } };
const NOW = new Date("2026-12-09T10:00:00Z");
describe("átszámított árak (MNB középárfolyam)", () => {
    it("forint → euró / dollár, két tizedesre", () => {
        expect(convertHuf(1590, R, "EUR", NOW)).toBe(4.31);
        expect(convertHuf(1590, R, "USD", NOW)).toBe(4.68);
    });
    it("formázás nyelv szerint", () => {
        expect(formatForeign(4.31, "EUR", "hu")).toBe("≈ 4,31 €");
        expect(formatForeign(4.68, "USD", "en")).toBe("≈ $4.68");
        expect(formatForeign(1234.5, "EUR", "en")).toBe("≈ €1,234.50");
    });
    it("hét napnál régebbi vagy hiányzó árfolyammal nincs átszámítás", () => {
        expect(ratesUsable(R, NOW)).toBe(true);
        expect(ratesUsable(R, new Date("2026-12-20T10:00:00Z"))).toBe(false);
        expect(fxLine(1590, R, "EUR", new Date("2026-12-20T10:00:00Z"), "hu")).toBeNull();
        expect(fxLine(1590, null, "EUR", NOW, "hu")).toBeNull();
        expect(convertHuf(1590, { date: "2026-12-08", rates: {} }, "USD", NOW)).toBeNull();
        expect(ratesUsable({ date: "tegnap", rates: { EUR: 1 } }, NOW)).toBe(false);
    });
    it("forrásmegjelölés", () => {
        expect(ratesNote(R, "EUR", NOW, "hu")).toBe("MNB középárfolyam, 2026.12.08.: 1 € = 368,57 Ft");
        expect(ratesNote(R, "USD", NOW, "en")).toBe("MNB official mid-rate, 8 Dec 2026: $1 = 339.79 Ft");
    });
    it("a repóban lévő árfolyamfájl érvényes", () => {
        const r = ratesJson;
        expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.rates.EUR).toBeGreaterThan(200);
        expect(r.rates.USD).toBeGreaterThan(200);
    });
});
