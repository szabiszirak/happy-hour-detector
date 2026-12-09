import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Vásárlói vélemények nyilvános összesítője (átlag, eloszlás, a ≥2 vendégtől származó címkék, legutóbbi vélemények).
// Ugyanez jelenik meg a vendég étlapján és a térképes alkalmazás adatlapján. Üres → csak egy üres-állapot szöveg.
import { t as tr, loc } from "../../i18n";
import { formatAverage } from "../../domain/order/feedback";
import "./feedback.css";
const stars = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
const date = (ms) => new Date(ms).toLocaleDateString(loc(), { month: "short", day: "numeric" });
export function FeedbackSummaryView({ summary, emptyText, compact = false }) {
    if (summary.count === 0)
        return _jsx("p", { className: "fbk-empty", children: emptyText });
    const max = Math.max(1, ...summary.distribution);
    return (_jsxs("div", { className: "fbk", children: [_jsxs("div", { className: "fbk-head", children: [_jsx("span", { className: "fbk-avg", children: formatAverage(summary.average) }), _jsx("span", { className: "fbk-stars", "aria-label": tr("{p0} az 5-ből", { p0: formatAverage(summary.average) }), children: stars(summary.average) }), _jsxs("span", { className: "muted small", children: [summary.count, " ", tr("vélemény")] }), _jsx("span", { className: "fbk-verified", title: tr("Csak olyan vendég írhat, aki itt rendelt és fizetett"), children: tr("✓ Rendelt itt") })] }), !compact && (_jsx("div", { className: "fbk-dist", "aria-label": tr("Csillagok eloszlása"), children: [5, 4, 3, 2, 1].map((n) => (_jsxs("div", { className: "fbk-dist-row", children: [_jsxs("span", { children: [n, "\u2605"] }), _jsx("span", { className: "fbk-bar", children: _jsx("span", { style: { width: `${(summary.distribution[n - 1] / max) * 100}%` } }) }), _jsx("span", { children: summary.distribution[n - 1] })] }, n))) })), summary.tags.length > 0 && (_jsx("div", { className: "fbk-tags", "aria-label": tr("A vendégek által írt hangulatcímkék"), children: summary.tags.map((t) => (_jsxs("span", { className: "fbk-tag", children: [t.tag, _jsx("b", { children: t.count })] }, t.tag))) })), !compact && summary.latest.length > 0 && (_jsx("ul", { className: "fbk-list", children: summary.latest.map((f) => (_jsxs("li", { className: "fbk-item", children: [_jsxs("div", { className: "fbk-meta", children: ["★".repeat(f.rating), " ", tr("· Vendég ·"), " ", date(f.createdAt)] }), _jsxs("div", { children: ["\u201E", f.comment, "\u201D"] })] }, f.id))) }))] }));
}
