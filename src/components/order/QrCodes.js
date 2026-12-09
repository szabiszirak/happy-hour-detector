import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Asztali QR-kódok nyomtatáshoz. Élesben a tokeneket a szerver generálja, és csak a lenyomatukat tárolja;
// újragenerálásnál a régi kódok azonnal érvénytelenek lesznek.
import { t as tr } from "../../i18n";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { TopBar } from "./TopBar";
import { DEMO_TABLES, DEMO_VENUE } from "../../data/order/demoSeed";
import { tableUrl } from "../../domain/order/tableToken";
import { backAction } from "../../domain/order/navigation";
import { usePerformBack } from "./nav";
export function QrCodes() {
    const [imgs, setImgs] = useState({});
    const performBack = usePerformBack();
    const base = `${location.origin}${location.pathname}`;
    useEffect(() => {
        Promise.all(DEMO_TABLES.map(async (t) => [t.id, await QRCode.toDataURL(tableUrl(base, t.token), { margin: 1, width: 320, errorCorrectionLevel: "M" })])).then((pairs) => setImgs(Object.fromEntries(pairs)));
    }, [base]);
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("QR-kódok"), sub: DEMO_VENUE.name, onBack: () => performBack(backAction({ name: "qr" })), right: _jsx("button", { className: "btn no-print", onClick: () => window.print(), children: tr("Nyomtatás") }) }), _jsx("main", { children: _jsx("div", { className: "qr-grid", children: DEMO_TABLES.map((t) => (_jsxs("div", { className: "card qr", children: [imgs[t.id] ? _jsx("img", { src: imgs[t.id], alt: tr("QR-kód: {label}", { label: t.label }) }) : _jsx("div", { className: "muted", children: "\u2026" }), _jsx("div", { style: { fontWeight: 700, marginTop: 6 }, children: t.label }), _jsx("div", { className: "muted small", children: tr("Olvasd be, rendelj és fizess a telefonodról") }), _jsx("a", { className: "small no-print", href: `#/t/${t.token}`, children: tr("megnyitás") })] }, t.id))) }) })] }));
}
