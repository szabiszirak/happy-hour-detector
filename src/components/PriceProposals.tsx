// Adatlap: vendégek ár-változás jelzései – új jelzés, 👍/👎 szavazás, kocsmárosi elfogadás / elutasítás.
// A döntés a szerveren születik (priceProposalFn / demóban ugyanaz a logika); itt csak megjelenítés és kérés.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../context";
import { proposalStatusText, type PriceProposal } from "../domain/priceProposals";
import type { Drink, Place } from "../domain/types";
import { formatFt } from "../domain/pricing";

export function PriceProposals(props: { place: Place; hasOwner: boolean; iAmOwner: boolean; drink: Drink | null; onDoneReporting: () => void }) {
  const { place, hasOwner, iAmOwner, drink, onDoneReporting } = props;
  const { repo, user, proposals, now, toast } = useApp();
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  // a „Más az ár?” gomb az itallapon van, az űrlap lejjebb – odagörgetünk
  useEffect(() => {
    if (drink) formRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [drink?.id]);
  const t = now.getTime();
  const mine = proposals
    .filter((p) => p.placeId === place.id)
    .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.createdAt - a.createdAt)
    .slice(0, 6);

  const run = async (f: () => Promise<{ ok: boolean; error?: string }>, ok: string) => {
    setBusy(true);
    try {
      const r = await f();
      toast(r.ok ? ok : (r.error ?? "Nem sikerült."));
      return r.ok;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Nem sikerült.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!drink) return;
    const ok = await run(
      () => repo.submitPriceProposal({ placeId: place.id, drinkId: drink.id, newPrice: Number(price), note }, user),
      hasOwner ? "Köszi! A kocsmáros 7 napon belül dönthet, a többiek addig szavazhatnak." : "Köszi! Ha 10-en megerősítik (80% felett), az ár frissül.",
    );
    if (ok) {
      setPrice("");
      setNote("");
      onDoneReporting();
    }
  };

  if (!mine.length && !drink) return null;
  return (
    <section className="proposals">
      <h3 className="sec">Ár-változás jelzések</h3>
      {drink && (
        <div className="proposal-form" ref={formRef}>
          <div>
            <strong>{drink.name}</strong> <span className="muted small">most: {formatFt(drink.price)}</span>
          </div>
          <div className="row">
            <input type="number" inputMode="numeric" step="10" min="200" placeholder="Új ár (Ft)" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus />
            <input placeholder="Megjegyzés (pl. ma láttam az itallapon)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="row">
            <button className="btn primary" disabled={busy || !(Number(price) > 0)} onClick={submit}>
              Jelzem
            </button>
            <button className="btn ghost" onClick={onDoneReporting}>
              Mégse
            </button>
          </div>
          <p className="muted small">
            {hasOwner
              ? "A hely kocsmárosa 7 napig dönthet; ha nem reagál, a szavazatok döntenek (10 👍 és legalább 80%)."
              : "Ha legalább 10-en megerősítik és a szavazatok legalább 80%-a 👍, az ár automatikusan frissül. 14 nap után a jelzés lejár."}
          </p>
        </div>
      )}
      <ul className="proposal-list">
        {mine.map((p) => (
          <ProposalRow key={p.id} p={p} hasOwner={hasOwner} iAmOwner={iAmOwner} now={t} busy={busy} uid={user.uid}
            onVote={(v) => run(() => repo.votePriceProposal(p.id, v, user), v === "up" ? "Köszi, 👍 rögzítve." : "Köszi, 👎 rögzítve.")}
            onDecide={(accept) => run(() => repo.decidePriceProposal(p.id, accept, user), accept ? "Elfogadva – az ár frissült." : "Elutasítva.")}
          />
        ))}
      </ul>
    </section>
  );
}

function ProposalRow(props: { p: PriceProposal; hasOwner: boolean; iAmOwner: boolean; now: number; busy: boolean; uid: string; onVote: (v: "up" | "down") => void; onDecide: (accept: boolean) => void }) {
  const { p, hasOwner, iAmOwner, now, busy, uid, onVote, onDecide } = props;
  const open = p.status === "open";
  const myVote = p.up.includes(uid) ? "up" : p.down.includes(uid) ? "down" : null;
  return (
    <li className={`proposal ${p.status}`}>
      <div>
        <strong>{p.drinkName}</strong>{" "}
        <span className="muted small">
          {p.oldPrice !== undefined ? `${formatFt(p.oldPrice)} → ` : "új ár: "}
        </span>
        <strong>{formatFt(p.newPrice)}</strong>
        <span className="muted small block">
          {p.createdByName} jelezte{p.note ? ` · „${p.note}”` : ""}
        </span>
        <span className="small block">{proposalStatusText(p, hasOwner, now)}</span>
      </div>
      {open && iAmOwner && (
        <div className="proposal-actions">
          <button className="mini ok" disabled={busy} onClick={() => onDecide(true)}>
            Elfogadom
          </button>
          <button className="mini" disabled={busy} onClick={() => onDecide(false)}>
            Elutasítom
          </button>
        </div>
      )}
      {open && !iAmOwner && p.createdBy !== uid && (
        <div className="proposal-actions">
          <button className={`mini${myVote === "up" ? " on" : ""}`} disabled={busy} onClick={() => onVote("up")} aria-label="Igaz, ennyi">
            👍 {p.up.length}
          </button>
          <button className={`mini${myVote === "down" ? " on" : ""}`} disabled={busy} onClick={() => onVote("down")} aria-label="Nem igaz">
            👎 {p.down.length}
          </button>
        </div>
      )}
    </li>
  );
}
