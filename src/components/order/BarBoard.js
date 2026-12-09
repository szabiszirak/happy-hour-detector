import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Pult-nézet: csak a szerver által kifizetettnek igazolt rendelések jelennek meg. Elutasításkor automatikus visszatérítés.
import { t as tr, huf, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { usePerformBack } from "./nav";
import { CATEGORY_LABEL } from "../../domain/order/menu";
import { STAFF_STATUS_TEXT } from "../../domain/order/orderState";
import { retryRefund, staffAct, staffSaveMenuItem, staffSetOrderingPaused } from "../../domain/order/service";
import { OrderTiming } from "./OrderTiming";
import { fulfillmentOf, formatDuration } from "../../domain/order/fulfillment";
import { basicDailyStats, businessDay } from "../../domain/order/stats";
import { reopenBlock } from "../../domain/order/service";
const STAFF = DEMO_STAFF;
const REASONS = ["Elfogyott", "Záróra", "Nem tudjuk teljesíteni"];
const time = (ms) => new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
const startOfDay = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
};
export function BarBoard() {
    const { backend } = useBackend();
    const [rejecting, setRejecting] = useState(null);
    const [msg, setMsg] = useState(null);
    const performBack = usePerformBack();
    const unread = backend.store.data.suggestions.filter((x) => x.venueId === DEMO_VENUE.id && !x.readAt).length;
    const data = backend.store.data;
    const venue = data.venues.find((v) => v.id === DEMO_VENUE.id);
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
        const t = setInterval(() => setTick((x) => x + 1), 15000);
        return () => clearInterval(t);
    }, []);
    const daily = basicDailyStats(orders, Date.now());
    const nowDay = businessDay(Date.now());
    const closedToday = orders
        .filter((o) => {
        const f = fulfillmentOf(o);
        return f?.endedAt !== undefined && businessDay(f.endedAt) === nowDay;
    })
        .sort((a, b) => (fulfillmentOf(b).endedAt ?? 0) - (fulfillmentOf(a).endedAt ?? 0));
    const todo = orders
        .filter((o) => o.status === "paid" || o.status === "accepted" || o.status === "ready")
        .sort((a, b) => (fulfillmentOf(a)?.startedAt ?? a.createdAt) - (fulfillmentOf(b)?.startedAt ?? b.createdAt));
    const [lastDone, setLastDone] = useState(null);
    async function complete(o) {
        const r = await staffAct(backend.deps, STAFF, o.id, { kind: "complete" });
        if (r.ok)
            setLastDone(r.order);
        else
            setMsg(tr("Nem sikerült: {p0}", { p0: r.message ?? r.error }));
    }
    async function reopen(o) {
        const r = await staffAct(backend.deps, STAFF, o.id, { kind: "reopen" });
        setLastDone(null);
        setMsg(r.ok ? null : r.error === "undo_window" ? tr("Csak az aznapi (hajnali 6-ig tartó pultos napon) lezárást lehet visszavonni.") : tr("Nem sikerült: {p0}", { p0: r.message ?? r.error }));
    }
    useEffect(() => {
        if (!lastDone)
            return;
        const t = setTimeout(() => setLastDone(null), 8000);
        return () => clearTimeout(t);
    }, [lastDone]);
    async function act(o, a) {
        const r = await staffAct(backend.deps, STAFF, o.id, a);
        setMsg(r.ok ? null : tr("Nem sikerült: {p0}", { p0: r.message ?? r.error }));
    }
    const Card = ({ o }) => {
        const problem = o.status === "attention" || o.status === "refund_failed" || o.status === "refund_pending";
        const canComplete = o.status === "paid" || o.status === "accepted" || o.status === "ready";
        return (_jsxs("div", { className: `ocard led-left ${o.status === "paid" ? "new" : ""} ${problem ? "warn" : ""} ${canComplete ? "with-done" : ""}`, children: [_jsxs("div", { className: "ocard-main", children: [_jsxs("div", { className: "row spread", children: [_jsxs("span", { className: "code", children: ["#", o.pickupCode] }), _jsx("span", { className: "badge", children: o.tableLabel })] }), _jsx(OrderTiming, { order: o }), _jsxs("div", { className: "muted small", children: [time(o.createdAt), " \u00B7 ", huf(o.totalHuf), o.promo && (_jsxs(_Fragment, { children: [" ", "\u00B7 ", _jsxs("span", { className: "badge ok", children: [tr("kód:"), " ", o.promo.code, " \u2212", huf(o.discountHuf)] })] })), problem && (_jsxs(_Fragment, { children: [" ", "\u00B7 ", _jsx("span", { className: "badge warn", children: STAFF_STATUS_TEXT[o.status] ?? o.status })] }))] }), _jsx("ul", { children: o.lines.map((l) => {
                                const refundedLine = o.refunds.some((r) => r.lineItemIds.includes(l.itemId));
                                return (_jsxs("li", { style: refundedLine ? { textDecoration: "line-through", opacity: 0.6 } : undefined, children: [_jsxs("b", { children: [l.qty, " \u00D7"] }), " ", l.name, " ", l.volume && _jsxs("span", { className: "muted small", children: ["(", l.volume, ")"] }), l.note && _jsxs("div", { className: "note", children: ["\u201E", l.note, "\u201D"] })] }, l.itemId + (l.note ?? "")));
                            }) }), o.refunds.length > 0 && (_jsx("div", { className: "small muted", children: o.refunds.map((r, i) => (_jsxs("div", { children: ["\u21A9 ", huf(r.amountHuf), " \u2013 ", tr(r.reason), " ", r.completedAt ? "✓" : r.error ? `(hiba: ${r.error})` : "…"] }, i))) })), _jsxs("div", { className: "acts", children: [(canComplete || o.status === "attention") && (_jsx("button", { className: "btn ghost small soldout-btn", onClick: () => setRejecting(o), children: tr("Elfogyott…") })), o.status === "refund_failed" && (_jsx("button", { className: "btn", onClick: () => retryRefund(backend.deps, STAFF, o.id), children: tr("Visszatérítés újra") }))] })] }), canComplete && (_jsxs("button", { className: "done-btn", onClick: () => complete(o), "aria-label": tr("#{pickupCode} kész", { pickupCode: o.pickupCode }), children: [_jsx("span", { className: "done-check", "aria-hidden": true, children: "\u2713" }), tr("Kész")] }))] }));
    };
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Pult"), sub: venue.name, onBack: () => performBack(backAction({ name: "bar" }, { overlayOpen: !!rejecting }), { closeOverlay: () => setRejecting(null) }), right: _jsxs("label", { className: "switch small", children: [_jsx("input", { type: "checkbox", checked: venue.orderingPaused, onChange: (e) => staffSetOrderingPaused(backend.deps, STAFF, venue.id, e.target.checked) }), _jsxs("span", { className: "hide-sm", children: [tr("Rendelés"), " "] }), tr("szünet")] }) }), _jsxs("main", { className: "wide", children: [_jsxs("div", { className: "row wrap", style: { marginBottom: 12 }, children: [_jsx("a", { className: "btn primary", href: "#/pult/kinalat", children: tr("Kínálat: étlap, képek, akciók, kódok") }), _jsxs("a", { className: "btn", href: "#/pult/visszajelzesek", children: [tr("Visszajelzések"), unread > 0 ? tr(" ({unread} új javaslat)", { unread }) : ""] }), _jsx("a", { className: "btn", href: "#/pult/statisztika", children: tr("Statisztika") }), _jsx("a", { className: "btn", href: "#/qr", children: tr("QR-kódok") })] }), msg && _jsx("div", { className: "error", children: msg }), problems.length > 0 && (_jsxs("div", { className: "card led-left warn", style: { marginBottom: 12 }, children: [_jsx("b", { children: tr("Figyelmet igényel") }), _jsx("p", { className: "muted small", style: { margin: "4px 0 8px" }, children: tr("Eltérő fizetési adat vagy elakadt visszatérítés. Ezeket nem kell kihozni, amíg rendben nincsenek.") }), problems.map((o) => (_jsx(Card, { o: o }, o.id)))] })), _jsxs("section", { className: "todo", "aria-label": tr("Teendő rendelések"), children: [_jsxs("h3", { children: [tr("Teendő"), " ", _jsx("span", { className: "n", children: todo.length }), _jsxs("span", { className: "muted small", children: [" ", tr("· a legrégebben váró van felül")] })] }), todo.map((o) => (_jsx(Card, { o: o }, o.id))), todo.length === 0 && _jsx("div", { className: "muted small empty-todo", children: tr("Nincs teendő rendelés.") })] }), _jsxs("div", { className: "stats today-stats", children: [_jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Mai fizetett rendelés") }), _jsx("b", { children: today.length })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Bevétel (visszatérítés után)") }), _jsx("b", { className: "num", children: huf(gross) })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Platform-jutalék") }), _jsx("b", { className: "num", children: huf(commission) })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Visszatérítve") }), _jsx("b", { className: "num", children: huf(refunded) })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Átlagos átfutás ma") }), _jsx("b", { className: "num", children: daily.avgMs !== undefined ? formatDuration(daily.avgMs) : "–" })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Medián ma") }), _jsx("b", { className: "num", children: daily.medianMs !== undefined ? formatDuration(daily.medianMs) : "–" })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Folyamatban") }), _jsx("b", { className: "num", children: daily.inProgress })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Legrégebben vár") }), _jsx("b", { className: "num", children: daily.oldestWaitingMs !== undefined ? formatDuration(daily.oldestWaitingMs) : "–" })] })] }), _jsxs("details", { className: "card closed-list", style: { marginTop: 16 }, open: closedToday.length > 0 && closedToday.length <= 5, children: [_jsxs("summary", { children: [_jsx("b", { children: tr("Ma lezárt rendelések") }), " ", _jsx("span", { className: "n", children: closedToday.length })] }), closedToday.length === 0 && _jsx("p", { className: "muted small", children: tr("Ma még nincs „Kész”-re vett rendelés.") }), _jsx("p", { className: "muted small", children: tr("A „Kész” a pultos napon (hajnali 6-ig) bármikor visszavonható.") }), _jsx("ul", { className: "closed", children: closedToday.map((o) => (_jsxs("li", { children: [_jsxs("span", { className: "code", children: ["#", o.pickupCode] }), _jsxs("span", { className: "muted small", children: [o.tableLabel, " \u00B7 ", time(fulfillmentOf(o).startedAt), fulfillmentOf(o)?.outcome === "rejected" && tr(" · elutasítva")] }), _jsx(OrderTiming, { order: o }), !reopenBlock(o, Date.now()) && (_jsx("button", { className: "btn ghost small undo-btn", onClick: () => reopen(o), children: tr("↶ Visszavonás") }))] }, o.id))) })] }), _jsxs("details", { className: "card", children: [_jsx("summary", { children: _jsx("b", { children: tr("Étlap – elfogyott tételek") }) }), data.menu
                                .filter((m) => m.venueId === venue.id)
                                .map((m) => (_jsxs("label", { className: "row spread", style: { padding: "6px 0", borderBottom: "1px solid var(--line)" }, children: [_jsxs("span", { children: [m.name, " ", _jsxs("span", { className: "muted small", children: ["\u00B7 ", tr(CATEGORY_LABEL[m.category]), " \u00B7 ", huf(m.priceHuf)] })] }), _jsxs("span", { className: "switch small", children: [_jsx("input", { type: "checkbox", checked: m.available, onChange: (e) => staffSaveMenuItem(backend.deps, STAFF, { ...m, available: e.target.checked }) }), m.available ? "van" : "elfogyott"] })] }, m.id)))] }), _jsxs("details", { className: "card", children: [_jsx("summary", { children: _jsx("b", { children: tr("Demó-eszközök") }) }), _jsx("p", { className: "muted small", children: tr("Hibatűrés kipróbálása: a következő visszatérítést a szimulált Barion visszautasítja.") }), _jsx("button", { className: "btn", onClick: () => ((backend.barion.data.failNextRefund = tr("Barion átmenetileg nem elérhető (szimulált)")), setMsg(tr("A következő visszatérítés hibázni fog."))), children: tr("Következő visszatérítés hibázzon") })] })] }), lastDone && (_jsxs("div", { className: "snackbar", role: "status", children: [_jsxs("span", { children: ["#", lastDone.pickupCode, " ", tr("kész ·"), " ", lastDone.fulfillment?.durationMs !== undefined ? formatDuration(lastDone.fulfillment.durationMs) : ""] }), _jsx("button", { className: "btn ghost small", onClick: () => reopen(lastDone), children: tr("Visszavonás") })] })), rejecting && _jsx(RejectDialog, { order: rejecting, onClose: () => setRejecting(null), onDone: (a) => act(rejecting, a).then(() => setRejecting(null)) })] }));
}
function RejectDialog({ order, onClose, onDone }) {
    const [items, setItems] = useState([]);
    const [reason, setReason] = useState(REASONS[0]);
    const partial = items.length > 0 && items.length < order.lines.length;
    return (_jsx("div", { className: "sheet-bg", onClick: (e) => e.target === e.currentTarget && onClose(), children: _jsxs("div", { className: "sheet", role: "dialog", "aria-modal": "true", "aria-label": tr("Elutasítás"), children: [_jsxs("h2", { children: ["#", order.pickupCode, " ", tr("elutasítása")] }), _jsx("p", { className: "muted small", children: tr("Ha csak egy-két tétel fogyott el, jelöld be őket – a többit kihozod, és csak azok ára jár vissza. Bejelölés nélkül a teljes rendelést elutasítod.") }), order.lines.map((l) => (_jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: items.includes(l.itemId), onChange: (e) => setItems((x) => (e.target.checked ? [...x, l.itemId] : x.filter((i) => i !== l.itemId))) }), _jsxs("span", { children: [l.qty, " \u00D7 ", l.name, " \u2013 ", huf(l.lineTotalHuf)] })] }, l.itemId))), _jsx("div", { className: "chips", children: REASONS.map((r) => (_jsx("button", { className: `chip ${reason === r ? "on" : ""}`, onClick: () => setReason(r), children: tr(r) }, r))) }), _jsxs("div", { className: "row", style: { marginTop: 10 }, children: [_jsx("button", { className: "btn ghost", onClick: onClose, children: tr("Mégse") }), _jsx("button", { className: "btn danger", onClick: () => onDone({ kind: "reject", reason, ...(partial ? { itemIds: items } : {}) }), children: partial ? tr("Kijelöltek elutasítása + visszatérítés") : tr("Teljes rendelés elutasítása + visszatérítés") })] })] }) }));
}
