// Kiválasztott kép kezelése egy italnál / akciónál: előnézet, „Kép eltávolítása” (a képtárban marad),
// „Törlés a képtárból” (végleges, a használat felsorolásával), másik kép választása vagy új feltöltése.
import { t } from "../../i18n";
import { useState } from "react";
import { describeUsage } from "../../domain/order/images";
import type { VenueImage } from "../../domain/order/types";
import { ImageUploader, type PreparedImage } from "./ImageUploader";

export function ImageField({
  images,
  value,
  onChange,
  onDeleteFromLibrary,
  usage,
  upload,
  required,
}: {
  images: readonly VenueImage[];
  value?: string;
  onChange: (id: string | undefined) => void;
  onDeleteFromLibrary: (id: string) => void;
  usage: (id: string) => { items: string[]; posts: string[] };
  upload: (img: PreparedImage, alt: string) => Promise<string[] | null>;
  required?: boolean;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selected = images.find((i) => i.id === value);
  return (
    <div className="image-field">
      {selected ? (
        <div className="selected-image">
          <img src={selected.src} alt={selected.alt || t("Kiválasztott kép")} />
          <div className="selected-actions">
            <button type="button" className="btn" onClick={() => onChange(undefined)}>
              {t("✕ Kép eltávolítása")}
            </button>
            {!confirmDelete ? (
              <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>
                {t("Törlés a képtárból…")}
              </button>
            ) : (
              <div className="confirm-inline" role="alert">
                <div className="small">
                  {t("Véglegesen törlöd?")}{" "}{describeUsage(usage(selected.id))}{" "}{t("Mindenhonnan lekerül")}{required ? t(", az akció rejtett lesz") : ""}.
                </div>
                <div className="row">
                  <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>
                    {t("Mégse")}
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => {
                      setConfirmDelete(false);
                      onDeleteFromLibrary(selected.id);
                      onChange(undefined);
                    }}
                  >
                    {t("Végleges törlés")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="muted small">{required ? t("Nincs kép – kép nélkül az akció csak rejtett lehet.") : t("Nincs kép – a vendég kezdőbetűs csempét lát.")}</div>
      )}
      {images.length > 0 && (
        <div className="picker" role="radiogroup" aria-label={t("Kép kiválasztása a képtárból")}>
          {images.map((i) => (
            <button type="button" role="radio" aria-checked={value === i.id} key={i.id} className={`pick ${value === i.id ? "on" : ""}`} onClick={() => onChange(i.id)} title={i.alt}>
              <img src={i.src} alt={i.alt || t("Feltöltött kép")} />
            </button>
          ))}
        </div>
      )}
      <ImageUploader onSave={upload} label={selected ? t("Másik kép feltöltése") : t("Kép feltöltése")} />
    </div>
  );
}
