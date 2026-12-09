import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import ratesJson from "../../data/exchange-rates.json";
import { fxLine, ratesNote } from "../domain/currency";
import { ft, getCurrency, getLang } from "../i18n";
const RATES = ratesJson;
/** Az átszámított ár kisbetűs sora (pl. „≈ 4,31 €”), vagy null, ha nincs friss árfolyam. */
export function fxText(huf, now = new Date()) {
    return fxLine(huf, RATES, getCurrency(), now, getLang());
}
/** A forintár, alatta kisbetűvel az MNB-középárfolyamon átszámított ár. */
export function Price({ huf, className, children }) {
    const fx = fxText(huf);
    return (_jsxs("span", { className: "price-stack", children: [_jsx("strong", { className: className, children: children ?? ft(huf) }), fx && _jsx("small", { className: "fx", children: fx })] }));
}
/** Csak a kisbetűs átszámított sor (ahol a forintár formázása egyedi). */
export function Fx({ huf }) {
    const fx = fxText(huf);
    return fx ? _jsx("small", { className: "fx", children: fx }) : null;
}
/** Forrásmegjelölés a listák alján. */
export function RatesNote() {
    const note = ratesNote(RATES, getCurrency(), new Date(), getLang());
    return note ? _jsx("p", { className: "muted small rates-note", children: note }) : null;
}
