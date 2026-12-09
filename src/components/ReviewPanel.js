import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useApp } from "../context";
import { CLAIM_ROLE_LABELS, DOC_KIND_LABELS } from "../domain/ownership";
import { promotionEnded } from "../domain/pricing";
import { timeAgo } from "../domain/reports";
import { CLOSURE_REASON_LABELS, closureReasons, isClosureSuspect } from "../domain/closure";
import { SITE_HEALTH } from "../data/siteHealth";
import { formatOpeningHours } from "../domain/openingHours";
import { osmHoursDiffer } from "../domain/websiteHours";
/**
 * Elbírálói felület: kocsmáros-igénylések és kiemelési kérések.
 * Éles módban csak `admin` jogú felhasználó látja (és a firestore.rules is csak neki enged írni).
 */
export function ReviewPanel({ api, onClose }) {
    const { repo, promotions, places, toast, closures } = useApp();
    const [claims, setClaims] = useState([]);
    useEffect(() => api.subscribePendingClaims(setClaims), [api]);
    const now = Date.now();
    const requests = promotions.filter((p) => p.status === "requested" && !promotionEnded(p, now));
    const placeName = (id) => places.find((p) => p.id === id)?.name ?? id;
    const suspects = places
        .filter((p) => isClosureSuspect(p, SITE_HEALTH[p.id], closures[p.id]))
        .map((p) => ({ place: p, reasons: closureReasons(p, SITE_HEALTH[p.id]) }));
    const hourConflicts = places.filter((p) => osmHoursDiffer(p.info));
    const run = async (f, ok) => {
        try {
            await f();
            toast(ok);
        }
        catch (e) {
            toast(e instanceof Error ? e.message : t("Nem sikerült."));
        }
    };
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet review", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": t(api.label), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { children: [_jsx("span", { className: "muted small", children: repo.mode === "demo" ? t("Éles módban csak admin jogú felhasználó látja") : "Admin" }), _jsx("h2", { children: t(api.label) })] }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": t("Bezárás"), children: "\u2715" })] }), _jsxs("section", { children: [_jsxs("h3", { className: "sec", children: [t("Függő kocsmáros-igénylések ("), claims.length, ")"] }), claims.length === 0 && _jsx("p", { className: "empty", children: t("Nincs elbírálásra váró igénylés.") }), claims.map((c) => (_jsx(ClaimReview, { claim: c, api: api, run: run, now: now }, c.id)))] }), _jsxs("section", { children: [_jsxs("h3", { className: "sec", children: [t("Kiemelési kérések ("), requests.length, ")"] }), requests.length === 0 && _jsx("p", { className: "empty", children: t("Nincs függő kiemelési kérés.") }), _jsx("ul", { className: "promo-list", children: requests.map((p) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsxs("strong", { children: [placeName(p.placeId), " \u00B7 ", p.drinkName] }), p.tagline && _jsxs("span", { className: "muted small", children: [" \u00B7 ", p.tagline] }), _jsxs("span", { className: "muted small block", children: [Math.round((p.until - p.startsAt) / 86400000), " ", t("nap · kérve"), " ", timeAgo(p.requestedAt, now)] })] }), _jsx("button", { className: "mini ok", onClick: () => run(() => api.decidePromotion(p.id, "activate"), t("Kiemelés aktiválva.")), children: t("Díj rendezve – aktiválás") }), _jsx("button", { className: "mini", onClick: () => run(() => api.decidePromotion(p.id, "reject", t("Nem felel meg a feltételeknek")), t("Kérés elutasítva.")), children: t("Elutasítás") })] }, p.id))) })] }), _jsxs("section", { children: [_jsxs("h3", { className: "sec", children: [t("Lehet, hogy bezárt ("), suspects.length, ")"] }), suspects.length === 0 && _jsx("p", { className: "empty", children: t("Nincs ellenőrizendő hely.") }), _jsx("p", { className: "muted small", children: t("Automatikus jelzések: eltűnt az OpenStreetMapből, vagy a honlap két egymás utáni havi ellenőrzéskor sem volt elérhető. A „Bezárt” döntés után a hely kikerül az appból; a „Nyitva van” elrejti a jelzést, amíg új hiba nem jön.") }), _jsx("ul", { className: "promo-list", children: suspects.map(({ place, reasons }) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("strong", { children: place.name }), _jsxs("span", { className: "muted small block", children: [place.address || t("cím nélkül"), " \u00B7 ", reasons.map((r) => t(CLOSURE_REASON_LABELS[r])).join("; "), place.info?.website && (_jsxs(_Fragment, { children: [" · ", _jsx("a", { href: place.info.website, target: "_blank", rel: "noopener noreferrer", children: t("honlap ↗") })] }))] })] }), _jsx("button", { className: "mini", onClick: () => run(() => api.decideClosure(place.id, "closed", reasons.join(",")), t("{name}: bezártnak jelölve, kikerül az appból.", { name: place.name })), children: t("Bezárt") }), _jsx("button", { className: "mini ok", onClick: () => run(() => api.decideClosure(place.id, "open"), t("{name}: nyitva van, jelzés elrejtve.", { name: place.name })), children: t("Nyitva van") })] }, place.id))) })] }), _jsxs("section", { children: [_jsxs("h3", { className: "sec", children: [t("Nyitvatartás: az OpenStreetMapben más áll ("), hourConflicts.length, ")"] }), hourConflicts.length === 0 && _jsx("p", { className: "empty", children: t("Nincs eltérés.") }), _jsx("p", { className: "muted small", children: t("Az appban a hely honlapjáról olvasott nyitvatartás látszik (fél évnél nem régebbi letöltésből). Ha mégis az OpenStreetMapé a jó, a kocsmáros a Szerkesztésben átírhatja; ha a honlapé, az OpenStreetMapben érdemes javítani.") }), _jsx("ul", { className: "promo-list", children: hourConflicts.map((p) => (_jsx("li", { children: _jsxs("div", { children: [_jsx("strong", { children: p.name }), _jsxs("span", { className: "muted small block", children: [t("Honlap (ez látszik):"), " ", formatOpeningHours(p.info.openingHours), " · ", _jsx("a", { href: p.info.openingHoursSource.url, target: "_blank", rel: "noopener noreferrer", children: t("forrás ↗") })] }), _jsxs("span", { className: "muted small block", children: [t("OpenStreetMap:"), " ", formatOpeningHours(osmHoursDiffer(p.info))] })] }) }, p.id))) })] })] }) }));
}
function ClaimReview({ claim: c, api, run, now, }) {
    const [note, setNote] = useState("");
    return (_jsxs("article", { className: "claim-row review-card", children: [_jsxs("div", { className: "claim-row-head", children: [_jsx("strong", { children: c.placeName }), _jsx("span", { className: "muted small", children: timeAgo(c.createdAt, now) })] }), _jsxs("dl", { className: "facts", children: [_jsx("dt", { children: t("Igénylő") }), _jsxs("dd", { children: [c.userName, " (", t(CLAIM_ROLE_LABELS[c.role]), ")"] }), _jsx("dt", { children: t("Vállalkozás") }), _jsx("dd", { children: c.businessName }), _jsx("dt", { children: t("Adószám") }), _jsx("dd", { children: c.taxNumber }), c.companyReg && (_jsxs(_Fragment, { children: [_jsx("dt", { children: t("Cégjegyzékszám") }), _jsx("dd", { children: c.companyReg })] })), _jsx("dt", { children: t("Kapcsolattartó") }), _jsxs("dd", { children: [c.contactName, " \u00B7 ", c.phone] })] }), _jsx("ul", { className: "doc-list", children: c.documents.map((d) => (_jsx(DocPreview, { doc: d, api: api }, d.id))) }), _jsx("p", { className: "fine", children: t("Ellenőrizd: a név és a cím egyezik-e a fotón / blokkon, és az adószám a NAV adószám-lekérdezőben a vállalkozáshoz tartozik-e.") }), _jsxs("div", { className: "review-actions", children: [_jsx("button", { className: "btn primary", onClick: () => run(() => api.reviewClaim(c.id, { action: "verify" }), t("Kocsmáros hitelesítve.")), children: t("✓ Jóváhagyás") }), _jsx("input", { value: note, onChange: (e) => setNote(e.target.value), placeholder: t("Elutasítás oka"), "aria-label": t("Elutasítás oka") }), _jsx("button", { className: "btn", disabled: !note.trim(), onClick: () => run(() => api.reviewClaim(c.id, { action: "reject", note }), t("Igénylés elutasítva.")), children: t("Elutasítás") })] })] }));
}
function DocPreview({ doc, api }) {
    const [url, setUrl] = useState(doc.previewUrl);
    useEffect(() => {
        let live = true;
        if (!doc.previewUrl)
            api.documentUrl(doc).then((u) => live && setUrl(u)).catch(() => { });
        return () => {
            live = false;
        };
    }, [doc, api]);
    return (_jsxs("li", { children: [url && doc.mime.startsWith("image/") ? _jsx("img", { src: url, alt: t(DOC_KIND_LABELS[doc.kind]) }) : _jsx("span", { className: "doc-icon", children: t("PDF") }), _jsxs("span", { className: "doc-name", children: [t(DOC_KIND_LABELS[doc.kind]), _jsx("span", { className: "muted small block", children: doc.name })] }), url && (_jsx("a", { className: "mini", href: url, target: "_blank", rel: "noreferrer", children: t("Megnyitás") }))] }));
}
