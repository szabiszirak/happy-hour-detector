const fill = (hu, params) => params ? hu.replace(/\{([\p{L}\w]+)\}/gu, (m, k) => (k in params ? String(params[k]) : m)) : hu;
let current = fill;
let currentLang = "hu";
/** A megjelenítés nyelve (számformátum, napnevek) – alapból magyar. */
export const textLang = () => currentLang;
/** Megjelenő szöveg a domainből (a magyar szöveg a kulcs). */
export const tx = (hu, params) => current(hu, params);
export function setTextTranslator(f, lang = "hu") {
    current = f ?? fill;
    currentLang = f ? lang : "hu";
}
