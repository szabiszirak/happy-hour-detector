// Kuponok a vendégnek a térképes adatlapon és a demókártyán: „Kupon használata” → 4 karakteres kód a pulthoz,
// 10 percig érvényes; ha a pultos beváltotta, a vendég képernyőjén „Beváltva ✓” jelenik meg.
import { t, huf, loc } from "../i18n";
import { useEffect, useState } from "react";
import { guestDeviceId } from "../data/order/guestDevice";
import { getClaimStatus, issueCouponClaim } from "../domain/order/couponService";
import type { CouponCard } from "../domain/order/coupons";
import { couponUseNote, endToDateInput } from "../domain/order/coupons";
import type { DemoBackend } from "../data/order/demoBackend";

type Claim = { id: string; shortCode: string; expiresAt: number; title: string; deal: string; perGuest: string; card: Pick<CouponCard, "limit" | "until"> };

export function CouponCards({ cards, venueId, backend, version, onChanged }: { cards: CouponCard[]; venueId: string; backend: DemoBackend; version: number; onChanged?: () => void }) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function use(c: CouponCard) {
    setBusy(c.id);
    setErr(null);
    const r = await issueCouponClaim(backend.deps, { venueId, codeId: c.id, deviceId: guestDeviceId() });
    setBusy(null);
    if (!r.ok) return setErr(r.message);
    setClaim({ ...r.claim, title: r.title, deal: r.deal, perGuest: r.perGuest, card: { ...(c.limit ? { limit: c.limit } : {}), ...(c.until !== undefined ? { until: c.until } : {}) } });
  }

  return (
    <div className="coupons">
      {cards.map((c) => {
        const note = couponUseNote(c, Date.now());
        return (
        <div className={`coupon ${note.used ? "used" : ""}`} key={c.id}>
          <div className="coupon-main">
            <div className="coupon-title">🎟️ {c.title}</div>
            <div className="small">{c.deal}</div>
            {c.example && (
              <div className="small coupon-price">
                {c.example.units === 2 ? t("2 db: ") : ""}
                <s className="muted">{huf(c.example.fromHuf)}</s> → <b>{huf(c.example.toHuf)}</b>
              </div>
            )}
            <div className="muted small">
              {c.perGuest}
              {c.until !== undefined ? t(" · {date}-ig", { date: new Date(endToDateInput(c.until)).toLocaleDateString(loc(), { month: "short", day: "numeric" }) }) : ""}
            </div>
            {note.text && <div className={`small coupon-next ${note.used ? "used" : "muted"}`}>{note.text}</div>}
          </div>
          {!note.used && !c.usedText && (
            <button className="btn primary" onClick={() => use(c)} disabled={busy === c.id}>
              {t("Kupon használata")}
            </button>
          )}
        </div>
        );
      })}
      {err && (
        <div className="error small" role="alert">
          {err}
        </div>
      )}
      {claim && (
        <ClaimSheet
          claim={claim}
          venueId={venueId}
          backend={backend}
          version={version}
          onClose={() => {
            setClaim(null);
            onChanged?.();
          }}
        />
      )}
    </div>
  );
}

function ClaimSheet({ claim, venueId, backend, version, onClose }: { claim: Claim; venueId: string; backend: DemoBackend; version: number; onClose: () => void }) {
  const [now, setNow] = useState(Date.now());
  const [status, setStatus] = useState<"waiting" | "redeemed" | "expired">("waiting");
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  // a pult beváltását a demóban az adatváltozás jelzi; élesben néhány másodpercenként lekérdezzük
  useEffect(() => {
    let alive = true;
    getClaimStatus(backend.deps, { venueId, claimId: claim.id, deviceId: guestDeviceId() }).then((s) => alive && s && setStatus(s.status));
    return () => {
      alive = false;
    };
  }, [backend, venueId, claim.id, version, Math.floor(now / 3000)]);
  const left = Math.max(0, claim.expiresAt - now);
  const shownStatus = status === "waiting" && left === 0 ? "expired" : status;
  const after = couponUseNote({ ...claim.card, used: true }, now);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet claim-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("Kupon a pulthoz")}>
        <div className="sheet-head">
          <div>
            <h2>{claim.title}</h2>
            <p className="muted small">
              {claim.deal} · {claim.perGuest}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Bezárás")}>
            ✕
          </button>
        </div>
        {shownStatus === "redeemed" ? (
          <div className="claim-done" role="status">
            <div className="claim-check">✓</div>
            <b>{t("Beváltva – egészségedre!")}</b>
            {after.text && <p className="muted small">{after.text}</p>}
          </div>
        ) : shownStatus === "expired" ? (
          <div className="claim-done expired" role="status">
            <b>{t("A kód lejárt.")}</b>
            <p className="muted small">{t("Zárd be, és kérj újat a „Kupon használata” gombbal.")}</p>
          </div>
        ) : (
          <>
            <p className="muted">{t("Mutasd meg vagy mondd be a pultnál – a pultos beírja:")}</p>
            <div className="claim-code" aria-label={t("Beváltókód: {code}", { code: claim.shortCode.split("").join(" ") })}>
              {claim.shortCode}
            </div>
            <p className="muted small claim-timer">
              {t("Még {m}:{s} percig érvényes.", { m: Math.floor(left / 60000), s: String(Math.floor((left % 60000) / 1000)).padStart(2, "0") })}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
