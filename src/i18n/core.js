/** Kezdő nyelv: a mentett, különben a böngészőé (magyar böngésző → magyar, minden más → angol). */
export function detectLang(stored, browserLangs) {
    if (stored === "hu" || stored === "en")
        return stored;
    return browserLangs.some((l) => /^hu\b/i.test(l)) ? "hu" : browserLangs.length ? "en" : "hu";
}
export function detectCurrency(stored) {
    return stored === "USD" ? "USD" : "EUR";
}
/** A szöveg fordítása és kitöltése. */
export function translate(dict, hu, params) {
    let s = dict ? (dict[hu] ?? hu) : hu;
    if (dict && params && "n" in params && s.includes("|")) {
        const [one, other] = s.split("|");
        s = Number(params.n) === 1 ? one : other;
    }
    if (params)
        s = s.replace(/\{([\p{L}\w]+)\}/gu, (m, k) => (k in params ? String(params[k]) : m));
    return s;
}
const DRINK_WORDS = [
    [/(?<!\p{L})(?:csapolt)(?!\p{L})/gu, "draught"],
    [/(?<!\p{L})(?:üveges)(?!\p{L})/gu, "bottled"],
    [/(?<!\p{L})(?:dobozos|doboz)(?!\p{L})/gu, "can"],
    [/(?<!\p{L})(?:a ház bora)(?!\p{L})/gu, "house wine"],
    [/(?<!\p{L})(?:pohár)(?!\p{L})/gu, "glass"],
    [/(?<!\p{L})(?:fehérbor)(?!\p{L})/gu, "white wine"],
    [/(?<!\p{L})(?:vörösbor)(?!\p{L})/gu, "red wine"],
    [/(?<!\p{L})(?:búzasör)(?!\p{L})/gu, "wheat beer"],
    [/(?<!\p{L})(?:meggysör)(?!\p{L})/gu, "sour cherry beer"],
    [/(?<!\p{L})(?:barna)(?!\p{L})/gu, "dark"],
    [/(?<!\p{L})(?:világos)(?!\p{L})/gu, "lager"],
    [/(?<!\p{L})(?:sör)(?!\p{L})/gu, "beer"],
];
/** Italnév angolul: a márkanév marad, a magyar jelzők (csapolt, üveges, a ház bora…) lefordulnak. */
export function drinkName(name, lang) {
    if (lang !== "en")
        return name;
    return DRINK_WORDS.reduce((s, [re, en]) => s.replace(re, en), name);
}
