import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useApp } from "../context";
import { ALL_RADIUS_M, DEFAULT_RADIUS_M, formatRadius, isAllRadius, MIN_RADIUS_M, radiusIndex, RADIUS_OPTIONS, stepRadius } from "../domain/searchArea";
/**
 * Közös szűrősáv a fülek fölött: keresési kör (−/+ és csúszka) és „Csak nyitva”.
 * A „csak nyitva” a fejlécben beállított időpontra vonatkozik (most, vagy adott nap/óra).
 */
export function FilterBar({ farAway, timeLabel }) {
    const { radiusM, setRadiusM, openOnly, setOpenOnly, pricedOnly, setPricedOnly } = useApp();
    const idx = radiusIndex(radiusM);
    const all = isAllRadius(radiusM);
    return (_jsxs("div", { className: "filterbar", children: [_jsxs("div", { className: "radius", children: [_jsx("span", { className: "radius-label", children: all ? t("Az összes kocsma, kör nélkül") : (farAway ? t("Kör a Kálvin tér körül") : t("Kör körülötted")) }), _jsxs("div", { className: "radius-ctrl", children: [_jsx("button", { className: "step-btn", "aria-label": t("Kisebb kör"), disabled: radiusM <= MIN_RADIUS_M, onClick: () => setRadiusM(stepRadius(radiusM, -1)), children: "\u2212" }), _jsx("input", { type: "range", min: 0, max: RADIUS_OPTIONS.length - 1, step: 1, value: idx, "aria-label": t("Keresési kör sugara"), "aria-valuetext": formatRadius(radiusM), onChange: (e) => setRadiusM(RADIUS_OPTIONS[Number(e.target.value)]) }), _jsx("button", { className: "step-btn", "aria-label": t("Nagyobb kör"), disabled: all, onClick: () => setRadiusM(stepRadius(radiusM, 1)), children: "+" }), !all && _jsx("strong", { className: "radius-value", children: formatRadius(radiusM) }), _jsx("button", { className: `all-btn${all ? " on" : ""}`, "aria-pressed": all, title: all ? t("Vissza a körhöz") : t("Kör nélkül: az összes kocsma"), onClick: () => setRadiusM(all ? DEFAULT_RADIUS_M : ALL_RADIUS_M), children: t("Összes") })] })] }), _jsxs("label", { className: `open-toggle ${openOnly ? "on" : ""}`, children: [_jsx("input", { type: "checkbox", checked: openOnly, onChange: (e) => setOpenOnly(e.target.checked) }), _jsx("span", { className: "switch", "aria-hidden": "true" }), _jsxs("span", { children: [t("Csak nyitva"), _jsxs("span", { className: "muted small", children: [" \u00B7 ", timeLabel ?? t("most")] })] })] }), _jsxs("label", { className: `open-toggle ${pricedOnly ? "on" : ""}`, children: [_jsx("input", { type: "checkbox", checked: pricedOnly, onChange: (e) => setPricedOnly(e.target.checked) }), _jsx("span", { className: "switch", "aria-hidden": "true" }), _jsx("span", { children: t("Csak árral") })] })] }));
}
