import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A térképes adatlapon: a helyhez kötött QR-rendelési hely vásárlói véleményei (csak igazoltan rendelt vendégektől).
// Ha a hely nem használja a QR-rendelést, semmi nem jelenik meg – nem találunk ki véleményt.
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { FeedbackSummaryView } from "./order/FeedbackSummary";
import { getPlaceFeedback } from "../domain/order/service";
export function PlaceOrderFeedback({ placeId }) {
    const order = useOrderBackend();
    const [list, setList] = useState([]);
    useEffect(() => {
        if (!order)
            return;
        let alive = true;
        getPlaceFeedback(order.backend.deps, placeId).then((x) => alive && setList(x));
        return () => {
            alive = false;
        };
    }, [order, placeId]);
    if (!list.length)
        return null;
    return (_jsxs("section", { className: "order-feedback", children: [_jsx("h3", { className: "sec", children: t("Vendégek véleménye rendelés után") }), list.map((v) => (_jsxs("div", { children: [list.length > 1 && _jsx("div", { className: "muted small", children: v.venueName }), _jsx(FeedbackSummaryView, { summary: v.summary, emptyText: t("Itt már lehet QR-kóddal rendelni – még nincs vélemény.") })] }, v.venueId)))] }));
}
