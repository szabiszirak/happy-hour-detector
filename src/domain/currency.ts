// Átszámított árak: a forintár alatt kisbetűvel, az MNB napi középárfolyamán (data/exchange-rates.json).
// Csak tájékoztató – a fizetés mindig forintban történik.
export type Currency = "EUR" | "USD";
export type Lang = "hu" | "en";
export const CURRENCIES: readonly Currency[] = ["EUR", "USD"];

export interface ExchangeRates {
  date: string;
  rates: Partial<Record<Currency, number>>;
}

/** Ennél régebbi árfolyammal nem számolunk át (inkább semmi, mint rossz szám). */
export const RATES_MAX_AGE_DAYS = 7;

export function ratesUsable(r: ExchangeRates | null | undefined, now: Date): boolean {
  if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return false;
  const age = (now.getTime() - new Date(`${r.date}T12:00:00Z`).getTime()) / 86_400_000;
  return age >= -1 && age <= RATES_MAX_AGE_DAYS;
}

/** Forint → deviza, két tizedesre; null, ha nincs használható árfolyam. */
export function convertHuf(huf: number, r: ExchangeRates | null | undefined, cur: Currency, now: Date): number | null {
  const rate = r?.rates[cur];
  if (!ratesUsable(r, now) || !rate || !(rate > 0) || !Number.isFinite(huf)) return null;
  return Math.round((huf / rate) * 100) / 100;
}

const SYMBOL: Record<Currency, string> = { EUR: "€", USD: "$" };

/** „≈ 4,32 €” (magyarul) / „≈ €4.32” (angolul). */
export function formatForeign(amount: number, cur: Currency, lang: Lang): string {
  const n = amount.toLocaleString(lang === "hu" ? "hu-HU" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return lang === "hu" ? `≈ ${n.replace(/\s/g, " ")} ${SYMBOL[cur]}` : `≈ ${SYMBOL[cur]}${n}`;
}

/** A forintár alatti kisbetűs sor, vagy null (nincs / elavult árfolyam). */
export function fxLine(huf: number, r: ExchangeRates | null | undefined, cur: Currency, now: Date, lang: Lang): string | null {
  const v = convertHuf(huf, r, cur, now);
  return v === null ? null : formatForeign(v, cur, lang);
}

/** Forrásmegjelölés: „MNB középárfolyam, 2026.12.08.: 1 € = 368,57 Ft”. */
export function ratesNote(r: ExchangeRates | null | undefined, cur: Currency, now: Date, lang: Lang): string | null {
  const rate = r?.rates[cur];
  if (!r || !rate || !ratesUsable(r, now)) return null;
  const [y, m, d] = r.date.split("-");
  if (lang === "hu") return `MNB középárfolyam, ${y}.${m}.${d}.: 1 ${SYMBOL[cur]} = ${rate.toLocaleString("hu-HU", { maximumFractionDigits: 2 })} Ft`;
  const date = new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `MNB official mid-rate, ${date}: ${SYMBOL[cur]}1 = ${rate.toLocaleString("en-GB", { maximumFractionDigits: 2 })} Ft`;
}
