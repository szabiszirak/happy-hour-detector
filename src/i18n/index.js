import { formatFt } from "../domain/pricing";
import { formatHuf } from "../domain/order/money";
import { setTextTranslator } from "../domain/text";
import { detectCurrency, detectLang, drinkName, translate } from "./core";
import { EN } from "./en";
const LANG_KEY = "hhd.lang";
const FX_KEY = "hhd.fx";
const read = (k) => {
    try {
        return localStorage.getItem(k);
    }
    catch {
        return null;
    }
};
const write = (k, v) => {
    try {
        localStorage.setItem(k, v);
    }
    catch {
        /* privát mód: csak erre a munkamenetre */
    }
};
let lang = detectLang(read(LANG_KEY), typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : []);
let currency = detectCurrency(read(FX_KEY));
const listeners = new Set();
if (typeof document !== "undefined")
    document.documentElement.lang = lang;
export const getLang = () => lang;
export const getCurrency = () => currency;
export function setLang(l) {
    if (l === lang)
        return;
    lang = l;
    setTextTranslator((hu, params) => t(hu, params), l);
    write(LANG_KEY, l);
    if (typeof document !== "undefined")
        document.documentElement.lang = l;
    listeners.forEach((f) => f());
}
export function setCurrency(c) {
    if (c === currency)
        return;
    currency = c;
    write(FX_KEY, c);
    listeners.forEach((f) => f());
}
export function onPrefsChange(f) {
    listeners.add(f);
    return () => listeners.delete(f);
}
/** Felirat fordítása (a magyar szöveg a kulcs). */
export const t = (hu, params) => translate(lang === "en" ? EN : null, hu, params);
// a domain-függvények megjelenő szövegei is a választott nyelven jönnek
setTextTranslator((hu, params) => t(hu, params), lang);
/** Forintár a nyelvnek megfelelő számformátummal. */
export const ft = (n) => formatFt(n, lang);
export const huf = (n) => formatHuf(n, lang);
/** Dátum- és időformázás nyelve. */
export const loc = () => (lang === "en" ? "en-GB" : "hu-HU");
/** Italnév a választott nyelven (a magyar jelzők angolul). */
export const dn = (name) => drinkName(name, lang);
/** Asztalnév: „1-es asztal” → „Table 1” angolul. */
export const tableName = (label) => (lang === "en" ? label.replace(/^(\d+)-(?:[a-zA-Záéíóöőúüű]{1,2}) asztal$/u, "Table $1") : label);
