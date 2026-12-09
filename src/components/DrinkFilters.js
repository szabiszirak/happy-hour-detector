import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useMemo, useState } from "react";
import { buildCatalog, OTHER_BRAND, splitBrandList } from "../domain/drinkCatalog";
/** Saját monogram-jelvény a márkához (nem logó). */
export function BrandIcon({ badge, size = 26 }) {
    return (_jsx("span", { className: "brand-icon", "aria-hidden": "true", style: { background: badge.color, color: badge.textColor, width: size, height: size, fontSize: size * 0.42 }, children: badge.initials }));
}
/**
 * Kategória-harmonika a „Piák & árak” fülhöz.
 * Alapból csak a kategóriák látszanak; a kiválasztott kategória nyílik le
 * (stílusok + ABC-sorrendű márkalista), a többi csukva marad.
 */
export function CategoryFilter({ places, filter, setFilter, }) {
    const catalog = useMemo(() => buildCatalog(places), [places]);
    const toggleCategory = (c) => setFilter(filter.category === c
        ? { ...filter, category: null, styles: [], brand: null } // újra rákoppintva: összecsuk, minden kategória
        : { ...filter, category: c, styles: [], brand: null });
    return (_jsx("div", { className: "cat-list", role: "list", children: catalog.map((node) => {
            const open = filter.category === node.category;
            return (_jsxs("div", { className: `cat ${open ? "open" : ""}`, role: "listitem", children: [_jsxs("button", { className: "cat-head", "aria-expanded": open, "aria-controls": `cat-panel-${node.category}`, onClick: () => toggleCategory(node.category), children: [_jsx("span", { className: "cat-icon", "aria-hidden": "true", children: node.icon }), _jsx("span", { className: "cat-label", children: t(node.label) }), _jsx("span", { className: `cat-count ${node.count ? "" : "zero"}`, children: node.count ? t("{count} ár", { count: node.count }) : t("még nincs ár") }), _jsx("span", { className: "cat-chevron", "aria-hidden": "true", children: "\u25BE" })] }), open && _jsx(CategoryPanel, { node: node, filter: filter, setFilter: setFilter })] }, node.category));
        }) }));
}
function CategoryPanel({ node, filter, setFilter, }) {
    const toggleStyle = (s) => setFilter({ ...filter, styles: filter.styles.includes(s) ? filter.styles.filter((x) => x !== s) : [...filter.styles, s] });
    const pick = (brand) => setFilter({ ...filter, brand });
    const [showMore, setShowMore] = useState(false);
    const [q, setQ] = useState("");
    // felül az árazott márkák; a még ár nélküli ismert márkák (a katalógusból akár 100+) összecsukva, kereshetően
    const { shown, more, moreTotal } = splitBrandList(node.brands, filter.brand, q);
    const row = (b) => (_jsx("li", { children: _jsxs("button", { className: `brand-row ${filter.brand === b.key ? "on" : ""} ${b.count ? "" : "no-price"}`, "aria-pressed": filter.brand === b.key, onClick: () => pick(b.key), children: [_jsx(BrandIcon, { badge: b.badge }), _jsx("span", { className: "brand-name", children: b.label }), _jsx("span", { className: "brand-count", children: b.count ? b.count : t("még nincs ár") })] }) }, b.key));
    return (_jsxs("div", { className: "cat-panel", id: `cat-panel-${node.category}`, children: [node.styles.length > 1 && (_jsxs(_Fragment, { children: [_jsx("div", { className: "cat-sub", children: t("Fajta") }), _jsx("div", { className: "chips", children: node.styles.map((s) => (_jsxs("button", { className: `chip small ${filter.styles.includes(s.style) ? "on" : ""}`, "aria-pressed": filter.styles.includes(s.style), onClick: () => toggleStyle(s.style), children: [t(s.label), s.count > 0 && _jsx("span", { className: "chip-count", children: s.count })] }, s.style))) })] })), _jsx("div", { className: "cat-sub", children: t("Márka") }), _jsxs("ul", { className: "brand-list", children: [_jsx("li", { children: _jsxs("button", { className: `brand-row ${filter.brand === null ? "on" : ""}`, "aria-pressed": filter.brand === null, onClick: () => pick(null), children: [_jsx("span", { className: "brand-icon all", "aria-hidden": "true", children: "\u2605" }), _jsx("span", { className: "brand-name", children: t("Összes márka") }), _jsx("span", { className: "brand-count", children: node.count || "" })] }) }), shown.map(row), _jsx("li", { children: _jsxs("button", { className: `brand-row ${filter.brand === OTHER_BRAND ? "on" : ""} ${node.otherCount ? "" : "no-price"}`, "aria-pressed": filter.brand === OTHER_BRAND, onClick: () => pick(OTHER_BRAND), children: [_jsx("span", { className: "brand-icon other", "aria-hidden": "true", children: "\u2026" }), _jsx("span", { className: "brand-name", children: t("Egyéb (márka nélkül)") }), _jsx("span", { className: "brand-count", children: node.otherCount || t("még nincs ár") })] }) })] }), moreTotal > 0 && (_jsxs("div", { className: "brand-more", children: [_jsx("button", { className: "mini", "aria-expanded": showMore, onClick: () => setShowMore(!showMore), children: showMore ? "▲ Kevesebb" : t("▼ További ismert márkák ({moreTotal})", { moreTotal }) }), showMore && (_jsxs(_Fragment, { children: [_jsx("input", { className: "brand-search", value: q, onChange: (e) => setQ(e.target.value), placeholder: t("Márka keresése…"), "aria-label": t("Márka keresése") }), _jsx("ul", { className: "brand-list", children: more.length ? more.map(row) : _jsx("li", { className: "muted small", children: t("Nincs ilyen márka.") }) })] }))] }))] }));
}
/** Az aktuális kategória-választás rövid leírása az üres állapothoz. */
export function selectionLabel(filter, places) {
    if (!filter.category)
        return null;
    const node = buildCatalog(places).find((c) => c.category === filter.category);
    const brand = filter.brand === OTHER_BRAND ? t("márka nélkül") : filter.brand ? node.brands.find((b) => b.key === filter.brand)?.label : null;
    return [node.label, brand].filter(Boolean).join(" · ");
}
