// Ital- / akciókép: a kocsmáros saját képe, vagy (nincs / hibás / nem töltődött be) kezdőbetűs kategória-csempe.
import { useState } from "react";
import { resolveImage } from "../../domain/order/images";
import type { MenuCategory, VenueImage } from "../../domain/order/types";

export function ItemImage({ imageId, images, name, category, size = 52, wide = false }: { imageId?: string; images: readonly VenueImage[]; name: string; category: MenuCategory; size?: number; wide?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const v = resolveImage(imageId, images, failed, { name, category });
  const style = wide ? { width: "100%", aspectRatio: "16 / 10" } : { width: size, height: size };
  if (v.kind === "image")
    return (
      <span className={`thumb ${wide ? "wide" : ""}`} style={style}>
        <img src={v.src} alt={v.alt} loading="lazy" decoding="async" onError={() => setFailed((f) => [...f, v.src])} />
      </span>
    );
  return (
    <span className={`thumb fallback ${wide ? "wide" : ""}`} style={{ ...style, color: v.tint, borderColor: `${v.tint}66` }} role="img" aria-label={v.alt} data-fallback="1">
      <span style={{ fontSize: wide ? 56 : Math.round(size * 0.46) }}>{v.letter}</span>
    </span>
  );
}
