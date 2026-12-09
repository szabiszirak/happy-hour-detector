import { brandKey, canonicalBrand, catalogHint, CATEGORY_LABELS, CATEGORY_OF, CATEGORY_ORDER, compareHu, KNOWN_BRANDS, popularBrands } from "./drinkCatalog";
import { budgetsFromBand, normalizeBudgets } from "./priceBudget";
/** A nem-sör kategóriák alfajtái, megjelenítési sorrendben. */
export const SUBTYPE_OPTIONS = {
    wine: [
        { value: "dry_white", label: "Száraz fehér" },
        { value: "semi_sweet", label: "Félédes" },
        { value: "sweet", label: "Édes" },
        { value: "rose", label: "Rosé" },
        { value: "red", label: "Vörös" },
        { value: "sparkling", label: "Pezsgő / habzóbor" },
    ],
    spirits: [
        { value: "palinka", label: "Pálinka" },
        { value: "whiskey", label: "Whiskey / bourbon" },
        { value: "gin", label: "Gin" },
        { value: "rum", label: "Rum" },
        { value: "tequila", label: "Tequila" },
        { value: "vodka", label: "Vodka" },
        { value: "liqueur", label: "Likőr / keserű" },
    ],
    cocktail: [
        { value: "gin_tonic", label: "Gin-tonik" },
        { value: "spritz", label: "Spritz / aperitif" },
        { value: "mojito", label: "Mojito / rumos" },
        { value: "classic", label: "Klasszikus koktél" },
        { value: "longdrink", label: "Long drink" },
    ],
    soft: [
        { value: "na_beer", label: "Alkoholmentes sör / ital" },
        { value: "tonic_soda", label: "Tonik / üdítő" },
        { value: "lemonade", label: "Limonádé / szóda" },
    ],
};
export const SUBTYPE_LABELS = Object.fromEntries(Object.values(SUBTYPE_OPTIONS).flatMap((opts) => opts.map((o) => [o.value, o.label])));
/** Melyik alfajta melyik kategóriához tartozik. */
export const SUBTYPE_CATEGORY = Object.fromEntries(Object.keys(SUBTYPE_OPTIONS).flatMap((c) => SUBTYPE_OPTIONS[c].map((o) => [o.value, c])));
/** A kedvenc sörmárka-választó listája: a szótár sörmárkái magyar ABC-sorrendben. */
export const beerBrandOptions = () => [...KNOWN_BRANDS.beer].sort(compareHu);
/** Gyorsválasztó sörmárkák az ízlésprofilhoz (a többi kereséssel érhető el). */
export const popularBeerBrands = () => popularBrands("beer");
// ---------- alfajta felismerése az ital nevéből / márkájából ----------
const RULES = {
    wine: [
        [/pezsg|habz[oó]|prosecco|cava(\s|$)|champagne|frizzante/, "sparkling"],
        [/ros[eé]|roz[eé]/, "rose"],
        [/f[eé]l[eé]des/, "semi_sweet"],
        [/(^|\s)[eé]des|tokaji|asz[uú]/, "sweet"],
        [/v[oö]r[oö]s|k[eé]kfrankos|cabernet|merlot|pinot noir|bikav[eé]r|kadarka|syrah|zweigelt/, "red"],
        [/sz[aá]raz|olaszrizling|rizling|riesling|chardonnay|sauvignon|furmint|irsai|feh[eé]r/, "dry_white"],
    ],
    spirits: [
        [/p[aá]link|szilva|barack|k[oö]rte|t[oö]rk[oö]ly|birs/, "palinka"],
        [/whisk|bourbon|scotch|jameson|jack daniel/, "whiskey"],
        [/(^|\s)gin(\s|$)|beefeater|gordon|bombay|hendrick/, "gin"],
        [/(^|\s)rum(\s|$)|bacardi|captain morgan|havana/, "rum"],
        [/tequila|mezcal|olmeca/, "tequila"],
        [/vodka|vodka|absolut|finlandia|smirnoff/, "vodka"],
        [/unicum|j[aä]ger|lik[oő]r|keser[uű]|amaro|fernet|baileys|zwack/, "liqueur"],
    ],
    cocktail: [
        [/gin[\s-]*ton(ik|ic)|g\s*&\s*t/, "gin_tonic"],
        [/spritz|aperol|campari|hugo|aperit/, "spritz"],
        [/mojito|cuba libre|daiquiri|pi[nñ]a colada|(^|\s)rum/, "mojito"],
        [/margarita|negroni|old fashioned|martini|cosmopolitan|manhattan|koktél|cocktail/, "classic"],
        [/long\s*drink|cola|k[oó]la|sz[oó]d|narancs|whisk/, "longdrink"],
    ],
    soft: [
        [/0[,.]0|alkoholmentes|0\s*%|alcohol free|zero/, "na_beer"],
        [/ton(ik|ic)|cola|k[oó]la|pepsi|sprite|fanta|schweppes|kinley|[uü]d[ií]t[oő]|red bull|energia/, "tonic_soda"],
        [/limon[aá]d|sz[oó]da|(^|\s)v[ií]z|szentkir[aá]lyi|theodora/, "lemonade"],
    ],
};
/** Az ital alfajtája: a megadott `subtype`, különben a névből/márkából kikövetkeztetve (vagy ismeretlen). */
export function inferSubtype(drink) {
    const cat = CATEGORY_OF[drink.style];
    if (cat === "beer")
        return undefined;
    if (drink.subtype && SUBTYPE_CATEGORY[drink.subtype] === cat)
        return drink.subtype;
    const text = `${drink.name} ${drink.brand ?? ""}`.toLocaleLowerCase("hu-HU");
    for (const [re, sub] of RULES[cat])
        if (re.test(text))
            return sub;
    // a budapesti italkatalógusból (márka / koktél / szőlőfajta), ha a kategória egyezik
    const hint = catalogHint(drink.name, drink.brand);
    if (hint?.subtype && SUBTYPE_CATEGORY[hint.subtype] === cat)
        return hint.subtype;
    return undefined;
}
// ---------- profil: létrehozás, migráció, leírás ----------
export const emptyPrefs = () => ({});
/** v1 → v2 kategória-megfeleltetés. */
const LEGACY_MAP = {
    lightbeer: "beer",
    craftbeer: "beer",
    wine: "wine",
    longdrink: "cocktail",
    shot: "spirits",
};
/**
 * Bármilyen tárolt profil → v2. A régi (v1) profilok nem vesznek el; ismeretlen
 * vagy hibás adatnál undefined (ilyenkor az app újra kérdez).
 */
export function migrateProfile(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const r = raw;
    if (!Array.isArray(r.categories))
        return undefined;
    const completedAt = r.completedAt ?? Date.now();
    const valid = (cs) => CATEGORY_ORDER.filter((c) => cs.includes(c));
    if (r.version === 3) {
        const categories = valid(r.categories);
        return { version: 3, categories, prefs: r.prefs ?? {}, budgets: normalizeBudgets(categories, r.budgets ?? {}), completedAt };
    }
    const band = r.priceBand === "budget" || r.priceBand === "mid" || r.priceBand === "premium" ? r.priceBand : "mid";
    if (r.version === 2) {
        const categories = valid(r.categories);
        return { version: 3, categories, prefs: r.prefs ?? {}, budgets: budgetsFromBand(band, categories), completedAt };
    }
    const mapped = [...new Set(r.categories.map((c) => LEGACY_MAP[c]).filter(Boolean))];
    const categories = CATEGORY_ORDER.filter((c) => mapped.includes(c));
    return { version: 3, categories, prefs: {}, budgets: budgetsFromBand(band, categories), completedAt };
}
/** Egy kategória kiválasztott preferenciái (szövegként), pl. ["Kozel", "Soproni"] vagy ["Rosé"]. */
export function prefLabels(prefs, c) {
    if (c === "beer")
        return prefs.beerBrands ?? [];
    return (prefs[c] ?? []).map((v) => SUBTYPE_LABELS[v]);
}
/** Rövid leírás a menühöz: „Sör (Kozel, Soproni) · Bor (Rosé)”. */
export function describeProfile(p) {
    return p.categories
        .map((c) => {
        const l = prefLabels(p.prefs, c);
        return l.length ? `${CATEGORY_LABELS[c]} (${l.join(", ")})` : CATEGORY_LABELS[c];
    })
        .join(" · ");
}
/** Mentés előtti rendrakás: csak a kiválasztott kategóriák preferenciái maradnak, a márkák egységes írásmóddal. */
export function normalizePrefs(categories, prefs) {
    const out = {};
    if (categories.includes("beer") && prefs.beerBrands?.length) {
        const seen = new Set();
        out.beerBrands = prefs.beerBrands
            .map((b) => canonicalBrand(b))
            .filter((b) => brandKey(b) && !seen.has(brandKey(b)) && seen.add(brandKey(b)))
            .sort(compareHu);
    }
    for (const c of ["wine", "spirits", "cocktail", "soft"])
        if (categories.includes(c) && prefs[c]?.length)
            out[c] = [...new Set(prefs[c])];
    return out;
}
// ---------- pontos preferencia illeszkedése egy helyhez ----------
/** A hely kínál-e a kategóriában a felhasználó kedvenc márkájából / alfajtájából. */
function categoryPrefHit(place, c, prefs) {
    const drinks = place.drinks.filter((d) => CATEGORY_OF[d.style] === c);
    if (c === "beer") {
        const wanted = new Set((prefs.beerBrands ?? []).map(brandKey));
        if (!wanted.size)
            return null;
        return drinks.some((d) => d.brand && wanted.has(brandKey(d.brand)));
    }
    const wanted = (prefs[c] ?? []);
    if (!wanted.length)
        return null;
    return drinks.some((d) => {
        const s = inferSubtype(d);
        return s !== undefined && wanted.includes(s);
    });
}
/**
 * Pontos preferencia-pontszám (0–1): a részletezett kategóriák hányadában van találat.
 * null, ha a felhasználó egyik kategóriához sem adott meg részletet.
 */
export function prefScore(place, profile) {
    const hits = profile.categories.map((c) => categoryPrefHit(place, c, profile.prefs)).filter((h) => h !== null);
    if (!hits.length)
        return null;
    return hits.filter(Boolean).length / hits.length;
}
