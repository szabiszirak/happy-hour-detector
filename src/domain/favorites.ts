// Kedvenc helyek: a felhasználó saját listája (hely-azonosítók). Tárolás: src/data/favorites.ts.
export const MAX_FAVORITES = 500;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

/** Mentett lista beolvasása: csak érvényes, egyedi azonosítók, legfeljebb MAX_FAVORITES. */
export function parseFavorites(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === "string" && ID_RE.test(x)))].slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

/** Kedvenc be/ki – a legutóbb hozzáadott kerül előre. */
export function toggleFavorite(list: string[], id: string): string[] {
  if (!ID_RE.test(id)) return list;
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, MAX_FAVORITES);
}
