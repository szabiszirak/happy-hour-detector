import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { getCurrency, getLang, setCurrency, setLang, t } from "../i18n";
/** Fejléc: nyelv (HU / EN) és az átszámított árak devizája (€ / $) – két kis legördülő. */
export function PrefsSwitch() {
    return (_jsxs("div", { className: "prefs-switch", children: [_jsxs("select", { "aria-label": "Nyelv / Language", title: "Nyelv / Language", value: getLang(), onChange: (e) => setLang(e.target.value), children: [_jsx("option", { value: "hu", children: "HU" }), _jsx("option", { value: "en", children: "EN" })] }), _jsxs("select", { "aria-label": t("Átszámított árak devizája"), title: t("Átszámított árak devizája"), value: getCurrency(), onChange: (e) => setCurrency(e.target.value), children: [_jsx("option", { value: "EUR", children: "\u20AC EUR" }), _jsx("option", { value: "USD", children: "$ USD" })] })] }));
}
