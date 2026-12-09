import { t } from "../i18n";
import { useApp } from "../context";
import { ALL_RADIUS_M, DEFAULT_RADIUS_M, formatRadius, isAllRadius, MIN_RADIUS_M, radiusIndex, RADIUS_OPTIONS, stepRadius } from "../domain/searchArea";

/**
 * Közös szűrősáv a fülek fölött: keresési kör (−/+ és csúszka) és „Csak nyitva”.
 * A „csak nyitva” a fejlécben beállított időpontra vonatkozik (most, vagy adott nap/óra).
 */
export function FilterBar({ farAway, timeLabel }: { farAway: boolean; timeLabel: string | null }) {
  const { radiusM, setRadiusM, openOnly, setOpenOnly, pricedOnly, setPricedOnly } = useApp();
  const idx = radiusIndex(radiusM);
  const all = isAllRadius(radiusM);

  return (
    <div className="filterbar">
      <div className="radius">
        <span className="radius-label">
          {all ? t("Az összes kocsma, kör nélkül") : (farAway ? t("Kör a Kálvin tér körül") : t("Kör körülötted"))}
        </span>
        <div className="radius-ctrl">
          <button
            className="step-btn"
            aria-label={t("Kisebb kör")}
            disabled={radiusM <= MIN_RADIUS_M}
            onClick={() => setRadiusM(stepRadius(radiusM, -1))}
          >
            −
          </button>
          <input
            type="range"
            min={0}
            max={RADIUS_OPTIONS.length - 1}
            step={1}
            value={idx}
            aria-label={t("Keresési kör sugara")}
            aria-valuetext={formatRadius(radiusM)}
            onChange={(e) => setRadiusM(RADIUS_OPTIONS[Number(e.target.value)])}
          />
          <button
            className="step-btn"
            aria-label={t("Nagyobb kör")}
            disabled={all}
            onClick={() => setRadiusM(stepRadius(radiusM, 1))}
          >
            +
          </button>
          {!all && <strong className="radius-value">{formatRadius(radiusM)}</strong>}
          <button
            className={`all-btn${all ? " on" : ""}`}
            aria-pressed={all}
            title={all ? t("Vissza a körhöz") : t("Kör nélkül: az összes kocsma")}
            onClick={() => setRadiusM(all ? DEFAULT_RADIUS_M : ALL_RADIUS_M)}
          >
            {t("Összes")}
          </button>
        </div>
      </div>
      <label className={`open-toggle ${openOnly ? "on" : ""}`}>
        <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
        <span className="switch" aria-hidden="true" />
        <span>
          {t("Csak nyitva")}
          <span className="muted small"> · {timeLabel ?? t("most")}</span>
        </span>
      </label>
      <label className={`open-toggle ${pricedOnly ? "on" : ""}`}>
        <input type="checkbox" checked={pricedOnly} onChange={(e) => setPricedOnly(e.target.checked)} />
        <span className="switch" aria-hidden="true" />
        <span>{t("Csak árral")}</span>
      </label>
    </div>
  );
}
