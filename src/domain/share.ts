// Megosztható link egy helyhez: a cím a hely adatlapját nyitja meg (…/#/hely/<id>).
import type { Place } from "./types";

const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
export const PLACE_HASH_PREFIX = "#/hely/";

export function placeHash(id: string): string {
  return `${PLACE_HASH_PREFIX}${id}`;
}

/** A címsor hash-éből a hely azonosítója, ha helylink; különben null. */
export function parsePlaceHash(hash: string): string | null {
  if (!hash.startsWith(PLACE_HASH_PREFIX)) return null;
  const id = decodeURIComponent(hash.slice(PLACE_HASH_PREFIX.length)).split(/[?#]/)[0];
  return ID_RE.test(id) ? id : null;
}

/** A teljes megosztható cím (az app saját címéhez képest). */
export function placeShareUrl(baseHref: string, id: string): string {
  return baseHref.split("#")[0] + placeHash(id);
}

/** Megosztási szöveg: csak a hely neve és címe – ár, happy hour vagy vélemény nem kerül bele. */
export function placeShareText(place: Pick<Place, "name" | "address">): string {
  const addr = place.address.replace(/^\d{4} Budapest, /, "").replace(/^Budapest, /, "");
  return addr ? `${place.name} – ${addr}` : place.name;
}
