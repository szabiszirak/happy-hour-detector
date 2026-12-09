import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Kocsmáros értesítési központ: csengő a fejlécben (olvasatlan számmal) + lista. Csak az appon belül.
import { t as tr } from "../i18n";
import { useMemo, useState } from "react";
import { ownerNotices, unreadNotices } from "../domain/ownerInbox";
import { timeAgo } from "../domain/reports";
const ICON = { website_update: "🌐", price_proposal: "💸", proposal_reminder: "⏰", guest_report: "💬", stale_prices: "⏳", no_prices: "🍺" };
const seenKey = (uid) => `hhd.ownerInboxSeen.${uid}`;
function readSeen(uid) {
    try {
        return Number(localStorage.getItem(seenKey(uid))) || 0;
    }
    catch {
        return 0;
    }
}
function writeSeen(uid, t) {
    try {
        localStorage.setItem(seenKey(uid), String(t));
    }
    catch {
        /* privát mód: csak erre a munkamenetre */
    }
}
export function OwnerInbox(props) {
    const { uid, owners, places, reports, proposals, websiteUpdates, now, onOpenPlace } = props;
    const [open, setOpen] = useState(false);
    const [seenAt, setSeenAt] = useState(() => readSeen(uid));
    const notices = useMemo(() => ownerNotices({ uid, owners, places, reports, proposals, websiteUpdates, now }), [uid, owners, places, reports, proposals, websiteUpdates, now]);
    const unread = unreadNotices(notices, seenAt);
    const toggle = () => {
        if (!open) {
            // a megnyitáskor láthatóvá vált értesítések olvasottak lesznek (a kiemelés a panelen még látszik)
            const latest = Math.max(seenAt, ...notices.map((n) => n.at));
            writeSeen(uid, latest);
            setTimeout(() => setSeenAt(latest), 4000);
        }
        setOpen((o) => !o);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("button", { className: "inbox-btn", onClick: toggle, "aria-label": unread ? tr("Értesítések ({unread} új)", { unread }) : tr("Értesítések"), title: tr("Kocsmáros értesítések"), children: ["\uD83D\uDD14", unread > 0 && _jsx("span", { className: "inbox-count", children: unread > 9 ? "9+" : unread })] }), open && (_jsx("div", { className: "sheet-backdrop", onClick: () => setOpen(false), children: _jsxs("div", { className: "sheet inbox", role: "dialog", "aria-label": tr("Kocsmáros értesítések"), onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "sheet-head", children: [_jsx("h2", { children: tr("Értesítések") }), _jsx("button", { className: "icon-btn", onClick: () => setOpen(false), "aria-label": tr("Bezárás"), children: "\u2715" })] }), notices.length === 0 && _jsx("p", { className: "empty", children: tr("Nincs teendő – minden rendben a helyeidnél.") }), _jsx("ul", { className: "inbox-list", children: notices.map((n) => (_jsx("li", { className: n.at > seenAt ? "new" : "", children: _jsxs("button", { onClick: () => {
                                        setOpen(false);
                                        onOpenPlace(n.placeId);
                                    }, children: [_jsx("span", { className: "inbox-icon", children: ICON[n.kind] }), _jsxs("span", { children: [_jsx("strong", { children: tr(n.title) }), _jsxs("span", { className: "muted small block", children: [n.placeName, " \u00B7 ", n.at ? timeAgo(n.at, now) : ""] }), _jsx("span", { className: "small block", children: n.body })] })] }) }, n.id))) })] }) }))] }));
}
