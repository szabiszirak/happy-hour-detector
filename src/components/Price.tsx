import type { ReactNode } from "react";
import ratesJson from "../../data/exchange-rates.json";
import { fxLine, ratesNote, type ExchangeRates } from "../domain/currency";
import { ft, getCurrency, getLang } from "../i18n";

const RATES = ratesJson as ExchangeRates;

/** Az átszámított ár kisbetűs sora (pl. „≈ 4,31 €”), vagy null, ha nincs friss árfolyam. */
export function fxText(huf: number, now = new Date()): string | null {
  return fxLine(huf, RATES, getCurrency(), now, getLang());
}

/** A forintár, alatta kisbetűvel az MNB-középárfolyamon átszámított ár. */
export function Price({ huf, className, children }: { huf: number; className?: string; children?: ReactNode }) {
  const fx = fxText(huf);
  return (
    <span className="price-stack">
      <strong className={className}>{children ?? ft(huf)}</strong>
      {fx && <small className="fx">{fx}</small>}
    </span>
  );
}

/** Csak a kisbetűs átszámított sor (ahol a forintár formázása egyedi). */
export function Fx({ huf }: { huf: number }) {
  const fx = fxText(huf);
  return fx ? <small className="fx">{fx}</small> : null;
}

/** Forrásmegjelölés a listák alján. */
export function RatesNote() {
  const note = ratesNote(RATES, getCurrency(), new Date(), getLang());
  return note ? <p className="muted small rates-note">{note}</p> : null;
}
