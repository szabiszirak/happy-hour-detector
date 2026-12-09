import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Kocsmáros: a honlap szerint változott árak jóváhagyása (havi frissítés). Csak a hely kocsmárosa látja.
import { t, ft, getLang } from "../i18n";
import { useState } from "react";
import { useApp } from "../context";
import { editableDrinks } from "../domain/ownerPricing";
import { formatVolume } from "../domain/pricing";
import { acceptWebsiteUpdate, keepOwnPrices } from "../domain/websiteUpdate";
export function WebsiteUpdateReview({ place, update }) {
    const { repo, user, toast, storedPlace } = useApp();
    const [busy, setBusy] = useState(false);
    // a mentéshez a tárolt itallap kell: a QR-étlap tételei nem kerülnek a helyre
    const raw = storedPlace(place.id);
    const stored = raw ?? { ...place, drinks: editableDrinks(place.drinks) };
    const save = async (next, msg) => {
        setBusy(true);
        try {
            await repo.savePlace(JSON.parse(JSON.stringify(next)), user);
            toast(msg);
        }
        catch (e) {
            toast(e instanceof Error ? e.message : t("A mentés nem sikerült."));
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("section", { className: "website-update", children: [_jsx("h3", { className: "sec", children: t("🌐 A honlapod szerint változtak az árak") }), _jsxs("p", { className: "muted small", children: [t("A havi ellenőrzés ("), update.fetchedAt, t(") ezeket találta. Amíg nem döntesz, a vendégek a korábbi árat látják.")] }), _jsx("ul", { children: update.changes.map((c) => (_jsxs("li", { children: [_jsx("strong", { children: c.name }), " ", _jsx("span", { className: "muted small", children: formatVolume(c.volumeL, getLang()) }), " ", c.oldPrice !== undefined && c.newPrice !== undefined ? (_jsxs(_Fragment, { children: [ft(c.oldPrice), " \u2192 ", _jsx("strong", { children: ft(c.newPrice) })] })) : c.newPrice !== undefined ? (_jsxs(_Fragment, { children: [t("új:"), " ", _jsx("strong", { children: ft(c.newPrice) })] })) : (_jsxs("span", { className: "muted", children: [t("eltűnt a honlapról ("), ft(c.oldPrice), ")"] }))] }, `${c.name}-${c.volumeL}`))) }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn primary", disabled: busy, onClick: () => save(acceptWebsiteUpdate(stored, update), t("Átvetted – az új árak élnek.")), children: t("Átveszem az új árakat") }), _jsx("button", { className: "btn ghost", disabled: busy, onClick: () => save(keepOwnPrices(stored, update, { now: Date.now(), ownerName: user.displayName }), t("Megtartottad a mostani árakat (saját árként).")), children: t("Megtartom a mostanit") })] })] }));
}
