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
import { happyHourList, searchDrinks, type DrinkFilter, type SortKey } from "../domain/search";
import { matchScore } from "../domain/match";
import type { Place } from "../domain/types";
import { CategoryFilter, selectionLabel, BrandIcon } from "./DrinkFilters";
import { brandBadge, canonicalBrand } from "../domain/drinkCatalog";
import { openState, type OpenState } from "../domain/openingHours";
import { distanceM } from "../domain/geo";
import { filterForList } from "../domain/mapVisual";
import { radiusPhrase, formatRadius, stepRadius } from "../domain/searchArea";
import { onStreetPhrase, parseStreetQuery, streetCardKind, streetSearch, type StreetEntry, type StreetSearchResult } from "../domain/streetSearch";
import { loadStreetIndex } from "../data/streets";

function MatchBadge({ place }: { place: Place }) {
  const { profile, now } = useApp();
  const m = matchScore(place, profile, now);
  return <span className={`match ${m >= 80 ? "hi" : m >= 50 ? "mid" : "lo"}`}>{m}{t("% ízlés")}</span>;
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

  return (
    <div className="tab-body">
      {!anyHH && (
        <div className="empty-card">
          <strong>{t("Még egyetlen helynél sincs megadott happy hour.")}</strong>
          <span>
            {t("Tudsz egyet? Nyisd meg a helyet a")}{" "}<b>{t("Kocsmák")}</b>{" "}{t("fülön vagy a térképen, és a")}{" "}<b>{t("Szerkesztés")}</b>{" "}{t("gombbal add meg. Ahogy bekerülnek az időpontok, itt látszik, hol zajlik most.")}
          </span>
        </div>
      )}
      {live.length > 0 && (
        <section>
          <h3 className="sec">{t("📣 Friss a közösségtől")}</h3>
          {live.map((r) => {
            const p = places.find((x) => x.id === r.placeId);
            return (
              <button key={r.id} className="report-mini" onClick={() => p && openPlace(p.id)}>
                <span>
                  <span className="who">{r.userName}</span> · <strong>{p?.name ?? "?"}</strong>
                </span>
                <span className="txt">„{r.text}”</span>
                <span className="muted small">
                  {timeAgo(r.createdAt, real)} · 👍 {r.confirms.length}
                </span>
              </button>
            );
          })}
        </section>
      )}
      <section>
        <h3 className="sec">{t("🍻 Most zajlik (")}{active.length})</h3>
        {anyHH && active.length === 0 && <p className="empty">{t("Épp sehol nincs happy hour a környéken.")}</p>}
        {active.map((e) => (
          <HHCard key={e.place.id} place={e.place} distance={e.distance} status={e.status} />
        ))}
      </section>
      {upcoming.length > 0 && (
        <section>
          <h3 className="sec">{t("⏳ Hamarosan indul")}</h3>
          {upcoming.map((e) => (
            <HHCard key={e.place.id} place={e.place} distance={e.distance} status={e.status} />
          ))}
        </section>
      )}
      {anyHH && <section>
        <h3 className="sec">{t("📅 Összes happy hour a környéken")}</h3>
        <div className="schedule">
          {places
            .flatMap((p) => p.happyHours.map((h) => ({ p, h })))
            .sort((a, b) => a.h.start.localeCompare(b.h.start))
            .map(({ p, h }) => (
              <button key={h.id} className="sched-row" onClick={() => openPlace(p.id)}>
                <span className="when">
                  {describeDays(h.days)} {h.start}–{h.end}
                </span>
                <span className="where">
                  {p.name}
                  {h.source && <span className="tag-source">{t("Honlap szerint")}</span>}
                </span>
              </button>
            ))}
        </div>
      </section>}
      <OutsideHint count={hhOutside} />
    </div>
  );
}

function HHCard({
  place,
  distance,
  status,
}: {
  place: Place;
  distance: number;
  status: ReturnType<typeof happyHourList>[number]["status"];
}) {
  const { now, openPlace } = useApp();
  const beer = cheapestBeer(place, now);
  return (
    <button className={`card ${status.kind}`} onClick={() => openPlace(place.id)}>
      <div className="card-top">
        <PlaceIconTile place={place} size={32} hh={status.kind === "active"} />
        <strong>{place.name}</strong>
        <MatchBadge place={place} />
      </div>
      <div className="hh-note">
        {status.slot.note}
      </div>
      <div className="card-meta">
        {status.kind === "active" ? (
          <span className="countdown">{t("⏱ még")}{" "}{formatMinutes(status.minutesLeft)}</span>
        ) : (
          <span className="soon">{formatMinutes(status.minutesUntil)}{" "}{t("múlva indul")}</span>
        )}
        {beer && (
          <span>
            🍺 {ft(beer.price)} <span className="muted">({dn(beer.drink.name)})</span>
          </span>
        )}
        <span className="muted">
          {formatDistance(distance)} · {walkMinutes(distance)}{" "}{t("perc séta")}
        </span>
      </div>
    </button>
  );
}

const SORTS: { v: SortKey; l: string }[] = [
  { v: "perL", l: "Ft/liter" },
  { v: "price", l: "Ár" },
  { v: "distance", l: "Távolság" },
  { v: "match", l: "Ízlés" },
];

export function DrinksTab({ filter, setFilter }: { filter: DrinkFilter; setFilter: (f: DrinkFilter) => void }) {
  const { places, now, pos, profile, openPlace, radiusM, openOnly, pricedOnly, livePromos } = useApp();
  const coverage = useMemo(() => priceCoverage(places, now), [places, now]);
  // a közös szűrők (kör + „csak nyitva”) szerinti helyek; a tab saját szűrői ezen belül
  const eligible = useMemo(() => filterForList(places, { center: pos, radiusM, openOnly, pricedOnly, now }).shown, [places, pos, radiusM, openOnly, pricedOnly, now]);
  const res = useMemo(
    () => searchDrinks(eligible, { ...filter, maxDistanceM: undefined }, pos, now, profile),
    [eligible, filter, pos, now, profile],
  );
  // kiemelés: külön blokk a szűrésnek megfelelő, élő kiemelésekből – az organikus `res` változatlan marad
  const { sponsored } = useMemo(() => rankDrinkOffers(res, livePromos), [res, livePromos]);
  const anyPrice = places.some((p) => p.drinks.length > 0);
  const sel = selectionLabel(filter, places);

  return (
    <div className="tab-body">
      <div className="filters">
        <input
          className="search"
          placeholder={t("Márka vagy ital (pl. Arany Ászok, IPA…)")}
          value={filter.brandQuery}
          onChange={(e) => setFilter({ ...filter, brandQuery: e.target.value })}
        />
        <CategoryFilter places={eligible} filter={filter} setFilter={setFilter} />
        <div className="filter-row">
          <label>
            {t("Max. ár")}
            <select
              value={filter.maxPrice ?? ""}
              onChange={(e) => setFilter({ ...filter, maxPrice: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">{t("mindegy")}</option>
              {[600, 800, 1000, 1200, 1500, 2000].map((v) => (
                <option key={v} value={v}>
                  {ft(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Rendezés")}
            <select value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as SortKey })}>
              {SORTS.map((s) => (
                <option key={s.v} value={s.v}>
                  {t(s.l)}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={filter.hhOnly} onChange={(e) => setFilter({ ...filter, hhOnly: e.target.checked })} />
            {t("Csak happy hour")}
          </label>
        </div>
      </div>
      {sponsored.length > 0 && (
        <section className="sponsored-offers" aria-label={t("Szponzorált ajánlatok")}>
          {sponsored.map((o) => (
            <button key={o.promo.id} className="offer sponsored" onClick={() => openPlace(o.place.id)}>
              <span className="tag-sponsored">{t("Szponzorált")}</span>
              <span className="offer-main">
                <strong>{dn(o.drink.name)}</strong>
                <span className="muted small">
                  {o.place.name} · {formatDistance(o.distance)}
                  {o.promo.tagline ? ` · ${o.promo.tagline}` : ""}
                </span>
              </span>
              <span className="offer-price">
                <Price huf={o.price} className={o.isHH ? "hh-price" : ""} />
                <span className="muted small">{formatVolume(o.drink.volumeL, getLang())}</span>
              </span>
            </button>
          ))}
        </section>
      )}
      <p className="muted small result-count">
        {t("{n} találat · organikus sorrend, fizetéssel nem befolyásolható", { n: res.length })}
        <span className="coverage">{" "}{t("· ár {withPrice} helynél van a {total}-ból (a helyek honlapjáról és a kocsmárosoktól)", { withPrice: coverage.withPrice, total: coverage.total })}</span>
      </p>
      {res.length === 0 && !anyPrice && (
        <div className="empty-card">
          <strong>{t("Még nincsenek árak.")}</strong>
          <span>
            {t("A helyek valódiak, az itallapjuk még üres. Ha tudod, mennyi egy korsó valahol, nyisd meg a helyet, és a")}{" "}
            <b>{t("Szerkesztés")}</b>{" "}{t("gombbal vidd fel – ettől kezdve itt kereshető.")}
          </span>
        </div>
      )}
      {res.length === 0 && anyPrice && (
        <p className="empty">
          {sel ? t("Ebben a választásban ({sel}) még nincs ár, vagy a többi szűrő kizárja.", { sel }) : t("Nincs találat ezekkel a szűrőkkel.")}{" "}{t("Lazíts egy kicsit a feltételeken!")}
        </p>
      )}
      <ol className="offers">
        {res.slice(0, 60).map((o, i) => (
          <li key={`${o.place.id}-${o.drink.id}`}>
            <button className="offer" onClick={() => openPlace(o.place.id)}>
              <span className="rank">{i + 1}</span>
              {o.drink.brand && <BrandIcon badge={brandBadge(canonicalBrand(o.drink.brand))} size={28} />}
              <span className="offer-main">
                <strong>{dn(o.drink.name)}</strong>
                <span className="muted small">
                  {o.place.name} · {formatDistance(o.distance)} · {formatVolume(o.drink.volumeL, getLang())}
                  {o.drink.source && <> · <span title={priceSourceLabel(o.drink.source, now)}>{t("honlapról")}</span></>}
                </span>
                {withinBudget(o.drink, o.price, profile) && <span className="budget-ok">{t("keretben")}</span>}
              </span>
              <span className="offer-price">
                <Price huf={o.price} className={o.isHH ? "hh-price" : ""} />
                <span className="muted small">{ft(o.perL)}/l</span>
                {o.isHH && <span className="tag-hh">{t("HH")}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <RatesNote />
    </div>
  );
}

export function OpenBadge({ state }: { state: OpenState }) {
  if (state.kind === "open")
    return <span className="open-badge open">{t("Nyitva {closesAt}-ig", { closesAt: state.closesAt })}</span>;
  if (state.kind === "closed")
    return (
      <span className="open-badge closed">
        {state.opensToday && state.opensAt
          ? t("Zárva · nyit {opensAt}", { opensAt: state.opensAt })
          : state.offSeason
            ? t("Szezonon kívül zárva")
            : t("Ma már zárva")}
      </span>
    );
  return <span className="open-badge unknown">{t("Nyitvatartás ismeretlen")}</span>;
}


type PlaceSort = "distance" | "name";

/** „Kocsmák” fül: az összes hely az MVP-területen, távolság szerint. */
export function PlacesTab() {
  const { places, now, pos, openPlace, radiusM, openOnly, pricedOnly, owners, favorites } = useApp();
  const coverage = useMemo(() => priceCoverage(places, now), [places, now]);
  const [q, setQ] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [sort, setSort] = useState<PlaceSort>("distance");
  const norm = (s: string) => s.toLocaleLowerCase(loc()).normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // utcakeresés: az utcanév-index csak az első utcaszerű keresésnél töltődik be
  const [streets, setStreets] = useState<StreetEntry[] | null>(null);
  const streetLike = parseStreetQuery(q) !== null;
  useEffect(() => {
    if (streetLike && !streets) loadStreetIndex().then(setStreets).catch(() => undefined);
  }, [streetLike, streets]);
  const street: StreetSearchResult | null = useMemo(
    () => (streets && streetLike ? streetSearch(streets, places, q) : null),
    [streets, streetLike, places, q],
  );
  const nameMatches = useMemo(() => {
    const nq = norm(q.trim());
    return nq ? places.filter((p) => norm(`${p.name} ${p.address}`).includes(nq)).length : 0;
  }, [places, q]);
  const card = streetCardKind(street, nameMatches);
  const { showStreet } = useApp();
  useEffect(() => {
    // a keresés törlésekor / más szövegnél a térképes utca-kiemelés is eltűnik
    if (card !== "street") showStreet?.(null);
  }, [card]); // eslint-disable-line react-hooks/exhaustive-deps

  const { rows, outsideCount } = useMemo(() => {
    const nq = norm(q.trim());
    const fav = new Set(favorites);
    // utca-találatnál az utca kocsmái is a listába kerülnek, a keresési körtől függetlenül
    const onStreet = new Set(street?.kind === "street" ? street.onStreet.map((h) => h.place.id) : []);
    const searched = places.filter(
      (p) => (!nq || onStreet.has(p.id) || norm(`${p.name} ${p.address}`).includes(nq)) && (!favOnly || fav.has(p.id)),
    );
    // a közös szűrők: keresési kör + „csak nyitva” a beállított időpontra
    const r = street?.kind === "street" ? Number.POSITIVE_INFINITY : radiusM;
    const { shown, outsideCount } = filterForList(searched, { center: pos, radiusM: r, openOnly, pricedOnly, now });
    const rows = shown
      .map((p) => ({ p, d: distanceM(pos, p.location), st: openState(p.info?.openingHours, now) }))
      .sort((a, b) => (sort === "name" ? a.p.name.localeCompare(b.p.name, "hu") : a.d - b.d));
    return { rows, outsideCount };
  }, [places, pos, now, q, openOnly, pricedOnly, sort, radiusM, favOnly, favorites, street]);

  return (
    <div className="tab-body">
      <div className="filters">
        <input className="search" placeholder={t("Hely vagy utca keresése…")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="filter-row">
          <label>
            {t("Rendezés")}
            <select value={sort} onChange={(e) => setSort(e.target.value as PlaceSort)}>
              <option value="distance">{t("Távolság")}</option>
              <option value="name">{t("Név")}</option>
            </select>
          </label>
          <button className={`chip fav-chip ${favOnly ? "on" : ""}`} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
            {favOnly ? "♥" : "♡"}{" "}{t("Kedvenceim")}{favorites.length ? ` (${favorites.length})` : ""}
          </button>
        </div>
      </div>
      {card && <StreetCard result={street!} query={q} onPickOther={setQ} />}
      <DemoOrderCard />
      <p className="muted small result-count">
        {t("{n} hely", { n: rows.length })}{" "}{street?.kind === "street" ? t("a keresésre") : radiusPhrase(radiusM)}{openOnly ? t(", nyitva") : ""}{pricedOnly ? t(", árral") : ""}
        <span className="coverage">{" "}{t("· ár {withPrice} helynél van a {total}-ból", { withPrice: coverage.withPrice, total: coverage.total })}</span>
      </p>
      {rows.length === 0 && !card && (
        <p className="empty">
          {favOnly && !favorites.length
            ? t("Még nincs kedvenced – az adatlapon a ♡ gombbal jelölhetsz meg helyeket.")
            : favOnly
              ? t("A kedvenceid közül egy sincs a körön belül.")
              : pricedOnly
                ? t("A körön belül nincs olyan hely, amelynél ár van – kapcsold ki a „Csak árral” szűrőt, vagy növeld a kört.")
                : openOnly
                ? t("A körön belül ilyenkor semmi sincs nyitva.")
                : t("A körön belül nincs hely.")}
        </p>
      )}
      <ul className="place-list">
        {rows.map(({ p, d, st }) => {
          const beer = cheapestBeer(p, now);
          const hh = happyHourStatus(p, now);
          return (
            <li key={p.id}>
              <button className={`place-row ${hh.kind === "active" ? "led-hh" : st.kind === "open" ? "led-open" : ""}`} onClick={() => openPlace(p.id)}>
                <PlaceIconTile place={p} size={40} hh={hh.kind === "active"} />
                <span className="place-main">
                  <strong>{p.name}</strong>
                  <span className="muted small">
                    {t(iconOf(p).label)} · {p.address.replace(/^\d{4} Budapest, /, "").replace(/^Budapest, /, "")} · {formatDistance(d)}
                  </span>
                  <span className="place-tags">
                    <OpenBadge state={st} />
                    {favorites.includes(p.id) && <span className="tag-fav" aria-label={t("kedvenc")}>♥</span>}
                    {hh.kind === "active" && <span className="tag-hh">{t("HH most")}</span>}
                    <RatingBadge placeId={p.id} />
                    {owners[p.id] && <span className="tag-verified">{t("✓ kocsmáros")}</span>}
                    {p.info?.checkNeeded && !owners[p.id] && <span className="tag-check">{t("ellenőrizendő")}</span>}
                  </span>
                </span>
                <span className="place-side">
                  {beer ? (
                    <>
                      <Price huf={beer.price} />
                      <span className="muted small">{dn(beer.drink.name)}</span>
                    </>
                  ) : (
                    <span className="no-data">{t("nincs még ár")}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <OutsideHint count={outsideCount} />
    </div>
  );
}

/** Utca-találat a keresőben: az utca kocsmái, vagy ha nincs, a legközelebbiek; ha nincs ilyen utca, azt mondja. */
function StreetCard({ result, query, onPickOther }: { result: StreetSearchResult; query: string; onPickOther: (q: string) => void }) {
  const { openPlace, showStreet } = useApp();
  if (result.kind === "no-street")
    return (
      <div className="street-card none" role="status">
        <strong>{t("Nincs ilyen utca vagy hely a térképen: „")}{query.trim()}”</strong>
        <span className="muted small">
          {t("A térkép Pestet a Róbert Károly – Hungária – Könyves Kálmán körútig, Budát Óbudától Albertfalváig és a Margitszigetet mutatja. Nézd meg az utcanév írását, vagy írd be csak a nevét (pl. „Ráday”).")}
        </span>
      </div>
    );
  const n = result.onStreet.length;
  return (
    <div className="street-card" role="status">
      <div className="street-head">
        <span className="street-name">📍 {result.street}</span>
        <button
          className="mini"
          onClick={() => showStreet?.({ name: result.street, lines: result.lines, include: result.nearest.slice(0, 1).map((h) => h.place.location) })}
        >
          {t("Mutasd a térképen")}
        </button>
      </div>
      {n > 0 ? (
        <span className="muted small">
          {n}{" "}{t("kocsma")}{" "}{onStreetPhrase(result.street)}{" "}{t("– lent a listában, a keresési körtől függetlenül.")}
        </span>
      ) : (
        <>
          <span className="muted small">
            {onStreetPhrase(result.street).replace(/^e/, "E")}{" "}{t("nincs kocsma. A legközelebbi")}{result.nearest.length > 1 ? "ek" : ""}:
          </span>
          <ul className="street-nearest">
            {result.nearest.map((h) => (
              <li key={h.place.id}>
                <button className="place-row compact" onClick={() => openPlace(h.place.id)}>
                  <PlaceIconTile place={h.place} size={28} />
                  <span className="place-main">
                    <strong>{h.place.name}</strong>
                    <span className="muted small">
                      {h.place.address.replace(/^\d{4} Budapest, /, "").replace(/^Budapest, /, "") || t(iconOf(h.place).label)} ·{" "}
                      {formatDistance(h.distanceM)}{t("-re az utcától")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {result.others.length > 0 && (
        <div className="street-others">
          <span className="muted small">{t("Erre gondoltál?")}</span>
          {result.others.map((o) => (
            <button key={o} className="chip" onClick={() => onPickOther(o)}>
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** „+N hely a körön kívül” – egy koppintással nagyobb kör. */
function OutsideHint({ count }: { count: number }) {
  const { radiusM, setRadiusM } = useApp();
  if (!count) return null;
  const next = stepRadius(radiusM, 1);
  return (
    <div className="outside-hint">
      <span>+{count}{" "}{t("hely a körön kívül")}</span>
      {next !== radiusM && (
        <button className="mini" onClick={() => setRadiusM(next)}>
          {next === Number.POSITIVE_INFINITY ? t("Összes mutatása") : t("Kör növelése: {p0}", { p0: formatRadius(next) })}
        </button>
      )}
    </div>
  );
}
