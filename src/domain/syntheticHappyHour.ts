// Becsült (nem valós) happy hour idősávok azokhoz a helyekhez, amelyekről nincs valódi adat.
// A meglévő becsült sávok (data/happy-hours.json, 2026-11-26) eloszlását követi:
//   kezdés ~ N(17:05, 55 perc) félórára kerekítve, 16:00–20:00 között;
//   hossz ~ N(155, 35 perc) félórára kerekítve, 1,5–4 óra;
//   napok: minden nap 29% · H–P 26% · H–Cs 26% · V–Cs 19%.
// Determinisztikus: ugyanahhoz a hely-azonosítóhoz mindig ugyanaz a sáv (újrafuttatáskor nem változik).
// Minden sáv „isSynthetic: true” jelölést kap – a felület „Becsült (nem valós adat)” címkével mutatja.
import type { HappyHourSlot } from "./types";

export const SYNTHETIC_NOTE = "Becsült idősáv (nem valós adat) – normál eloszlás alapján generálva";

export const SYNTHETIC_PARAMS = {
  startMeanMin: 17 * 60 + 5,
  startSdMin: 55,
  startMinMin: 16 * 60,
  startMaxMin: 20 * 60,
  durMeanMin: 155,
  durSdMin: 35,
  durMinMin: 90,
  durMaxMin: 240,
  stepMin: 30,
  dayPatterns: [
    { days: [1, 2, 3, 4, 5, 6, 7], weight: 29 },
    { days: [1, 2, 3, 4, 5], weight: 26 },
    { days: [1, 2, 3, 4], weight: 26 },
    { days: [1, 2, 3, 4, 7], weight: 19 },
  ],
} as const;

/** FNV-1a 32 bites hash – a véletlenszám-generátor magja. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: kicsi, gyors, determinisztikus generátor (0 ≤ x < 1). */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normális eloszlású szám (Box–Muller). */
function normal(r: () => number): number {
  const u = Math.max(r(), 1e-12);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const roundTo = (x: number, step: number) => Math.round(x / step) * step;
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Egy becsült happy hour sáv a helyhez (determinisztikus a hely-azonosító alapján). */
export function syntheticHappyHour(placeId: string): HappyHourSlot {
  const P = SYNTHETIC_PARAMS;
  const r = rng(hash(placeId));
  const start = clamp(roundTo(P.startMeanMin + P.startSdMin * normal(r), P.stepMin), P.startMinMin, P.startMaxMin);
  const dur = clamp(roundTo(P.durMeanMin + P.durSdMin * normal(r), P.stepMin), P.durMinMin, P.durMaxMin);
  const total = P.dayPatterns.reduce((s, d) => s + d.weight, 0);
  let pick = r() * total;
  const pattern = P.dayPatterns.find((d) => (pick -= d.weight) < 0) ?? P.dayPatterns[0];
  return {
    id: `hh-${placeId}`,
    days: [...pattern.days],
    start: hhmm(start),
    end: hhmm(start + dur),
    note: SYNTHETIC_NOTE,
    isSynthetic: true,
  };
}

/**
 * Kiegészíti a hely → idősávok térképet: akinek még nincs bejegyzése, becsült sávot kap.
 * A meglévő (valódi vagy korábban becsült) bejegyzésekhez nem nyúl. Visszaadja az új térképet és a pótolt azonosítókat.
 */
export function fillMissingHappyHours(
  existing: Record<string, HappyHourSlot[]>,
  placeIds: string[],
): { result: Record<string, HappyHourSlot[]>; added: string[] } {
  const result: Record<string, HappyHourSlot[]> = { ...existing };
  const added: string[] = [];
  for (const id of placeIds) {
    if (id in result) continue;
    result[id] = [syntheticHappyHour(id)];
    added.push(id);
  }
  return { result, added };
}
