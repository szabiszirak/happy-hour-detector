import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Price, RatesNote } from "./Price";
import { t, ft, getLang, loc, dn } from "../i18n";
import { DemoOrderCard } from "./DemoOrderCard";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context";
import { PlaceIconTile } from "./PlaceIcon";
import { RatingBadge } from "./Reviews";
import { iconOf } from "../data/placeIcons";
import { formatDistance, walkMinutes } from "../domain/geo";
import { describeDays, formatMinutes, happyHourStatus } from "../domain/happyHour";
import { cheapestBeer, formatVolume, rankDrinkOffers } from "../domain/pricing";
import { withinBudget } from "../domain/priceBudget";
import { priceCoverage, priceSourceLabel } from "../domain/priceSource";
import { reportStatus, timeAgo } from "../domain/reports";
import { happyHourList, searchDrinks } from "../domain/search";
import { matchScore } from "../domain/match";
import { CategoryFilter, selectionLabel, BrandIcon } from "./DrinkFilters";
import { brandBadge, canonicalBrand } from "../domain/drinkCatalog";
import { openState } from "../domain/openingHours";
import { distanceM } from "../domain/geo";
import { filterForList } from "../domain/mapVisual";
import { radiusPhrase, formatRadius, stepRadius } from "../domain/searchArea";
import { onStreetPhrase, parseStreetQuery, streetCardKind, streetSearch } from "../domain/streetSearch";
import { loadStreetIndex } from "../data/streets";
function MatchBadge({ place }) {
    const { profile, now } = useApp();
    const m = matchScore(place, profile, now);
    return _jsxs("span", { className: `match ${m >= 80 ? "hi" : m >= 50 ? "mid" : "lo"}`, children: [m, t("% ízlés")] });
}
export function HappyHourTab() {
    const { places, now, pos, reports, openPlace } = useApp();
    const { radiusM } = useApp();
    const all = useMemo(() => happyHourList(places, pos, now), [places, pos, now]);
    const list = all.filter((e) => e.distance <= radiusM);
    const hhOutside = all.length - list.length;
    const real = Date.now(); // a bejelentések valós időben járnak le, az idő-szimulációtól függetlenül
    const live = reports.filter((r) => reportStatus(r, real) !== "expired").slice(0, 3);
    const active = list.filter((e) => e.status.kind === "active");
    const upcoming = list.filter((e) => e.status.kind === "upcoming");
    const anyHH = places.some((p) => p.happyHours.length > 0);
    return (_jsxs("div", { className: "tab-body", children: [!anyHH && (_jsxs("div", { className: "empty-card", children: [_jsx("strong", { children: t("Még egyetlen helynél sincs megadott happy hour.") }), _jsxs("span", { children: [t("Tudsz egyet? Nyisd meg a helyet a"), " ", _jsx("b", { children: t("Kocsmák") }), " ", t("fülön vagy a térképen, és a"), " ", _jsx("b", { children: t("Szerkesztés") }), " ", t("gombbal add meg. Ahogy bekerülnek az időpontok, itt látszik, hol zajlik most.")] })] })), live.length > 0 && (_jsxs("section", { children: [_jsx("h3", { className: "sec", children: t("📣 Friss a közösségtől") }), live.map((r) => {
                        const p = places.find((x) => x.id === r.placeId);
                        return (_jsxs("button", { className: "report-mini", onClick: () => p && openPlace(p.id), children: [_jsxs("span", { children: [_jsx("span", { className: "who", children: r.userName }), " \u00B7 ", _jsx("strong", { children: p?.name ?? "?" })] }), _jsxs("span", { className: "txt", children: ["\u201E", r.text, "\u201D"] }), _jsxs("span", { className: "muted small", children: [timeAgo(r.createdAt, real), " \u00B7 \uD83D\uDC4D ", r.confirms.length] })] }, r.id));
                    })] })), _jsxs("section", { children: [_jsxs("h3", { className: "sec", children: [t("🍻 Most zajlik ("), active.length, ")"] }), anyHH && active.length === 0 && _jsx("p", { className: "empty", children: t("Épp sehol nincs happy hour a környéken.") }), active.map((e) => (_jsx(HHCard, { place: e.place, distance: e.distance, status: e.status }, e.place.id)))] }), upcoming.length > 0 && (_jsxs("section", { children: [_jsx("h3", { className: "sec", children: t("⏳ Hamarosan indul") }), upcoming.map((e) => (_jsx(HHCard, { place: e.place, distance: e.distance, status: e.status }, e.place.id)))] })), anyHH && _jsxs("section", { children: [_jsx("h3", { className: "sec", children: t("📅 Összes happy hour a környéken") }), _jsx("div", { className: "schedule", children: places
                            .flatMap((p) => p.happyHours.map((h) => ({ p, h })))
                            .sort((a, b) => a.h.start.localeCompare(b.h.start))
                            .map(({ p, h }) => (_jsxs("button", { className: "sched-row", onClick: () => openPlace(p.id), children: [_jsxs("span", { className: "when", children: [describeDays(h.days), " ", h.start, "\u2013", h.end] }), _jsxs("span", { className: "where", children: [p.name, h.source && _jsx("span", { className: "tag-source", children: t("Honlap szerint") })] })] }, h.id))) })] }), _jsx(OutsideHint, { count: hhOutside })] }));
}
function HHCard({ place, distance, status, }) {
    const { now, openPlace } = useApp();
    const beer = cheapestBeer(place, now);
    return (_jsxs("button", { className: `card ${status.kind}`, onClick: () => openPlace(place.id), children: [_jsxs("div", { className: "card-top", children: [_jsx(PlaceIconTile, { place: place, size: 32, hh: status.kind === "active" }), _jsx("strong", { children: place.name }), _jsx(MatchBadge, { place: place })] }), _jsx("div", { className: "hh-note", children: status.slot.note }), _jsxs("div", { className: "card-meta", children: [status.kind === "active" ? (_jsxs("span", { className: "countdown", children: [t("⏱ még"), " ", formatMinutes(status.minutesLeft)] })) : (_jsxs("span", { className: "soon", children: [formatMinutes(status.minutesUntil), " ", t("múlva indul")] })), beer && (_jsxs("span", { children: ["\uD83C\uDF7A ", ft(beer.price), " ", _jsxs("span", { className: "muted", children: ["(", dn(beer.drink.name), ")"] })] })), _jsxs("span", { className: "muted", children: [formatDistance(distance), " \u00B7 ", walkMinutes(distance), " ", t("perc séta")] })] })] }));
}
const SORTS = [
    { v: "perL", l: "Ft/liter" },
    { v: "price", l: "Ár" },
    { v: "distance", l: "Távolság" },
    { v: "match", l: "Ízlés" },
];
export function DrinksTab({ filter, setFilter }) {
    const { places, now, pos, profile, openPlace, radiusM, openOnly, pricedOnly, livePromos } = useApp();
    const coverage = useMemo(() => priceCoverage(places, now), [places, now]);
    // a közös szűrők (kör + „csak nyitva”) szerinti helyek; a tab saját szűrői ezen belül
    const eligible = useMemo(() => filterForList(places, { center: pos, radiusM, openOnly, pricedOnly, now }).shown, [places, pos, radiusM, openOnly, pricedOnly, now]);
    const res = useMemo(() => searchDrinks(eligible, { ...filter, maxDistanceM: undefined }, pos, now, profile), [eligible, filter, pos, now, profile]);
    // kiemelés: külön blokk a szűrésnek megfelelő, élő kiemelésekből – az organikus `res` változatlan marad
    const { sponsored } = useMemo(() => rankDrinkOffers(res, livePromos), [res, livePromos]);
    const anyPrice = places.some((p) => p.drinks.length > 0);
    const sel = selectionLabel(filter, places);
    return (_jsxs("div", { className: "tab-body", children: [_jsxs("div", { className: "filters", children: [_jsx("input", { className: "search", placeholder: t("Márka vagy ital (pl. Arany Ászok, IPA…)"), value: filter.brandQuery, onChange: (e) => setFilter({ ...filter, brandQuery: e.target.value }) }), _jsx(CategoryFilter, { places: eligible, filter: filter, setFilter: setFilter }), _jsxs("div", { className: "filter-row", children: [_jsxs("label", { children: [t("Max. ár"), _jsxs("select", { value: filter.maxPrice ?? "", onChange: (e) => setFilter({ ...filter, maxPrice: e.target.value ? Number(e.target.value) : undefined }), children: [_jsx("option", { value: "", children: t("mindegy") }), [600, 800, 1000, 1200, 1500, 2000].map((v) => (_jsx("option", { value: v, children: ft(v) }, v)))] })] }), _jsxs("label", { children: [t("Rendezés"), _jsx("select", { value: filter.sort, onChange: (e) => setFilter({ ...filter, sort: e.target.value }), children: SORTS.map((s) => (_jsx("option", { value: s.v, children: t(s.l) }, s.v))) })] }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: filter.hhOnly, onChange: (e) => setFilter({ ...filter, hhOnly: e.target.checked }) }), t("Csak happy hour")] })] })] }), sponsored.length > 0 && (_jsx("section", { className: "sponsored-offers", "aria-label": t("Szponzorált ajánlatok"), children: sponsored.map((o) => (_jsxs("button", { className: "offer sponsored", onClick: () => openPlace(o.place.id), children: [_jsx("span", { className: "tag-sponsored", children: t("Szponzorált") }), _jsxs("span", { className: "offer-main", children: [_jsx("strong", { children: dn(o.drink.name) }), _jsxs("span", { className: "muted small", children: [o.place.name, " \u00B7 ", formatDistance(o.distance), o.promo.tagline ? ` · ${o.promo.tagline}` : ""] })] }), _jsxs("span", { className: "offer-price", children: [_jsx(Price, { huf: o.price, className: o.isHH ? "hh-price" : "" }), _jsx("span", { className: "muted small", children: formatVolume(o.drink.volumeL, getLang()) })] })] }, o.promo.id))) })), _jsxs("p", { className: "muted small result-count", children: [t("{n} találat · organikus sorrend, fizetéssel nem befolyásolható", { n: res.length }), _jsxs("span", { className: "coverage", children: [" ", t("· ár {withPrice} helynél van a {total}-ból (a helyek honlapjáról és a kocsmárosoktól)", { withPrice: coverage.withPrice, total: coverage.total })] })] }), res.length === 0 && !anyPrice && (_jsxs("div", { className: "empty-card", children: [_jsx("strong", { children: t("Még nincsenek árak.") }), _jsxs("span", { children: [t("A helyek valódiak, az itallapjuk még üres. Ha tudod, mennyi egy korsó valahol, nyisd meg a helyet, és a"), " ", _jsx("b", { children: t("Szerkesztés") }), " ", t("gombbal vidd fel – ettől kezdve itt kereshető.")] })] })), res.length === 0 && anyPrice && (_jsxs("p", { className: "empty", children: [sel ? t("Ebben a választásban ({sel}) még nincs ár, vagy a többi szűrő kizárja.", { sel }) : t("Nincs találat ezekkel a szűrőkkel."), " ", t("Lazíts egy kicsit a feltételeken!")] })), _jsx("ol", { className: "offers", children: res.slice(0, 60).map((o, i) => (_jsx("li", { children: _jsxs("button", { className: "offer", onClick: () => openPlace(o.place.id), children: [_jsx("span", { className: "rank", children: i + 1 }), o.drink.brand && _jsx(BrandIcon, { badge: brandBadge(canonicalBrand(o.drink.brand)), size: 28 }), _jsxs("span", { className: "offer-main", children: [_jsx("strong", { children: dn(o.drink.name) }), _jsxs("span", { className: "muted small", children: [o.place.name, " \u00B7 ", formatDistance(o.distance), " \u00B7 ", formatVolume(o.drink.volumeL, getLang()), o.drink.source && _jsxs(_Fragment, { children: [" \u00B7 ", _jsx("span", { title: priceSourceLabel(o.drink.source, now), children: t("honlapról") })] })] }), withinBudget(o.drink, o.price, profile) && _jsx("span", { className: "budget-ok", children: t("keretben") })] }), _jsxs("span", { className: "offer-price", children: [_jsx(Price, { huf: o.price, className: o.isHH ? "hh-price" : "" }), _jsxs("span", { className: "muted small", children: [ft(o.perL), "/l"] }), o.isHH && _jsx("span", { className: "tag-hh", children: t("HH") })] })] }) }, `${o.place.id}-${o.drink.id}`))) }), _jsx(RatesNote, {})] }));
}
export function OpenBadge({ state }) {
    if (state.kind === "open")
        return _jsx("span", { className: "open-badge open", children: t("Nyitva {closesAt}-ig", { closesAt: state.closesAt }) });
    if (state.kind === "closed")
        return _jsx("span", { className: "open-badge closed", children: state.opensToday && state.opensAt ? t("Zárva · nyit {opensAt}", { opensAt: state.opensAt }) : t("Ma már zárva") });
    return _jsx("span", { className: "open-badge unknown", children: t("Nyitvatartás ismeretlen") });
}
/** „Kocsmák” fül: az összes hely az MVP-területen, távolság szerint. */
export function PlacesTab() {
    const { places, now, pos, openPlace, radiusM, openOnly, pricedOnly, owners, favorites } = useApp();
    const coverage = useMemo(() => priceCoverage(places, now), [places, now]);
    const [q, setQ] = useState("");
    const [favOnly, setFavOnly] = useState(false);
    const [sort, setSort] = useState("distance");
    const norm = (s) => s.toLocaleLowerCase(loc()).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    // utcakeresés: az utcanév-index csak az első utcaszerű keresésnél töltődik be
    const [streets, setStreets] = useState(null);
    const streetLike = parseStreetQuery(q) !== null;
    useEffect(() => {
        if (streetLike && !streets)
            loadStreetIndex().then(setStreets).catch(() => undefined);
    }, [streetLike, streets]);
    const street = useMemo(() => (streets && streetLike ? streetSearch(streets, places, q) : null), [streets, streetLike, places, q]);
    const nameMatches = useMemo(() => {
        const nq = norm(q.trim());
        return nq ? places.filter((p) => norm(`${p.name} ${p.address}`).includes(nq)).length : 0;
    }, [places, q]);
    const card = streetCardKind(street, nameMatches);
    const { showStreet } = useApp();
    useEffect(() => {
        // a keresés törlésekor / más szövegnél a térképes utca-kiemelés is eltűnik
        if (card !== "street")
            showStreet?.(null);
    }, [card]); // eslint-disable-line react-hooks/exhaustive-deps
    const { rows, outsideCount } = useMemo(() => {
        const nq = norm(q.trim());
        const fav = new Set(favorites);
        // utca-találatnál az utca kocsmái is a listába kerülnek, a keresési körtől függetlenül
        const onStreet = new Set(street?.kind === "street" ? street.onStreet.map((h) => h.place.id) : []);
        const searched = places.filter((p) => (!nq || onStreet.has(p.id) || norm(`${p.name} ${p.address}`).includes(nq)) && (!favOnly || fav.has(p.id)));
        // a közös szűrők: keresési kör + „csak nyitva” a beállított időpontra
        const r = street?.kind === "street" ? Number.POSITIVE_INFINITY : radiusM;
        const { shown, outsideCount } = filterForList(searched, { center: pos, radiusM: r, openOnly, pricedOnly, now });
        const rows = shown
            .map((p) => ({ p, d: distanceM(pos, p.location), st: openState(p.info?.openingHours, now) }))
            .sort((a, b) => (sort === "name" ? a.p.name.localeCompare(b.p.name, "hu") : a.d - b.d));
        return { rows, outsideCount };
    }, [places, pos, now, q, openOnly, pricedOnly, sort, radiusM, favOnly, favorites, street]);
    return (_jsxs("div", { className: "tab-body", children: [_jsxs("div", { className: "filters", children: [_jsx("input", { className: "search", placeholder: t("Hely vagy utca keresése…"), value: q, onChange: (e) => setQ(e.target.value) }), _jsxs("div", { className: "filter-row", children: [_jsxs("label", { children: [t("Rendezés"), _jsxs("select", { value: sort, onChange: (e) => setSort(e.target.value), children: [_jsx("option", { value: "distance", children: t("Távolság") }), _jsx("option", { value: "name", children: t("Név") })] })] }), _jsxs("button", { className: `chip fav-chip ${favOnly ? "on" : ""}`, "aria-pressed": favOnly, onClick: () => setFavOnly(!favOnly), children: [favOnly ? "♥" : "♡", " ", t("Kedvenceim"), favorites.length ? ` (${favorites.length})` : ""] })] })] }), card && _jsx(StreetCard, { result: street, query: q, onPickOther: setQ }), _jsx(DemoOrderCard, {}), _jsxs("p", { className: "muted small result-count", children: [t("{n} hely", { n: rows.length }), " ", street?.kind === "street" ? t("a keresésre") : radiusPhrase(radiusM), openOnly ? t(", nyitva") : "", pricedOnly ? t(", árral") : "", _jsxs("span", { className: "coverage", children: [" ", t("· ár {withPrice} helynél van a {total}-ból", { withPrice: coverage.withPrice, total: coverage.total })] })] }), rows.length === 0 && !card && (_jsx("p", { className: "empty", children: favOnly && !favorites.length
                    ? t("Még nincs kedvenced – az adatlapon a ♡ gombbal jelölhetsz meg helyeket.")
                    : favOnly
                        ? t("A kedvenceid közül egy sincs a körön belül.")
                        : pricedOnly
                            ? t("A körön belül nincs olyan hely, amelynél ár van – kapcsold ki a „Csak árral” szűrőt, vagy növeld a kört.")
                            : openOnly
                                ? t("A körön belül ilyenkor semmi sincs nyitva.")
                                : t("A körön belül nincs hely.") })), _jsx("ul", { className: "place-list", children: rows.map(({ p, d, st }) => {
                    const beer = cheapestBeer(p, now);
                    const hh = happyHourStatus(p, now);
                    return (_jsx("li", { children: _jsxs("button", { className: `place-row ${hh.kind === "active" ? "led-hh" : st.kind === "open" ? "led-open" : ""}`, onClick: () => openPlace(p.id), children: [_jsx(PlaceIconTile, { place: p, size: 40, hh: hh.kind === "active" }), _jsxs("span", { className: "place-main", children: [_jsx("strong", { children: p.name }), _jsxs("span", { className: "muted small", children: [t(iconOf(p).label), " \u00B7 ", p.address.replace(/^\d{4} Budapest, /, "").replace(/^Budapest, /, ""), " \u00B7 ", formatDistance(d)] }), _jsxs("span", { className: "place-tags", children: [_jsx(OpenBadge, { state: st }), favorites.includes(p.id) && _jsx("span", { className: "tag-fav", "aria-label": t("kedvenc"), children: "\u2665" }), hh.kind === "active" && _jsx("span", { className: "tag-hh", children: t("HH most") }), _jsx(RatingBadge, { placeId: p.id }), owners[p.id] && _jsx("span", { className: "tag-verified", children: t("✓ kocsmáros") }), p.info?.checkNeeded && !owners[p.id] && _jsx("span", { className: "tag-check", children: t("ellenőrizendő") })] })] }), _jsx("span", { className: "place-side", children: beer ? (_jsxs(_Fragment, { children: [_jsx(Price, { huf: beer.price }), _jsx("span", { className: "muted small", children: dn(beer.drink.name) })] })) : (_jsx("span", { className: "no-data", children: t("nincs még ár") })) })] }) }, p.id));
                }) }), _jsx(OutsideHint, { count: outsideCount })] }));
}
/** Utca-találat a keresőben: az utca kocsmái, vagy ha nincs, a legközelebbiek; ha nincs ilyen utca, azt mondja. */
function StreetCard({ result, query, onPickOther }) {
    const { openPlace, showStreet } = useApp();
    if (result.kind === "no-street")
        return (_jsxs("div", { className: "street-card none", role: "status", children: [_jsxs("strong", { children: [t("Nincs ilyen utca vagy hely a térképen: „"), query.trim(), "\u201D"] }), _jsx("span", { className: "muted small", children: t("A térkép Pestet a Róbert Károly – Hungária – Könyves Kálmán körútig, Budát Óbudától Albertfalváig és a Margitszigetet mutatja. Nézd meg az utcanév írását, vagy írd be csak a nevét (pl. „Ráday”).") })] }));
    const n = result.onStreet.length;
    return (_jsxs("div", { className: "street-card", role: "status", children: [_jsxs("div", { className: "street-head", children: [_jsxs("span", { className: "street-name", children: ["\uD83D\uDCCD ", result.street] }), _jsx("button", { className: "mini", onClick: () => showStreet?.({ name: result.street, lines: result.lines, include: result.nearest.slice(0, 1).map((h) => h.place.location) }), children: t("Mutasd a térképen") })] }), n > 0 ? (_jsxs("span", { className: "muted small", children: [n, " ", t("kocsma"), " ", onStreetPhrase(result.street), " ", t("– lent a listában, a keresési körtől függetlenül.")] })) : (_jsxs(_Fragment, { children: [_jsxs("span", { className: "muted small", children: [onStreetPhrase(result.street).replace(/^e/, "E"), " ", t("nincs kocsma. A legközelebbi"), result.nearest.length > 1 ? "ek" : "", ":"] }), _jsx("ul", { className: "street-nearest", children: result.nearest.map((h) => (_jsx("li", { children: _jsxs("button", { className: "place-row compact", onClick: () => openPlace(h.place.id), children: [_jsx(PlaceIconTile, { place: h.place, size: 28 }), _jsxs("span", { className: "place-main", children: [_jsx("strong", { children: h.place.name }), _jsxs("span", { className: "muted small", children: [h.place.address.replace(/^\d{4} Budapest, /, "").replace(/^Budapest, /, "") || t(iconOf(h.place).label), " \u00B7", " ", formatDistance(h.distanceM), t("-re az utcától")] })] })] }) }, h.place.id))) })] })), result.others.length > 0 && (_jsxs("div", { className: "street-others", children: [_jsx("span", { className: "muted small", children: t("Erre gondoltál?") }), result.others.map((o) => (_jsx("button", { className: "chip", onClick: () => onPickOther(o), children: o }, o)))] }))] }));
}
/** „+N hely a körön kívül” – egy koppintással nagyobb kör. */
function OutsideHint({ count }) {
    const { radiusM, setRadiusM } = useApp();
    if (!count)
        return null;
    const next = stepRadius(radiusM, 1);
    return (_jsxs("div", { className: "outside-hint", children: [_jsxs("span", { children: ["+", count, " ", t("hely a körön kívül")] }), next !== radiusM && (_jsx("button", { className: "mini", onClick: () => setRadiusM(next), children: next === Number.POSITIVE_INFINITY ? t("Összes mutatása") : t("Kör növelése: {p0}", { p0: formatRadius(next) }) }))] }));
}
