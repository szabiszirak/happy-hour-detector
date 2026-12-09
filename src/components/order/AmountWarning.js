import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Vevői figyelmeztetés összeg felett: a küszöböt a vendég maga állítja (a böngészőjében marad meg).
// Ha a végösszeg eléri vagy meghaladja, a kosárban figyelmeztetés látszik, a „Fizetés” gomb után pedig
// felugró ablakban kell megerősítenie („Mégsem” / „Átnéztem, fizetek”).
import { t, huf } from "../../i18n";
import { useState } from "react";
import { AMOUNT_WARNING, normalizeThreshold, parseStoredThreshold, THRESHOLD_ERROR_TEXT } from "../../domain/order/amountWarning";
const KEY = "sas.amountWarnHuf";
export function useAmountThreshold() {
    const [v, setV] = useState(() => {
        try {
            return parseStoredThreshold(localStorage.getItem(KEY));
        }
        catch {
            return AMOUNT_WARNING.defaultHuf;
        }
    });
    const set = (huf) => {
        setV(huf);
        try {
            localStorage.setItem(KEY, String(huf));
        }
        catch {
            /* privát mód: a munkamenetben marad */
        }
    };
    return [v, set];
}
function ThresholdEditor({ value, onChange, onDone }) {
    const [text, setText] = useState(String(value));
    const [err, setErr] = useState(null);
    const save = (raw) => {
        const r = normalizeThreshold(raw);
        if (!r.ok)
            return setErr(THRESHOLD_ERROR_TEXT[r.error]);
        setErr(null);
        onChange(r.huf);
        onDone();
    };
    return (_jsxs("div", { className: "threshold-edit", children: [_jsx("div", { className: "chips", children: AMOUNT_WARNING.presets.map((p) => (_jsx("button", { type: "button", className: `chip ${value === p ? "on" : ""}`, onClick: () => save(p), children: huf(p) }, p))) }), _jsxs("form", { className: "row", onSubmit: (e) => {
                    e.preventDefault();
                    save(text);
                }, children: [_jsx("input", { className: "field", inputMode: "numeric", "aria-label": t("Figyelmeztetési határ forintban"), value: text, onChange: (e) => setText(e.target.value) }), _jsx("span", { className: "muted", children: t("Ft") }), _jsx("button", { className: "btn small", type: "submit", children: t("Mentés") })] }), err && _jsx("div", { className: "error small", children: err })] }));
}
function TopLines({ lines }) {
    if (lines.length === 0)
        return null;
    return (_jsx("ul", { className: "small", children: lines.map((l) => (_jsxs("li", { children: [l.qty, " \u00D7 ", l.name, " \u2013 ", _jsx("span", { className: "num", children: huf(l.totalHuf) })] }, l.name))) }));
}
export function AmountWarning({ totalHuf, threshold, setThreshold, topLines }) {
    const [editing, setEditing] = useState(false);
    const over = totalHuf >= threshold;
    if (!over)
        return (_jsxs("div", { className: "threshold-line muted small", children: [t("Figyelmeztetés {amount} felett", { amount: huf(threshold) }), " ", _jsx("button", { className: "link-btn", onClick: () => setEditing(!editing), "aria-expanded": editing, children: t("✎ módosítás") }), editing && _jsx(ThresholdEditor, { value: threshold, onChange: setThreshold, onDone: () => setEditing(false) })] }));
    return (_jsxs("div", { className: "amount-warn", role: "status", children: [_jsxs("b", { children: [t("⚠ A rendelésed"), " ", huf(totalHuf), " ", t("– eléri a beállított"), " ", huf(threshold), t("-os határt.")] }), _jsx("p", { className: "small", children: t("Fizetés előtt nézd át a tételeket és a mennyiségeket. Fizetés után a rendelés már nem módosítható.") }), _jsx(TopLines, { lines: topLines }), _jsxs("div", { className: "small", children: [t("Határ:"), " ", _jsx("b", { className: "num", children: huf(threshold) }), " ", _jsx("button", { className: "link-btn", onClick: () => setEditing(!editing), "aria-expanded": editing, children: t("✎ módosítás") })] }), editing && _jsx(ThresholdEditor, { value: threshold, onChange: setThreshold, onDone: () => setEditing(false) })] }));
}
/** A „Fizetés” gomb után felugró megerősítés a beállított határ felett. */
export function AmountConfirmDialog({ totalHuf, threshold, topLines, onCancel, onConfirm }) {
    return (_jsx("div", { className: "sheet-bg center amount-confirm-bg", onClick: (e) => e.target === e.currentTarget && onCancel(), children: _jsxs("div", { className: "dialog amount-confirm", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "amount-confirm-title", "aria-describedby": "amount-confirm-desc", children: [_jsxs("p", { id: "amount-confirm-title", children: ["\u26A0 ", huf(totalHuf), " ", t("– eléri a beállított"), " ", huf(threshold), t("-os határt")] }), _jsx("div", { id: "amount-confirm-desc", className: "small", children: t("Nézd át a tételeket és a mennyiségeket. Fizetés után a rendelés már nem módosítható.") }), _jsx(TopLines, { lines: topLines }), _jsxs("div", { className: "row", style: { justifyContent: "flex-end" }, children: [_jsx("button", { className: "btn ghost", autoFocus: true, onClick: onCancel, children: t("Mégsem") }), _jsx("button", { className: "btn primary", onClick: onConfirm, children: t("Átnéztem, fizetek") })] })] }) }));
}
