import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Pult → Visszajelzések: a vendégek véleményei, címkéi (mind, darabszámmal) és a csak személyzetnek szóló javaslatok.
// A személyzet nem ír, nem töröl és nem rejt el véleményt – csak olvas, és a javaslatokat olvasottnak jelöli.
import { t as tr, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { FeedbackSummaryView } from "./FeedbackSummary";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { staffFeedbackInbox, staffMarkSuggestionRead } from "../../domain/order/service";
import { usePerformBack } from "./nav";
const dt = (ms) => new Date(ms).toLocaleString(loc(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export function FeedbackInbox() {
    const { backend, version } = useBackend();
    const performBack = usePerformBack();
    const [inbox, setInbox] = useState(null);
    useEffect(() => {
        staffFeedbackInbox(backend.deps, DEMO_STAFF, DEMO_VENUE.id).then((r) => setInbox(r.ok ? r.value : null));
    }, [backend, version]);
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Visszajelzések"), sub: DEMO_VENUE.name, onBack: () => performBack(backAction({ name: "feedback" })) }), _jsxs("main", { className: "wide", children: [_jsx("p", { className: "muted small", children: tr("Ezeket a vendégek írták a kihozott rendelésük után. A véleményeket nem lehet szerkeszteni vagy elrejteni – a javaslatokat csak ti látjátok.") }), !inbox ? null : (_jsxs("div", { className: "inbox-grid", children: [_jsxs("section", { className: "card", "aria-label": tr("Összesítő"), children: [_jsx("h3", { children: tr("Értékelés") }), _jsx(FeedbackSummaryView, { summary: inbox.summary, emptyText: tr("Még nincs vélemény.") }), inbox.allTags.length > 0 && (_jsxs(_Fragment, { children: [_jsx("h3", { children: tr("Minden címke") }), _jsx("p", { className: "muted small", children: tr("Nyilvánosan csak a legalább 2 vendégtől származó címkék látszanak.") }), _jsx("div", { className: "fb-tags", children: inbox.allTags.map((t) => (_jsxs("span", { className: `fb-tag ${t.count < 2 ? "own" : ""}`, children: [t.tag, " \u00B7 ", t.count] }, t.tag))) })] }))] }), _jsxs("section", { className: "card", "aria-label": tr("Javaslatok"), children: [_jsxs("h3", { children: [tr("Javaslatok a helynek"), " ", inbox.unread > 0 && _jsxs("span", { className: "badge warn", children: [inbox.unread, " ", tr("új")] })] }), !inbox.suggestions.length && _jsx("p", { className: "muted small", children: tr("Még nincs javaslat.") }), _jsx("ul", { className: "inbox-list", children: inbox.suggestions.map((s) => (_jsxs("li", { className: s.readAt ? "read" : "unread", children: [_jsxs("div", { children: ["\u201E", s.text, "\u201D"] }), _jsxs("div", { className: "row spread small muted", children: [_jsx("span", { children: dt(s.updatedAt ?? s.createdAt) }), _jsx("button", { className: "btn ghost small", onClick: () => staffMarkSuggestionRead(backend.deps, DEMO_STAFF, DEMO_VENUE.id, s.id, !s.readAt), children: s.readAt ? tr("Olvasatlannak jelöl") : "Elolvastam" })] })] }, s.id))) })] }), _jsxs("section", { className: "card wide-col", "aria-label": tr("Minden vélemény"), children: [_jsxs("h3", { children: [tr("Minden vélemény ("), inbox.feedback.length, ")"] }), _jsx("ul", { className: "inbox-list", children: inbox.feedback.map((f) => (_jsxs("li", { children: [_jsxs("div", { className: "row spread", children: [_jsx("span", { className: "fb-stars-static", children: "★".repeat(f.rating) }), _jsx("span", { className: "muted small", children: dt(f.updatedAt ?? f.createdAt) })] }), f.comment && _jsxs("div", { children: ["\u201E", f.comment, "\u201D"] }), f.tags.length > 0 && _jsx("div", { className: "muted small", children: f.tags.join(" · ") })] }, f.id))) })] })] }))] })] }));
}
