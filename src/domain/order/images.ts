// Kocsmáros által feltöltött képek: ellenőrzés, átméretezés-terv, biztonságos forrás, tartalék csempe.
import { tx } from "../text";
import type { MenuCategory, MenuItem, PromoPost, VenueImage } from "./types";

export const IMAGE_RULES = {
  acceptedMime: ["image/jpeg", "image/png", "image/webp"] as const,
  maxInputBytes: 8 * 1024 * 1024,
  minSide: 300,
  /** A tárolt kép hosszabbik oldala legfeljebb ennyi px (élesben; a demó 800-at használ a böngésző-tárhely miatt). */
  maxSide: 1200,
  thumbSide: 400,
  /** Átméretezés után legfeljebb ekkora lehet a tárolt kép. */
  maxStoredBytes: 1_500_000,
  maxAlt: 120,
} as const;

export type ImageError = "bad_type" | "too_large" | "too_small" | "unreadable" | "stored_too_large";

export const IMAGE_ERROR_TEXT: Record<ImageError, string> = {
  bad_type: "Csak JPG, PNG vagy WebP képet tölthetsz fel.",
  too_large: "A kép legfeljebb 8 MB lehet.",
  too_small: "A kép legalább 300×300 képpont legyen.",
  unreadable: "Ezt a képet nem sikerült beolvasni – próbálj másikat.",
  stored_too_large: "A kép átméretezés után is túl nagy – próbálj egyszerűbbet.",
};

export function checkImageFile(f: { type: string; size: number }): ImageError | null {
  if (!(IMAGE_RULES.acceptedMime as readonly string[]).includes(f.type)) return "bad_type";
  if (f.size > IMAGE_RULES.maxInputBytes) return "too_large";
  return null;
}

export function checkImageDimensions(w: number, h: number): ImageError | null {
  if (!(w > 0 && h > 0)) return "unreadable";
  if (Math.min(w, h) < IMAGE_RULES.minSide) return "too_small";
  return null;
}

/** Arányos kicsinyítés úgy, hogy a hosszabbik oldal legfeljebb `maxSide` legyen (nagyítás nincs). */
export function planResize(w: number, h: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

const DATA_IMG = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const STORAGE = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^\s"'<>]+$/;

/** Csak saját forrás jelenhet meg: a saját Storage, a böngészőben készült data:/blob: kép. Külső link soha. */
export function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== "string" || !src || src.length > 3_000_000) return false;
  return DATA_IMG.test(src) || STORAGE.test(src) || /^blob:/.test(src);
}

/** data: URL bájtmérete (base64 → bájt). */
export const dataUrlBytes = (src: string) => {
  const b64 = src.slice(src.indexOf(",") + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
};

export const CATEGORY_TINT: Record<MenuCategory, string> = {
  beer: "#FFC53D",
  wine: "#FF5C8A",
  shot: "#B69CFF",
  cocktail: "#2EF2B3",
  soft: "#5AB0FF",
  snack: "#FF8A4C",
};

export type ImageView = { kind: "image"; src: string; alt: string } | { kind: "fallback"; letter: string; tint: string; alt: string };

/** Mit mutassunk egy tételnél / posztnál: a saját képet, vagy (nincs / hibás / nem töltődött be) kezdőbetűs csempét. */
export function resolveImage(
  imageId: string | undefined,
  images: readonly Pick<VenueImage, "id" | "src" | "alt">[],
  failed: readonly string[],
  fallback: { name: string; category: MenuCategory },
): ImageView {
  const img = imageId ? images.find((i) => i.id === imageId) : undefined;
  if (img && isSafeImageSrc(img.src) && !failed.includes(img.src)) return { kind: "image", src: img.src, alt: img.alt || fallback.name };
  const m = fallback.name.match(/[\p{L}\p{N}]/u);
  return { kind: "fallback", letter: m ? m[0].toLocaleUpperCase("hu") : "?", tint: CATEGORY_TINT[fallback.category], alt: fallback.name };
}

export function validateImageMeta(i: Partial<VenueImage>): string[] {
  const e: string[] = [];
  if (!isSafeImageSrc(i.src)) e.push(tx("Érvénytelen képforrás."));
  if (i.mime !== "image/webp" && i.mime !== "image/jpeg") e.push(tx("A tárolt kép WebP vagy JPEG."));
  if (!Number.isInteger(i.width) || !Number.isInteger(i.height) || Math.max(i.width ?? 0, i.height ?? 0) > IMAGE_RULES.maxSide) e.push(tx("Hibás képméret."));
  if (!Number.isInteger(i.bytes) || (i.bytes ?? 0) <= 0 || (i.bytes ?? 0) > IMAGE_RULES.maxStoredBytes) e.push(IMAGE_ERROR_TEXT.stored_too_large);
  if ((i.alt ?? "").length > IMAGE_RULES.maxAlt) e.push(tx("A képleírás legfeljebb 120 karakter."));
  return e;
}

/** Hol használjuk a képet (törlés előtti megerősítéshez). */
export function imageUsage(imageId: string, menu: readonly Pick<MenuItem, "name" | "imageId">[], posts: readonly Pick<PromoPost, "title" | "imageId">[]): { items: string[]; posts: string[] } {
  return { items: menu.filter((m) => m.imageId === imageId).map((m) => m.name), posts: posts.filter((p) => p.imageId === imageId).map((p) => p.title) };
}

export function describeUsage(u: { items: string[]; posts: string[] }): string {
  const parts = [u.items.length ? tx("{length} italnál", { length: u.items.length }) : "", u.posts.length ? tx("{length} akciónál", { length: u.posts.length }) : ""].filter(Boolean);
  return parts.length ? tx("Használatban: {p0}.", { p0: parts.join(" és ") }) : tx("Nincs használatban.");
}
