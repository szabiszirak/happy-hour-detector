import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A hely ikoncsempéje: kocsmáros által feltöltött ikon → honlap-ikon (saját mappából) → a hely nevének kezdőbetűje.
// A döntés a domainben van (siteIcon.resolvePlaceBadge); itt csak a megjelenítés és a betöltési hiba kezelése.
import { t } from "../i18n";
import { useState } from "react";
import { resolvePlaceBadge } from "../domain/siteIcon";
import { FAVICONS, iconOf } from "../data/placeIcons";
/** Ikoncsempe a listában / kártyán / adatlapon. Betöltési hiba esetén a kezdőbetűre vált (nincs törött kép). */
export function PlaceIconTile({ place, size = 40, hh = false }) {
    const [failed, setFailed] = useState([]);
    const badge = resolvePlaceBadge(place, FAVICONS, failed);
    const type = iconOf(place);
    const title = (badge.kind === "image"
        ? badge.source === "owner"
            ? t("A hely saját ikonja")
            : (badge.credit ? t("Ikon: {credit}", { credit: badge.credit }) : t("Ikon: a hely honlapja"))
        : type.label) +
        (type.uncertain ? t(" – típus ellenőrizendő") : "");
    return (_jsxs("span", { className: `place-icon ${badge.kind === "image" ? "has-img" : "has-initial"} ${badge.kind === "image" && badge.pixelated ? "pixelated" : ""} ${type.uncertain ? "uncertain" : ""} ${hh ? "hh" : ""}`, style: { width: size, height: size, borderRadius: Math.round(size * 0.3) }, title: title, role: "img", "aria-label": title, "data-badge": badge.kind === "image" ? badge.source : "initial", children: [badge.kind === "image" ? (_jsx("img", { src: badge.url, alt: "", width: Math.round(size * 0.66), height: Math.round(size * 0.66), loading: "lazy", decoding: "async", referrerPolicy: "no-referrer", onError: () => setFailed((f) => [...f, badge.url]) })) : (_jsx("span", { className: "place-initial", style: { fontSize: Math.round(size * 0.46) }, "aria-hidden": "true", children: badge.letter })), type.uncertain && (_jsx("span", { className: "place-icon-q", "aria-hidden": "true", children: "?" }))] }));
}
