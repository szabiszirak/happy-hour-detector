// Pult-nézet: csak a szerver által kifizetettnek igazolt rendelések jelennek meg. Elutasításkor automatikus visszatérítés.
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { usePerformBack } from "./nav";
import { CATEGORY_LABEL } from "../../domain/order/menu";
import { formatHuf } from "../../domain/order/money";
import { STAFF_STATUS_TEXT } from "../../domain/order/orderState";
import { retryRefund, staffAct, staffSaveMenuItem, staffSetOrderingPaused, type StaffAction } from "../../domain/order/service";
import type { Order } from "../../domain/order/types";
import { OrderTiming } from "./OrderTiming";
import { fulfillmentOf, formatDuration } from "../../domain/order/fulfillment";
import { basicDailyStats, businessDay } from "../../domain/order/stats";
import { reopenBlock } from "../../domain/order/service";

const STAFF = DEMO_STAFF;
const REASONS = ["Elfogyott", "Záróra", "Nem tudjuk teljesíteni"];
const time = (ms: number) => new Date(ms).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });
const startOfDay = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function BarBoard() {
  const { backend } = useBackend();
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const performBack = usePerformBack();
  const unread = backend.store.data.suggestions.filter((x) => x.venueId === DEMO_VENUE.id && !x.readAt).length;
  const data = backend.store.data;
  const venue = data.venues.find((v) => v.id === DEMO_VENUE.id)!;
  const orders = data.orders.filter((o) => o.venueId === venue.id).sort((a, b) => a.createdAt - b.createdAt);
  const problems = orders.filter((o) => o.status === "attention" || o.status === "refund_failed" || o.status === "refund_pending");

  const today = orders.filter((o) => o.createdAt >= startOfDay() && o.payment?.barionStatus === "Succeeded");
  const refunded = today.reduce((s, o) => s + o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + r.amountHuf, 0), 0);
  const gross = today.reduce((s, o) => s + o.totalHuf, 0) - refunded;
  // jutalék a visszatérített részek jóváírása után
  const commission = today.reduce((s, o) => s + o.fee.platformCommissionHuf - o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + (r.commissionReversalHuf ?? 0), 0), 0);

  // a „folyamatban / legrégebben vár” értékekhez 15 másodpercenként újraszámolunk
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 15_000);
    return () => clearInterval(t);
  }, []);
  const daily = basicDailyStats(orders, Date.now());
  const nowDay = businessDay(Date.now());
  const closedToday = orders
    .filter((o) => {
      const f = fulfillmentOf(o);
      return f?.endedAt !== undefined && businessDay(f.endedAt) === nowDay;
    })
    .sort((a, b) => (fulfillmentOf(b)!.endedAt ?? 0) - (fulfillmentOf(a)!.endedAt ?? 0));
  const todo = orders
    .filter((o) => o.status === "paid" || o.status === "accepted" || o.status === "ready")
    .sort((a, b) => (fulfillmentOf(a)?.startedAt ?? a.createdAt) - (fulfillmentOf(b)?.startedAt ?? b.createdAt));

  const [lastDone, setLastDone] = useState<Order | null>(null);
  async function complete(o: Order) {
    const r = await staffAct(backend.deps, STAFF, o.id, { kind: "complete" });
    if (r.ok) setLastDone(r.order);
    else setMsg(`Nem sikerült: ${r.message ?? r.error}`);
  }
  async function reopen(o: Order) {
    const r = await staffAct(backend.deps, STAFF, o.id, { kind: "reopen" });
    setLastDone(null);
    setMsg(r.ok ? null : r.error === "undo_window" ? "Csak az aznapi (hajnali 6-ig tartó pultos napon) lezárást lehet visszavonni." : `Nem sikerült: ${r.message ?? r.error}`);
  }
  useEffect(() => {
    if (!lastDone) return;
    const t = setTimeout(() => setLastDone(null), 8000);
    return () => clearTimeout(t);
  }, [lastDone]);

  async function act(o: Order, a: StaffAction) {
    const r = await staffAct(backend.deps, STAFF, o.id, a);
    setMsg(r.ok ? null : `Nem sikerült: ${r.message ?? r.error}`);
  }

  const Card = ({ o }: { o: Order }) => {
    const problem = o.status === "attention" || o.status === "refund_failed" || o.status === "refund_pending";
    const canComplete = o.status === "paid" || o.status === "accepted" || o.status === "ready";
    return (
      <div className={`ocard led-left ${o.status === "paid" ? "new" : ""} ${problem ? "warn" : ""} ${canComplete ? "with-done" : ""}`}>
        <div className="ocard-main">
          <div className="row spread">
            <span className="code">#{o.pickupCode}</span>
            <span className="badge">{o.tableLabel}</span>
          </div>
          <OrderTiming order={o} />
          <div className="muted small">
            {time(o.createdAt)} · {formatHuf(o.totalHuf)}
            {o.promo && (
              <>
                {" "}
                · <span className="badge ok">kód: {o.promo.code} −{formatHuf(o.discountHuf)}</span>
              </>
            )}
            {problem && (
              <>
                {" "}
                · <span className="badge warn">{STAFF_STATUS_TEXT[o.status] ?? o.status}</span>
              </>
            )}
          </div>
          <ul>
            {o.lines.map((l) => {
              const refundedLine = o.refunds.some((r) => r.lineItemIds.includes(l.itemId));
              return (
                <li key={l.itemId + (l.note ?? "")} style={refundedLine ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>
                  <b>{l.qty} ×</b> {l.name} {l.volume && <span className="muted small">({l.volume})</span>}
                  {l.note && <div className="note">„{l.note}”</div>}
                </li>
              );
            })}
          </ul>
          {o.refunds.length > 0 && (
            <div className="small muted">
              {o.refunds.map((r, i) => (
                <div key={i}>
                  ↩ {formatHuf(r.amountHuf)} – {r.reason} {r.completedAt ? "✓" : r.error ? `(hiba: ${r.error})` : "…"}
                </div>
              ))}
            </div>
          )}
          <div className="acts">
            {(canComplete || o.status === "attention") && (
              <button className="btn ghost small soldout-btn" onClick={() => setRejecting(o)}>
                Elfogyott…
              </button>
            )}
            {o.status === "refund_failed" && (
              <button className="btn" onClick={() => retryRefund(backend.deps, STAFF, o.id)}>
                Visszatérítés újra
              </button>
            )}
          </div>
        </div>
        {canComplete && (
          <button className="done-btn" onClick={() => complete(o)} aria-label={`#${o.pickupCode} kész`}>
            <span className="done-check" aria-hidden>
              ✓
            </span>
            Kész
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <TopBar
        title="Pult"
        sub={venue.name}
        onBack={() => performBack(backAction({ name: "bar" }, { overlayOpen: !!rejecting }), { closeOverlay: () => setRejecting(null) })}
        right={
          <label className="switch small">
            <input type="checkbox" checked={venue.orderingPaused} onChange={(e) => staffSetOrderingPaused(backend.deps, STAFF, venue.id, e.target.checked)} />
            <span className="hide-sm">Rendelés </span>szünet
          </label>
        }
      />
      <main className="wide">
        <div className="row wrap" style={{ marginBottom: 12 }}>
          <a className="btn primary" href="#/pult/kinalat">
            Kínálat: étlap, képek, akciók, kódok
          </a>
          <a className="btn" href="#/pult/visszajelzesek">
            Visszajelzések{unread > 0 ? ` (${unread} új javaslat)` : ""}
          </a>
          <a className="btn" href="#/pult/statisztika">
            Statisztika
          </a>
          <a className="btn" href="#/qr">
            QR-kódok
          </a>
        </div>
        {msg && <div className="error">{msg}</div>}
        {problems.length > 0 && (
          <div className="card led-left warn" style={{ marginBottom: 12 }}>
            <b>Figyelmet igényel</b>
            <p className="muted small" style={{ margin: "4px 0 8px" }}>
              Eltérő fizetési adat vagy elakadt visszatérítés. Ezeket nem kell kihozni, amíg rendben nincsenek.
            </p>
            {problems.map((o) => (
              <Card key={o.id} o={o} />
            ))}
          </div>
        )}
        <section className="todo" aria-label="Teendő rendelések">
          <h3>
            Teendő <span className="n">{todo.length}</span>
            <span className="muted small"> · a legrégebben váró van felül</span>
          </h3>
          {todo.map((o) => (
            <Card key={o.id} o={o} />
          ))}
          {todo.length === 0 && <div className="muted small empty-todo">Nincs teendő rendelés.</div>}
        </section>

        <div className="stats today-stats">
          <div className="stat">
            <span className="muted small">Mai fizetett rendelés</span>
            <b>{today.length}</b>
          </div>
          <div className="stat">
            <span className="muted small">Bevétel (visszatérítés után)</span>
            <b className="num">{formatHuf(gross)}</b>
          </div>
          <div className="stat">
            <span className="muted small">Platform-jutalék</span>
            <b className="num">{formatHuf(commission)}</b>
          </div>
          <div className="stat">
            <span className="muted small">Visszatérítve</span>
            <b className="num">{formatHuf(refunded)}</b>
          </div>
          <div className="stat">
            <span className="muted small">Átlagos átfutás ma</span>
            <b className="num">{daily.avgMs !== undefined ? formatDuration(daily.avgMs) : "–"}</b>
          </div>
          <div className="stat">
            <span className="muted small">Medián ma</span>
            <b className="num">{daily.medianMs !== undefined ? formatDuration(daily.medianMs) : "–"}</b>
          </div>
          <div className="stat">
            <span className="muted small">Folyamatban</span>
            <b className="num">{daily.inProgress}</b>
          </div>
          <div className="stat">
            <span className="muted small">Legrégebben vár</span>
            <b className="num">{daily.oldestWaitingMs !== undefined ? formatDuration(daily.oldestWaitingMs) : "–"}</b>
          </div>
        </div>
        <details className="card closed-list" style={{ marginTop: 16 }} open={closedToday.length > 0 && closedToday.length <= 5}>
          <summary>
            <b>Ma lezárt rendelések</b> <span className="n">{closedToday.length}</span>
          </summary>
          {closedToday.length === 0 && <p className="muted small">Ma még nincs „Kész”-re vett rendelés.</p>}
          <p className="muted small">A „Kész” a pultos napon (hajnali 6-ig) bármikor visszavonható.</p>
          <ul className="closed">
            {closedToday.map((o) => (
              <li key={o.id}>
                <span className="code">#{o.pickupCode}</span>
                <span className="muted small">
                  {o.tableLabel} · {time(fulfillmentOf(o)!.startedAt)}
                  {fulfillmentOf(o)?.outcome === "rejected" && " · elutasítva"}
                </span>
                <OrderTiming order={o} />
                {!reopenBlock(o, Date.now()) && (
                  <button className="btn ghost small undo-btn" onClick={() => reopen(o)}>
                    ↶ Visszavonás
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>

        <details className="card">
          <summary>
            <b>Étlap – elfogyott tételek</b>
          </summary>
          {data.menu
            .filter((m) => m.venueId === venue.id)
            .map((m) => (
              <label key={m.id} className="row spread" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                <span>
                  {m.name} <span className="muted small">· {CATEGORY_LABEL[m.category]} · {formatHuf(m.priceHuf)}</span>
                </span>
                <span className="switch small">
                  <input type="checkbox" checked={m.available} onChange={(e) => staffSaveMenuItem(backend.deps, STAFF, { ...m, available: e.target.checked })} />
                  {m.available ? "van" : "elfogyott"}
                </span>
              </label>
            ))}
        </details>
        <details className="card">
          <summary>
            <b>Demó-eszközök</b>
          </summary>
          <p className="muted small">Hibatűrés kipróbálása: a következő visszatérítést a szimulált Barion visszautasítja.</p>
          <button className="btn" onClick={() => ((backend.barion.data.failNextRefund = "Barion átmenetileg nem elérhető (szimulált)"), setMsg("A következő visszatérítés hibázni fog."))}>
            Következő visszatérítés hibázzon
          </button>
        </details>
      </main>
      {lastDone && (
        <div className="snackbar" role="status">
          <span>
            #{lastDone.pickupCode} kész · {lastDone.fulfillment?.durationMs !== undefined ? formatDuration(lastDone.fulfillment.durationMs) : ""}
          </span>
          <button className="btn ghost small" onClick={() => reopen(lastDone)}>
            Visszavonás
          </button>
        </div>
      )}
      {rejecting && <RejectDialog order={rejecting} onClose={() => setRejecting(null)} onDone={(a) => act(rejecting, a).then(() => setRejecting(null))} />}
    </>
  );
}

function RejectDialog({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (a: StaffAction) => void }) {
  const [items, setItems] = useState<string[]>([]);
  const [reason, setReason] = useState(REASONS[0]);
  const partial = items.length > 0 && items.length < order.lines.length;
  return (
    <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Elutasítás">
        <h2>#{order.pickupCode} elutasítása</h2>
        <p className="muted small">Ha csak egy-két tétel fogyott el, jelöld be őket – a többit kihozod, és csak azok ára jár vissza. Bejelölés nélkül a teljes rendelést elutasítod.</p>
        {order.lines.map((l) => (
          <label className="check" key={l.itemId}>
            <input type="checkbox" checked={items.includes(l.itemId)} onChange={(e) => setItems((x) => (e.target.checked ? [...x, l.itemId] : x.filter((i) => i !== l.itemId)))} />
            <span>
              {l.qty} × {l.name} – {formatHuf(l.lineTotalHuf)}
            </span>
          </label>
        ))}
        <div className="chips">
          {REASONS.map((r) => (
            <button key={r} className={`chip ${reason === r ? "on" : ""}`} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={onClose}>
            Mégse
          </button>
          <button className="btn danger" onClick={() => onDone({ kind: "reject", reason, ...(partial ? { itemIds: items } : {}) })}>
            {partial ? "Kijelöltek elutasítása + visszatérítés" : "Teljes rendelés elutasítása + visszatérítés"}
          </button>
        </div>
      </div>
    </div>
  );
}
