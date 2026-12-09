import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t, ft } from "../i18n";
import { CATEGORY_ICONS, CATEGORY_LABELS } from "../domain/drinkCatalog";
import { BUDGET_STEPS, BUDGET_UNIT, defaultBudget } from "../domain/priceBudget";
/** Ízlésprofil utolsó lépése: kategóriánkénti árkeret – csak a kiválasztott kategóriákra. */
export function BudgetPicker({ categories, value, onChange, }) {
    return (_jsx("div", { className: "budget-list", children: categories.map((c) => {
            const current = c in value ? value[c] : defaultBudget(c);
            const set = (v) => onChange({ ...value, [c]: v });
            return (_jsxs("section", { className: "budget-row", "aria-label": t(CATEGORY_LABELS[c]), children: [_jsxs("header", { children: [_jsx("span", { className: "emoji", "aria-hidden": "true", children: CATEGORY_ICONS[c] }), _jsxs("div", { children: [_jsx("strong", { children: t(CATEGORY_LABELS[c]) }), _jsxs("span", { className: "muted small", children: [BUDGET_UNIT[c].question, " ", t("legfeljebb…")] })] })] }), _jsxs("div", { className: "chips", role: "radiogroup", children: [BUDGET_STEPS[c].map((s) => (_jsx("button", { role: "radio", "aria-checked": current === s, className: `chip ${current === s ? "on" : ""}`, onClick: () => set(s), children: ft(s) }, s))), _jsx("button", { role: "radio", "aria-checked": current === null, className: `chip ${current === null ? "on" : ""}`, onClick: () => set(null), children: t("Mindegy") })] })] }, c));
        }) }));
}
