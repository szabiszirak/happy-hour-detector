import { Price, RatesNote } from "./Price";
import { t as tr, ft, getLang, dn } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { distanceM, formatDistance, walkMinutes } from "../domain/geo";
import { describeDays, formatMinutes, happyHourStatus, slotMinutesLeft } from "../domain/happyHour";
import { currentPrice, formatVolume, orderPlaceMenu, pricePerLiter } from "../domain/pricing";
import { priceFreshness, priceSourceLabel } from "../domain/priceSource";
import { drinkOrigin, ORIGIN_LABELS } from "../domain/ownerPricing";
import { PriceProposals } from "./PriceProposals";
import { WebsiteUpdateReview } from "./WebsiteUpdateReview";
import { closureReasons, closureWarning, isClosureSuspect } from "../domain/closure";
import { SITE_HEALTH } from "../data/siteHealth";
import { drinkConfirmation } from "../domain/ownership";
import { canEditPlaceAs, canManagePlace, claimButtonState, type ClaimButtonState } from "../domain/account";
import { withinBudget } from "../domain/priceBudget";
import { extractPrice, REPORT_STATUS_LABELS, REPORT_TTL_MS, reportStatus, timeAgo } from "../domain/reports";
import { matchScore } from "../domain/match";
import { STYLE_LABELS, VIBE_LABELS, type Place } from "../domain/types";
import { PlaceEditor } from "./PlaceEditor";
import { formatOpeningHours, openState } from "../domain/openingHours";
import { OpenBadge } from "./Lists";
import { ReviewsSection, RatingBadge } from "./Reviews";
import { PlaceOrderFeedback } from "./PlaceOrderFeedback";
import { PlaceCoupons } from "./PlaceCoupons";
import { googleMapsUrl } from "../domain/links";
import { PlaceIconTile } from "./PlaceIcon";
import { iconOf } from "../data/placeIcons";
import { placeShareText, placeShareUrl } from "../domain/share";
import { track } from "../data/telemetry";

export function PlaceSheet({ place, onClose }: { place: Place; onClose: () => void }) {
  const { openGames, repo, user, profile, reports, now, pos, toast, owners, livePromos, myClaims, openClaim, accountMode, ownerAccount, openOwnerDashboard, favorites, toggleFavorite, closures, websiteUpdates } = useApp();
  const fav = favorites.includes(place.id);
  const share = async () => {
    const url = placeShareUrl(location.href, place.id);
    const text = placeShareText(place);
    track("place_share", { placeId: place.id });
    try {
      if (navigator.share) {
        await navigator.share({ title: place.name, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast(tr("Link másolva – küldd el a társaságnak."));
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast(tr("A hely linkje: {url}", { url }));
    }
  };
  const [editing, setEditing] = useState(false);
  const [reportDrinkId, setReportDrinkId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [drinkId, setDrinkId] = useState("");
  const st = happyHourStatus(place, now);
  const dist = distanceM(pos, place.location);
  const match = matchScore(place, profile, now);
  const t = Date.now(); // bejelentések, megerősítések: valós idő
  const placeReports = reports.filter((r) => r.placeId === place.id).sort((a, b) => b.createdAt - a.createdAt);
  const owner = owners[place.id];
  // kocsmáros jogok csak kocsmáros fiókban és csak igazolás után (domain/account.ts)
  const iAmOwner = canManagePlace(accountMode, user.uid, place.id, owners);
  const canEdit = canEditPlaceAs(accountMode, user.uid, place.id, owners);
  const claimState = claimButtonState(accountMode, user.uid, ownerAccount, place.id, myClaims, owners);
  const menu = orderPlaceMenu(place, livePromos);
  const icon = iconOf(place);
  const mapsUrl = googleMapsUrl(place);

  if (editing) return <PlaceEditor place={place} ownerMode={iAmOwner} onClose={() => setEditing(false)} />;

  const submitReport = async () => {
    const clean = text.trim();
    if (clean.length < 3) return;
    const drink = place.drinks.find((d) => d.id === drinkId);
    await repo.addReport({
      placeId: place.id,
      userId: user.uid,
      userName: user.displayName.split(" ")[0],
      text: clean.slice(0, 280),
      drinkName: drink?.name,
      price: extractPrice(clean),
      createdAt: Date.now(),
      expiresAt: Date.now() + REPORT_TTL_MS,
      confirms: [],
      denies: [],
    });
    setText("");
    setDrinkId("");
    toast(tr("Bejelentés elküldve – 12 óráig látható."));
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={place.name}>
        <div className="sheet-head">
          <PlaceIconTile place={place} size={52} hh={happyHourStatus(place, now).kind === "active"} />
          <div className="sheet-title">
            {owner && <span className="verified-badge">{tr("✓ Kocsmáros által ellenőrzött")}</span>}
            <h2>{place.name}</h2>
            <p className="muted small">
              {place.address} · {formatDistance(dist)} · {walkMinutes(dist)}{" "}{tr("perc séta")}
            </p>
          </div>
          <div className="sheet-actions">
            <button
              className={`icon-btn fav-btn ${fav ? "on" : ""}`}
              onClick={() => toggleFavorite(place.id)}
              aria-pressed={fav}
              aria-label={fav ? tr("Kedvencekből ki") : "Kedvencekhez"}
              title={fav ? tr("Kedvenc – koppints a törléshez") : "Kedvencekhez"}
            >
              {fav ? "♥" : "♡"}
            </button>
            <button className="icon-btn" onClick={share} aria-label={tr("Megosztás")} title={tr("Link megosztása")}>
              🔗
            </button>
            <button className="icon-btn" onClick={onClose} aria-label={tr("Bezárás")}>
              ✕
            </button>
          </div>
        </div>

        <div className="sheet-badges">
          <OpenBadge state={openState(place.info?.openingHours, now)} />
          <RatingBadge placeId={place.id} />
          <span className={`vibe kind-chip ${icon.uncertain ? "uncertain" : ""}`}>
            {tr(icon.label)}
            {icon.uncertain ? tr(" · típus ellenőrizendő") : ""}
          </span>
          {place.drinks.length > 0 && (
            <span className={`match ${match >= 80 ? "hi" : match >= 50 ? "mid" : "lo"}`}>{match}{tr("%-ban passzol az ízlésedhez")}</span>
          )}
          {place.vibes.map((v) => (
            <span key={v} className="vibe">
              {tr(VIBE_LABELS[v])}
            </span>
          ))}
        </div>
        <button className="btn play-here" onClick={() => openGames(place.id)}>
          {tr("🎮 Játsszunk itt")}
        </button>
        {place.description && <p className="place-desc">{place.description}</p>}
        {place.photos && place.photos.length > 0 && (
          <div className="photo-strip">
            {place.photos.map((ph) => (
              <img key={ph.id} src={ph.url} alt={tr("{name} – fotó", { name: place.name })} loading="lazy" />
            ))}
          </div>
        )}

        <dl className="facts">
          {place.info?.openingHours && (
            <>
              <dt>{tr("Nyitvatartás")}</dt>
              <dd>
                {formatOpeningHours(place.info.openingHours)}
                {place.info.openingHoursSource && (
                  <a className="tag-source tag-hours" href={place.info.openingHoursSource.url} target="_blank" rel="noopener noreferrer">
                    {priceSourceLabel(place.info.openingHoursSource, now)} ↗
                  </a>
                )}
              </dd>
            </>
          )}
          {place.info?.website && (
            <>
              <dt>{tr("Weboldal")}</dt>
              <dd>
                <a href={place.info.website} target="_blank" rel="noreferrer">
                  {place.info.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </a>
              </dd>
            </>
          )}
          {place.info?.phone && (
            <>
              <dt>{tr("Telefon")}</dt>
              <dd>{place.info.phone}</dd>
            </>
          )}
          <dt>{tr("Forrás")}</dt>
          <dd>
            {place.osmId ? (
              <a href={`https://www.openstreetmap.org/${place.osmId}`} target="_blank" rel="noreferrer">
                {tr("© OpenStreetMap közreműködők")}
              </a>
            ) : (
              place.info?.source?.replace(/^web: /, "web: ") ?? tr("felhasználói beküldés")
            )}
          </dd>
        </dl>
        {isClosureSuspect(place, SITE_HEALTH[place.id], closures[place.id]) && (
          <p className="check-note closure-note">⚠️ {closureWarning(closureReasons(place, SITE_HEALTH[place.id]))}{" "}{tr("Ellenőrzés alatt – indulás előtt érdemes utánanézni.")}</p>
        )}
        {place.info?.checkNeeded && !owner && (
          <p className="check-note">
            {tr("⚠️ Ellenőrizendő: webes forrásból vagy étterem/kávézóként van nyilvántartva. Ha jártál itt, erősítsd meg, hogy kocsmaként működik!")}
          </p>
        )}

        <section>
          <h3 className="sec">{tr("Happy Hour")}</h3>
          {st.kind === "active" && <div className="hh-live">{tr("🍻 Most zajlik · még")}{" "}{formatMinutes(st.minutesLeft)}</div>}
          {st.kind === "upcoming" && <div className="hh-soon">⏳ {formatMinutes(st.minutesUntil)}{" "}{tr("múlva indul")}</div>}
          {place.happyHours.length === 0 && (
            <p className="empty">
              {owner ? (iAmOwner ? tr("Még nem adtál meg happy hourt – a Szerkesztés gombbal felviheted.") : tr("A kocsmáros még nem adott meg happy hourt.")) : tr("Nincs megadott happy hour. Tudsz róla? Szerkeszd!")}
            </p>
          )}
          <ul className="slots">
            {place.happyHours.map((h) => (
              <li key={h.id} className={slotMinutesLeft(h, now) !== null ? "live" : ""}>
                <strong>
                  {describeDays(h.days)} {h.start}–{h.end}
                  {h.source && (
                    <a className="tag-source" href={h.source.url} target="_blank" rel="noopener noreferrer">
                      {tr("A hely honlapjáról ↗")}
                    </a>
                  )}
                </strong>
                <span>{h.note}</span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="sec">{tr("Itallap")}</h3>
          {place.drinks.length === 0 && (
            <p className="empty">{tr("Még nincs itt ár. Tudod, mennyi egy korsó? A Szerkesztés gombbal felviheted.")}</p>
          )}
          <table className="drinks">
            <tbody>
              {menu.map(({ drink: d, promo }) => {
                const cp = currentPrice(d, place, now);
                const conf = drinkConfirmation(place, d);
                const fits = withinBudget(d, cp.price, profile);
                return (
                  <tr key={d.id} className={promo ? "promoted" : ""}>
                    <td>
                      {promo && <span className="tag-sponsored">{tr("Szponzorált")}</span>}
                      <strong>{dn(d.name)}</strong>
                      {promo?.tagline && <span className="promo-tagline">{promo.tagline}</span>}
                      <span className="muted small">
                        {tr(STYLE_LABELS[d.style])} · {formatVolume(d.volumeL, getLang())}
                        {conf.lastAt ? tr(" · ✔ {p0} megerősítve", { p0: timeAgo(conf.lastAt, t) }) : ""}
                      </span>
                      {(() => {
                        const o = drinkOrigin(d, !!owner);
                        return o === "owner" || o === "menu" ? <span className="tag-owner" title={tr("Az ellenőrzött kocsmáros adta meg")}>✓ {tr(ORIGIN_LABELS[o])}</span> : null;
                      })()}
                      {d.source && (
                        <a className={`price-source muted small${priceFreshness(d.source, now) !== "fresh" ? " stale" : ""}`} href={d.source.url} target="_blank" rel="noopener noreferrer">
                          {priceSourceLabel(d.source, now)} ↗
                        </a>
                      )}
                      {fits === true && <span className="budget-ok">{tr("keretben")}</span>}
                    </td>
                    <td className="num">
                      <Price huf={cp.price} className={cp.isHH ? "hh-price" : ""} />
                      {cp.isHH && <s className="muted small">{ft(d.price)}</s>}
                      {!cp.isHH && d.hhPrice !== undefined && <span className="muted small">{tr("HH:")}{" "}{ft(d.hhPrice)}</span>}
                      <span className="muted small">{ft(pricePerLiter(cp.price, d.volumeL))}/l</span>
                    </td>
                    <td>
                      {!d.menuOf && <button
                        className="mini"
                        title={tr("Még mindig ennyi?")}
                        onClick={async () => {
                          await repo.confirmDrinkPrice(place.id, d.id, user.uid);
                          toast(tr("Köszi! Az ár megerősítve. 🎖️"));
                        }}
                      >
                        {tr("✔ Stimmel")}
                      </button>}
                      {!d.menuOf && !iAmOwner && (
                        <button className="mini link" title={tr("Más az ár? Jelezd, a többiek megerősíthetik.")} onClick={() => setReportDrinkId(d.id)}>
                          {tr("Más az ár?")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {place.drinks.length > 0 && <RatesNote />}
          <p className="muted small">
            {owner
              ? iAmOwner
                ? tr("A te helyed: az itallapot a Szerkesztés gombbal frissítheted.")
                : tr("Az itallapot a kocsmáros kezeli. Változott az ár? Nyomd meg a „Más az ár?” gombot – a kocsmáros vagy a többi vendég szavazata dönt.")
              : tr("Változott az ár vagy hiányzik egy ital? A Szerkesztés gombbal bárki javíthatja.")}
          </p>
        </section>

        {iAmOwner && websiteUpdates[place.id] && <WebsiteUpdateReview place={place} update={websiteUpdates[place.id]} />}

        <PriceProposals
          place={place}
          hasOwner={!!owner}
          iAmOwner={iAmOwner}
          drink={place.drinks.find((d) => d.id === reportDrinkId) ?? null}
          onDoneReporting={() => setReportDrinkId(null)}
        />

        <ReviewsSection place={place} />

        <PlaceCoupons placeId={place.id} />
        <PlaceOrderFeedback placeId={place.id} />

        <section>
          <h3 className="sec">{tr("Közösségi bejelentések")}</h3>
          <div className="composer">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={tr("pl. Gyertek ide, ma csak 700 Ft az Arany Ászok!")}
              maxLength={280}
              rows={2}
            />
            <div className="composer-row">
              <select value={drinkId} onChange={(e) => setDrinkId(e.target.value)}>
                <option value="">{tr("Ital (nem kötelező)")}</option>
                {place.drinks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {dn(d.name)}
                  </option>
                ))}
              </select>
              <button className="btn primary" disabled={text.trim().length < 3} onClick={submitReport}>
                {tr("Bejelentem")}
              </button>
            </div>
          </div>
          {placeReports.length === 0 && <p className="empty">{tr("Még nincs bejelentés. Légy az első!")}</p>}
          <ul className="reports">
            {placeReports.map((r) => {
              const status = reportStatus(r, t);
              const mine = r.userId === user.uid;
              return (
                <li key={r.id} className={`report ${status}`}>
                  <div className="report-top">
                    <strong>{r.userName}</strong>
                    <span className={`rstatus ${status}`}>{tr(REPORT_STATUS_LABELS[status])}</span>
                    <span className="muted small">{timeAgo(r.createdAt, t)}</span>
                  </div>
                  <p>„{r.text}”</p>
                  {status !== "expired" && (
                    <div className="votes">
                      <button
                        className={`mini ${r.confirms.includes(user.uid) ? "on" : ""}`}
                        disabled={mine}
                        onClick={() => repo.voteReport(r.id, user.uid, "confirm")}
                      >
                        {tr("👍 Igaz (")}{r.confirms.length})
                      </button>
                      <button
                        className={`mini ${r.denies.includes(user.uid) ? "on" : ""}`}
                        disabled={mine}
                        onClick={() => repo.voteReport(r.id, user.uid, "deny")}
                      >
                        {tr("👎 Már nem (")}{r.denies.length})
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className="sheet-actions">
          {canEdit && (
            <button className="btn" onClick={() => setEditing(true)}>
              {tr("✏️ Szerkesztés")}
            </button>
          )}
          <ClaimButton state={claimState} onClaim={() => openClaim(place.id)} onDashboard={openOwnerDashboard} />
          <a className="btn ghost" href={mapsUrl} target="_blank" rel="noreferrer">
            {tr("Útvonal (Google Térkép)")}
          </a>
        </div>
        {place.updatedAt && (
          <p className="muted small">
            {tr("Utoljára módosította:")}{" "}{place.updatedBy ?? "?"}, {timeAgo(place.updatedAt, t)}
          </p>
        )}
      </div>
    </div>
  );
}

/** „Ez az én helyem” – csak kocsmáros fiókban (vendég fiókban nem jelenik meg). */
function ClaimButton({ state, onClaim, onDashboard }: { state: ClaimButtonState; onClaim: () => void; onDashboard: () => void }) {
  switch (state) {
    case "hidden":
      return null;
    case "claim":
    case "retry":
      return (
        <button className="btn claim-btn" onClick={onClaim}>
          {tr("🏪 Ez az én helyem")}{state === "retry" ? tr(" – újra") : ""}
        </button>
      );
    case "needs-account":
      return (
        <button className="btn claim-btn" onClick={onDashboard}>
          {tr("🏪 Ez az én helyem")}
        </button>
      );
    case "pending":
      return (
        <button className="btn ghost" onClick={onDashboard}>
          {tr("🏪 Igénylésed függőben")}
        </button>
      );
    case "mine":
      return (
        <button className="btn ghost" onClick={onDashboard}>
          {tr("✓ A te helyed – Kocsmáros felület")}
        </button>
      );
    case "taken":
      return <span className="muted small taken-note">{tr("Ennek a helynek már van ellenőrzött kocsmárosa.")}</span>;
  }
}
