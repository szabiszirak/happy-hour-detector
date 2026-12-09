import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { PrefsSwitch } from "../Prefs";
import { tableName, t } from "../../i18n";
/** Fejléc: bal felső sarokban mindig ugyanott a Vissza gomb (a kezdőnézet kivételével). */
export function TopBar({ title, sub, right, demo = true, onBack, backLabel = "Vissza" }) {
    return (_jsxs(_Fragment, { children: [_jsxs("header", { className: "top", children: [onBack ? (_jsxs("button", { className: "back", onClick: onBack, "aria-label": backLabel, title: backLabel, children: [_jsx("svg", { width: "20", height: "20", viewBox: "0 0 24 24", "aria-hidden": "true", children: _jsx("path", { d: "M15 5l-7 7 7 7", fill: "none", stroke: "currentColor", strokeWidth: "2.4", strokeLinecap: "round", strokeLinejoin: "round" }) }), _jsx("span", { children: t("Vissza") })] })) : (_jsx("div", { className: "logo", "aria-hidden": "true", children: "\uD83C\uDF7A" })), _jsxs("div", { className: "grow", children: [_jsx("h1", { children: t(title) }), sub && _jsx("div", { className: "sub", children: tableName(t(sub)) })] }), _jsx(PrefsSwitch, {}), right] }), demo && (_jsx("div", { className: "demo-band", role: "note", children: t("DEMÓ – kitalált hely és árak, szimulált Barion-fizetés. Valódi pénz nem mozog.") }))] }));
}
