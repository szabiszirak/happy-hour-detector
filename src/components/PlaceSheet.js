import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Price, RatesNote } from "./Price";
import { t as tr, ft, getLang, dn } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { distanceM, formatDistance, walkMinutes } from "../domain/geo";
import { describeDays, formatMinutes, happyHourStatus, slotMinutesLeft } from "../domain/happyHour";
import { currentPrice, formatVolume, orderPlaceMenu, pricePerLiter } from "../domain/pricing";
import { priceFreshness, priceSourceLabel } from "../domain/priceSource";
import { drinkOrigin, ORIGIN_LABELS } from "../domain/ownerPricing";
import { PriceProposals } from "./PriceProposals";
import { WebsiteUpdateReview } from "./WebsiteUpdateReview";
import { closureReasons, closureWarning, isClosureSuspect } from "../domain/closure";
import { SITE_HEALTH } from "../data/siteHealth";
import { drinkConfirmation } from "../domain/ownership";
import { canEditPlaceAs, canManagePlace, claimButtonState } from "../domain/account";
import { withinBudget } from "../domain/priceBudget";
import { extractPrice, REPORT_STATUS_LABELS, REPORT_TTL_MS, reportStatus, timeAgo } from "../domain/reports";
import { matchScore } from "../domain/match";
import { STYLE_LABELS, VIBE_LABELS } from "../domain/types";
import { PlaceEditor } from "./PlaceEditor";
import { formatOpeningHours, openState } from "../domain/openingHours";
import { OpenBadge } from "./Lists";
import { ReviewsSection, RatingBadge } from "./Reviews";
import { PlaceOrderFeedback } from "./PlaceOrderFeedback";
import { googleMapsUrl } from "../domain/links";
import { PlaceIconTile } from "./PlaceIcon";
import { iconOf } from "../data/placeIcons";
import { placeShareText, placeShareUrl } from "../domain/share";
import { track } from "../data/telemetry";
export function PlaceSheet({ place, onClose }) {
    const { repo, user, profile, reports, now, pos, toast, owners, livePromos, myClaims, openClaim, accountMode, ownerAccount, openOwnerDashboard, favorites, toggleFavorite, closures, websiteUpdates } = useApp();
    const fav = favorites.includes(place.id);
    const share = async () => {
        const url = placeShareUrl(location.href, place.id);
        const text = placeShareText(place);
        track("place_share", { placeId: place.id });
        try {
            if (navigator.share) {
                await navigator.share({ title: place.name, text, url });
                return;
            }
            await navigator.clipboard.writeText(`${text}\n${url}`);
            toast(tr("Link másolva – küldd el a társaságnak."));
        }
        catch (e) {
            if (e?.name !== "AbortError")
                toast(tr("A hely linkje: {url}", { url }));
        }
    };
    const [editing, setEditing] = useState(false);
    const [reportDrinkId, setReportDrinkId] = useState(null);
    const [text, setText] = useState("");
    const [drinkId, setDrinkId] = useState("");
    const st = happyHourStatus(place, now);
    const dist = distanceM(pos, place.location);
    const match = matchScore(place, profile, now);
    const t = Date.now(); // bejelentések, megerősítések: valós idő
    const placeReports = reports.filter((r) => r.placeId === place.id).sort((a, b) => b.createdAt - a.createdAt);
    const owner = owners[place.id];
    // kocsmáros jogok csak kocsmáros fiókban és csak igazolás után (domain/account.ts)
    const iAmOwner = canManagePlace(accountMode, user.uid, place.id, owners);
    const canEdit = canEditPlaceAs(accountMode, user.uid, place.id, owners);
    const claimState = claimButtonState(accountMode, user.uid, ownerAccount, place.id, myClaims, owners);
    const menu = orderPlaceMenu(place, livePromos);
    const icon = iconOf(place);
    const mapsUrl = googleMapsUrl(place);
    if (editing)
        return _jsx(PlaceEditor, { place: place, ownerMode: iAmOwner, onClose: () => setEditing(false) });
    const submitReport = async () => {
        const clean = text.trim();
        if (clean.length < 3)
            return;
        const drink = place.drinks.find((d) => d.id === drinkId);
        await repo.addReport({
            placeId: place.id,
            userId: user.uid,
            userName: user.displayName.split(" ")[0],
            text: clean.slice(0, 280),
            drinkName: drink?.name,
            price: extractPrice(clean),
            createdAt: Date.now(),
            expiresAt: Date.now() + REPORT_TTL_MS,
            confirms: [],
            denies: [],
        });
        setText("");
        setDrinkId("");
        toast(tr("Bejelentés elküldve – 12 óráig látható."));
    };
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": place.name, children: [_jsxs("div", { className: "sheet-head", children: [_jsx(PlaceIconTile, { place: place, size: 52, hh: happyHourStatus(place, now).kind === "active" }), _jsxs("div", { className: "sheet-title", children: [owner && _jsx("span", { className: "verified-badge", children: tr("✓ Kocsmáros által ellenőrzött") }), _jsx("h2", { children: place.name }), _jsxs("p", { className: "muted small", children: [place.address, " \u00B7 ", formatDistance(dist), " \u00B7 ", walkMinutes(dist), " ", tr("perc séta")] })] }), _jsxs("div", { className: "sheet-actions", children: [_jsx("button", { className: `icon-btn fav-btn ${fav ? "on" : ""}`, onClick: () => toggleFavorite(place.id), "aria-pressed": fav, "aria-label": fav ? tr("Kedvencekből ki") : "Kedvencekhez", title: fav ? tr("Kedvenc – koppints a törléshez") : "Kedvencekhez", children: fav ? "♥" : "♡" }), _jsx("button", { className: "icon-btn", onClick: share, "aria-label": tr("Megosztás"), title: tr("Link megosztása"), children: "\uD83D\uDD17" }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": tr("Bezárás"), children: "\u2715" })] })] }), _jsxs("div", { className: "sheet-badges", children: [_jsx(OpenBadge, { state: openState(place.info?.openingHours, now) }), _jsx(RatingBadge, { placeId: place.id }), _jsxs("span", { className: `vibe kind-chip ${icon.uncertain ? "uncertain" : ""}`, children: [tr(icon.label), icon.uncertain ? tr(" · típus ellenőrizendő") : ""] }), place.drinks.length > 0 && (_jsxs("span", { className: `match ${match >= 80 ? "hi" : match >= 50 ? "mid" : "lo"}`, children: [match, tr("%-ban passzol az ízlésedhez")] })), place.vibes.map((v) => (_jsx("span", { className: "vibe", children: tr(VIBE_LABELS[v]) }, v)))] }), place.description && _jsx("p", { className: "place-desc", children: place.description }), place.photos && place.photos.length > 0 && (_jsx("div", { className: "photo-strip", children: place.photos.map((ph) => (_jsx("img", { src: ph.url, alt: tr("{name} – fotó", { name: place.name }), loading: "lazy" }, ph.id))) })), _jsxs("dl", { className: "facts", children: [place.info?.openingHours && (_jsxs(_Fragment, { children: [_jsx("dt", { children: tr("Nyitvatartás") }), _jsxs("dd", { children: [formatOpeningHours(place.info.openingHours), place.info.openingHoursSource && (_jsxs("a", { className: "tag-source tag-hours", href: place.info.openingHoursSource.url, target: "_blank", rel: "noopener noreferrer", children: [priceSourceLabel(place.info.openingHoursSource, now), " \u2197"] }))] })] })), place.info?.website && (_jsxs(_Fragment, { children: [_jsx("dt", { children: tr("Weboldal") }), _jsx("dd", { children: _jsx("a", { href: place.info.website, target: "_blank", rel: "noreferrer", children: place.info.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") }) })] })), place.info?.phone && (_jsxs(_Fragment, { children: [_jsx("dt", { children: tr("Telefon") }), _jsx("dd", { children: place.info.phone })] })), _jsx("dt", { children: tr("Forrás") }), _jsx("dd", { children: place.osmId ? (_jsx("a", { href: `https://www.openstreetmap.org/${place.osmId}`, target: "_blank", rel: "noreferrer", children: tr("© OpenStreetMap közreműködők") })) : (place.info?.source?.replace(/^web: /, "web: ") ?? tr("felhasználói beküldés")) })] }), isClosureSuspect(place, SITE_HEALTH[place.id], closures[place.id]) && (_jsxs("p", { className: "check-note closure-note", children: ["\u26A0\uFE0F ", closureWarning(closureReasons(place, SITE_HEALTH[place.id])), " ", tr("Ellenőrzés alatt – indulás előtt érdemes utánanézni.")] })), place.info?.checkNeeded && !owner && (_jsx("p", { className: "check-note", children: tr("⚠️ Ellenőrizendő: webes forrásból vagy étterem/kávézóként van nyilvántartva. Ha jártál itt, erősítsd meg, hogy kocsmaként működik!") })), _jsxs("section", { children: [_jsx("h3", { className: "sec", children: tr("Happy Hour") }), st.kind === "active" && _jsxs("div", { className: "hh-live", children: [tr("🍻 Most zajlik · még"), " ", formatMinutes(st.minutesLeft)] }), st.kind === "upcoming" && _jsxs("div", { className: "hh-soon", children: ["\u23F3 ", formatMinutes(st.minutesUntil), " ", tr("múlva indul")] }), place.happyHours.length === 0 && (_jsx("p", { className: "empty", children: owner ? (iAmOwner ? tr("Még nem adtál meg happy hourt – a Szerkesztés gombbal felviheted.") : tr("A kocsmáros még nem adott meg happy hourt.")) : tr("Nincs megadott happy hour. Tudsz róla? Szerkeszd!") })), _jsx("ul", { className: "slots", children: place.happyHours.map((h) => (_jsxs("li", { className: slotMinutesLeft(h, now) !== null ? "live" : "", children: [_jsxs("strong", { children: [describeDays(h.days), " ", h.start, "\u2013", h.end, h.source && (_jsx("a", { className: "tag-source", href: h.source.url, target: "_blank", rel: "noopener noreferrer", children: tr("A hely honlapjáról ↗") }))] }), _jsx("span", { children: h.note })] }, h.id))) })] }), _jsxs("section", { children: [_jsx("h3", { className: "sec", children: tr("Itallap") }), place.drinks.length === 0 && (_jsx("p", { className: "empty", children: tr("Még nincs itt ár. Tudod, mennyi egy korsó? A Szerkesztés gombbal felviheted.") })), _jsx("table", { className: "drinks", children: _jsx("tbody", { children: menu.map(({ drink: d, promo }) => {
                                    const cp = currentPrice(d, place, now);
                                    const conf = drinkConfirmation(place, d);
                                    const fits = withinBudget(d, cp.price, profile);
                                    return (_jsxs("tr", { className: promo ? "promoted" : "", children: [_jsxs("td", { children: [promo && _jsx("span", { className: "tag-sponsored", children: tr("Szponzorált") }), _jsx("strong", { children: dn(d.name) }), promo?.tagline && _jsx("span", { className: "promo-tagline", children: promo.tagline }), _jsxs("span", { className: "muted small", children: [tr(STYLE_LABELS[d.style]), " \u00B7 ", formatVolume(d.volumeL, getLang()), conf.lastAt ? tr(" · ✔ {p0} megerősítve", { p0: timeAgo(conf.lastAt, t) }) : ""] }), (() => {
                                                        const o = drinkOrigin(d, !!owner);
                                                        return o === "owner" || o === "menu" ? _jsxs("span", { className: "tag-owner", title: tr("Az ellenőrzött kocsmáros adta meg"), children: ["\u2713 ", tr(ORIGIN_LABELS[o])] }) : null;
                                                    })(), d.source && (_jsxs("a", { className: `price-source muted small${priceFreshness(d.source, now) !== "fresh" ? " stale" : ""}`, href: d.source.url, target: "_blank", rel: "noopener noreferrer", children: [priceSourceLabel(d.source, now), " \u2197"] })), fits === true && _jsx("span", { className: "budget-ok", children: tr("keretben") })] }), _jsxs("td", { className: "num", children: [_jsx(Price, { huf: cp.price, className: cp.isHH ? "hh-price" : "" }), cp.isHH && _jsx("s", { className: "muted small", children: ft(d.price) }), !cp.isHH && d.hhPrice !== undefined && _jsxs("span", { className: "muted small", children: [tr("HH:"), " ", ft(d.hhPrice)] }), _jsxs("span", { className: "muted small", children: [ft(pricePerLiter(cp.price, d.volumeL)), "/l"] })] }), _jsxs("td", { children: [!d.menuOf && _jsx("button", { className: "mini", title: tr("Még mindig ennyi?"), onClick: async () => {
                                                            await repo.confirmDrinkPrice(place.id, d.id, user.uid);
                                                            toast(tr("Köszi! Az ár megerősítve. 🎖️"));
                                                        }, children: tr("✔ Stimmel") }), !d.menuOf && !iAmOwner && (_jsx("button", { className: "mini link", title: tr("Más az ár? Jelezd, a többiek megerősíthetik."), onClick: () => setReportDrinkId(d.id), children: tr("Más az ár?") }))] })] }, d.id));
                                }) }) }), place.drinks.length > 0 && _jsx(RatesNote, {}), _jsx("p", { className: "muted small", children: owner
                                ? iAmOwner
                                    ? tr("A te helyed: az itallapot a Szerkesztés gombbal frissítheted.")
                                    : tr("Az itallapot a kocsmáros kezeli. Változott az ár? Nyomd meg a „Más az ár?” gombot – a kocsmáros vagy a többi vendég szavazata dönt.")
                                : tr("Változott az ár vagy hiányzik egy ital? A Szerkesztés gombbal bárki javíthatja.") })] }), iAmOwner && websiteUpdates[place.id] && _jsx(WebsiteUpdateReview, { place: place, update: websiteUpdates[place.id] }), _jsx(PriceProposals, { place: place, hasOwner: !!owner, iAmOwner: iAmOwner, drink: place.drinks.find((d) => d.id === reportDrinkId) ?? null, onDoneReporting: () => setReportDrinkId(null) }), _jsx(ReviewsSection, { place: place }), _jsx(PlaceOrderFeedback, { placeId: place.id }), _jsxs("section", { children: [_jsx("h3", { className: "sec", children: tr("Közösségi bejelentések") }), _jsxs("div", { className: "composer", children: [_jsx("textarea", { value: text, onChange: (e) => setText(e.target.value), placeholder: tr("pl. Gyertek ide, ma csak 700 Ft az Arany Ászok!"), maxLength: 280, rows: 2 }), _jsxs("div", { className: "composer-row", children: [_jsxs("select", { value: drinkId, onChange: (e) => setDrinkId(e.target.value), children: [_jsx("option", { value: "", children: tr("Ital (nem kötelező)") }), place.drinks.map((d) => (_jsx("option", { value: d.id, children: dn(d.name) }, d.id)))] }), _jsx("button", { className: "btn primary", disabled: text.trim().length < 3, onClick: submitReport, children: tr("Bejelentem") })] })] }), placeReports.length === 0 && _jsx("p", { className: "empty", children: tr("Még nincs bejelentés. Légy az első!") }), _jsx("ul", { className: "reports", children: placeReports.map((r) => {
                                const status = reportStatus(r, t);
                                const mine = r.userId === user.uid;
                                return (_jsxs("li", { className: `report ${status}`, children: [_jsxs("div", { className: "report-top", children: [_jsx("strong", { children: r.userName }), _jsx("span", { className: `rstatus ${status}`, children: tr(REPORT_STATUS_LABELS[status]) }), _jsx("span", { className: "muted small", children: timeAgo(r.createdAt, t) })] }), _jsxs("p", { children: ["\u201E", r.text, "\u201D"] }), status !== "expired" && (_jsxs("div", { className: "votes", children: [_jsxs("button", { className: `mini ${r.confirms.includes(user.uid) ? "on" : ""}`, disabled: mine, onClick: () => repo.voteReport(r.id, user.uid, "confirm"), children: [tr("👍 Igaz ("), r.confirms.length, ")"] }), _jsxs("button", { className: `mini ${r.denies.includes(user.uid) ? "on" : ""}`, disabled: mine, onClick: () => repo.voteReport(r.id, user.uid, "deny"), children: [tr("👎 Már nem ("), r.denies.length, ")"] })] }))] }, r.id));
                            }) })] }), _jsxs("div", { className: "sheet-actions", children: [canEdit && (_jsx("button", { className: "btn", onClick: () => setEditing(true), children: tr("✏️ Szerkesztés") })), _jsx(ClaimButton, { state: claimState, onClaim: () => openClaim(place.id), onDashboard: openOwnerDashboard }), _jsx("a", { className: "btn ghost", href: mapsUrl, target: "_blank", rel: "noreferrer", children: tr("Útvonal (Google Térkép)") })] }), place.updatedAt && (_jsxs("p", { className: "muted small", children: [tr("Utoljára módosította:"), " ", place.updatedBy ?? "?", ", ", timeAgo(place.updatedAt, t)] }))] }) }));
}
/** „Ez az én helyem” – csak kocsmáros fiókban (vendég fiókban nem jelenik meg). */
function ClaimButton({ state, onClaim, onDashboard }) {
    switch (state) {
        case "hidden":
            return null;
        case "claim":
        case "retry":
            return (_jsxs("button", { className: "btn claim-btn", onClick: onClaim, children: [tr("🏪 Ez az én helyem"), state === "retry" ? tr(" – újra") : ""] }));
        case "needs-account":
            return (_jsx("button", { className: "btn claim-btn", onClick: onDashboard, children: tr("🏪 Ez az én helyem") }));
        case "pending":
            return (_jsx("button", { className: "btn ghost", onClick: onDashboard, children: tr("🏪 Igénylésed függőben") }));
        case "mine":
            return (_jsx("button", { className: "btn ghost", onClick: onDashboard, children: tr("✓ A te helyed – Kocsmáros felület") }));
        case "taken":
            return _jsx("span", { className: "muted small taken-note", children: tr("Ennek a helynek már van ellenőrzött kocsmárosa.") });
    }
}
