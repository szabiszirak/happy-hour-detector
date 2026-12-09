import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t as tr, ft, loc } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { CLAIM_ROLE_LABELS, CLAIM_STATUS_LABELS, DOC_KIND_LABELS, DOC_RETENTION_DAYS } from "../domain/ownership";
import { buildPromotionRequest, PROMO_LIMITS, promotionEnded, promotionStateLabel, } from "../domain/pricing";
import { timeAgo } from "../domain/reports";
import { buildOwnerAccount, ownerDashboardState, validateOwnerAccountDraft } from "../domain/account";
import { PlaceEditor } from "./PlaceEditor";
export function ClaimStatusBadge({ status }) {
    return _jsx("span", { className: `claim-status ${status}`, children: tr(CLAIM_STATUS_LABELS[status]) });
}
/** Kocsmáros felület: igénylések állapota, ellenőrzött helyek kezelése, kiemelések. */
export function OwnerDashboard({ myClaims, onClose, onPickPlace }) {
    const { user, owners, places, promotions, openPlace, ownerAccount, caps } = useApp();
    const [editing, setEditing] = useState(null);
    // csak kocsmáros fiókban kezelhető helyek (domain/account.ts capabilities)
    const mine = places.filter((p) => caps.managedPlaceIds.includes(p.id));
    const state = ownerDashboardState(user.uid, ownerAccount, myClaims, owners);
    const t = Date.now();
    if (editing)
        return _jsx(PlaceEditor, { place: editing, ownerMode: true, onClose: () => setEditing(null) });
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet owner", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": tr("Kocsmáros felület"), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { children: [_jsx("span", { className: "muted small", children: user.displayName }), _jsx("h2", { children: tr("Kocsmáros felület") })] }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": tr("Bezárás"), children: "\u2715" })] }), state === "no-account" && _jsx(OwnerAccountCard, {}), state !== "no-account" && (_jsxs("ol", { className: "owner-steps", "aria-label": tr("A kocsmáros profil lépései"), children: [_jsxs("li", { className: "done", children: [_jsx("span", { children: "\u2713" }), tr("Kocsmáros fiók")] }), _jsxs("li", { className: state === "pick-place" ? "on" : "done", children: [_jsx("span", { children: state === "pick-place" ? "2" : "✓" }), tr("Hely kiválasztása és igénylése")] }), _jsxs("li", { className: state === "active" ? "done" : state === "pending" ? "on" : "", children: [_jsx("span", { children: state === "active" ? "✓" : "3" }), tr("Igazolás")] })] })), state === "pick-place" && (_jsxs("section", { className: "pick-guide", children: [_jsx("h3", { children: tr("Válaszd ki a helyed") }), _jsxs("p", { children: [tr("Keresd meg a kocsmádat a"), " ", _jsx("b", { children: tr("térképen") }), " ", tr("vagy a"), " ", _jsx("b", { children: tr("Kocsmák") }), " ", tr("listában, nyisd meg az adatlapját, és koppints az"), " ", _jsx("b", { children: tr("„Ez az én helyem”") }), " ", tr("gombra. Utána 3 lépésben igazolod: vállalkozás adatai → igazolások → beküldés.")] }), _jsx("button", { className: "btn primary", onClick: onPickPlace, children: tr("📍 Hely kiválasztása a térképen / listában") })] })), state === "pending" && (_jsxs("section", { className: "pick-guide", children: [_jsx("h3", { children: tr("Igazolás folyamatban") }), _jsx("p", { children: tr("Az igénylésedet ellenőrizzük. Amíg nincs döntés, a hely adatait még nem szerkesztheted és kiemelést sem kérhetsz.") }), _jsx("button", { className: "btn ghost", onClick: onPickPlace, children: tr("Másik hely igénylése") })] })), mine.map((p) => (_jsxs("section", { className: "owner-card", children: [_jsxs("div", { className: "owner-card-head", children: [_jsxs("div", { children: [_jsx("h3", { children: p.name }), _jsx("span", { className: "muted small", children: p.address })] }), _jsx("span", { className: "verified-badge", children: tr("✓ Ellenőrzött kocsmáros") })] }), _jsxs("p", { className: "muted small", children: [p.drinks.length, " ", tr("ital ·"), " ", p.happyHours.length, " ", tr("happy hour sáv ·"), " ", p.photos?.length ?? 0, " ", tr("fotó"), p.info?.openingHours ? tr(" · nyitvatartás megadva") : tr(" · nyitvatartás hiányzik")] }), _jsxs("div", { className: "owner-actions", children: [_jsx("button", { className: "btn", onClick: () => setEditing(p), children: tr("✏️ Adatok, nyitvatartás, HH, képek, itallap") }), _jsx("button", { className: "btn ghost", onClick: () => {
                                        onClose();
                                        openPlace(p.id);
                                    }, children: tr("Adatlap megtekintése") })] }), _jsx(PromotionManager, { place: p, promos: promotions.filter((x) => x.placeId === p.id) })] }, p.id))), myClaims.length > 0 && (_jsxs("section", { children: [_jsx("h3", { className: "sec", children: tr("Igényléseid") }), _jsx("ul", { className: "claim-list", children: myClaims.map((c) => (_jsx(ClaimRow, { claim: c, t: t }, c.id))) })] }))] }) }));
}
function ClaimRow({ claim: c, t }) {
    const { repo, user, toast } = useApp();
    return (_jsxs("li", { className: "claim-row", children: [_jsxs("div", { className: "claim-row-head", children: [_jsx("strong", { children: c.placeName }), _jsx(ClaimStatusBadge, { status: c.status })] }), _jsxs("span", { className: "muted small", children: [tr(CLAIM_ROLE_LABELS[c.role]), " \u00B7 ", c.businessName, " \u00B7 ", c.taxNumber, " ", tr("· beküldve"), " ", timeAgo(c.createdAt, t)] }), _jsx("ul", { className: "doc-list compact", children: c.documents.map((d) => (_jsxs("li", { children: [d.previewUrl ? _jsx("img", { src: d.previewUrl, alt: "" }) : _jsx("span", { className: "doc-icon", children: d.mime === "application/pdf" ? "PDF" : "IMG" }), _jsx("span", { className: "doc-name", children: tr(DOC_KIND_LABELS[d.kind]) }), _jsx(ClaimStatusBadge, { status: c.status })] }, d.id))) }), c.status === "pending" && (_jsxs(_Fragment, { children: [_jsx("p", { className: "fine", children: tr("Az ellenőrzés általában 1–2 munkanap. Ha kell, telefonon keresünk.") }), _jsx("button", { className: "mini", onClick: async () => {
                            await repo.withdrawClaim(c.id, user.uid);
                            toast(tr("Igénylés visszavonva."));
                        }, children: tr("Visszavonás") })] })), c.status === "rejected" && _jsxs("p", { className: "check-note", children: [tr("Elutasítás oka:"), " ", c.reviewNote, tr(". Új igénylést küldhetsz jobb igazolással.")] }), c.status === "verified" && _jsxs("p", { className: "fine", children: [tr("Az igazolásaidat a döntés után"), " ", DOC_RETENTION_DAYS, " ", tr("nappal töröljük.")] })] }));
}
const DAY_OPTIONS = [1, 3, 7, 14, 30];
/** Fizetős ital-kiemelés kérése és állapota egy ellenőrzött helyhez. */
function PromotionManager({ place, promos }) {
    const { repo, user, toast } = useApp();
    const [drinkId, setDrinkId] = useState("");
    const [tagline, setTagline] = useState("");
    const [days, setDays] = useState(7);
    const [err, setErr] = useState(null);
    const now = Date.now();
    const sorted = [...promos].sort((a, b) => b.requestedAt - a.requestedAt);
    const request = async () => {
        setErr(null);
        try {
            const promo = buildPromotionRequest({ placeId: place.id, drinkId, tagline, days, startsAt: Date.now() }, place, true, user.uid, promos, repo.newId("promotions"), Date.now());
            await repo.requestPromotion(promo);
            setDrinkId("");
            setTagline("");
            toast(tr("Kiemelés kérve – a díj egyeztetése után aktiváljuk."));
        }
        catch (e) {
            setErr(e instanceof Error ? e.message : tr("Nem sikerült."));
        }
    };
    return (_jsxs("div", { className: "promo-box", children: [_jsxs("h4", { children: [_jsx("span", { className: "tag-sponsored", children: tr("Szponzorált") }), " ", tr("Ital-kiemelés")] }), _jsxs("p", { className: "fine", children: [tr("A kiemelt italod „Szponzorált” címkével a Piák & árak lista tetején (legfeljebb"), " ", PROMO_LIMITS.maxSponsoredSlots, " ", tr("kiemelt hely, csak ha megfelel a felhasználó szűrésének) és a helyed itallapján felül jelenik meg. A kocsmák sorrendjét nem befolyásolja. Aktiválás a díj egyeztetése után.")] }), sorted.length > 0 && (_jsx("ul", { className: "promo-list", children: sorted.map((p) => (_jsxs("li", { className: promotionEnded(p, now) ? "ended" : "", children: [_jsxs("div", { children: [_jsx("strong", { children: p.drinkName }), p.tagline && _jsxs("span", { className: "muted small", children: [" \u00B7 ", p.tagline] }), _jsxs("span", { className: "muted small block", children: [new Date(p.startsAt).toLocaleDateString(loc()), " \u2013 ", new Date(p.until).toLocaleDateString(loc())] })] }), _jsx("span", { className: `promo-state ${p.status}`, children: promotionStateLabel(p, now) }), p.status === "requested" && (_jsx("button", { className: "mini", onClick: () => repo.cancelPromotionRequest(p.id, user.uid), children: tr("Visszavonás") }))] }, p.id))) })), place.drinks.length === 0 ? (_jsx("p", { className: "muted small", children: tr("Kiemelni a helyed itallapján szereplő italt lehet – előbb vidd fel az itallapot.") })) : (_jsxs("div", { className: "promo-form", children: [_jsxs("select", { value: drinkId, onChange: (e) => setDrinkId(e.target.value), "aria-label": tr("Kiemelendő ital"), children: [_jsx("option", { value: "", children: tr("Melyik italt emeljük ki?") }), place.drinks.map((d) => (_jsxs("option", { value: d.id, children: [d.name, " \u2013 ", ft(d.price)] }, d.id)))] }), _jsx("input", { value: tagline, maxLength: PROMO_LIMITS.taglineMax, onChange: (e) => setTagline(e.target.value), placeholder: tr("Rövid ajánló (nem kötelező)"), "aria-label": tr("Ajánlószöveg") }), _jsx("select", { value: days, onChange: (e) => setDays(Number(e.target.value)), "aria-label": tr("Futamidő"), children: DAY_OPTIONS.map((n) => (_jsxs("option", { value: n, children: [n, " ", tr("nap")] }, n))) }), _jsx("button", { className: "btn primary", disabled: !drinkId, onClick: request, children: tr("Kiemelés kérése") })] })), err && _jsx("p", { className: "field-err", children: err })] }));
}
/** Kocsmáros fiók létrehozása (egyszer). A fiók önmagában nem ad jogot egy helyhez sem. */
function OwnerAccountCard() {
    const { repo, user, toast } = useApp();
    const [email, setEmail] = useState(user.email ?? "");
    const [terms, setTerms] = useState(false);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const errors = validateOwnerAccountDraft({ contactEmail: email, acceptTerms: terms });
    const create = async () => {
        setTried(true);
        if (Object.keys(errors).length)
            return;
        setBusy(true);
        try {
            await repo.createOwnerAccount(buildOwnerAccount({ contactEmail: email, acceptTerms: terms }, user.uid, Date.now()));
            toast(tr("Kocsmáros fiók létrehozva. Most válaszd ki a helyed!"));
        }
        catch (e) {
            toast(e instanceof Error ? e.message : tr("Nem sikerült."));
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("section", { className: "owner-card account-card", children: [_jsx("h3", { children: tr("Kocsmáros fiók létrehozása") }), _jsx("p", { className: "muted small", children: tr("Egyszer kell beállítani. Utána kiválaszthatod a helyed, és igényelheted („Ez az én helyem”). A hely adatait és a kiemeléseket csak az igazolás után kezelheted.") }), _jsxs("label", { className: `field ${tried && errors.contactEmail ? "invalid" : ""}`, children: [_jsx("span", { children: tr("Kapcsolattartó e-mail") }), _jsx("input", { type: "email", value: email, onChange: (e) => setEmail(e.target.value), placeholder: tr("kocsma@pelda.hu") }), tried && errors.contactEmail && _jsx("em", { className: "field-err", children: errors.contactEmail })] }), _jsxs("label", { className: "consent", children: [_jsx("input", { type: "checkbox", checked: terms, onChange: (e) => setTerms(e.target.checked) }), _jsx("span", { children: tr("Elfogadom a kocsmárosi feltételeket: csak valós adatot adok meg a helyemről, a fizetős kiemelés „Szponzorált” jelöléssel jelenik meg, és a kocsmák sorrendjét nem befolyásolja.") })] }), tried && errors.acceptTerms && _jsx("p", { className: "field-err", children: errors.acceptTerms }), _jsx("button", { className: "btn primary", disabled: busy, onClick: create, children: busy ? tr("Létrehozás…") : tr("Kocsmáros fiók létrehozása") })] }));
}
