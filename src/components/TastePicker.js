import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useState } from "react";
import { CATEGORY_ICONS, CATEGORY_LABELS, CATEGORY_ORDER, brandBadge, brandKey, canonicalBrand, searchCatalog } from "../domain/drinkCatalog";
import { popularBeerBrands, prefLabels, SUBTYPE_OPTIONS } from "../domain/tasteProfile";
import { BrandIcon } from "./DrinkFilters";
/**
 * Ízlésprofil-választó: kategóriák harmonikában. A kijelölt kategória alatt nyílik le a hozzá
 * tartozó finomító (sör: kedvenc márkák ABC-ben + egyéb; bor, rövidital, koktél, üdítő: alfajták).
 * Egyszerre egy finomító van nyitva, hogy mobilon is átlátható maradjon. A részletek nem kötelezők.
 */
export function TastePicker({ value, onChange }) {
    const [expanded, setExpanded] = useState(value.categories[0] ?? null);
    const toggleCategory = (c) => {
        const on = value.categories.includes(c);
        const categories = on ? value.categories.filter((x) => x !== c) : CATEGORY_ORDER.filter((x) => x === c || value.categories.includes(x));
        onChange({ ...value, categories });
        setExpanded(on ? (expanded === c ? null : expanded) : c);
    };
    const onHead = (c) => {
        if (!value.categories.includes(c))
            toggleCategory(c);
        else
            setExpanded(expanded === c ? null : c);
    };
    return (_jsx("div", { className: "taste-list", children: CATEGORY_ORDER.map((c) => {
            const selected = value.categories.includes(c);
            const open = selected && expanded === c;
            const chosen = prefLabels(value.prefs, c);
            return (_jsxs("div", { className: `taste ${selected ? "selected" : ""} ${open ? "open" : ""}`, children: [_jsxs("div", { className: "taste-head-row", children: [_jsx("button", { className: `taste-check ${selected ? "on" : ""}`, role: "checkbox", "aria-checked": selected, "aria-label": selected ? t("{cat} kijelölve", { cat: t(CATEGORY_LABELS[c]) }) : t("{cat} kijelölése", { cat: t(CATEGORY_LABELS[c]) }), onClick: () => toggleCategory(c), children: selected ? "✓" : "" }), _jsxs("button", { className: "taste-head", "aria-expanded": open, onClick: () => onHead(c), children: [_jsx("span", { className: "cat-icon", "aria-hidden": "true", children: CATEGORY_ICONS[c] }), _jsxs("span", { className: "taste-text", children: [_jsx("span", { className: "taste-label", children: t(CATEGORY_LABELS[c]) }), selected && (_jsx("span", { className: "taste-summary", children: chosen.length ? chosen.join(", ") : t("Pontosítanád? (nem kötelező)") }))] }), selected && (_jsx("span", { className: "cat-chevron", "aria-hidden": "true", children: "\u25BE" }))] })] }), open && (c === "beer" ? _jsx(BeerPrefs, { value: value, onChange: onChange }) : _jsx(SubtypePrefs, { cat: c, value: value, onChange: onChange }))] }, c));
        }) }));
}
function BeerPrefs({ value, onChange }) {
    const [custom, setCustom] = useState("");
    const brands = value.prefs.beerBrands ?? [];
    const has = (b) => brands.some((x) => brandKey(x) === brandKey(b));
    const set = (list) => onChange({ ...value, prefs: { ...value.prefs, beerBrands: list } });
    const toggle = (b) => set(has(b) ? brands.filter((x) => brandKey(x) !== brandKey(b)) : [...brands, b]);
    // gyorsválasztó: a népszerű márkák + a már kiválasztottak; a többi (100+) kereséssel
    const popular = popularBeerBrands();
    const extra = brands.filter((b) => !popular.some((k) => brandKey(k) === brandKey(b)));
    const matches = brandKey(custom)
        ? searchCatalog(custom, { category: "beer", limit: 8 }).filter((r) => r.kind === "brand" && !has(r.name))
        : [];
    const addCustom = () => {
        const b = canonicalBrand(custom);
        if (brandKey(b) && !has(b))
            set([...brands, b]);
        setCustom("");
    };
    const exact = matches.some((m) => brandKey(m.name) === brandKey(custom));
    return (_jsxs("div", { className: "taste-panel", children: [_jsx("div", { className: "cat-sub", children: t("Kedvenc márkák (több is lehet)") }), _jsx("div", { className: "brand-chips", children: [...popular, ...extra].map((b) => (_jsxs("button", { className: `brand-chip ${has(b) ? "on" : ""}`, "aria-pressed": has(b), onClick: () => toggle(b), children: [_jsx(BrandIcon, { badge: brandBadge(b), size: 22 }), b] }, b))) }), _jsxs("div", { className: "custom-brand", children: [_jsx("input", { value: custom, placeholder: t("Keress még márkát, vagy írd be a sajátod"), onChange: (e) => setCustom(e.target.value), onKeyDown: (e) => e.key === "Enter" && addCustom(), maxLength: 40, "aria-label": t("Sörmárka keresése") }), _jsx("button", { className: "mini", disabled: !brandKey(custom) || exact, onClick: addCustom, children: t("+ Saját") })] }), matches.length > 0 && (_jsx("div", { className: "brand-chips suggest", "aria-label": t("Találatok"), children: matches.map((m) => (_jsxs("button", { className: "brand-chip", onClick: () => {
                        set([...brands, m.name]);
                        setCustom("");
                    }, children: [_jsx(BrandIcon, { badge: brandBadge(m.name), size: 22 }), m.name, _jsx("span", { className: "muted small", children: m.group })] }, m.name))) }))] }));
}
function SubtypePrefs({ cat, value, onChange }) {
    const current = (value.prefs[cat] ?? []);
    const toggle = (v) => {
        const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v];
        onChange({ ...value, prefs: { ...value.prefs, [cat]: next } });
    };
    return (_jsxs("div", { className: "taste-panel", children: [_jsx("div", { className: "cat-sub", children: t("Mit szeretsz leginkább? (több is lehet)") }), _jsx("div", { className: "chips", children: SUBTYPE_OPTIONS[cat].map((o) => (_jsx("button", { className: `chip ${current.includes(o.value) ? "on" : ""}`, "aria-pressed": current.includes(o.value), onClick: () => toggle(o.value), children: t(o.label) }, o.value))) })] }));
}
