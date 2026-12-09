// Az app nyelve és devizája (a fejléc legördülőiből): modulszintű állapot + feliratkozás. Nyelvváltáskor az app
// újrarajzolódik (main.tsx), így minden t() hívás az új nyelvet adja.
import type { Currency, Lang } from "../domain/currency";
import { formatFt } from "../domain/pricing";
import { formatHuf } from "../domain/order/money";
import { setTextTranslator } from "../domain/text";
import { detectCurrency, detectLang, drinkName, translate } from "./core";
import { EN } from "./en";

const LANG_KEY = "hhd.lang";
const FX_KEY = "hhd.fx";
const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* privát mód: csak erre a munkamenetre */
  }
};

let lang: Lang = detectLang(read(LANG_KEY), typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : []);
let currency: Currency = detectCurrency(read(FX_KEY));
const listeners = new Set<() => void>();
if (typeof document !== "undefined") document.documentElement.lang = lang;

export const getLang = (): Lang => lang;
export const getCurrency = (): Currency => currency;
export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  setTextTranslator((hu, params) => t(hu, params), l);
  write(LANG_KEY, l);
  if (typeof document !== "undefined") document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function setCurrency(c: Currency) {
  if (c === currency) return;
  currency = c;
  write(FX_KEY, c);
  listeners.forEach((f) => f());
}
export function onPrefsChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Felirat fordítása (a magyar szöveg a kulcs). */
export const t = (hu: string, params?: Record<string, string | number>): string => translate(lang === "en" ? EN : null, hu, params);
// a domain-függvények megjelenő szövegei is a választott nyelven jönnek
setTextTranslator((hu, params) => t(hu, params), lang);

/** Forintár a nyelvnek megfelelő számformátummal. */
export const ft = (n: number): string => formatFt(n, lang);
export const huf = (n: number): string => formatHuf(n, lang);
/** Dátum- és időformázás nyelve. */
export const loc = (): string => (lang === "en" ? "en-GB" : "hu-HU");
/** Italnév a választott nyelven (a magyar jelzők angolul). */
export const dn = (name: string): string => drinkName(name, lang);
/** Asztalnév: „1-es asztal” → „Table 1” angolul. */
export const tableName = (label: string): string => (lang === "en" ? label.replace(/^(\d+)-(?:[a-zA-Záéíóöőúüű]{1,2}) asztal$/u, "Table $1") : label);
