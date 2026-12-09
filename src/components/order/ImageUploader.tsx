// Képfeltöltés a kocsmárosnak: formátum- és méret-ellenőrzés, kicsinyítés a böngészőben (a fotó rejtett adatai,
// pl. GPS-hely, az újrakódolással elvesznek), előnézet, majd mentés a szerveren át (staffSaveImage).
import { t } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import { checkImageDimensions, checkImageFile, dataUrlBytes, IMAGE_ERROR_TEXT, planResize, type ImageError } from "../../domain/order/images";
import type { VenueImage } from "../../domain/order/types";

/** A demó a böngésző tárhelye miatt kisebb képet tárol; élesben IMAGE_RULES.maxSide (1200 px) + 400 px-es bélyegkép. */
export const DEMO_MAX_SIDE = 800;

export type PreparedImage = Omit<VenueImage, "id" | "createdAt" | "venueId" | "alt">;

async function prepare(file: File): Promise<PreparedImage | ImageError> {
  const fileErr = checkImageFile(file);
  if (fileErr) return fileErr;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("unreadable"));
      i.src = url;
    });
    const dimErr = checkImageDimensions(img.naturalWidth, img.naturalHeight);
    if (dimErr) return dimErr;
    const { width, height } = planResize(img.naturalWidth, img.naturalHeight, DEMO_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "unreadable";
    ctx.fillStyle = "#14181A"; // átlátszó PNG háttere: a kártya színe
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    let src = canvas.toDataURL("image/webp", 0.82);
    let mime: PreparedImage["mime"] = "image/webp";
    if (!src.startsWith("data:image/webp")) {
      src = canvas.toDataURL("image/jpeg", 0.85); // régebbi böngésző: JPEG
      mime = "image/jpeg";
    }
    return { src, mime, width, height, bytes: dataUrlBytes(src) };
  } catch {
    return "unreadable";
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Fájlválasztó + előnézet + képleírás. `onSave` a szerveres mentést végzi, és hibaüzenet-listát adhat vissza. */
export function ImageUploader({ onSave, label = t("Kép feltöltése") }: { onSave: (img: PreparedImage, alt: string) => Promise<string[] | null>; label?: string }) {
  const [prepared, setPrepared] = useState<PreparedImage | null>(null);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setError(null), [prepared]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    const r = await prepare(f);
    setBusy(false);
    if (typeof r === "string") {
      setPrepared(null);
      setError(IMAGE_ERROR_TEXT[r]);
    } else setPrepared(r);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="uploader">
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), pick(e.dataTransfer.files[0]))}>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pick(e.target.files?.[0])} />
        {prepared ? <img src={prepared.src} alt={t("Előnézet (még nincs mentve)")} /> : <span>{busy ? t("Kép feldolgozása…") : `${label} (JPG, PNG, WebP · max. 8 MB · min. 300×300)`}</span>}
      </label>
      {prepared && (
        <>
          <button type="button" className="btn ghost small discard" onClick={() => setPrepared(null)} aria-label={t("Feltöltés elvetése")}>
            {t("✕ Elvetem ezt a képet")}
          </button>
          <div className="muted small">
            {prepared.width}×{prepared.height}{" "}{t("px ·")}{" "}{Math.round(prepared.bytes / 1024)}{" "}{t("KB ·")}{" "}{prepared.mime === "image/webp" ? "WebP" : "JPEG"}
          </div>
          <input className="field" placeholder={t("Rövid leírás (pl. Csapolt IPA pohárban)")} maxLength={120} value={alt} onChange={(e) => setAlt(e.target.value)} />
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const errs = await onSave(prepared, alt);
                setBusy(false);
                if (errs?.length) setError(errs.join(" "));
                else {
                  setPrepared(null);
                  setAlt("");
                }
              }}
            >
              {t("Kép mentése")}
            </button>
          </div>
        </>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
