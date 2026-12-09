// A domain-függvények által előállított, megjelenő szövegek fordítási pontja. Alapból magyar (a szöveg maga + a
// {paraméterek} kitöltése) – így a tesztek és a szerveroldali logika nyelvfüggetlen; a felület (src/i18n) a választott
// nyelv fordítóját köti be.
export type TextTranslator = (hu: string, params?: Record<string, string | number>) => string;

const fill: TextTranslator = (hu, params) =>
  params ? hu.replace(/\{([\p{L}\w]+)\}/gu, (m, k: string) => (k in params ? String(params[k]) : m)) : hu;

let current: TextTranslator = fill;
let currentLang: "hu" | "en" = "hu";

/** A megjelenítés nyelve (számformátum, napnevek) – alapból magyar. */
export const textLang = (): "hu" | "en" => currentLang;

/** Megjelenő szöveg a domainből (a magyar szöveg a kulcs). */
export const tx: TextTranslator = (hu, params) => current(hu, params);

export function setTextTranslator(f: TextTranslator | null, lang: "hu" | "en" = "hu") {
  current = f ?? fill;
  currentLang = f ? lang : "hu";
}
