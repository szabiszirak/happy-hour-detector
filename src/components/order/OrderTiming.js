import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Pult: átfutási idő a rendelés kártyáján (élő számláló vagy a rögzített érték) + ⓘ részletek.
// Csak a személyzet felületén jelenik meg – a vendég nézete ezt az adatot meg sem kapja.
import { t as tr, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { elapsedMs, formatClock, formatDuration, fulfillmentOf, isTimingRunning, phaseDurations } from "../../domain/order/fulfillment";
const clock = (ms) => new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
/** Másodpercenként frissülő „most” – csak amíg fut a mérés. */
function useTick(active) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        if (!active)
            return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [active]);
    return now;
}
export function OrderTiming({ order }) {
    const f = fulfillmentOf(order);
    const running = isTimingRunning(f);
    const now = useTick(running);
    const [open, setOpen] = useState(false);
    if (!f)
        return null;
    const ms = elapsedMs(f, now) ?? 0;
    const ph = phaseDurations(f);
    const label = running ? formatClock(ms) : f.outcome === "rejected" ? tr("{p0} (elutasítva)", { p0: formatDuration(ms) }) : formatDuration(ms);
    return (_jsxs("div", { className: "timing", children: [_jsxs("span", { className: `timer ${running ? "running" : "done"}`, title: running ? tr("Eltelt idő a fizetés óta") : tr("Átfutási idő (fizetés → Kész)"), children: ["\u23F1 ", _jsx("span", { className: "num", children: label })] }), _jsx("button", { className: "info-btn", "aria-expanded": open, "aria-label": tr("#{pickupCode} átfutási idejének részletei", { pickupCode: order.pickupCode }), onClick: () => setOpen(!open), children: "i" }), open && (_jsxs("div", { className: "timing-detail", role: "note", children: [_jsxs("div", { className: "row spread", children: [_jsx("span", { children: tr("Megjelent a pulton (fizetve)") }), _jsx("b", { className: "num", children: clock(f.startedAt) })] }), f.acceptedAt !== undefined && (_jsxs("div", { className: "row spread", children: [_jsx("span", { children: tr("Elfogadva") }), _jsxs("span", { className: "num", children: [clock(f.acceptedAt), " ", _jsxs("span", { className: "muted", children: ["(+", formatDuration(ph.waitMs ?? 0), ")"] })] })] })), f.endedAt !== undefined && (_jsxs("div", { className: "row spread", children: [_jsx("span", { children: f.outcome === "rejected" ? tr("Elutasítva") : tr("Kész") }), _jsxs("span", { className: "num", children: [clock(f.endedAt), ph.prepMs !== undefined && _jsxs("span", { className: "muted", children: [" ", tr("(készítés"), " ", formatDuration(ph.prepMs), ")"] })] })] })), f.servedAt !== undefined && (_jsxs("div", { className: "row spread", children: [_jsx("span", { children: tr("Kihozva") }), _jsxs("span", { className: "num", children: [clock(f.servedAt), " ", _jsxs("span", { className: "muted", children: ["(+", formatDuration(ph.deliveryMs ?? 0), ")"] })] })] })), _jsxs("div", { className: "row spread total", children: [_jsx("span", { children: running ? "Eddig eltelt" : tr("Teljes átfutási idő") }), _jsx("b", { className: "num", children: formatDuration(ms) })] }), f.clockSkew && _jsx("div", { className: "muted small", children: tr("Óraeltérés miatt 0-nak vettük.") }), _jsx("div", { className: "muted small", children: tr("A mérés a fizetés igazolásától a „Kész” gombig tart.") })] }))] }));
}
