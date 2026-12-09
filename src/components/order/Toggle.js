import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Gyors be/ki kapcsoló (pl. Elfogyott / Elérhető, akció látható / rejtett). 44 px magas érintési felület.
export function Toggle({ checked, onChange, on, off, label, disabled }) {
    return (_jsxs("button", { type: "button", role: "switch", "aria-checked": checked, "aria-label": label, className: `toggle ${checked ? "is-on" : "is-off"}`, disabled: disabled, onClick: () => onChange(!checked), children: [_jsx("span", { className: "knob", "aria-hidden": "true" }), _jsx("span", { className: "toggle-text", children: checked ? on : off })] }));
}
