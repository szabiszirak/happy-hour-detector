// Kocsmáros: a honlap szerint változott árak jóváhagyása (havi frissítés). Csak a hely kocsmárosa látja.
import { t, ft, getLang } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { editableDrinks } from "../domain/ownerPricing";
import { formatVolume } from "../domain/pricing";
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
      toast(e instanceof Error ? e.message : t("A mentés nem sikerült."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="website-update">
      <h3 className="sec">{t("🌐 A honlapod szerint változtak az árak")}</h3>
      <p className="muted small">{t("A havi ellenőrzés (")}{update.fetchedAt}{t(") ezeket találta. Amíg nem döntesz, a vendégek a korábbi árat látják.")}</p>
      <ul>
        {update.changes.map((c) => (
          <li key={`${c.name}-${c.volumeL}`}>
            <strong>{c.name}</strong> <span className="muted small">{formatVolume(c.volumeL, getLang())}</span>{" "}
            {c.oldPrice !== undefined && c.newPrice !== undefined ? (
              <>
                {ft(c.oldPrice)} → <strong>{ft(c.newPrice)}</strong>
              </>
            ) : c.newPrice !== undefined ? (
              <>{t("új:")}{" "}<strong>{ft(c.newPrice)}</strong></>
            ) : (
              <span className="muted">{t("eltűnt a honlapról (")}{ft(c.oldPrice!)})</span>
            )}
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => save(acceptWebsiteUpdate(stored, update), t("Átvetted – az új árak élnek."))}>
          {t("Átveszem az új árakat")}
        </button>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => save(keepOwnPrices(stored, update, { now: Date.now(), ownerName: user.displayName }), t("Megtartottad a mostani árakat (saját árként)."))}
        >
          {t("Megtartom a mostanit")}
        </button>
      </div>
    </section>
  );
}
