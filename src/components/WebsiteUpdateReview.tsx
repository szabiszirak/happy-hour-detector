// Kocsmáros: a honlap szerint változott árak jóváhagyása (havi frissítés). Csak a hely kocsmárosa látja.
import { useState } from "react";
import { useApp } from "../context";
import { editableDrinks } from "../domain/ownerPricing";
import { formatFt, formatVolume } from "../domain/pricing";
import { acceptWebsiteUpdate, keepOwnPrices, type PendingWebsiteUpdate } from "../domain/websiteUpdate";
import type { Place } from "../domain/types";

export function WebsiteUpdateReview({ place, update }: { place: Place; update: PendingWebsiteUpdate }) {
  const { repo, user, toast, storedPlace } = useApp();
  const [busy, setBusy] = useState(false);
  // a mentéshez a tárolt itallap kell: a QR-étlap tételei nem kerülnek a helyre
  const raw = storedPlace(place.id);
  const stored: Place = raw ?? { ...place, drinks: editableDrinks(place.drinks) };

  const save = async (next: Place, msg: string) => {
    setBusy(true);
    try {
      await repo.savePlace(JSON.parse(JSON.stringify(next)), user);
      toast(msg);
    } catch (e) {
      toast(e instanceof Error ? e.message : "A mentés nem sikerült.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="website-update">
      <h3 className="sec">🌐 A honlapod szerint változtak az árak</h3>
      <p className="muted small">A havi ellenőrzés ({update.fetchedAt}) ezeket találta. Amíg nem döntesz, a vendégek a korábbi árat látják.</p>
      <ul>
        {update.changes.map((c) => (
          <li key={`${c.name}-${c.volumeL}`}>
            <strong>{c.name}</strong> <span className="muted small">{formatVolume(c.volumeL)}</span>{" "}
            {c.oldPrice !== undefined && c.newPrice !== undefined ? (
              <>
                {formatFt(c.oldPrice)} → <strong>{formatFt(c.newPrice)}</strong>
              </>
            ) : c.newPrice !== undefined ? (
              <>új: <strong>{formatFt(c.newPrice)}</strong></>
            ) : (
              <span className="muted">eltűnt a honlapról ({formatFt(c.oldPrice!)})</span>
            )}
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => save(acceptWebsiteUpdate(stored, update), "Átvetted – az új árak élnek.")}>
          Átveszem az új árakat
        </button>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => save(keepOwnPrices(stored, update, { now: Date.now(), ownerName: user.displayName }), "Megtartottad a mostani árakat (saját árként).")}
        >
          Megtartom a mostanit
        </button>
      </div>
    </section>
  );
}
