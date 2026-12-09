import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A vendég véleménye a kihozott rendeléséről: csillag, saját hangulatcímkék (ajánlás csak más vendégek
// címkéiből), rövid vélemény és – csak a személyzetnek – javaslat. 24 óráig módosítható.
import { t as tr } from "../../i18n";
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { FEEDBACK_RULES, normalizeTag } from "../../domain/order/feedback";
import { feedbackTagSuggestions, getMyFeedback, submitFeedback } from "../../domain/order/service";
export function FeedbackForm({ orderId, guestKey }) {
    const { backend, version } = useBackend();
    const [mine, setMine] = useState(null);
    const [editing, setEditing] = useState(false);
    const [rating, setRating] = useState(0);
    const [tags, setTags] = useState([]);
    const [tagInput, setTagInput] = useState("");
    const [comment, setComment] = useState("");
    const [suggestion, setSuggestion] = useState("");
    const [hints, setHints] = useState([]);
    const [errors, setErrors] = useState([]);
    const [saved, setSaved] = useState(false);
    useEffect(() => {
        getMyFeedback(backend.deps, orderId, guestKey).then((m) => {
            setMine(m);
            if (m?.feedback && !editing) {
                setRating(m.feedback.rating);
                setTags(m.feedback.tags);
                setComment(m.feedback.comment ?? "");
                setSuggestion(m.suggestion ?? "");
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [backend, orderId, guestKey, version]);
    useEffect(() => {
        let alive = true;
        feedbackTagSuggestions(backend.deps, orderId, guestKey, tagInput, tags).then((h) => alive && setHints(h));
        return () => {
            alive = false;
        };
    }, [backend, orderId, guestKey, tagInput, tags, version]);
    if (!mine)
        return null;
    const hasFeedback = !!mine.feedback;
    if (mine.block && !hasFeedback)
        return mine.block.includes(tr("kihozatala után")) ? null : _jsx("p", { className: "muted small", children: mine.block });
    const addTag = (raw) => {
        const t = normalizeTag(raw);
        if (!t)
            return setErrors([tr("A címke 2–{tagMax} karakter: betű, szám, szóköz vagy kötőjel.", { tagMax: FEEDBACK_RULES.tagMax })]);
        if (tags.includes(t))
            return setTagInput("");
        if (tags.length >= FEEDBACK_RULES.maxTags)
            return setErrors([tr("Legfeljebb {maxTags} címkét adhatsz.", { maxTags: FEEDBACK_RULES.maxTags })]);
        setErrors([]);
        setTags([...tags, t]);
        setTagInput("");
    };
    async function send() {
        const r = await submitFeedback(backend.deps, orderId, guestKey, { rating, tags, comment, suggestion });
        if (!r.ok)
            return setErrors(r.messages);
        setErrors([]);
        setEditing(false);
        setSaved(true);
    }
    // beküldött vélemény nézete
    if (hasFeedback && !editing) {
        const f = mine.feedback;
        const hours = mine.editableForMs ? Math.ceil(mine.editableForMs / 3600000) : 0;
        return (_jsxs("div", { className: "card led-left feedback-card", children: [_jsx("b", { children: saved ? tr("Köszönjük a véleményed!") : tr("A véleményed") }), _jsxs("div", { className: "fb-stars-static", "aria-label": `${f.rating} csillag`, children: ["★".repeat(f.rating), _jsx("span", { className: "muted", children: "★".repeat(5 - f.rating) })] }), f.tags.length > 0 && (_jsx("div", { className: "fb-tags", children: f.tags.map((t) => (_jsx("span", { className: "fb-tag own", children: t }, t))) })), f.comment && _jsxs("div", { children: ["\u201E", f.comment, "\u201D"] }), mine.suggestion && _jsxs("div", { className: "muted small", children: [tr("Javaslatod a helynek (csak a személyzet látja): „"), mine.suggestion, "\u201D"] }), _jsx("div", { className: "muted small", children: tr("A címkéid akkor jelennek meg nyilvánosan, ha legalább még egy vendég ugyanezt írja.") }), !mine.block && (_jsxs("button", { className: "btn", onClick: () => setEditing(true), children: [tr("Módosítom (még kb."), " ", hours, " ", tr("óráig)")] }))] }));
    }
    return (_jsxs("form", { className: "card led-left feedback-card", onSubmit: (e) => {
            e.preventDefault();
            void send();
        }, children: [_jsx("b", { children: tr("Milyen volt?") }), _jsx("div", { className: "muted small", children: tr("A véleményed a többi vendéget segíti. Csak rendelés után, a saját rendelésedhez írhatsz.") }), _jsx("div", { className: "star-pick", role: "radiogroup", "aria-label": tr("Értékelés 1–5 csillag"), children: [1, 2, 3, 4, 5].map((n) => (_jsx("button", { type: "button", role: "radio", "aria-checked": rating === n, "aria-label": `${n} csillag`, className: n <= rating ? "on" : "", onClick: () => setRating(n), children: "\u2605" }, n))) }), _jsxs("div", { className: "fieldset", children: [_jsxs("span", { children: [tr("Hangulat – a te szavaiddal (max."), " ", FEEDBACK_RULES.maxTags, " ", tr("címke)")] }), tags.length > 0 && (_jsx("div", { className: "fb-tags", children: tags.map((t) => (_jsxs("button", { type: "button", className: "fb-tag own", onClick: () => setTags(tags.filter((x) => x !== t)), "aria-label": tr("{t} címke törlése", { t }), children: [t, " \u2715"] }, t))) })), _jsxs("div", { className: "code-row", style: { marginTop: 0 }, children: [_jsx("input", { "aria-label": tr("Új hangulatcímke"), placeholder: tr("pl. élő zene, csendes, jó terasz"), value: tagInput, maxLength: FEEDBACK_RULES.tagMax + 1, onChange: (e) => setTagInput(e.target.value), onKeyDown: (e) => {
                                    if (e.key === "Enter" || e.key === ",") {
                                        e.preventDefault();
                                        if (tagInput.trim())
                                            addTag(tagInput);
                                    }
                                } }), _jsx("button", { type: "button", className: "btn", onClick: () => addTag(tagInput), disabled: !tagInput.trim(), children: tr("Hozzáad") })] }), hints.length > 0 && (_jsxs("div", { className: "fb-hints", children: [_jsx("span", { className: "muted small", children: tr("Mások itt ezt írták:") }), hints.map((h) => (_jsxs("button", { type: "button", className: "chip small-chip", onClick: () => addTag(h.tag), children: [h.tag, " \u00B7 ", h.count] }, h.tag)))] }))] }), _jsxs("label", { className: "fieldset", children: [_jsx("span", { children: tr("Vélemény (nyilvános, nem kötelező)") }), _jsx("textarea", { className: "field", rows: 3, maxLength: FEEDBACK_RULES.commentMax, value: comment, onChange: (e) => setComment(e.target.value), placeholder: tr("Mi tetszett, mi nem?") }), _jsxs("small", { className: "muted", children: [comment.length, "/", FEEDBACK_RULES.commentMax] })] }), _jsxs("label", { className: "fieldset", children: [_jsx("span", { children: tr("Javaslat a helynek – csak a személyzet látja (nem kötelező)") }), _jsx("textarea", { className: "field", rows: 2, maxLength: FEEDBACK_RULES.suggestionMax, value: suggestion, onChange: (e) => setSuggestion(e.target.value), placeholder: tr("pl. legyen alkoholmentes csapolt sör") })] }), errors.length > 0 && (_jsx("div", { className: "error", role: "alert", children: errors.map((e) => (_jsx("div", { children: e }, e))) })), _jsxs("div", { className: "row", style: { justifyContent: "flex-end" }, children: [hasFeedback && (_jsx("button", { type: "button", className: "btn ghost", onClick: () => setEditing(false), children: tr("Mégse") })), _jsx("button", { className: "btn primary", type: "submit", disabled: rating === 0, children: hasFeedback ? tr("Módosítás mentése") : tr("Vélemény beküldése") })] })] }));
}
