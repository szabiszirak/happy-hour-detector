import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A Kocsmák lista tetején (csak a bemutatóban): a kitalált „Demó Kocsma”, ahol a QR-rendelés és a vásárlói
// vélemények kipróbálhatók. Nem valódi hely, és nem kerül a térképre.
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { FeedbackSummaryView } from "./order/FeedbackSummary";
import { DEMO_TABLES } from "../data/order/demoSeed";
import { getVenueFeedback } from "../domain/order/service";
export function DemoOrderCard() {
    const order = useOrderBackend();
    const [open, setOpen] = useState(false);
    const [summary, setSummary] = useState(null);
    const venue = order?.backend.store.data.venues.find((v) => v.demo && !v.hhdPlaceId);
    useEffect(() => {
        if (!order || !venue)
            return;
        let alive = true;
        getVenueFeedback(order.backend.deps, venue.id).then((s) => alive && setSummary(s));
        return () => {
            alive = false;
        };
    }, [order, venue?.id]);
    if (!order || !venue)
        return null;
    return (_jsxs("div", { className: "demo-order-card", children: [_jsxs("div", { className: "demo-order-head", children: [_jsx("span", { className: "demo-order-badge", children: t("DEMÓ · kitalált hely") }), _jsx("b", { children: venue.name }), _jsx("span", { className: "muted small", children: t("QR-rendelés az asztaltól + vásárlói vélemények") })] }), summary && _jsx(FeedbackSummaryView, { summary: summary, emptyText: t("Még nincs vélemény – rendelj egyet a demóban, és írd meg te az elsőt."), compact: !open }), _jsxs("div", { className: "demo-order-actions", children: [_jsx("a", { className: "btn primary", href: `#/t/${DEMO_TABLES[0].token}`, children: t("Rendelés (1-es asztal)") }), _jsx("a", { className: "btn", href: "#/scan", children: t("Pult és kínálat") }), summary && summary.count > 0 && (_jsx("button", { className: "btn ghost", onClick: () => setOpen(!open), children: open ? "Kevesebb" : t("Minden vélemény") }))] })] }));
}
