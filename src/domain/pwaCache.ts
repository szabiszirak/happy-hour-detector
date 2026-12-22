// A service worker (src/sw.ts) gyorsítótár-szabályai – tiszta függvények, hogy tesztelhetők legyenek.
//
// - Az app saját fájljai (index.html, JS, CSS, ikonok): telepítéskor előre letöltve → offline is indul.
// - Térkép (map/*.pmtiles): a térképkönyvtár bájttartományokat kér (HTTP Range, 206-os válasz). A Cache API 206-ot
//   nem tárol, ezért a tartományt a kulcsba írjuk („…?__range=bytes=0-16383”), a választ 200-asként tesszük el,
//   és visszaadáskor 206-ként állítjuk vissza. Így a már megnézett térképrészek offline is látszanak.
// - Hely-ikonok: első betöltéskor elmentve (cache-first).
// - Más gazdagép (Firebase, MNB, honlapok): nem nyúlunk hozzá.

export type CacheRule = "precache" | "map-range" | "runtime" | "navigate" | "bypass";

export const CACHE_PREFIX = "hhd-";
export const MAP_CACHE = `${CACHE_PREFIX}map-v1`;
export const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-v1`;
/** a térkép-gyorsítótár felső határa (bejegyzés): ~16 KB-os tartományokkal kb. 60–100 MB */
export const MAP_CACHE_MAX_ENTRIES = 4000;

export function precacheName(version: string): string {
  return `${CACHE_PREFIX}app-${version}`;
}

/** Régi app-gyorsítótárak, amelyeket az új verzió aktiválásakor törlünk (a térképet megtartjuk). */
export function staleCaches(names: readonly string[], version: string): string[] {
  const keep = new Set([precacheName(version), MAP_CACHE, RUNTIME_CACHE]);
  return names.filter((n) => n.startsWith(CACHE_PREFIX) && !keep.has(n));
}

export function cacheRule(
  req: { url: string; method: string; mode?: string; hasRange?: boolean },
  scope: string,
  precached: ReadonlySet<string>,
): CacheRule {
  if (req.method !== "GET") return "bypass";
  let u: URL;
  let s: URL;
  try {
    u = new URL(req.url);
    s = new URL(scope);
  } catch {
    return "bypass";
  }
  if (u.origin !== s.origin || !u.pathname.startsWith(s.pathname)) return "bypass";
  if (req.mode === "navigate") return "navigate";
  const rel = u.pathname.slice(s.pathname.length);
  if (/^map\/[^/]+\.pmtiles$/.test(rel)) return req.hasRange ? "map-range" : "bypass";
  if (precached.has(rel)) return "precache";
  if (/^(icons\/places|app-icons)\//.test(rel)) return "runtime";
  return "bypass";
}

/** A térkép-tartomány gyorsítótár-kulcsa: az URL a Range fejléccel (szóközök nélkül). */
export function rangeCacheKey(url: string, range: string): string {
  const u = new URL(url);
  u.hash = "";
  u.searchParams.set("__range", range.replace(/\s+/g, "").toLowerCase());
  return u.toString();
}

/** "bytes=100-199" → {start:100, end:199}; nyitott vagy több tartományos kérésnél null (azt nem tesszük el). */
export function parseByteRange(range: string): { start: number; end: number } | null {
  const m = /^bytes=(\d+)-(\d+)$/i.exec(range.replace(/\s+/g, ""));
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  return end >= start ? { start, end } : null;
}
