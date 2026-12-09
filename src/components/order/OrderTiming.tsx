// Pult: átfutási idő a rendelés kártyáján (élő számláló vagy a rögzített érték) + ⓘ részletek.
// Csak a személyzet felületén jelenik meg – a vendég nézete ezt az adatot meg sem kapja.
import { t as tr, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { elapsedMs, formatClock, formatDuration, fulfillmentOf, isTimingRunning, phaseDurations } from "../../domain/order/fulfillment";
import type { Order } from "../../domain/order/types";

const clock = (ms: number) => new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Másodpercenként frissülő „most” – csak amíg fut a mérés. */
function useTick(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function OrderTiming({ order }: { order: Pick<Order, "fulfillment" | "timeline" | "pickupCode"> }) {
  const f = fulfillmentOf(order);
  const running = isTimingRunning(f);
  const now = useTick(running);
  const [open, setOpen] = useState(false);
  if (!f) return null;
  const ms = elapsedMs(f, now) ?? 0;
  const ph = phaseDurations(f);
  const label = running ? formatClock(ms) : f.outcome === "rejected" ? tr("{p0} (elutasítva)", { p0: formatDuration(ms) }) : formatDuration(ms);
  return (
    <div className="timing">
      <span className={`timer ${running ? "running" : "done"}`} title={running ? tr("Eltelt idő a fizetés óta") : tr("Átfutási idő (fizetés → Kész)")}>
        ⏱ <span className="num">{label}</span>
      </span>
      <button
        className="info-btn"
        aria-expanded={open}
        aria-label={tr("#{pickupCode} átfutási idejének részletei", { pickupCode: order.pickupCode })}
        onClick={() => setOpen(!open)}
      >
        i
      </button>
      {open && (
        <div className="timing-detail" role="note">
          <div className="row spread">
            <span>{tr("Megjelent a pulton (fizetve)")}</span>
            <b className="num">{clock(f.startedAt)}</b>
          </div>
          {f.acceptedAt !== undefined && (
            <div className="row spread">
              <span>{tr("Elfogadva")}</span>
              <span className="num">
                {clock(f.acceptedAt)} <span className="muted">(+{formatDuration(ph.waitMs ?? 0)})</span>
              </span>
            </div>
          )}
          {f.endedAt !== undefined && (
            <div className="row spread">
              <span>{f.outcome === "rejected" ? tr("Elutasítva") : tr("Kész")}</span>
              <span className="num">
                {clock(f.endedAt)}
                {ph.prepMs !== undefined && <span className="muted">{" "}{tr("(készítés")}{" "}{formatDuration(ph.prepMs)})</span>}
              </span>
            </div>
          )}
          {f.servedAt !== undefined && (
            <div className="row spread">
              <span>{tr("Kihozva")}</span>
              <span className="num">
                {clock(f.servedAt)} <span className="muted">(+{formatDuration(ph.deliveryMs ?? 0)})</span>
              </span>
            </div>
          )}
          <div className="row spread total">
            <span>{running ? "Eddig eltelt" : tr("Teljes átfutási idő")}</span>
            <b className="num">{formatDuration(ms)}</b>
          </div>
          {f.clockSkew && <div className="muted small">{tr("Óraeltérés miatt 0-nak vettük.")}</div>}
          <div className="muted small">{tr("A mérés a fizetés igazolásától a „Kész” gombig tart.")}</div>
        </div>
      )}
    </div>
  );
}
