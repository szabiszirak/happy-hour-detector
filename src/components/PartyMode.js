import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Party Mode (ötlettár M5): meglepetés közeli kocsma sorsolása – véletlenszerű, nem ajánlás.
import { t } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { distanceM, formatDistance, walkMinutes } from "../domain/geo";
import { formatRadius, isAllRadius } from "../domain/searchArea";
import { bearingDeg, compassHu, drawPlace, isRevealed, PARTY_EMPTY_TEXT, parseDrawn, partyCandidates, partyEveningKey, serializeDrawn, walkingRouteUrl, } from "../domain/partyMode";
import { track } from "../data/telemetry";
const DRAWN_KEY = "hhd.party.drawn";
function loadDrawn(now) {
    try {
        return parseDrawn(localStorage.getItem(DRAWN_KEY), partyEveningKey(now));
    }
    catch {
        return [];
    }
}
function saveDrawn(now, ids) {
    try {
        localStorage.setItem(DRAWN_KEY, serializeDrawn(partyEveningKey(now), ids));
    }
    catch {
        /* ignore */
    }
}
/** Irány-nyíl és távolság a kisorsolt helyhez. */
export function PartyDirection({ place }) {
    const { pos } = useApp();
    const d = distanceM(pos, place.location);
    const b = bearingDeg(pos, place.location);
    return (_jsxs("div", { className: "party-dir", children: [_jsx("span", { className: "party-arrow", style: { transform: `rotate(${Math.round(b)}deg)` }, "aria-hidden": true, children: "\u2191" }), _jsxs("span", { children: [_jsx("strong", { children: t(compassHu(b)) }), " ", t("felé ·"), " ", formatDistance(d), " ", t("· kb."), " ", walkMinutes(d), " ", t("perc séta")] })] }));
}
export function PartyModeSheet({ pick, setPick, onClose, onShowOnMap }) {
    const { places, pos, radiusM, profile, accountMode, openPlace } = useApp();
    const realNow = new Date(); // a sorsolás a valódi időre néz (nyitva van-e most)
    const [openOnly, setOpenOnly] = useState(true);
    const [unknownToo, setUnknownToo] = useState(false);
    const [useTaste, setUseTaste] = useState(false);
    const [hidden, setHidden] = useState(pick?.hidden ?? false);
    const [empty, setEmpty] = useState(null);
    const place = pick ? places.find((p) => p.id === pick.placeId) : undefined;
    const canTaste = accountMode === "guest" && profile.categories.length > 0;
    const draw = (again) => {
        const drawn = loadDrawn(realNow);
        const { candidates, reason } = partyCandidates(places, {
            center: pos, radiusM, now: realNow, openOnly, includeUnknownHours: unknownToo, useTaste: canTaste && useTaste, profile, exclude: drawn,
        });
        const chosen = drawPlace(candidates, Math.random);
        if (!chosen) {
            setEmpty(reason ?? "noneInRadius");
            return;
        }
        setEmpty(null);
        saveDrawn(realNow, [...drawn, chosen.id]);
        setPick({ placeId: chosen.id, hidden, revealed: false });
        track(again ? "party_redraw" : "party_draw", { candidates: candidates.length, hidden, openOnly, useTaste });
    };
    const shown = place && pick && isRevealed(pick.hidden, pick.revealed, pos, place.location);
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet party-sheet", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": t("Party Mode"), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { className: "sheet-title", children: [_jsx("h2", { children: t("🎲 Party Mode") }), _jsxs("p", { className: "muted small", children: [t("Kisorsolunk egy kocsmát"), " ", isAllRadius(radiusM) ? t("a teljes területről") : t("a {p0}-es körödön belül", { p0: formatRadius(radiusM) }), " ", t("– meglepetés, hova lyukadtok ki.")] })] }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": t("Bezárás"), children: "\u2715" })] }), _jsxs("div", { className: "party-opts", children: [_jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: openOnly, onChange: (e) => setOpenOnly(e.target.checked) }), " ", t("Csak a most nyitva lévő helyek")] }), openOnly && (_jsxs("label", { className: "check sub", children: [_jsx("input", { type: "checkbox", checked: unknownToo, onChange: (e) => setUnknownToo(e.target.checked) }), " ", t("Az ismeretlen nyitvatartásúak is")] })), canTaste && (_jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: useTaste, onChange: (e) => setUseTaste(e.target.checked) }), " ", t("Az ízlésprofilom szerint")] })), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: hidden, onChange: (e) => setHidden(e.target.checked) }), " ", t("Rejtett mód – a név csak érkezéskor derül ki")] })] }), empty && (_jsxs("div", { className: "party-empty", role: "status", children: [PARTY_EMPTY_TEXT[empty], empty === "allDrawn" && (_jsx("button", { className: "mini", onClick: () => {
                                saveDrawn(realNow, []);
                                setEmpty(null);
                            }, children: t("Kezdjük elölről") }))] })), place && pick ? (_jsxs("div", { className: "party-result", "aria-live": "polite", children: [_jsx("span", { className: "party-label", children: t("🎲 Meglepetés-választás – véletlenszerű, nem ajánlás") }), _jsx("h3", { children: shown ? place.name : t("Titkos hely 🤫") }), shown && _jsx("p", { className: "muted small", children: place.address }), _jsx(PartyDirection, { place: place }), _jsxs("div", { className: "party-actions", children: [_jsx("button", { className: "btn primary", onClick: onShowOnMap, children: t("Mutasd a térképen") }), _jsx("a", { className: "btn", href: walkingRouteUrl(pos, place.location), target: "_blank", rel: "noreferrer", children: t("Gyalogos útvonal ↗") }), !shown && (_jsx("button", { className: "btn", onClick: () => {
                                        setPick({ ...pick, revealed: true });
                                        track("party_reveal");
                                    }, children: t("Felfedem") })), shown && (_jsx("button", { className: "btn", onClick: () => {
                                        onClose();
                                        openPlace(place.id);
                                    }, children: t("Adatlap") })), _jsx("button", { className: "btn", onClick: () => draw(true), children: t("🔁 Újra sorsolás") })] })] })) : (_jsx("button", { className: "btn primary party-go", onClick: () => draw(false), children: t("🎲 Sorsolás") })), _jsx("p", { className: "fine", children: t("Egyenletes véletlen: a szponzorált vagy kiemelt helyek nem kapnak nagyobb esélyt, és a happy hour sem számít bele. Ma este már kisorsolt helyet nem hoz újra.") })] }) }));
}
/** Sáv a térkép tetején, amíg a kisorsolt hely felé tartotok. */
export function PartyBanner({ pick, onOpen, onClear }) {
    const { places, pos } = useApp();
    const place = places.find((p) => p.id === pick.placeId);
    if (!place)
        return null;
    const shown = isRevealed(pick.hidden, pick.revealed, pos, place.location);
    return (_jsxs("div", { className: "party-banner", role: "status", children: [_jsxs("button", { className: "party-banner-main", onClick: onOpen, children: ["\uD83C\uDFB2 ", _jsx("strong", { children: shown ? place.name : t("Titkos hely") }), _jsx(PartyDirection, { place: place })] }), _jsx("button", { className: "icon-btn", onClick: onClear, "aria-label": t("Party Mode bezárása"), children: "\u2715" })] }));
}
