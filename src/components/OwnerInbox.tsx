// Kocsmáros értesítési központ: csengő a fejlécben (olvasatlan számmal) + lista. Csak az appon belül.
import { t as tr } from "../i18n";
import { useMemo, useState } from "react";
import { ownerNotices, unreadNotices, type OwnerNoticeKind } from "../domain/ownerInbox";
import { timeAgo } from "../domain/reports";
import type { OwnerIndex } from "../domain/ownership";
import type { Place, Report } from "../domain/types";
import type { PriceProposal } from "../domain/priceProposals";
import type { PendingWebsiteUpdate } from "../domain/websiteUpdate";

const ICON: Record<OwnerNoticeKind, string> = { website_update: "🌐", price_proposal: "💸", proposal_reminder: "⏰", guest_report: "💬", stale_prices: "⏳", no_prices: "🍺" };

const seenKey = (uid: string) => `hhd.ownerInboxSeen.${uid}`;
function readSeen(uid: string): number {
  try {
    return Number(localStorage.getItem(seenKey(uid))) || 0;
  } catch {
    return 0;
  }
}
function writeSeen(uid: string, t: number) {
  try {
    localStorage.setItem(seenKey(uid), String(t));
  } catch {
    /* privát mód: csak erre a munkamenetre */
  }
}

export function OwnerInbox(props: { uid: string; owners: OwnerIndex; places: Place[]; reports: Report[]; proposals: PriceProposal[]; websiteUpdates: Record<string, PendingWebsiteUpdate>; now: number; onOpenPlace: (id: string) => void }) {
  const { uid, owners, places, reports, proposals, websiteUpdates, now, onOpenPlace } = props;
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(() => readSeen(uid));
  const notices = useMemo(() => ownerNotices({ uid, owners, places, reports, proposals, websiteUpdates, now }), [uid, owners, places, reports, proposals, websiteUpdates, now]);
  const unread = unreadNotices(notices, seenAt);

  const toggle = () => {
    if (!open) {
      // a megnyitáskor láthatóvá vált értesítések olvasottak lesznek (a kiemelés a panelen még látszik)
      const latest = Math.max(seenAt, ...notices.map((n) => n.at));
      writeSeen(uid, latest);
      setTimeout(() => setSeenAt(latest), 4000);
    }
    setOpen((o) => !o);
  };

  return (
    <>
      <button className="inbox-btn" onClick={toggle} aria-label={unread ? tr("Értesítések ({unread} új)", { unread }) : tr("Értesítések")} title={tr("Kocsmáros értesítések")}>
        🔔{unread > 0 && <span className="inbox-count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet inbox" role="dialog" aria-label={tr("Kocsmáros értesítések")} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h2>{tr("Értesítések")}</h2>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label={tr("Bezárás")}>
                ✕
              </button>
            </div>
            {notices.length === 0 && <p className="empty">{tr("Nincs teendő – minden rendben a helyeidnél.")}</p>}
            <ul className="inbox-list">
              {notices.map((n) => (
                <li key={n.id} className={n.at > seenAt ? "new" : ""}>
                  <button
                    onClick={() => {
                      setOpen(false);
                      onOpenPlace(n.placeId);
                    }}
                  >
                    <span className="inbox-icon">{ICON[n.kind]}</span>
                    <span>
                      <strong>{tr(n.title)}</strong>
                      <span className="muted small block">
                        {n.placeName} · {n.at ? timeAgo(n.at, now) : ""}
                      </span>
                      <span className="small block">{n.body}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
