import { describe, expect, it } from "vitest";
import { AMOUNT_WARNING, canPayWithAmount, payClickAction, needsAmountReview, normalizeThreshold, parseStoredThreshold } from "./amountWarning";

describe("összeg-figyelmeztetés", () => {
  it("alapértelmezetten 10 000 Ft; elérve vagy felette figyelmeztet, alatta nem", () => {
    expect(AMOUNT_WARNING.defaultHuf).toBe(10_000);
    expect(needsAmountReview(9_999, 10_000)).toBe(false);
    expect(needsAmountReview(10_000, 10_000)).toBe(true);
    expect(needsAmountReview(12_450, 10_000)).toBe(true);
  });
  it("küszöb: egész forint, 100-ra kerekítve, 1 000 – 300 000 Ft között", () => {
    expect(normalizeThreshold(15_049)).toEqual({ ok: true, huf: 15_000 });
    expect(normalizeThreshold("12 550")).toEqual({ ok: true, huf: 12_600 });
    expect(normalizeThreshold("20.000 Ft")).toEqual({ ok: true, huf: 20_000 });
    expect(normalizeThreshold(-5000)).toEqual({ ok: false, error: "too_low" });
    expect(normalizeThreshold(0)).toEqual({ ok: false, error: "too_low" });
    expect(normalizeThreshold(949)).toEqual({ ok: false, error: "too_low" }); // 900-ra kerekedik
    expect(normalizeThreshold(999)).toEqual({ ok: true, huf: 1_000 });
    expect(normalizeThreshold(300_001)).toEqual({ ok: true, huf: 300_000 });
    expect(normalizeThreshold(400_000)).toEqual({ ok: false, error: "too_high" });
    expect(normalizeThreshold("sok")).toEqual({ ok: false, error: "not_number" });
    expect(normalizeThreshold(NaN)).toEqual({ ok: false, error: "not_number" });
    expect(normalizeThreshold(Infinity)).toEqual({ ok: false, error: "not_number" });
  });
  it("mentett érték: hibás vagy hiányzó → alapértelmezett", () => {
    expect(parseStoredThreshold(null)).toBe(10_000);
    expect(parseStoredThreshold("")).toBe(10_000);
    expect(parseStoredThreshold("-1")).toBe(10_000);
    expect(parseStoredThreshold("abc")).toBe(10_000);
    expect(parseStoredThreshold("25000")).toBe(25_000);
  });
  it("a fizetéshez a küszöb felett megerősítés kell, és csak arra az összegre és küszöbre érvényes", () => {
    expect(canPayWithAmount(8_000, 10_000, null)).toBe(true);
    expect(canPayWithAmount(12_000, 10_000, null)).toBe(false);
    expect(canPayWithAmount(12_000, 10_000, { totalHuf: 12_000, thresholdHuf: 10_000 })).toBe(true);
    // a kosár változott a pipa óta → újra át kell nézni
    expect(canPayWithAmount(13_000, 10_000, { totalHuf: 12_000, thresholdHuf: 10_000 })).toBe(false);
    // a küszöböt átállította (és még mindig felette van) → újra
    expect(canPayWithAmount(12_000, 11_000, { totalHuf: 12_000, thresholdHuf: 10_000 })).toBe(false);
    // a küszöb fölé emelésével már nem kell
    expect(canPayWithAmount(12_000, 15_000, null)).toBe(true);
  });
  it("a Fizetés gomb a küszöb alatt fizet, felette előbb felugró ablakot kér; az „Átnéztem” után fizet", () => {
    expect(payClickAction(9_999, 10_000, null)).toBe("pay");
    expect(payClickAction(10_000, 10_000, null)).toBe("review");
    expect(payClickAction(10_890, 10_000, null)).toBe("review");
    expect(payClickAction(10_890, 10_000, { totalHuf: 10_890, thresholdHuf: 10_000 })).toBe("pay");
    // egy korábbi (más összegre adott) megerősítés nem érvényes
    expect(payClickAction(11_000, 10_000, { totalHuf: 10_890, thresholdHuf: 10_000 })).toBe("review");
  });
});
