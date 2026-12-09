import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useState } from "react";
import { normalizePrefs } from "../domain/tasteProfile";
import { normalizeBudgets } from "../domain/priceBudget";
import { TastePicker } from "./TastePicker";
import { BudgetPicker } from "./BudgetPicker";
const GoogleIcon = () => (_jsxs("svg", { width: "18", height: "18", viewBox: "0 0 48 48", "aria-hidden": "true", children: [_jsx("path", { fill: "#EA4335", d: "M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z" }), _jsx("path", { fill: "#4285F4", d: "M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.2 5.6c4.2-3.9 7.1-9.7 7.1-17.1z" }), _jsx("path", { fill: "#FBBC05", d: "M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z" }), _jsx("path", { fill: "#34A853", d: "M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.7 2.3-8.7 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z" })] }));
/** Belépés: vendégként (kocsmakereső) vagy kocsmáros fiókkal (hely-igénylés, saját hely kezelése). */
export function LoginScreen({ mode, onLogin, }) {
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(null);
    const [err, setErr] = useState(null);
    const go = async (account) => {
        setBusy(account);
        setErr(null);
        try {
            await onLogin(name, account);
        }
        catch (e) {
            setErr(t("A belépés nem sikerült. Próbáld újra."));
            console.error(e);
        }
        finally {
            setBusy(null);
        }
    };
    return (_jsx("div", { className: "onb", children: _jsxs("div", { className: "onb-card", children: [_jsx("div", { className: "logo-big", children: "\uD83C\uDF7A" }), _jsx("h1", { children: t("Happy Hour Detector") }), _jsx("p", { className: "muted", children: t("Hol van most happy hour, és hol a legolcsóbb a sör – a pesti oldalon a Dunától a Róbert Károly – Hungária – Könyves Kálmán körútig, Budán Óbudától a Gellérthegyen és Kelenföldön át Albertfalváig.") }), mode === "demo" && (_jsxs("label", { className: "field", children: [_jsx("span", { children: t("Becenév a demóhoz (nem kötelező)") }), _jsx("input", { value: name, onChange: (e) => setName(e.target.value), placeholder: t("pl. Szabi"), maxLength: 24 })] })), _jsxs("button", { className: "btn google", onClick: () => go("guest"), disabled: busy !== null, children: [_jsx(GoogleIcon, {}), busy === "guest" ? t("Belépés…") : mode === "demo" ? t("Belépés Google-fiókkal (demó)") : t("Belépés Google-fiókkal")] }), _jsxs("div", { className: "login-owner", children: [_jsx("span", { className: "muted small", children: t("Kocsmát vezetsz?") }), _jsxs("button", { className: "btn owner-login", onClick: () => go("owner"), disabled: busy !== null, children: ["\uD83C\uDFEA ", busy === "owner" ? t("Belépés…") : t("Belépés kocsmáros fiókkal")] }), _jsx("span", { className: "fine", children: t("Google-fiókkal; a helyedet igazolás után kezelheted.") })] }), err && _jsx("p", { className: "error", children: err }), _jsx("p", { className: "fine", children: mode === "demo"
                        ? t("Demó mód: nincs valódi Google-belépés, az adatok csak ebben a böngészőben tárolódnak.")
                        : t("Csak a neved és az e-mail-címed kerül hozzánk. 18 éven felülieknek.") })] }) }));
}
export function Onboarding({ name, initial, onDone, onCancel, avatarSlot, }) {
    const [step, setStep] = useState(1);
    const [taste, setTaste] = useState({ categories: initial?.categories ?? [], prefs: initial?.prefs ?? {} });
    const [budgets, setBudgets] = useState(initial?.budgets ?? {});
    const [busy, setBusy] = useState(false);
    const finish = async () => {
        setBusy(true);
        await onDone({
            version: 3,
            categories: taste.categories,
            prefs: normalizePrefs(taste.categories, taste.prefs),
            budgets: normalizeBudgets(taste.categories, budgets),
            completedAt: Date.now(),
        });
    };
    return (_jsx("div", { className: "onb", children: _jsxs("div", { className: "onb-card wide", children: [_jsxs("div", { className: "steps", children: [_jsx("span", { className: step === 1 ? "on" : "" }), _jsx("span", { className: step === 2 ? "on" : "" })] }), step === 1 ? (_jsxs(_Fragment, { children: [_jsx("p", { className: "muted", children: initial ? t("Ízlésprofil módosítása") : t("Szia, {p0}! Két gyors kérdés, és kész.", { p0: name.split(" ")[0] }) }), avatarSlot, _jsx("h2", { children: t("Mit iszol legszívesebben?") }), _jsx("p", { className: "muted small", children: t("Több is választható. A kijelölt italnál pontosíthatod is, mit szeretsz – ez nem kötelező.") }), _jsx(TastePicker, { value: taste, onChange: setTaste }), _jsx("button", { className: "btn primary", disabled: taste.categories.length === 0, onClick: () => setStep(2), children: t("Tovább") }), onCancel && (_jsx("button", { className: "btn ghost", onClick: onCancel, children: t("Mégse") }))] })) : (_jsxs(_Fragment, { children: [_jsx("h2", { children: t("Mennyit fizetnél szívesen?") }), _jsx("p", { className: "muted small", children: t("Csak a kiválasztott italaidra. Ehhez mérjük, mennyire passzol hozzád egy hely és egy ajánlat.") }), _jsx(BudgetPicker, { categories: taste.categories, value: budgets, onChange: setBudgets }), _jsx("button", { className: "btn primary", disabled: busy, onClick: finish, children: busy ? t("Mentés…") : t("Kész") }), _jsx("button", { className: "btn ghost", onClick: () => setStep(1), children: t("Vissza") })] }))] }) }));
}
