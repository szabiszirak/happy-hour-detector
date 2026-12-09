import { t as tr, ft, loc } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import type { Place } from "../domain/types";
import { CLAIM_ROLE_LABELS, CLAIM_STATUS_LABELS, DOC_KIND_LABELS, DOC_RETENTION_DAYS, type ClaimStatus, type OwnerClaim } from "../domain/ownership";
import {
  buildPromotionRequest,
  PROMO_LIMITS,
  promotionEnded,
  promotionStateLabel,
  type DrinkPromotion,
} from "../domain/pricing";
import { timeAgo } from "../domain/reports";
import { buildOwnerAccount, ownerDashboardState, validateOwnerAccountDraft } from "../domain/account";
import { PlaceEditor } from "./PlaceEditor";

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  return <span className={`claim-status ${status}`}>{tr(CLAIM_STATUS_LABELS[status])}</span>;
}

/** Kocsmáros felület: igénylések állapota, ellenőrzött helyek kezelése, kiemelések. */
export function OwnerDashboard({ myClaims, onClose, onPickPlace }: { myClaims: OwnerClaim[]; onClose: () => void; onPickPlace: () => void }) {
  const { user, owners, places, promotions, openPlace, ownerAccount, caps } = useApp();
  const [editing, setEditing] = useState<Place | null>(null);
  // csak kocsmáros fiókban kezelhető helyek (domain/account.ts capabilities)
  const mine = places.filter((p) => caps.managedPlaceIds.includes(p.id));
  const state = ownerDashboardState(user.uid, ownerAccount, myClaims, owners);
  const t = Date.now();

  if (editing) return <PlaceEditor place={editing} ownerMode onClose={() => setEditing(null)} />;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet owner" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={tr("Kocsmáros felület")}>
        <div className="sheet-head">
          <div>
            <span className="muted small">{user.displayName}</span>
            <h2>{tr("Kocsmáros felület")}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Bezárás")}>
            ✕
          </button>
        </div>

        {state === "no-account" && <OwnerAccountCard />}

        {state !== "no-account" && (
          <ol className="owner-steps" aria-label={tr("A kocsmáros profil lépései")}>
            <li className="done">
              <span>✓</span>{tr("Kocsmáros fiók")}
            </li>
            <li className={state === "pick-place" ? "on" : "done"}>
              <span>{state === "pick-place" ? "2" : "✓"}</span>{tr("Hely kiválasztása és igénylése")}
            </li>
            <li className={state === "active" ? "done" : state === "pending" ? "on" : ""}>
              <span>{state === "active" ? "✓" : "3"}</span>{tr("Igazolás")}
            </li>
          </ol>
        )}

        {state === "pick-place" && (
          <section className="pick-guide">
            <h3>{tr("Válaszd ki a helyed")}</h3>
            <p>
              {tr("Keresd meg a kocsmádat a")}{" "}<b>{tr("térképen")}</b>{" "}{tr("vagy a")}{" "}<b>{tr("Kocsmák")}</b>{" "}{tr("listában, nyisd meg az adatlapját, és koppints az")}{" "}
              <b>{tr("„Ez az én helyem”")}</b>{" "}{tr("gombra. Utána 3 lépésben igazolod: vállalkozás adatai → igazolások → beküldés.")}
            </p>
            <button className="btn primary" onClick={onPickPlace}>
              {tr("📍 Hely kiválasztása a térképen / listában")}
            </button>
          </section>
        )}

        {state === "pending" && (
          <section className="pick-guide">
            <h3>{tr("Igazolás folyamatban")}</h3>
            <p>{tr("Az igénylésedet ellenőrizzük. Amíg nincs döntés, a hely adatait még nem szerkesztheted és kiemelést sem kérhetsz.")}</p>
            <button className="btn ghost" onClick={onPickPlace}>
              {tr("Másik hely igénylése")}
            </button>
          </section>
        )}

        {mine.map((p) => (
          <section key={p.id} className="owner-card">
            <div className="owner-card-head">
              <div>
                <h3>{p.name}</h3>
                <span className="muted small">{p.address}</span>
              </div>
              <span className="verified-badge">{tr("✓ Ellenőrzött kocsmáros")}</span>
            </div>
            <p className="muted small">
              {p.drinks.length}{" "}{tr("ital ·")}{" "}{p.happyHours.length}{" "}{tr("happy hour sáv ·")}{" "}{p.photos?.length ?? 0}{" "}{tr("fotó")}
              {p.info?.openingHours ? tr(" · nyitvatartás megadva") : tr(" · nyitvatartás hiányzik")}
            </p>
            <div className="owner-actions">
              <button className="btn" onClick={() => setEditing(p)}>
                {tr("✏️ Adatok, nyitvatartás, HH, képek, itallap")}
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  onClose();
                  openPlace(p.id);
                }}
              >
                {tr("Adatlap megtekintése")}
              </button>
            </div>
            <PromotionManager place={p} promos={promotions.filter((x) => x.placeId === p.id)} />
          </section>
        ))}

        {myClaims.length > 0 && (
          <section>
            <h3 className="sec">{tr("Igényléseid")}</h3>
            <ul className="claim-list">
              {myClaims.map((c) => (
                <ClaimRow key={c.id} claim={c} t={t} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function ClaimRow({ claim: c, t }: { claim: OwnerClaim; t: number }) {
  const { repo, user, toast } = useApp();
  return (
    <li className="claim-row">
      <div className="claim-row-head">
        <strong>{c.placeName}</strong>
        <ClaimStatusBadge status={c.status} />
      </div>
      <span className="muted small">
        {tr(CLAIM_ROLE_LABELS[c.role])} · {c.businessName} · {c.taxNumber}{" "}{tr("· beküldve")}{" "}{timeAgo(c.createdAt, t)}
      </span>
      <ul className="doc-list compact">
        {c.documents.map((d) => (
          <li key={d.id}>
            {d.previewUrl ? <img src={d.previewUrl} alt="" /> : <span className="doc-icon">{d.mime === "application/pdf" ? "PDF" : "IMG"}</span>}
            <span className="doc-name">{tr(DOC_KIND_LABELS[d.kind])}</span>
            <ClaimStatusBadge status={c.status} />
          </li>
        ))}
      </ul>
      {c.status === "pending" && (
        <>
          <p className="fine">{tr("Az ellenőrzés általában 1–2 munkanap. Ha kell, telefonon keresünk.")}</p>
          <button
            className="mini"
            onClick={async () => {
              await repo.withdrawClaim(c.id, user.uid);
              toast(tr("Igénylés visszavonva."));
            }}
          >
            {tr("Visszavonás")}
          </button>
        </>
      )}
      {c.status === "rejected" && <p className="check-note">{tr("Elutasítás oka:")}{" "}{c.reviewNote}{tr(". Új igénylést küldhetsz jobb igazolással.")}</p>}
      {c.status === "verified" && <p className="fine">{tr("Az igazolásaidat a döntés után")}{" "}{DOC_RETENTION_DAYS}{" "}{tr("nappal töröljük.")}</p>}
    </li>
  );
}

const DAY_OPTIONS = [1, 3, 7, 14, 30];

/** Fizetős ital-kiemelés kérése és állapota egy ellenőrzött helyhez. */
function PromotionManager({ place, promos }: { place: Place; promos: DrinkPromotion[] }) {
  const { repo, user, toast } = useApp();
  const [drinkId, setDrinkId] = useState("");
  const [tagline, setTagline] = useState("");
  const [days, setDays] = useState(7);
  const [err, setErr] = useState<string | null>(null);
  const now = Date.now();
  const sorted = [...promos].sort((a, b) => b.requestedAt - a.requestedAt);

  const request = async () => {
    setErr(null);
    try {
      const promo = buildPromotionRequest({ placeId: place.id, drinkId, tagline, days, startsAt: Date.now() }, place, true, user.uid, promos, repo.newId("promotions"), Date.now());
      await repo.requestPromotion(promo);
      setDrinkId("");
      setTagline("");
      toast(tr("Kiemelés kérve – a díj egyeztetése után aktiváljuk."));
    } catch (e) {
      setErr(e instanceof Error ? e.message : tr("Nem sikerült."));
    }
  };

  return (
    <div className="promo-box">
      <h4>
        <span className="tag-sponsored">{tr("Szponzorált")}</span>{" "}{tr("Ital-kiemelés")}
      </h4>
      <p className="fine">
        {tr("A kiemelt italod „Szponzorált” címkével a Piák & árak lista tetején (legfeljebb")}{" "}{PROMO_LIMITS.maxSponsoredSlots}{" "}{tr("kiemelt hely, csak ha megfelel a felhasználó szűrésének) és a helyed itallapján felül jelenik meg. A kocsmák sorrendjét nem befolyásolja. Aktiválás a díj egyeztetése után.")}
      </p>
      {sorted.length > 0 && (
        <ul className="promo-list">
          {sorted.map((p) => (
            <li key={p.id} className={promotionEnded(p, now) ? "ended" : ""}>
              <div>
                <strong>{p.drinkName}</strong>
                {p.tagline && <span className="muted small"> · {p.tagline}</span>}
                <span className="muted small block">
                  {new Date(p.startsAt).toLocaleDateString(loc())} – {new Date(p.until).toLocaleDateString(loc())}
                </span>
              </div>
              <span className={`promo-state ${p.status}`}>{promotionStateLabel(p, now)}</span>
              {p.status === "requested" && (
                <button className="mini" onClick={() => repo.cancelPromotionRequest(p.id, user.uid)}>
                  {tr("Visszavonás")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {place.drinks.length === 0 ? (
        <p className="muted small">{tr("Kiemelni a helyed itallapján szereplő italt lehet – előbb vidd fel az itallapot.")}</p>
      ) : (
        <div className="promo-form">
          <select value={drinkId} onChange={(e) => setDrinkId(e.target.value)} aria-label={tr("Kiemelendő ital")}>
            <option value="">{tr("Melyik italt emeljük ki?")}</option>
            {place.drinks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} – {ft(d.price)}
              </option>
            ))}
          </select>
          <input value={tagline} maxLength={PROMO_LIMITS.taglineMax} onChange={(e) => setTagline(e.target.value)} placeholder={tr("Rövid ajánló (nem kötelező)")} aria-label={tr("Ajánlószöveg")} />
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={tr("Futamidő")}>
            {DAY_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}{" "}{tr("nap")}
              </option>
            ))}
          </select>
          <button className="btn primary" disabled={!drinkId} onClick={request}>
            {tr("Kiemelés kérése")}
          </button>
        </div>
      )}
      {err && <p className="field-err">{err}</p>}
    </div>
  );
}

/** Kocsmáros fiók létrehozása (egyszer). A fiók önmagában nem ad jogot egy helyhez sem. */
function OwnerAccountCard() {
  const { repo, user, toast } = useApp();
  const [email, setEmail] = useState(user.email ?? "");
  const [terms, setTerms] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = validateOwnerAccountDraft({ contactEmail: email, acceptTerms: terms });

  const create = async () => {
    setTried(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      await repo.createOwnerAccount(buildOwnerAccount({ contactEmail: email, acceptTerms: terms }, user.uid, Date.now()));
      toast(tr("Kocsmáros fiók létrehozva. Most válaszd ki a helyed!"));
    } catch (e) {
      toast(e instanceof Error ? e.message : tr("Nem sikerült."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="owner-card account-card">
      <h3>{tr("Kocsmáros fiók létrehozása")}</h3>
      <p className="muted small">
        {tr("Egyszer kell beállítani. Utána kiválaszthatod a helyed, és igényelheted („Ez az én helyem”). A hely adatait és a kiemeléseket csak az igazolás után kezelheted.")}
      </p>
      <label className={`field ${tried && errors.contactEmail ? "invalid" : ""}`}>
        <span>{tr("Kapcsolattartó e-mail")}</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr("kocsma@pelda.hu")} />
        {tried && errors.contactEmail && <em className="field-err">{errors.contactEmail}</em>}
      </label>
      <label className="consent">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>
          {tr("Elfogadom a kocsmárosi feltételeket: csak valós adatot adok meg a helyemről, a fizetős kiemelés „Szponzorált” jelöléssel jelenik meg, és a kocsmák sorrendjét nem befolyásolja.")}
        </span>
      </label>
      {tried && errors.acceptTerms && <p className="field-err">{errors.acceptTerms}</p>}
      <button className="btn primary" disabled={busy} onClick={create}>
        {busy ? tr("Létrehozás…") : tr("Kocsmáros fiók létrehozása")}
      </button>
    </section>
  );
}
