// Vendég állapotoldala: a szerver adja az állapotot (a Barionra is ő kérdez rá) – a böngésző semmit nem igazol.
// Élő lépések időpontokkal, „frissítve X mp-e” jelzés, elutasításnál az ok és a visszatérítés, ismétlés gomb.
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { noticeText, parseCart, serializeCart } from "../../domain/order/cartPersist";
import { freshnessText, guestProgress, isRepeatable, repeatOrder } from "../../domain/order/guestOrders";
import { formatHuf } from "../../domain/order/money";
import { backAction } from "../../domain/order/navigation";
import { getGuestOrder, resolveTable, type GuestOrderView } from "../../domain/order/service";
import { usePerformBack } from "./nav";
import { FeedbackForm } from "./FeedbackForm";
import { go } from "./route";

const PROBLEM_TONE: Record<string, "bad" | "warn" | "ok"> = {
  payment_failed: "bad",
  expired: "bad",
  rejected: "warn",
  refund_pending: "warn",
  refund_failed: "bad",
  attention: "warn",
  refunded: "ok",
};
const time = (ms?: number) => (ms ? new Date(ms).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" }) : "");

export function OrderStatusScreen({ orderId }: { orderId: string }) {
  const { backend, version } = useBackend();
  const [view, setView] = useState<GuestOrderView | null | undefined>(undefined);
  const [loadedAt, setLoadedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const key = backend.guestKey(orderId);
  const performBack = usePerformBack();
  const token = guestSession.lastTable();
  const onBack = () => performBack(backAction({ name: "status", orderId }, { lastTableToken: token }));

  useEffect(() => {
    if (!key) return setView(null);
    let alive = true;
    const load = () =>
      getGuestOrder(backend.deps, orderId, key).then((v) => {
        if (!alive) return;
        setView(v);
        setLoadedAt(Date.now());
      });
    load();
    const t = setInterval(load, 3000); // élesben: időszakos lekérdezés a getOrderFn-en át (a rendelést a kliens nem olvashatja közvetlenül)
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [backend, orderId, key, version]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function orderAgain(v: GuestOrderView) {
    if (!token) return;
    const info = await resolveTable(backend.deps, token);
    if (!info) return go("#/");
    const saved = parseCart(guestSession.cartRaw(token));
    const r = repeatOrder(saved.lines, v.lines, info.menu);
    guestSession.setCartRaw(token, serializeCart(r.cart, info.menu, saved.code));
    guestSession.putNotices(token, r.notices.map(noticeText));
    go(`#/t/${token}${r.added > 0 ? "?kosar" : ""}`);
  }

  if (view === undefined) return <TopBar title="Rendelésed" sub="Betöltés…" onBack={onBack} />;
  if (view === null)
    return (
      <>
        <TopBar title="Rendelésed" onBack={onBack} />
        <main>
          <div className="card led-left warn">Ezt a rendelést ezen az eszközön nem találjuk.</div>
        </main>
      </>
    );
  const p = guestProgress(view.status, view.timeline);
  const tone = p.problem ? PROBLEM_TONE[p.problem.status] ?? "warn" : null;
  return (
    <>
      <TopBar title="Rendelésed" sub={view.tableLabel} onBack={onBack} />
      <main>
        <div className={`card pickup ${tone === "bad" ? "bad" : ""}`}>
          <div className="muted small">Átvételi kód</div>
          <div className="code">{view.pickupCode}</div>
          <div className={`${view.status === "pending_payment" ? "pulse" : ""}`} style={{ fontSize: 18, fontWeight: 700, marginTop: 6 }} role="status" aria-live="polite">
            {view.statusText}
          </div>
          <ol className="progress" aria-label="A rendelés lépései">
            {p.steps.map((s) => (
              <li key={s.key} className={s.state}>
                <span className="dot" aria-hidden="true" />
                <span className="lbl">{s.label}</span>
                <span className="tm">{s.state === "current" ? "…" : time(s.at)}</span>
              </li>
            ))}
          </ol>
          {p.problem && (
            <div className={`problem ${tone}`}>
              <b>{view.statusText}</b>
              {p.problem.at ? <span className="muted small"> · {time(p.problem.at)}</span> : null}
              {p.problem.note && <div className="small">A pult üzenete: „{p.problem.note}”</div>}
              {view.refundedHuf > 0 && <div className="small">Visszatérítve: {formatHuf(view.refundedHuf)}</div>}
            </div>
          )}
          <div className="muted small fresh" aria-live="off">
            ● {freshnessText(loadedAt, now)}
          </div>
        </div>
        <div className="card">
          {view.lines.map((l) => (
            <div key={l.itemId + (l.note ?? "")} className="row spread" style={{ padding: "4px 0" }}>
              <span>
                {l.qty} × {l.name}
                {l.note && <span className="muted small"> – {l.note}</span>}
              </span>
              <span className="num">
                {l.discountHuf ? <s className="muted small">{formatHuf(l.unitPriceHuf * l.qty)} </s> : null}
                {formatHuf(l.lineTotalHuf)}
              </span>
            </div>
          ))}
          {view.discountHuf > 0 && (
            <div className="row spread muted" style={{ padding: "4px 0" }}>
              <span>Kedvezmény ({view.promoCode})</span>
              <span className="num">−{formatHuf(view.discountHuf)}</span>
            </div>
          )}
          {view.tipHuf > 0 && (
            <div className="row spread muted" style={{ padding: "4px 0" }}>
              <span>Borravaló</span>
              <span className="num">{formatHuf(view.tipHuf)}</span>
            </div>
          )}
          <div className="total">
            <span>Fizetve</span>
            <span className="num">{view.status === "pending_payment" || view.status === "payment_failed" || view.status === "expired" ? "–" : formatHuf(view.totalHuf)}</span>
          </div>
          {view.refundedHuf > 0 && !p.problem && (
            <div className="row spread" style={{ color: "var(--primary-text)" }}>
              <span>Visszatérítve</span>
              <span className="num">{formatHuf(view.refundedHuf)}</span>
            </div>
          )}
        </div>
        {key && <FeedbackForm orderId={view.id} guestKey={key} />}
        {token && (
          <div className="row wrap" style={{ marginBottom: 10 }}>
            {isRepeatable(view.status) && (
              <button className="btn primary" style={{ flex: 1 }} onClick={() => orderAgain(view)}>
                Ugyanezt még egyszer
              </button>
            )}
            <a className="btn" href={`#/t/${token}`} style={{ flex: 1, textAlign: "center", textDecoration: "none" }}>
              Rendelnék mást
            </a>
          </div>
        )}
        <p className="muted small">A fizetés eredményét a szerver a Barionnál ellenőrzi; ez az oldal magától frissül.</p>
      </main>
    </>
  );
}
