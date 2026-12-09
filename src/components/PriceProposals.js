import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Adatlap: vendégek ár-változás jelzései – új jelzés, 👍/👎 szavazás, kocsmárosi elfogadás / elutasítás.
// A döntés a szerveren születik (priceProposalFn / demóban ugyanaz a logika); itt csak megjelenítés és kérés.
import { t as tr, ft } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../context";
import { proposalStatusText } from "../domain/priceProposals";
export function PriceProposals(props) {
    const { place, hasOwner, iAmOwner, drink, onDoneReporting } = props;
    const { repo, user, proposals, now, toast } = useApp();
    const [price, setPrice] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const formRef = useRef(null);
    // a „Más az ár?” gomb az itallapon van, az űrlap lejjebb – odagörgetünk
    useEffect(() => {
        if (drink)
            formRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }, [drink?.id]);
    const t = now.getTime();
    const mine = proposals
        .filter((p) => p.placeId === place.id)
        .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.createdAt - a.createdAt)
        .slice(0, 6);
    const run = async (f, ok) => {
        setBusy(true);
        try {
            const r = await f();
            toast(r.ok ? ok : (r.error ?? tr("Nem sikerült.")));
            return r.ok;
        }
        catch (e) {
            toast(e instanceof Error ? e.message : tr("Nem sikerült."));
            return false;
        }
        finally {
            setBusy(false);
        }
    };
    const submit = async () => {
        if (!drink)
            return;
        const ok = await run(() => repo.submitPriceProposal({ placeId: place.id, drinkId: drink.id, newPrice: Number(price), note }, user), hasOwner ? tr("Köszi! A kocsmáros 7 napon belül dönthet, a többiek addig szavazhatnak.") : tr("Köszi! Ha 10-en megerősítik (80% felett), az ár frissül."));
        if (ok) {
            setPrice("");
            setNote("");
            onDoneReporting();
        }
    };
    if (!mine.length && !drink)
        return null;
    return (_jsxs("section", { className: "proposals", children: [_jsx("h3", { className: "sec", children: tr("Ár-változás jelzések") }), drink && (_jsxs("div", { className: "proposal-form", ref: formRef, children: [_jsxs("div", { children: [_jsx("strong", { children: drink.name }), " ", _jsxs("span", { className: "muted small", children: [tr("most:"), " ", ft(drink.price)] })] }), _jsxs("div", { className: "row", children: [_jsx("input", { type: "number", inputMode: "numeric", step: "10", min: "200", placeholder: tr("Új ár (Ft)"), value: price, onChange: (e) => setPrice(e.target.value), autoFocus: true }), _jsx("input", { placeholder: tr("Megjegyzés (pl. ma láttam az itallapon)"), maxLength: 200, value: note, onChange: (e) => setNote(e.target.value) })] }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn primary", disabled: busy || !(Number(price) > 0), onClick: submit, children: tr("Jelzem") }), _jsx("button", { className: "btn ghost", onClick: onDoneReporting, children: tr("Mégse") })] }), _jsx("p", { className: "muted small", children: hasOwner
                            ? tr("A hely kocsmárosa 7 napig dönthet; ha nem reagál, a szavazatok döntenek (10 👍 és legalább 80%).")
                            : tr("Ha legalább 10-en megerősítik és a szavazatok legalább 80%-a 👍, az ár automatikusan frissül. 14 nap után a jelzés lejár.") })] })), _jsx("ul", { className: "proposal-list", children: mine.map((p) => (_jsx(ProposalRow, { p: p, hasOwner: hasOwner, iAmOwner: iAmOwner, now: t, busy: busy, uid: user.uid, onVote: (v) => run(() => repo.votePriceProposal(p.id, v, user), v === "up" ? tr("Köszi, 👍 rögzítve.") : tr("Köszi, 👎 rögzítve.")), onDecide: (accept) => run(() => repo.decidePriceProposal(p.id, accept, user), accept ? tr("Elfogadva – az ár frissült.") : tr("Elutasítva.")) }, p.id))) })] }));
}
function ProposalRow(props) {
    const { p, hasOwner, iAmOwner, now, busy, uid, onVote, onDecide } = props;
    const open = p.status === "open";
    const myVote = p.up.includes(uid) ? "up" : p.down.includes(uid) ? "down" : null;
    return (_jsxs("li", { className: `proposal ${p.status}`, children: [_jsxs("div", { children: [_jsx("strong", { children: p.drinkName }), " ", _jsx("span", { className: "muted small", children: p.oldPrice !== undefined ? `${ft(p.oldPrice)} → ` : tr("új ár: ") }), _jsx("strong", { children: ft(p.newPrice) }), _jsxs("span", { className: "muted small block", children: [p.createdByName, " ", tr("jelezte"), p.note ? ` · „${p.note}”` : ""] }), _jsx("span", { className: "small block", children: proposalStatusText(p, hasOwner, now) })] }), open && iAmOwner && (_jsxs("div", { className: "proposal-actions", children: [_jsx("button", { className: "mini ok", disabled: busy, onClick: () => onDecide(true), children: tr("Elfogadom") }), _jsx("button", { className: "mini", disabled: busy, onClick: () => onDecide(false), children: tr("Elutasítom") })] })), open && !iAmOwner && p.createdBy !== uid && (_jsxs("div", { className: "proposal-actions", children: [_jsxs("button", { className: `mini${myVote === "up" ? " on" : ""}`, disabled: busy, onClick: () => onVote("up"), "aria-label": tr("Igaz, ennyi"), children: ["\uD83D\uDC4D ", p.up.length] }), _jsxs("button", { className: `mini${myVote === "down" ? " on" : ""}`, disabled: busy, onClick: () => onVote("down"), "aria-label": tr("Nem igaz"), children: ["\uD83D\uDC4E ", p.down.length] })] }))] }));
}
