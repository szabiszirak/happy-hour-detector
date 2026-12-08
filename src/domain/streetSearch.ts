// Utcakeresés: ha a keresett szöveg egy utca a térképen, megmondja, mely kocsmák vannak rajta –
// ha egy sincs, a legközelebbieket; ha ilyen utca nincs a térképen, azt.
// Az utcák a térkép csempéiből jönnek (data/streets.json, scripts/build-streets.mjs).
import type { LatLng, Place } from "./types";

/** Egy utca az indexben: név + vonalak (lapos [lat, lng, lat, lng, …] tömbök). */
export interface StreetEntry {
  n: string;
  l: number[][];
}

export interface StreetHit {
  place: Place;
  /** Távolság az utcától (méter). */
  distanceM: number;
}

export type StreetSearchResult =
  | {
      kind: "street";
      /** A talált utca neve, ahogy a térképen áll. */
      street: string;
      lines: number[][];
      /** Az utcán lévő kocsmák (a vonaltól legfeljebb ON_STREET_M-re, vagy a címük szerint). */
      onStreet: StreetHit[];
      /** Ha az utcán nincs kocsma: a legközelebbiek, az utcától mért távolság szerint. */
      nearest: StreetHit[];
      /** Más, ugyanúgy illeszkedő utcák (pl. „Kossuth” → Kossuth Lajos utca / tér). */
      others: string[];
    }
  | { kind: "no-street" };

export const ON_STREET_M = 25;
/** Címegyezésnél is legfeljebb ennyire lehet a vonaltól (azonos nevű utca más kerületben). */
const ADDRESS_MATCH_MAX_M = 150;

const ABBREV: Record<string, string> = {
  u: "utca", krt: "korut", rkp: "rakpart", stny: "setany", sgt: "sugarut",
};
const TYPE_WORDS = new Set([
  "utca", "ut", "ter", "korut", "korter", "rakpart", "setany", "sugarut", "fasor", "koz", "sor", "lepcso", "park",
  "liget", "hid", "lejto", "udvar", "kert", "dulo", "orom", "allee", "atjaro", "sikator", "lakotelep", "rampa", "kapu",
]);
/** Kerület római számmal (I.–XXIII.) a szöveg elején. */
const ROMAN = /^(?=[ivx])(x{0,2})(ix|iv|v?i{0,3})$/;

/** Kisbetű, ékezet nélkül, írásjelek nélkül, egyszeres szóközökkel. */
export function normalizeText(s: string): string {
  return s
    .toLocaleLowerCase("hu-HU")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.,;:!?()"'„”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface StreetQuery {
  /** A teljes, egységesített utcanév (pl. „raday utca”). */
  text: string;
  /** A név közterület-jelleg nélkül (pl. „raday”). */
  base: string;
  /** Közterület-jelleg, ha megadták (pl. „utca”). */
  type?: string;
}

/**
 * A keresett szöveg utcanévként: rövidítések feloldása (u. → utca, krt. → körút…), házszám, irányítószám,
 * kerület (IX.) és „Budapest” elhagyása. Túl rövid szövegre null.
 */
export function parseStreetQuery(q: string): StreetQuery | null {
  let tokens = normalizeText(q.replace(/-/g, " ")).split(" ").filter(Boolean);
  tokens = tokens.filter((t) => t !== "budapest" && t !== "ker" && t !== "kerulet" && !/^\d{4}$/.test(t));
  if (tokens.length > 1 && ROMAN.test(tokens[0])) tokens.shift();
  // házszám(ok) a végén: 20, 20a, 3/b, 3-5
  while (tokens.length > 1 && /^\d+[a-z]?(\/[a-z0-9]+)?$/.test(tokens[tokens.length - 1])) tokens.pop();
  tokens = tokens.map((t) => ABBREV[t] ?? t);
  const text = tokens.join(" ");
  if (text.replace(/ /g, "").length < 3) return null;
  const last = tokens[tokens.length - 1];
  if (tokens.length > 1 && TYPE_WORDS.has(last)) return { text, base: tokens.slice(0, -1).join(" "), type: last };
  return { text, base: text };
}

const normCache = new Map<string, { full: string; base: string }>();
function normName(name: string): { full: string; base: string } {
  let v = normCache.get(name);
  if (!v) {
    const full = normalizeText(name.replace(/-/g, " "));
    const parts = full.split(" ");
    const base = parts.length > 1 && TYPE_WORDS.has(parts[parts.length - 1]) ? parts.slice(0, -1).join(" ") : full;
    v = { full, base };
    normCache.set(name, v);
  }
  return v;
}

/**
 * Az indexben a keresésnek megfelelő utcanevek, a legjobb egyezés elöl:
 * 0 – pontos név; 1 – jelleg nélkül megadva, a név töve egyezik („Ráday” → Ráday utca);
 * 2 – a név a megadott szöveggel kezdődik („Kossuth” → Kossuth Lajos utca); 3 – rossz jelleggel megadva
 * („Bartók Béla utca” → Bartók Béla út). Csak a legjobb csoport jön vissza (legfeljebb 6 név).
 */
export function findStreets(index: readonly StreetEntry[], q: string): string[] {
  const sq = parseStreetQuery(q);
  if (!sq) return [];
  const ranked = new Map<string, number>();
  for (const s of index) {
    const { full, base } = normName(s.n);
    let r = -1;
    if (full === sq.text) r = 0;
    else if (!sq.type && base === sq.base) r = 1;
    else if (!sq.type && sq.text.length >= 4 && full.startsWith(sq.text + " ")) r = 2;
    else if (sq.type && base === sq.base) r = 3;
    if (r >= 0 && (ranked.get(s.n) ?? 9) > r) ranked.set(s.n, r);
  }
  if (!ranked.size) return [];
  const best = Math.min(...ranked.values());
  return [...ranked]
    .filter(([, r]) => r === best)
    .map(([n]) => n)
    .sort((a, b) => a.localeCompare(b, "hu"))
    .slice(0, 6);
}

const RAD = Math.PI / 180;
/** Pont legkisebb távolsága a vonalaktól (méter), helyi síkvetületben – utcányi távolságra pontos. */
export function distanceToLinesM(p: LatLng, lines: readonly number[][]): number {
  const k = Math.cos(p.lat * RAD);
  let best = Infinity;
  for (const l of lines) {
    const n = Math.floor(l.length / 2);
    if (n === 1) best = Math.min(best, Math.hypot((l[1] - p.lng) * k, l[0] - p.lat));
    for (let j = 0; j + 1 < n; j++) {
      const ax = (l[2 * j + 1] - p.lng) * k, ay = l[2 * j] - p.lat;
      const bx = (l[2 * j + 3] - p.lng) * k, by = l[2 * j + 2] - p.lat;
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best * RAD * 6371000;
}

/** Az utca összes vonala (az azonos nevű bejegyzések együtt). */
export function streetLines(index: readonly StreetEntry[], name: string): number[][] {
  return index.filter((s) => s.n === name).flatMap((s) => s.l);
}

/**
 * Utcakeresés a helyek között. null, ha a szöveg nem lehet utcanév (túl rövid);
 * „no-street”, ha a térképen nincs ilyen utca; különben az utca kocsmái vagy a legközelebbiek.
 */
export function streetSearch(
  index: readonly StreetEntry[],
  places: readonly Place[],
  q: string,
  opts: { nearestCount?: number } = {},
): StreetSearchResult | null {
  if (!parseStreetQuery(q)) return null;
  const names = findStreets(index, q);
  if (!names.length) return { kind: "no-street" };
  // több egyformán illeszkedő név közül az, amelyiken a legtöbb kocsma van (döntetlennél az ábécé szerinti első)
  const cands = names.map((street) => {
    const lines = streetLines(index, street);
    const streetNorm = normName(street).full;
    const hits = places.map((place) => ({ place, distanceM: Math.round(distanceToLinesM(place.location, lines)) }));
    const onStreet = hits
      .filter(
        (h) =>
          h.distanceM <= ON_STREET_M ||
          (h.distanceM <= ADDRESS_MATCH_MAX_M && new RegExp(`(^| )${streetNorm}( |$)`).test(normalizeText(h.place.address))),
      )
      .sort((a, b) => a.place.name.localeCompare(b.place.name, "hu"));
    return { street, lines, hits, onStreet };
  });
  const best = cands.reduce((a, b) => (b.onStreet.length > a.onStreet.length ? b : a));
  const nearest = best.onStreet.length ? [] : best.hits.sort((a, b) => a.distanceM - b.distanceM).slice(0, opts.nearestCount ?? 3);
  return {
    kind: "street", street: best.street, lines: best.lines, onStreet: best.onStreet, nearest,
    others: names.filter((n) => n !== best.street),
  };
}

/** „ezen az utcán” / „ezen a téren” – a közterület jellege szerint. */
export function onStreetPhrase(name: string): string {
  const last = normName(name).full.split(" ").pop();
  if (last === "ter" || last === "korter") return "ezen a téren";
  if (last === "korut" || last === "sugarut") return "ezen a körúton";
  if (last === "rakpart") return "ezen a rakparton";
  if (last === "ut") return "ezen az úton";
  return "ezen az utcán";
}

/** A keresőmező alatti utca-kártya kell-e: utca-találat mindig; „nincs ilyen utca” csak, ha helynév sem illik rá. */
export function streetCardKind(result: StreetSearchResult | null, placeNameMatches: number): "street" | "no-match" | null {
  if (!result) return null;
  if (result.kind === "street") return "street";
  return placeNameMatches === 0 ? "no-match" : null;
}

/** Az utca befoglaló téglalapja ([délnyugat, északkelet]) a térkép ráközelítéséhez. */
export function linesBounds(lines: readonly number[][]): [LatLng, LatLng] | null {
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const l of lines)
    for (let i = 0; i + 1 < l.length; i += 2) {
      minLat = Math.min(minLat, l[i]); maxLat = Math.max(maxLat, l[i]);
      minLng = Math.min(minLng, l[i + 1]); maxLng = Math.max(maxLng, l[i + 1]);
    }
  return Number.isFinite(minLat) ? [{ lat: minLat, lng: minLng }, { lat: maxLat, lng: maxLng }] : null;
}
