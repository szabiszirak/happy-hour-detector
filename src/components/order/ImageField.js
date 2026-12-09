import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Kiválasztott kép kezelése egy italnál / akciónál: előnézet, „Kép eltávolítása” (a képtárban marad),
// „Törlés a képtárból” (végleges, a használat felsorolásával), másik kép választása vagy új feltöltése.
import { t } from "../../i18n";
import { useState } from "react";
import { describeUsage } from "../../domain/order/images";
import { ImageUploader } from "./ImageUploader";
export function ImageField({ images, value, onChange, onDeleteFromLibrary, usage, upload, required, }) {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const selected = images.find((i) => i.id === value);
    return (_jsxs("div", { className: "image-field", children: [selected ? (_jsxs("div", { className: "selected-image", children: [_jsx("img", { src: selected.src, alt: selected.alt || t("Kiválasztott kép") }), _jsxs("div", { className: "selected-actions", children: [_jsx("button", { type: "button", className: "btn", onClick: () => onChange(undefined), children: t("✕ Kép eltávolítása") }), !confirmDelete ? (_jsx("button", { type: "button", className: "btn ghost danger-text", onClick: () => setConfirmDelete(true), children: t("Törlés a képtárból…") })) : (_jsxs("div", { className: "confirm-inline", role: "alert", children: [_jsxs("div", { className: "small", children: [t("Véglegesen törlöd?"), " ", describeUsage(usage(selected.id)), " ", t("Mindenhonnan lekerül"), required ? t(", az akció rejtett lesz") : "", "."] }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn ghost", onClick: () => setConfirmDelete(false), children: t("Mégse") }), _jsx("button", { type: "button", className: "btn danger", onClick: () => {
                                                    setConfirmDelete(false);
                                                    onDeleteFromLibrary(selected.id);
                                                    onChange(undefined);
                                                }, children: t("Végleges törlés") })] })] }))] })] })) : (_jsx("div", { className: "muted small", children: required ? t("Nincs kép – kép nélkül az akció csak rejtett lehet.") : t("Nincs kép – a vendég kezdőbetűs csempét lát.") })), images.length > 0 && (_jsx("div", { className: "picker", role: "radiogroup", "aria-label": t("Kép kiválasztása a képtárból"), children: images.map((i) => (_jsx("button", { type: "button", role: "radio", "aria-checked": value === i.id, className: `pick ${value === i.id ? "on" : ""}`, onClick: () => onChange(i.id), title: i.alt, children: _jsx("img", { src: i.src, alt: i.alt || t("Feltöltött kép") }) }, i.id))) })), _jsx(ImageUploader, { onSave: upload, label: selected ? t("Másik kép feltöltése") : t("Kép feltöltése") })] }));
}
