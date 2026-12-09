import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Vendég állapotoldala: a szerver adja az állapotot (a Barionra is ő kérdez rá) – a böngésző semmit nem igazol.
// Élő lépések időpontokkal, „frissítve X mp-e” jelzés, elutasításnál az ok és a visszatérítés, ismétlés gomb.
import { Fx } from "../Price";
import { t as tr, huf, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { noticeText, parseCart, serializeCart } from "../../domain/order/cartPersist";
import { freshnessText, guestProgress, isRepeatable, repeatOrder } from "../../domain/order/guestOrders";
import { backAction } from "../../domain/order/navigation";
import { getGuestOrder, resolveTable } from "../../domain/order/service";
import { usePerformBack } from "./nav";
import { FeedbackForm } from "./FeedbackForm";
import { go } from "./route";
const PROBLEM_TONE = {
    payment_failed: "bad",
    expired: "bad",
    rejected: "warn",
    refund_pending: "warn",
    refund_failed: "bad",
    attention: "warn",
    refunded: "ok",
};
const time = (ms) => (ms ? new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }) : "");
export function OrderStatusScreen({ orderId }) {
    const { backend, version } = useBackend();
    const [view, setView] = useState(undefined);
    const [loadedAt, setLoadedAt] = useState(Date.now());
    const [now, setNow] = useState(Date.now());
    const key = backend.guestKey(orderId);
    const performBack = usePerformBack();
    const token = guestSession.lastTable();
    const onBack = () => performBack(backAction({ name: "status", orderId }, { lastTableToken: token }));
    useEffect(() => {
        if (!key)
            return setView(null);
        let alive = true;
        const load = () => getGuestOrder(backend.deps, orderId, key).then((v) => {
            if (!alive)
                return;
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
    async function orderAgain(v) {
        if (!token)
            return;
        const info = await resolveTable(backend.deps, token);
        if (!info)
            return go("#/");
        const saved = parseCart(guestSession.cartRaw(token));
        const r = repeatOrder(saved.lines, v.lines, info.menu);
        guestSession.setCartRaw(token, serializeCart(r.cart, info.menu, saved.code));
        guestSession.putNotices(token, r.notices.map(noticeText));
        go(`#/t/${token}${r.added > 0 ? "?kosar" : ""}`);
    }
    if (view === undefined)
        return _jsx(TopBar, { title: tr("Rendelésed"), sub: tr("Betöltés…"), onBack: onBack });
    if (view === null)
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Rendelésed"), onBack: onBack }), _jsx("main", { children: _jsx("div", { className: "card led-left warn", children: tr("Ezt a rendelést ezen az eszközön nem találjuk.") }) })] }));
    const p = guestProgress(view.status, view.timeline);
    const tone = p.problem ? PROBLEM_TONE[p.problem.status] ?? "warn" : null;
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Rendelésed"), sub: view.tableLabel, onBack: onBack }), _jsxs("main", { children: [_jsxs("div", { className: `card pickup ${tone === "bad" ? "bad" : ""}`, children: [_jsx("div", { className: "muted small", children: tr("Átvételi kód") }), _jsx("div", { className: "code", children: view.pickupCode }), _jsx("div", { className: `${view.status === "pending_payment" ? "pulse" : ""}`, style: { fontSize: 18, fontWeight: 700, marginTop: 6 }, role: "status", "aria-live": "polite", children: view.statusText }), _jsx("ol", { className: "progress", "aria-label": tr("A rendelés lépései"), children: p.steps.map((s) => (_jsxs("li", { className: s.state, children: [_jsx("span", { className: "dot", "aria-hidden": "true" }), _jsx("span", { className: "lbl", children: tr(s.label) }), _jsx("span", { className: "tm", children: s.state === "current" ? "…" : time(s.at) })] }, s.key))) }), p.problem && (_jsxs("div", { className: `problem ${tone}`, children: [_jsx("b", { children: view.statusText }), p.problem.at ? _jsxs("span", { className: "muted small", children: [" \u00B7 ", time(p.problem.at)] }) : null, p.problem.note && _jsxs("div", { className: "small", children: [tr("A pult üzenete: „"), p.problem.note, "\u201D"] }), view.refundedHuf > 0 && _jsxs("div", { className: "small", children: [tr("Visszatérítve:"), " ", huf(view.refundedHuf)] })] })), _jsxs("div", { className: "muted small fresh", "aria-live": "off", children: ["\u25CF ", freshnessText(loadedAt, now)] })] }), _jsxs("div", { className: "card", children: [view.lines.map((l) => (_jsxs("div", { className: "row spread", style: { padding: "4px 0" }, children: [_jsxs("span", { children: [l.qty, " \u00D7 ", l.name, l.note && _jsxs("span", { className: "muted small", children: [" \u2013 ", l.note] })] }), _jsxs("span", { className: "num", children: [l.discountHuf ? _jsxs("s", { className: "muted small", children: [huf(l.unitPriceHuf * l.qty), " "] }) : null, huf(l.lineTotalHuf)] })] }, l.itemId + (l.note ?? "")))), view.discountHuf > 0 && (_jsxs("div", { className: "row spread muted", style: { padding: "4px 0" }, children: [_jsxs("span", { children: [tr("Kedvezmény ("), view.promoCode, ")"] }), _jsxs("span", { className: "num", children: ["\u2212", huf(view.discountHuf)] })] })), view.tipHuf > 0 && (_jsxs("div", { className: "row spread muted", style: { padding: "4px 0" }, children: [_jsx("span", { children: tr("Borravaló") }), _jsx("span", { className: "num", children: huf(view.tipHuf) })] })), _jsxs("div", { className: "total", children: [_jsx("span", { children: tr("Fizetve") }), _jsxs("span", { className: "num price-stack", children: [view.status === "pending_payment" || view.status === "payment_failed" || view.status === "expired" ? "–" : huf(view.totalHuf), view.status !== "pending_payment" && view.status !== "payment_failed" && view.status !== "expired" && _jsx(Fx, { huf: view.totalHuf })] })] }), view.refundedHuf > 0 && !p.problem && (_jsxs("div", { className: "row spread", style: { color: "var(--primary-text)" }, children: [_jsx("span", { children: tr("Visszatérítve") }), _jsx("span", { className: "num", children: huf(view.refundedHuf) })] }))] }), key && _jsx(FeedbackForm, { orderId: view.id, guestKey: key }), token && (_jsxs("div", { className: "row wrap", style: { marginBottom: 10 }, children: [isRepeatable(view.status) && (_jsx("button", { className: "btn primary", style: { flex: 1 }, onClick: () => orderAgain(view), children: tr("Ugyanezt még egyszer") })), _jsx("a", { className: "btn", href: `#/t/${token}`, style: { flex: 1, textAlign: "center", textDecoration: "none" }, children: tr("Rendelnék mást") })] })), _jsx("p", { className: "muted small", children: tr("A fizetés eredményét a szerver a Barionnál ellenőrzi; ez az oldal magától frissül.") })] })] }));
}
