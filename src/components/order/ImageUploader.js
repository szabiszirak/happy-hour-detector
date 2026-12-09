import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Képfeltöltés a kocsmárosnak: formátum- és méret-ellenőrzés, kicsinyítés a böngészőben (a fotó rejtett adatai,
// pl. GPS-hely, az újrakódolással elvesznek), előnézet, majd mentés a szerveren át (staffSaveImage).
import { t } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import { checkImageDimensions, checkImageFile, dataUrlBytes, IMAGE_ERROR_TEXT, planResize } from "../../domain/order/images";
/** A demó a böngésző tárhelye miatt kisebb képet tárol; élesben IMAGE_RULES.maxSide (1200 px) + 400 px-es bélyegkép. */
export const DEMO_MAX_SIDE = 800;
async function prepare(file) {
    const fileErr = checkImageFile(file);
    if (fileErr)
        return fileErr;
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((ok, fail) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.onerror = () => fail(new Error("unreadable"));
            i.src = url;
        });
        const dimErr = checkImageDimensions(img.naturalWidth, img.naturalHeight);
        if (dimErr)
            return dimErr;
        const { width, height } = planResize(img.naturalWidth, img.naturalHeight, DEMO_MAX_SIDE);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx)
            return "unreadable";
        ctx.fillStyle = "#14181A"; // átlátszó PNG háttere: a kártya színe
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let src = canvas.toDataURL("image/webp", 0.82);
        let mime = "image/webp";
        if (!src.startsWith("data:image/webp")) {
            src = canvas.toDataURL("image/jpeg", 0.85); // régebbi böngésző: JPEG
            mime = "image/jpeg";
        }
        return { src, mime, width, height, bytes: dataUrlBytes(src) };
    }
    catch {
        return "unreadable";
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
/** Fájlválasztó + előnézet + képleírás. `onSave` a szerveres mentést végzi, és hibaüzenet-listát adhat vissza. */
export function ImageUploader({ onSave, label = t("Kép feltöltése") }) {
    const [prepared, setPrepared] = useState(null);
    const [alt, setAlt] = useState("");
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    useEffect(() => setError(null), [prepared]);
    async function pick(f) {
        if (!f)
            return;
        setBusy(true);
        const r = await prepare(f);
        setBusy(false);
        if (typeof r === "string") {
            setPrepared(null);
            setError(IMAGE_ERROR_TEXT[r]);
        }
        else
            setPrepared(r);
        if (input.current)
            input.current.value = "";
    }
    return (_jsxs("div", { className: "uploader", children: [_jsxs("label", { className: "drop", onDragOver: (e) => e.preventDefault(), onDrop: (e) => (e.preventDefault(), pick(e.dataTransfer.files[0])), children: [_jsx("input", { ref: input, type: "file", accept: "image/jpeg,image/png,image/webp", onChange: (e) => pick(e.target.files?.[0]) }), prepared ? _jsx("img", { src: prepared.src, alt: t("Előnézet (még nincs mentve)") }) : _jsx("span", { children: busy ? t("Kép feldolgozása…") : `${label} (JPG, PNG, WebP · max. 8 MB · min. 300×300)` })] }), prepared && (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "btn ghost small discard", onClick: () => setPrepared(null), "aria-label": t("Feltöltés elvetése"), children: t("✕ Elvetem ezt a képet") }), _jsxs("div", { className: "muted small", children: [prepared.width, "\u00D7", prepared.height, " ", t("px ·"), " ", Math.round(prepared.bytes / 1024), " ", t("KB ·"), " ", prepared.mime === "image/webp" ? "WebP" : "JPEG"] }), _jsx("input", { className: "field", placeholder: t("Rövid leírás (pl. Csapolt IPA pohárban)"), maxLength: 120, value: alt, onChange: (e) => setAlt(e.target.value) }), _jsx("div", { className: "row", children: _jsx("button", { type: "button", className: "btn primary", disabled: busy, onClick: async () => {
                                setBusy(true);
                                const errs = await onSave(prepared, alt);
                                setBusy(false);
                                if (errs?.length)
                                    setError(errs.join(" "));
                                else {
                                    setPrepared(null);
                                    setAlt("");
                                }
                            }, children: t("Kép mentése") }) })] })), error && (_jsx("div", { className: "error", role: "alert", children: error }))] }));
}
