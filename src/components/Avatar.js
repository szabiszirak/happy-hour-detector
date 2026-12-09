import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { AVATAR_TEXT_COLOR, DEFAULT_AVATAR_SETTINGS, resolveAvatar, validateAvatarFile, } from "../domain/avatar";
/** A felhasználó profilkép-beállítása (élőben követve). */
export function useAvatarSettings(repo, uid) {
    const [s, setS] = useState(DEFAULT_AVATAR_SETTINGS);
    useEffect(() => repo.subscribeAvatar(uid, setS), [repo, uid]);
    return s;
}
/** Profilkép, ha nincs vagy nem töltődik be: kezdőbetű (domain/avatar.ts resolveAvatar). */
export function Avatar({ user, settings, size = 34 }) {
    const [failed, setFailed] = useState([]);
    const view = resolveAvatar(user, settings, failed);
    const style = { width: size, height: size, fontSize: Math.round(size * 0.4), background: view.color, color: AVATAR_TEXT_COLOR };
    return (_jsx("span", { className: "avatar-img", style: style, "aria-hidden": "true", children: view.kind === "image" ? (_jsx("img", { src: view.url, alt: "", referrerPolicy: "no-referrer", onError: () => setFailed((f) => [...f, view.url]) })) : (view.initials) }));
}
/** Profilkép beállítása: feltöltés, Google-fiók képe, csak kezdőbetű, törlés. */
export function AvatarPicker({ repo, user, onMessage }) {
    const settings = useAvatarSettings(repo, user.uid);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    const fileRef = useRef(null);
    const view = resolveAvatar(user, settings);
    const now = view.kind === "initials"
        ? settings.pref === "initials"
            ? t("Csak kezdőbetű")
            : t("Kezdőbetű (nincs kép)")
        : view.source === "custom"
            ? t("Saját kép")
            : t("Google-fiók képe");
    const run = async (f, ok) => {
        setErr(null);
        setBusy(true);
        try {
            await f();
            onMessage?.(ok);
        }
        catch (e) {
            setErr(e instanceof Error ? e.message : t("Nem sikerült."));
        }
        finally {
            setBusy(false);
        }
    };
    const onFile = (file) => {
        if (fileRef.current)
            fileRef.current.value = "";
        if (!file)
            return;
        const e = validateAvatarFile({ mime: file.type, size: file.size });
        if (e)
            return setErr(e);
        void run(() => repo.setAvatar(user.uid, file), t("Profilkép beállítva."));
    };
    return (_jsxs("div", { className: "avatar-picker", children: [_jsx(Avatar, { user: user, settings: settings, size: 64 }), _jsxs("div", { className: "avatar-info", children: [_jsxs("span", { children: [_jsx("strong", { children: t("Profilkép") }), " ", _jsxs("span", { className: "muted small", children: ["\u00B7 ", now] })] }), _jsxs("div", { className: "avatar-actions", children: [_jsx("button", { className: "mini", disabled: busy, onClick: () => fileRef.current?.click(), children: busy ? t("Mentés…") : t("📷 Kép feltöltése") }), user.photoURL && (settings.custom || settings.pref === "initials") && (_jsx("button", { className: "mini", disabled: busy, onClick: () => run(async () => {
                                    if (settings.custom)
                                        await repo.clearAvatar(user.uid);
                                    await repo.setAvatarPref(user.uid, "auto");
                                }, t("A Google-fiók képe látszik.")), children: t("Google-fiók képe") })), settings.pref !== "initials" && (_jsx("button", { className: "mini", disabled: busy, onClick: () => run(() => repo.setAvatarPref(user.uid, "initials"), t("Kezdőbetű látszik.")), children: t("Csak kezdőbetű") })), settings.pref === "initials" && settings.custom && (_jsx("button", { className: "mini", disabled: busy, onClick: () => run(() => repo.setAvatarPref(user.uid, "auto"), t("A saját képed látszik.")), children: t("Saját kép mutatása") })), settings.custom && (_jsx("button", { className: "mini", disabled: busy, onClick: () => run(() => repo.clearAvatar(user.uid), t("Kép törölve.")), children: t("Kép törlése") }))] }), _jsx("span", { className: "fine", children: t("JPG, PNG vagy WebP, max. 5 MB – 256×256-ra kicsinyítve tároljuk.") }), err && _jsx("span", { className: "field-err", children: err }), _jsx("input", { ref: fileRef, type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true, "aria-label": t("Profilkép feltöltése"), onChange: (e) => onFile(e.target.files?.[0]) })] })] }));
}
