// Party Mode (ötlettár M5): meglepetés közeli kocsma sorsolása – véletlenszerű, nem ajánlás.
import { useState } from "react";
import { useApp } from "../context";
import { distanceM, formatDistance, walkMinutes } from "../domain/geo";
import { formatRadius, isAllRadius } from "../domain/searchArea";
import {
  bearingDeg, compassHu, drawPlace, isRevealed, PARTY_EMPTY_TEXT, parseDrawn, partyCandidates, partyEveningKey, serializeDrawn,
  walkingRouteUrl, type PartyEmptyReason,
} from "../domain/partyMode";
import { track } from "../data/telemetry";
import type { Place } from "../domain/types";

export interface PartyPick {
  placeId: string;
  hidden: boolean;
  revealed: boolean;
}

const DRAWN_KEY = "hhd.party.drawn";
function loadDrawn(now: Date): string[] {
  try {
    return parseDrawn(localStorage.getItem(DRAWN_KEY), partyEveningKey(now));
  } catch {
    return [];
  }
}
function saveDrawn(now: Date, ids: string[]) {
  try {
    localStorage.setItem(DRAWN_KEY, serializeDrawn(partyEveningKey(now), ids));
  } catch {
    /* ignore */
  }
}

/** Irány-nyíl és távolság a kisorsolt helyhez. */
export function PartyDirection({ place }: { place: Place }) {
  const { pos } = useApp();
  const d = distanceM(pos, place.location);
  const b = bearingDeg(pos, place.location);
  return (
    <div className="party-dir">
      <span className="party-arrow" style={{ transform: `rotate(${Math.round(b)}deg)` }} aria-hidden>
        ↑
      </span>
      <span>
        <strong>{compassHu(b)}</strong> felé · {formatDistance(d)} · kb. {walkMinutes(d)} perc séta
      </span>
    </div>
  );
}

export function PartyModeSheet({ pick, setPick, onClose, onShowOnMap }: {
  pick: PartyPick | null;
  setPick: (p: PartyPick | null) => void;
  onClose: () => void;
  onShowOnMap: () => void;
}) {
  const { places, pos, radiusM, profile, accountMode, openPlace } = useApp();
  const realNow = new Date(); // a sorsolás a valódi időre néz (nyitva van-e most)
  const [openOnly, setOpenOnly] = useState(true);
  const [unknownToo, setUnknownToo] = useState(false);
  const [useTaste, setUseTaste] = useState(false);
  const [hidden, setHidden] = useState(pick?.hidden ?? false);
  const [empty, setEmpty] = useState<PartyEmptyReason | null>(null);
  const place = pick ? places.find((p) => p.id === pick.placeId) : undefined;
  const canTaste = accountMode === "guest" && profile.categories.length > 0;

  const draw = (again: boolean) => {
    const drawn = loadDrawn(realNow);
    const { candidates, reason } = partyCandidates(places, {
      center: pos, radiusM, now: realNow, openOnly, includeUnknownHours: unknownToo, useTaste: canTaste && useTaste, profile, exclude: drawn,
    });
    const chosen = drawPlace(candidates, Math.random);
    if (!chosen) {
      setEmpty(reason ?? "noneInRadius");
      return;
    }
    setEmpty(null);
    saveDrawn(realNow, [...drawn, chosen.id]);
    setPick({ placeId: chosen.id, hidden, revealed: false });
    track(again ? "party_redraw" : "party_draw", { candidates: candidates.length, hidden, openOnly, useTaste });
  };
  const shown = place && pick && isRevealed(pick.hidden, pick.revealed, pos, place.location);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet party-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Party Mode">
        <div className="sheet-head">
          <div className="sheet-title">
            <h2>🎲 Party Mode</h2>
            <p className="muted small">Kisorsolunk egy kocsmát {isAllRadius(radiusM) ? "a teljes területről" : `a ${formatRadius(radiusM)}-es körödön belül`} – meglepetés, hova lyukadtok ki.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Bezárás">
            ✕
          </button>
        </div>

        <div className="party-opts">
          <label className="check">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Csak a most nyitva lévő helyek
          </label>
          {openOnly && (
            <label className="check sub">
              <input type="checkbox" checked={unknownToo} onChange={(e) => setUnknownToo(e.target.checked)} /> Az ismeretlen nyitvatartásúak is
            </label>
          )}
          {canTaste && (
            <label className="check">
              <input type="checkbox" checked={useTaste} onChange={(e) => setUseTaste(e.target.checked)} /> Az ízlésprofilom szerint
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Rejtett mód – a név csak érkezéskor derül ki
          </label>
        </div>

        {empty && (
          <div className="party-empty" role="status">
            {PARTY_EMPTY_TEXT[empty]}
            {empty === "allDrawn" && (
              <button
                className="mini"
                onClick={() => {
                  saveDrawn(realNow, []);
                  setEmpty(null);
                }}
              >
                Kezdjük elölről
              </button>
            )}
          </div>
        )}

        {place && pick ? (
          <div className="party-result" aria-live="polite">
            <span className="party-label">🎲 Meglepetés-választás – véletlenszerű, nem ajánlás</span>
            <h3>{shown ? place.name : "Titkos hely 🤫"}</h3>
            {shown && <p className="muted small">{place.address}</p>}
            <PartyDirection place={place} />
            <div className="party-actions">
              <button className="btn primary" onClick={onShowOnMap}>
                Mutasd a térképen
              </button>
              <a className="btn" href={walkingRouteUrl(pos, place.location)} target="_blank" rel="noreferrer">
                Gyalogos útvonal ↗
              </a>
              {!shown && (
                <button
                  className="btn"
                  onClick={() => {
                    setPick({ ...pick, revealed: true });
                    track("party_reveal");
                  }}
                >
                  Felfedem
                </button>
              )}
              {shown && (
                <button
                  className="btn"
                  onClick={() => {
                    onClose();
                    openPlace(place.id);
                  }}
                >
                  Adatlap
                </button>
              )}
              <button className="btn" onClick={() => draw(true)}>🔁 Újra sorsolás</button>
            </div>
          </div>
        ) : (
          <button className="btn primary party-go" onClick={() => draw(false)}>
            🎲 Sorsolás
          </button>
        )}
        <p className="fine">
          Egyenletes véletlen: a szponzorált vagy kiemelt helyek nem kapnak nagyobb esélyt, és a becsült happy hour nem számít bele. Ma
          este már kisorsolt helyet nem hoz újra.
        </p>
      </div>
    </div>
  );
}

/** Sáv a térkép tetején, amíg a kisorsolt hely felé tartotok. */
export function PartyBanner({ pick, onOpen, onClear }: { pick: PartyPick; onOpen: () => void; onClear: () => void }) {
  const { places, pos } = useApp();
  const place = places.find((p) => p.id === pick.placeId);
  if (!place) return null;
  const shown = isRevealed(pick.hidden, pick.revealed, pos, place.location);
  return (
    <div className="party-banner" role="status">
      <button className="party-banner-main" onClick={onOpen}>
        🎲 <strong>{shown ? place.name : "Titkos hely"}</strong>
        <PartyDirection place={place} />
      </button>
      <button className="icon-btn" onClick={onClear} aria-label="Party Mode bezárása">
        ✕
      </button>
    </div>
  );
}
