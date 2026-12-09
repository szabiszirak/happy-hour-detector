import { describe, expect, it } from "vitest";
import { AMOUNT_WARNING, canPayWithAmount, payClickAction, needsAmountReview, normalizeThreshold, parseStoredThreshold } from "./amountWarning";
describe("összeg-figyelmeztetés", () => {
    it("alapértelmezetten 10 000 Ft; elérve vagy felette figyelmeztet, alatta nem", () => {
        expect(AMOUNT_WARNING.defaultHuf).toBe(10000);
        expect(needsAmountReview(9999, 10000)).toBe(false);
        expect(needsAmountReview(10000, 10000)).toBe(true);
        expect(needsAmountReview(12450, 10000)).toBe(true);
    });
    it("küszöb: egész forint, 100-ra kerekítve, 1 000 – 300 000 Ft között", () => {
        expect(normalizeThreshold(15049)).toEqual({ ok: true, huf: 15000 });
        expect(normalizeThreshold("12 550")).toEqual({ ok: true, huf: 12600 });
        expect(normalizeThreshold("20.000 Ft")).toEqual({ ok: true, huf: 20000 });
        expect(normalizeThreshold(-5000)).toEqual({ ok: false, error: "too_low" });
        expect(normalizeThreshold(0)).toEqual({ ok: false, error: "too_low" });
        expect(normalizeThreshold(949)).toEqual({ ok: false, error: "too_low" }); // 900-ra kerekedik
        expect(normalizeThreshold(999)).toEqual({ ok: true, huf: 1000 });
        expect(normalizeThreshold(300001)).toEqual({ ok: true, huf: 300000 });
        expect(normalizeThreshold(400000)).toEqual({ ok: false, error: "too_high" });
        expect(normalizeThreshold("sok")).toEqual({ ok: false, error: "not_number" });
        expect(normalizeThreshold(NaN)).toEqual({ ok: false, error: "not_number" });
        expect(normalizeThreshold(Infinity)).toEqual({ ok: false, error: "not_number" });
    });
    it("mentett érték: hibás vagy hiányzó → alapértelmezett", () => {
        expect(parseStoredThreshold(null)).toBe(10000);
        expect(parseStoredThreshold("")).toBe(10000);
        expect(parseStoredThreshold("-1")).toBe(10000);
        expect(parseStoredThreshold("abc")).toBe(10000);
        expect(parseStoredThreshold("25000")).toBe(25000);
    });
    it("a fizetéshez a küszöb felett megerősítés kell, és csak arra az összegre és küszöbre érvényes", () => {
        expect(canPayWithAmount(8000, 10000, null)).toBe(true);
        expect(canPayWithAmount(12000, 10000, null)).toBe(false);
        expect(canPayWithAmount(12000, 10000, { totalHuf: 12000, thresholdHuf: 10000 })).toBe(true);
        // a kosár változott a pipa óta → újra át kell nézni
        expect(canPayWithAmount(13000, 10000, { totalHuf: 12000, thresholdHuf: 10000 })).toBe(false);
        // a küszöböt átállította (és még mindig felette van) → újra
        expect(canPayWithAmount(12000, 11000, { totalHuf: 12000, thresholdHuf: 10000 })).toBe(false);
        // a küszöb fölé emelésével már nem kell
        expect(canPayWithAmount(12000, 15000, null)).toBe(true);
    });
    it("a Fizetés gomb a küszöb alatt fizet, felette előbb felugró ablakot kér; az „Átnéztem” után fizet", () => {
        expect(payClickAction(9999, 10000, null)).toBe("pay");
        expect(payClickAction(10000, 10000, null)).toBe("review");
        expect(payClickAction(10890, 10000, null)).toBe("review");
        expect(payClickAction(10890, 10000, { totalHuf: 10890, thresholdHuf: 10000 })).toBe("pay");
        // egy korábbi (más összegre adott) megerősítés nem érvényes
        expect(payClickAction(11000, 10000, { totalHuf: 10890, thresholdHuf: 10000 })).toBe("review");
    });
});
