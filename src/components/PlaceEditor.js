import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useRef, useState } from "react";
import { drinksForSave, editableDrinks } from "../domain/ownerPricing";
import { PLACE_ICON_IDS, PLACE_ICON_LABELS } from "../domain/placeIcon";
import { iconOf } from "../data/placeIcons";
import { PlaceIconTile } from "./PlaceIcon";
import { formatOpeningHours, parseOpeningHours } from "../domain/openingHours";
import { withEditedHours } from "../domain/websiteHours";
import { useApp } from "../context";
import { brandSuggestions, canonicalBrand, catalogHint, CATEGORY_LABELS, CATEGORY_OF, CATEGORY_ORDER, hintPatch } from "../domain/drinkCatalog";
import { inferSubtype, SUBTYPE_CATEGORY, SUBTYPE_LABELS, SUBTYPE_OPTIONS } from "../domain/tasteProfile";
import { STYLE_LABELS, VIBE_LABELS } from "../domain/types";
const DAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
function validate(p) {
    if (!p.name.trim())
        return t("Add meg a hely nevét.");
    if (p.info?.openingHours && parseOpeningHours(p.info.openingHours) === null)
        return t("A nyitvatartás formátuma nem érthető (pl. Mo-Th 16:00-24:00; Fr-Sa 16:00-02:00).");
    if ((p.description ?? "").length > 500)
        return t("A bemutatkozás legfeljebb 500 karakter.");
    for (const d of p.drinks) {
        if (!d.name.trim())
            return "Minden italnak legyen neve.";
        if (!(d.price > 0))
            return t("{name}: az ár legyen pozitív szám.", { name: d.name });
        if (!(d.volumeL > 0 && d.volumeL <= 3))
            return t("{name}: a kiszerelés literben 0 és 3 között legyen.", { name: d.name });
        if (d.hhPrice !== undefined && !(d.hhPrice > 0))
            return t("{name}: a HH ár legyen pozitív, vagy hagyd üresen.", { name: d.name });
    }
    for (const h of p.happyHours) {
        if (!h.days.length)
            return t("Minden happy hour sávhoz jelölj ki legalább egy napot.");
        if (!TIME_RE.test(h.start) || !TIME_RE.test(h.end))
            return t("Az időpontok formátuma ÓÓ:PP legyen.");
        if (h.start === h.end)
            return t("A happy hour kezdete és vége nem lehet azonos.");
    }
    return null;
}
/**
 * Gazdátlan helyet bármelyik belépett felhasználó szerkeszthet (Waze-elv).
 * Ellenőrzött helynél csak a kocsmáros (ownerMode) – ő a nyitvatartást, a bemutatkozást és a fotókat is kezeli.
 */
export function PlaceEditor({ place: shown, onClose, ownerMode = false }) {
    const { repo, user, toast, storedPlace } = useApp();
    // a tárolt változatot szerkesztjük (a QR-étlap és a jóváhagyásra váró honlapos ár csak megjelenítési réteg)
    const place = storedPlace(shown.id) ?? shown;
    // a QR-étlap tételei nem itt szerkeszthetők (a rendelési felületen), ezért kimaradnak
    const [p, setP] = useState(() => ({ ...structuredClone(place), drinks: editableDrinks(structuredClone(place.drinks)) }));
    const menuCount = shown.drinks.filter((d) => d.menuOf).length;
    const [err, setErr] = useState(null);
    const [uploading, setUploading] = useState(false);
    const photoRef = useRef(null);
    const iconRef = useRef(null);
    const addIcon = async (file) => {
        if (iconRef.current)
            iconRef.current.value = "";
        if (!file)
            return;
        setUploading(true);
        setErr(null);
        try {
            const url = await repo.uploadPlaceIcon(p.id, file, user);
            setP((cur) => ({ ...cur, info: { ...(cur.info ?? {}), iconUrl: url } }));
        }
        catch (e) {
            setErr(e instanceof Error ? e.message : t("A feltöltés nem sikerült."));
        }
        finally {
            setUploading(false);
        }
    };
    const addPhotos = async (files) => {
        if (!files?.length)
            return;
        setUploading(true);
        setErr(null);
        try {
            const added = [];
            for (const f of Array.from(files).slice(0, 6 - (p.photos?.length ?? 0)))
                added.push(await repo.uploadPlacePhoto(p.id, f, user));
            setP((cur) => ({ ...cur, photos: [...(cur.photos ?? []), ...added] }));
        }
        catch (e) {
            setErr(e instanceof Error ? e.message : t("A feltöltés nem sikerült."));
        }
        finally {
            setUploading(false);
            if (photoRef.current)
                photoRef.current.value = "";
        }
    };
    const setDrink = (id, patch) => setP({ ...p, drinks: p.drinks.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
    const setSlot = (id, patch) => setP({ ...p, happyHours: p.happyHours.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
    const toggleVibe = (v) => setP({ ...p, vibes: p.vibes.includes(v) ? p.vibes.filter((x) => x !== v) : [...p.vibes, v] });
    const save = async () => {
        const e = validate(p);
        setErr(e);
        if (e)
            return;
        // a módosított / új ital a mentőé lesz (kocsmárosnál „Kocsmáros” jelzéssel), a régi megerősítések nem öröklődnek
        const withBrand = p.drinks.map((d) => ({ ...d, brand: d.brand?.trim() ? canonicalBrand(d.brand) : undefined }));
        const { drinks, removedSeedIds } = drinksForSave(place.drinks, withBrand, { owner: ownerMode, userName: user.displayName, now: Date.now() });
        const hiddenDrinkIds = [...new Set([...(p.hiddenDrinkIds ?? []), ...removedSeedIds])];
        try {
            await repo.savePlace(JSON.parse(JSON.stringify({ ...p, name: p.name.trim(), drinks, ...(hiddenDrinkIds.length ? { hiddenDrinkIds } : {}) })), user);
        }
        catch (x) {
            setErr(x instanceof Error ? x.message : t("A mentés nem sikerült."));
            return;
        }
        toast(ownerMode ? t("Mentve – a helyed adatai frissültek.") : t("Mentve. Köszi, hogy frissítetted!"));
        onClose();
    };
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet editor", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": t("Hely szerkesztése"), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { children: [ownerMode && _jsx("span", { className: "verified-badge", children: t("✓ Kocsmáros") }), _jsx("h2", { children: ownerMode ? p.name || t("Szerkesztés") : t("Szerkesztés") })] }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": t("Bezárás"), children: "\u2715" })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: t("Hely neve") }), _jsx("input", { value: p.name, onChange: (e) => setP({ ...p, name: e.target.value }) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: t("Típus") }), _jsxs("select", { "aria-label": t("Típus"), value: p.info?.icon ?? "", onChange: (e) => setP({ ...p, info: { ...(p.info ?? {}), icon: (e.target.value || undefined) } }), children: [_jsxs("option", { value: "", children: [t("Automatikus ("), iconOf({ ...p, info: { ...(p.info ?? {}), icon: undefined } }).label, ")"] }), PLACE_ICON_IDS.map((id) => (_jsx("option", { value: id, children: t(PLACE_ICON_LABELS[id]) }, id)))] })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: t("Cím") }), _jsx("input", { value: p.address, onChange: (e) => setP({ ...p, address: e.target.value }) })] }), _jsxs("div", { className: "field", children: [_jsx("span", { children: t("Hangulat") }), _jsx("div", { className: "chips", children: Object.keys(VIBE_LABELS).map((v) => (_jsx("button", { className: `chip ${p.vibes.includes(v) ? "on" : ""}`, onClick: () => toggleVibe(v), children: t(VIBE_LABELS[v]) }, v))) })] }), ownerMode && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "field", children: [_jsx("span", { children: t("A hely saját ikonja") }), _jsxs("div", { className: "icon-row", children: [_jsx(PlaceIconTile, { place: p, size: 52 }), _jsx("button", { className: "mini", disabled: uploading, onClick: () => iconRef.current?.click(), children: uploading ? t("Feltöltés…") : t("Ikon feltöltése") }), p.info?.iconUrl && (_jsx("button", { className: "mini", onClick: () => setP({ ...p, info: { ...(p.info ?? {}), iconUrl: undefined } }), children: t("Visszaállítás") }))] }), _jsx("span", { className: "fine", children: t("Négyzetesre vágjuk (128 px). Ha nincs saját ikon, a honlapod ikonja vagy a csillag látszik.") }), _jsx("input", { ref: iconRef, type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, "aria-label": t("Ikon feltöltése"), onChange: (e) => addIcon(e.target.files?.[0]) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: t("Nyitvatartás (OSM formátum)") }), _jsx("input", { value: p.info?.openingHours ?? "", onChange: (e) => setP({ ...p, info: withEditedHours(p.info, e.target.value) }), placeholder: t("Mo-Th 16:00-24:00; Fr-Sa 16:00-02:00; Su off") }), p.info?.openingHours && (_jsx("em", { className: parseOpeningHours(p.info.openingHours) ? "field-ok" : "field-err", children: parseOpeningHours(p.info.openingHours) ? formatOpeningHours(p.info.openingHours) : t("Nem értelmezhető formátum") }))] }), _jsxs("label", { className: "field", children: [_jsx("span", { children: t("Bemutatkozás (max. 500 karakter)") }), _jsx("textarea", { rows: 3, maxLength: 500, value: p.description ?? "", onChange: (e) => setP({ ...p, description: e.target.value || undefined }) })] }), _jsxs("div", { className: "field", children: [_jsxs("span", { children: [t("Fotók ("), p.photos?.length ?? 0, "/6)"] }), _jsxs("div", { className: "photo-grid", children: [(p.photos ?? []).map((ph) => (_jsxs("figure", { children: [_jsx("img", { src: ph.url, alt: "" }), _jsx("button", { className: "icon-btn", "aria-label": t("Fotó törlése"), onClick: () => setP({ ...p, photos: (p.photos ?? []).filter((x) => x.id !== ph.id) }), children: "\u2715" })] }, ph.id))), (p.photos?.length ?? 0) < 6 && (_jsx("button", { className: "photo-add", disabled: uploading, onClick: () => photoRef.current?.click(), children: uploading ? t("Feltöltés…") : t("+ Fotó") }))] }), _jsx("input", { ref: photoRef, type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, hidden: true, onChange: (e) => addPhotos(e.target.files), "aria-label": t("Fotó feltöltése") })] })] })), _jsx("h3", { className: "sec", children: t("Happy Hour sávok") }), p.happyHours.map((h) => (_jsxs("div", { className: "edit-box", children: [_jsx("div", { className: "days", children: DAYS.map((label, i) => {
                                const day = i + 1;
                                const on = h.days.includes(day);
                                return (_jsx("button", { className: `chip small ${on ? "on" : ""}`, onClick: () => setSlot(h.id, { days: on ? h.days.filter((x) => x !== day) : [...h.days, day].sort() }), children: label }, label));
                            }) }), _jsxs("div", { className: "row", children: [_jsx("input", { type: "time", value: h.start, onChange: (e) => setSlot(h.id, { start: e.target.value }), "aria-label": t("Kezdés") }), _jsx("span", { children: "\u2013" }), _jsx("input", { type: "time", value: h.end, onChange: (e) => setSlot(h.id, { end: e.target.value }), "aria-label": t("Vége") }), _jsx("button", { className: "mini danger", onClick: () => setP({ ...p, happyHours: p.happyHours.filter((x) => x.id !== h.id) }), children: t("Törlés") })] }), _jsx("input", { value: h.note, placeholder: t("Mi az akció? pl. Minden csapolt sör -200 Ft"), onChange: (e) => setSlot(h.id, { note: e.target.value }) })] }, h.id))), _jsx("button", { className: "btn ghost", onClick: () => setP({ ...p, happyHours: [...p.happyHours, { id: uid("h"), days: [1, 2, 3, 4, 5], start: "16:00", end: "18:00", note: "" }] }), children: t("+ Happy Hour sáv") }), _jsx("h3", { className: "sec", children: t("Italok és árak") }), menuCount > 0 && (_jsxs("p", { className: "muted small", children: [menuCount, " ", t("ital a QR-rendelés étlapjáról jön – azokat a rendelési felületen (Pult → Étlap) módosíthatod, itt nem jelennek meg.")] })), ownerMode && (_jsx("p", { className: "muted small", children: t("Az általad megadott ár „Kocsmáros” jelzést kap, és elsőbbséget élvez a honlapról vagy vendégtől származó árral szemben.") })), p.drinks.map((d) => (_jsxs("div", { className: "edit-box", children: [_jsxs("div", { className: "row", children: [_jsx("input", { value: d.name, placeholder: t("Ital neve (pl. Arany Ászok korsó)"), onChange: (e) => setDrink(d.id, { name: e.target.value }) }), _jsx("select", { value: d.style, onChange: (e) => {
                                        const style = e.target.value;
                                        const keep = d.subtype && CATEGORY_OF[style] !== "beer" && SUBTYPE_CATEGORY[d.subtype] === CATEGORY_OF[style];
                                        setDrink(d.id, { style, subtype: keep ? d.subtype : undefined });
                                    }, children: Object.keys(STYLE_LABELS).map((s) => (_jsx("option", { value: s, children: t(STYLE_LABELS[s]) }, s))) })] }), (() => {
                            // tipp a budapesti italkatalógusból (csak besorolás, árat nem érint)
                            const hint = catalogHint(d.name, d.brand);
                            const patch = hintPatch(d, hint);
                            if (!hint || !patch)
                                return null;
                            const parts = [
                                t(CATEGORY_LABELS[hint.category]),
                                t(STYLE_LABELS[patch.style ?? d.style]),
                                hint.subtype && hint.category !== "beer" ? t(SUBTYPE_LABELS[hint.subtype]) : null,
                                hint.brand ?? null,
                                patch.volumeL ? `${String(patch.volumeL).replace(".", ",")} l` : null,
                            ].filter(Boolean);
                            return (_jsxs("div", { className: "hint-row", children: [_jsxs("span", { children: ["\uD83D\uDCA1 ", parts.join(" · ")] }), _jsx("button", { className: "mini", onClick: () => setDrink(d.id, patch), children: t("Alkalmaz") })] }));
                        })(), _jsxs("div", { className: "row", children: [_jsx("input", { className: "brand-input", value: d.brand ?? "", placeholder: t("Márka (pl. Dreher) – nem kötelező"), list: `brands-${CATEGORY_OF[d.style]}`, "aria-label": t("Márka"), onChange: (e) => setDrink(d.id, { brand: e.target.value === "" ? undefined : e.target.value }) }), CATEGORY_OF[d.style] !== "beer" && (_jsxs("select", { "aria-label": t("Fajta"), value: d.subtype ?? "", onChange: (e) => setDrink(d.id, { subtype: (e.target.value || undefined) }), children: [_jsxs("option", { value: "", children: [t("Fajta:"), " ", (() => {
                                                    const guess = inferSubtype({ ...d, subtype: undefined });
                                                    return guess ? t("{p0} (a névből)", { p0: t(SUBTYPE_LABELS[guess]) }) : "nem tudni";
                                                })()] }), SUBTYPE_OPTIONS[CATEGORY_OF[d.style]].map((o) => (_jsx("option", { value: o.value, children: t(o.label) }, o.value)))] }))] }), _jsxs("div", { className: "row", children: [_jsxs("label", { className: "inline", children: [t("Liter"), _jsx("input", { type: "number", step: "0.01", min: "0.01", value: d.volumeL, onChange: (e) => setDrink(d.id, { volumeL: Number(e.target.value) }) })] }), _jsxs("label", { className: "inline", children: [t("Ár (Ft)"), _jsx("input", { type: "number", step: "10", min: "0", value: d.price, onChange: (e) => setDrink(d.id, { price: Number(e.target.value) }) })] }), _jsxs("label", { className: "inline", children: [t("HH ár"), _jsx("input", { type: "number", step: "10", min: "0", value: d.hhPrice ?? "", placeholder: "\u2013", onChange: (e) => setDrink(d.id, { hhPrice: e.target.value === "" ? undefined : Number(e.target.value) }) })] }), _jsx("button", { className: "mini danger", onClick: () => setP({ ...p, drinks: p.drinks.filter((x) => x.id !== d.id) }), children: t("Törlés") })] })] }, d.id))), _jsx("button", { className: "btn ghost", onClick: () => setP({ ...p, drinks: [...p.drinks, { id: uid("d"), name: "", style: "lager", volumeL: 0.5, price: 0 }] }), children: t("+ Ital") }), CATEGORY_ORDER.map((c) => (_jsx("datalist", { id: `brands-${c}`, children: brandSuggestions(c).map((b) => (_jsx("option", { value: b }, b))) }, c))), err && _jsx("p", { className: "error", children: err }), _jsxs("div", { className: "sheet-actions sticky", children: [_jsx("button", { className: "btn ghost", onClick: onClose, children: t("Mégse") }), _jsx("button", { className: "btn primary", onClick: save, children: t("Mentés") })] })] }) }));
}
