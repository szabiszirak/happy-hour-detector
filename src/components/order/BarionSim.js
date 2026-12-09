import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A Barion fizetőoldalát helyettesítő SZIMULÁTOR (csak demó). Élesben itt a valódi Barion Smart Gateway jelenik meg,
// és a fizetés eredményéről a Barion szervere értesíti a mi szerverünket (callback) – nem a vendég böngészője.
import { Fx } from "../Price";
import { t as tr, huf } from "../../i18n";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { backAction } from "../../domain/order/navigation";
import { cancelPayment, handleBarionCallback } from "../../domain/order/service";
import { usePerformBack } from "./nav";
import { go } from "./route";
export function BarionSim({ paymentId }) {
    const { backend } = useBackend();
    const performBack = usePerformBack();
    const p = backend.barion.data.payments.find((x) => x.id === paymentId);
    const token = guestSession.lastTable();
    const orderId = p?.request.PaymentRequestId ?? guestSession.pendingOrder();
    /** Visszalépés: a szerver megszakítja a rendelést (ha közben nem fizetett), a kosár visszakerül. */
    const cancel = async () => {
        if (orderId) {
            const key = backend.guestKey(orderId);
            if (key)
                await cancelPayment(backend.deps, orderId, key);
        }
        if (token)
            guestSession.setCartRaw(token, guestSession.cartRaw(`${token}.pending`));
        guestSession.setPendingOrder(null);
    };
    const onBack = () => performBack(backAction({ name: "sim", paymentId }, { lastTableToken: token }), { cancelPayment: cancel });
    if (!p)
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Fizetés"), onBack: () => go(token ? `#/t/${token}` : "#/") }), _jsx("main", { children: _jsx("div", { className: "card led-left warn", children: tr("Ismeretlen fizetés.") }) })] }));
    const t = p.request.Transactions[0];
    const toStatus = () => go(p.request.RedirectUrl.replace(/^.*#/, "#"));
    async function finish(outcome, callback) {
        backend.barion.complete(paymentId, outcome);
        if (callback)
            await handleBarionCallback(backend.deps, { PaymentId: paymentId }); // Barion szerver → mi szerverünk
        if (outcome === "Succeeded" && token)
            guestSession.setCartRaw(`${token}.pending`, null);
        if (outcome === "Canceled" && token)
            guestSession.setCartRaw(token, guestSession.cartRaw(`${token}.pending`));
        guestSession.setPendingOrder(null);
        toStatus();
    }
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Fizetés"), sub: tr("Barion-szimulátor (a valódi fizetőoldal helyett)"), onBack: onBack }), _jsx("main", { children: _jsxs("div", { className: "sim", children: [_jsx("h2", { children: tr("Szimulált fizetés – nincs valódi terhelés") }), _jsx("p", { className: "muted small", children: tr("Élesben itt a Barion biztonságos fizetőoldala jelenik meg (bankkártya, Barion-tárca és a Barion által kínált további módok).") }), _jsxs("div", { className: "total", children: [_jsx("span", { children: tr("Fizetendő") }), _jsxs("span", { className: "num price-stack", children: [huf(t.Total), _jsx(Fx, { huf: t.Total })] })] }), _jsx("div", { className: "muted small", children: tr("Kedvezményezett: a hely Barion-fiókja (demó)") }), t.PayeeTransactions.length > 0 && _jsxs("div", { className: "muted small", children: [tr("Ebből platform-jutalék a hely felé:"), " ", huf(t.PayeeTransactions[0].Total), " ", tr("(a vendégre nem terhel többletet)")] }), _jsx("ul", { className: "small", children: t.Items.map((i, n) => (_jsxs("li", { children: [i.Quantity, " \u00D7 ", i.Name, " \u2013 ", _jsx("span", { className: "num", children: huf(i.ItemTotal) }), i.Description.includes(tr("kedvezmény")) && _jsxs("span", { className: "muted", children: [" (", i.Description.split(" – ").find((x) => x.startsWith(tr("kedvezmény"))), ")"] })] }, n))) }), _jsxs("div", { className: "row wrap", style: { marginTop: 14 }, children: [_jsx("button", { className: "btn primary", onClick: () => finish("Succeeded", true), children: tr("Fizetés (szimulált)") }), _jsx("button", { className: "btn", onClick: () => finish("Succeeded", false), title: tr("A szerver a vendég állapotlekérdezésekor kérdez rá a Barionra"), children: tr("Fizetés – a callback késik") }), _jsx("button", { className: "btn danger", onClick: () => finish("Canceled", true), children: tr("Megszakítom") })] })] }) })] }));
}
