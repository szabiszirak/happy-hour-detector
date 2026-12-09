import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t as tr } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { buildReview, canReview, formatRating, REVIEW_TEXT_MAX, reviewsFor, summarizeReviews, validateReviewDraft, } from "../domain/reviews";
import { googleMapsUrl } from "../domain/links";
import { timeAgo } from "../domain/reports";
export function Stars({ value, size = 14 }) {
    return (_jsx("span", { className: "stars", style: { fontSize: size }, "aria-label": `${formatRating(value)} csillag`, children: [1, 2, 3, 4, 5].map((i) => (_jsx("span", { className: i <= Math.round(value) ? "on" : "", "aria-hidden": "true", children: "\u2605" }, i))) }));
}
/** Rövid csillagos összegzés a listában („★ 4,6 (3)”). */
export function RatingBadge({ placeId }) {
    const { reviews } = useApp();
    const s = summarizeReviews(reviews.filter((r) => r.placeId === placeId));
    if (!s.count)
        return null;
    return (_jsxs("span", { className: "rating-badge", title: tr("{count} értékelés az appban", { count: s.count }), children: ["\u2605 ", formatRating(s.average), " ", _jsxs("span", { className: "muted", children: ["(", s.count, ")"] })] }));
}
/** Az adatlap „Értékelések” része: saját értékelések az appból + link a Google Térképre. */
export function ReviewsSection({ place }) {
    const { repo, user, reviews, owners, now, toast } = useApp();
    const list = reviewsFor(reviews, place.id, user.uid);
    const mine = list.find((r) => r.uid === user.uid);
    const summary = summarizeReviews(list);
    const allowed = canReview(user.uid, place.id, owners);
    const [editing, setEditing] = useState(false);
    const [rating, setRating] = useState(mine?.rating ?? 0);
    const [text, setText] = useState(mine?.text ?? "");
    const [err, setErr] = useState(null);
    const t = now.getTime();
    const open = () => {
        setRating(mine?.rating ?? 0);
        setText(mine?.text ?? "");
        setErr(null);
        setEditing(true);
    };
    const save = async () => {
        const e = validateReviewDraft({ rating, text });
        if (Object.keys(e).length)
            return setErr(Object.values(e)[0]);
        try {
            await repo.saveReview(buildReview({ rating, text }, user, place.id, Date.now(), mine), user);
            setEditing(false);
            toast(mine ? tr("Értékelés módosítva.") : tr("Köszi az értékelést!"));
        }
        catch (x) {
            setErr(x instanceof Error ? x.message : tr("Nem sikerült menteni."));
        }
    };
    return (_jsxs("section", { className: "reviews", children: [_jsx("h3", { className: "sec", children: tr("Értékelések") }), summary.count > 0 ? (_jsxs("div", { className: "review-summary", children: [_jsxs("div", { className: "review-avg", children: [_jsx("strong", { children: formatRating(summary.average) }), _jsx(Stars, { value: summary.average, size: 16 }), _jsxs("span", { className: "muted small", children: [summary.count, " ", tr("értékelés az appban")] })] }), _jsx("div", { className: "review-bars", "aria-hidden": "true", children: [5, 4, 3, 2, 1].map((s) => (_jsxs("div", { className: "review-bar", children: [_jsx("span", { children: s }), _jsx("i", { style: { width: `${(summary.distribution[s - 1] / summary.count) * 100}%` } })] }, s))) })] })) : (_jsx("p", { className: "empty", children: tr("Még nincs értékelés az appban. Légy az első!") })), !allowed.ok ? (_jsx("p", { className: "muted small", children: tr(allowed.reason) })) : editing ? (_jsxs("div", { className: "review-form", children: [_jsx("div", { className: "star-input", role: "radiogroup", "aria-label": tr("Csillagok"), children: [1, 2, 3, 4, 5].map((i) => (_jsx("button", { role: "radio", "aria-checked": rating === i, "aria-label": `${i} csillag`, className: i <= rating ? "on" : "", onClick: () => setRating(i), children: "\u2605" }, i))) }), _jsx("textarea", { rows: 3, maxLength: REVIEW_TEXT_MAX, value: text, onChange: (e) => setText(e.target.value), placeholder: tr("Milyen volt? (nem kötelező – sörválaszték, hangulat, kiszolgálás)"), "aria-label": tr("Értékelés szövege") }), _jsxs("div", { className: "review-form-foot", children: [_jsxs("span", { className: "fine", children: [text.length, "/", REVIEW_TEXT_MAX, " ", tr("· a neved rövidítve jelenik meg")] }), _jsxs("div", { className: "review-actions", children: [mine && (_jsx("button", { className: "mini", onClick: async () => {
                                            await repo.deleteReview(mine.id, user.uid);
                                            setEditing(false);
                                            toast(tr("Értékelés törölve."));
                                        }, children: tr("Törlés") })), _jsx("button", { className: "mini", onClick: () => setEditing(false), children: tr("Mégse") }), _jsx("button", { className: "btn primary", onClick: save, children: tr("Mentés") })] })] }), err && _jsx("p", { className: "field-err", children: err })] })) : (_jsx("button", { className: "btn ghost", onClick: open, children: mine ? tr("✏️ Értékelésem módosítása") : tr("★ Értékelem") })), list.length > 0 && (_jsx("ul", { className: "review-list", children: list.map((r) => (_jsxs("li", { className: r.uid === user.uid ? "mine" : "", children: [_jsxs("div", { className: "review-head", children: [_jsx("strong", { children: r.uid === user.uid ? "Te" : r.userName }), _jsx(Stars, { value: r.rating }), _jsxs("span", { className: "muted small", children: [timeAgo(r.updatedAt ?? r.createdAt, t), r.updatedAt ? tr(" · módosítva") : ""] })] }), r.text && _jsx("p", { children: r.text })] }, r.id))) })), _jsx("a", { className: "google-reviews", href: googleMapsUrl(place), target: "_blank", rel: "noreferrer", children: tr("Google-értékelések megnyitása a Google Térképen ↗") })] }));
}
