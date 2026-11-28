// A Barion fizetőoldalát helyettesítő SZIMULÁTOR (csak demó). Élesben itt a valódi Barion Smart Gateway jelenik meg,
// és a fizetés eredményéről a Barion szervere értesíti a mi szerverünket (callback) – nem a vendég böngészője.
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { formatHuf } from "../../domain/order/money";
import { backAction } from "../../domain/order/navigation";
import { cancelPayment, handleBarionCallback } from "../../domain/order/service";
import { usePerformBack } from "./nav";
import { go } from "./route";

export function BarionSim({ paymentId }: { paymentId: string }) {
  const { backend } = useBackend();
  const performBack = usePerformBack();
  const p = backend.barion.data.payments.find((x) => x.id === paymentId);
  const token = guestSession.lastTable();
  const orderId = p?.request.PaymentRequestId ?? guestSession.pendingOrder();

  /** Visszalépés: a szerver megszakítja a rendelést (ha közben nem fizetett), a kosár visszakerül. */
  const cancel = async () => {
    if (orderId) {
      const key = backend.guestKey(orderId);
      if (key) await cancelPayment(backend.deps, orderId, key);
    }
    if (token) guestSession.setCartRaw(token, guestSession.cartRaw(`${token}.pending`));
    guestSession.setPendingOrder(null);
  };
  const onBack = () => performBack(backAction({ name: "sim", paymentId }, { lastTableToken: token }), { cancelPayment: cancel });

  if (!p)
    return (
      <>
        <TopBar title="Fizetés" onBack={() => go(token ? `#/t/${token}` : "#/")} />
        <main>
          <div className="card led-left warn">Ismeretlen fizetés.</div>
        </main>
      </>
    );
  const t = p.request.Transactions[0];
  const toStatus = () => go(p.request.RedirectUrl.replace(/^.*#/, "#"));

  async function finish(outcome: "Succeeded" | "Canceled", callback: boolean) {
    backend.barion.complete(paymentId, outcome);
    if (callback) await handleBarionCallback(backend.deps, { PaymentId: paymentId }); // Barion szerver → mi szerverünk
    if (outcome === "Succeeded" && token) guestSession.setCartRaw(`${token}.pending`, null);
    if (outcome === "Canceled" && token) guestSession.setCartRaw(token, guestSession.cartRaw(`${token}.pending`));
    guestSession.setPendingOrder(null);
    toStatus();
  }

  return (
    <>
      <TopBar title="Fizetés" sub="Barion-szimulátor (a valódi fizetőoldal helyett)" onBack={onBack} />
      <main>
        <div className="sim">
          <h2>Szimulált fizetés – nincs valódi terhelés</h2>
          <p className="muted small">Élesben itt a Barion biztonságos fizetőoldala jelenik meg (bankkártya, Barion-tárca és a Barion által kínált további módok).</p>
          <div className="total">
            <span>Fizetendő</span>
            <span className="num">{formatHuf(t.Total)}</span>
          </div>
          <div className="muted small">Kedvezményezett: a hely Barion-fiókja (demó)</div>
          {t.PayeeTransactions.length > 0 && <div className="muted small">Ebből platform-jutalék a hely felé: {formatHuf(t.PayeeTransactions[0].Total)} (a vendégre nem terhel többletet)</div>}
          <ul className="small">
            {t.Items.map((i, n) => (
              <li key={n}>
                {i.Quantity} × {i.Name} – <span className="num">{formatHuf(i.ItemTotal)}</span>
                {i.Description.includes("kedvezmény") && <span className="muted"> ({i.Description.split(" – ").find((x) => x.startsWith("kedvezmény"))})</span>}
              </li>
            ))}
          </ul>
          <div className="row wrap" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={() => finish("Succeeded", true)}>
              Fizetés (szimulált)
            </button>
            <button className="btn" onClick={() => finish("Succeeded", false)} title="A szerver a vendég állapotlekérdezésekor kérdez rá a Barionra">
              Fizetés – a callback késik
            </button>
            <button className="btn danger" onClick={() => finish("Canceled", true)}>
              Megszakítom
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
