// Nyitvatartás kiolvasása a hely SAJÁT honlapjának szövegéből → OpenStreetMap opening_hours formátum.
// Szigorú: csak akkor ad eredményt, ha a „Nyitvatartás” / „Opening hours” cím alatti blokk a hét mind a 7 napját
// egyértelműen megadja (idősáv vagy „zárva”). Ellentmondás (ugyanaz a nap két különböző sávval – pl. külön
// biliárdszalon és koktélbár), konyha-/ünnepi nyitvatartás vagy hiányzó nap esetén nem ad eredményt – nem találgat.
import { parseOpeningHours } from "./openingHours";
import type { PlaceInfo } from "./types";

const OSM_DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
type Range = [number, number]; // percben; end > start (éjfélen átnyúlva > 1440)

const L = "\\p{L}";
/** Teljes napnevek (magyar ragokkal, angol) – bárhol elfogadjuk. */
const FULL_DAYS: [RegExp, number][] = [
  [/^hétfő/i, 0], [/^kedd/i, 1], [/^szerd[aá]/i, 2], [/^csütörtök/i, 3], [/^péntek/i, 4], [/^szombat/i, 5], [/^vasárnap/i, 6],
  [/^monday/i, 0], [/^tuesday/i, 1], [/^wednesday/i, 2], [/^thursday/i, 3], [/^friday/i, 4], [/^saturday/i, 5], [/^sunday/i, 6],
];
/** Rövidítések – csak akkor, ha közvetlenül kötőjel, vessző, kettőspont, szám vagy sorvég követi. */
const SHORT_DAYS: Record<string, number> = {
  h: 0, hé: 0, hét: 0, k: 1, ke: 1, sze: 2, szer: 2, cs: 3, csü: 3, csüt: 3, p: 4, pé: 4, pén: 4, szo: 5, szom: 5, v: 6, va: 6, vas: 6,
  mo: 0, mon: 0, tu: 1, tue: 1, tues: 1, we: 2, wed: 2, th: 3, thu: 3, thur: 3, thurs: 3, fr: 4, fri: 4, sa: 5, sat: 5, su: 6, sun: 6,
};
const EVERY = /^(minden ?nap|naponta|every ?day|daily|h[ée]tf[őo]t[őo]l vas[áa]rnapig)/i;
const WEEKDAYS = /^(h[ée]tk[öo]znap(ok|onként)?|weekdays)/i;
const WEEKEND = /^(h[ée]tv[ée]g[ée](n|ken)?|weekends?)/i;

const T = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:(am|pm|h|óra|ó)(?!\\p{L}))?";
const TIME_RANGE = new RegExp(
  `^${T}\\s*(?:-?t[óo]l|-?t[őo]l)?\\s*(?:-|–|—|to|till|until|−)\\s*(?:${T}|(midnight|éjfél|zárásig))(?:-?ig)?(?![\\d:])`,
  "iu",
);
const CLOSED = /^(zárva|closed|szünnap|nincs nyitva)/i;
const HEADING = /nyitva\s*tart|nyitvatart|opening\s*(hours|times)|open(ing)?\s*hours|^\s*open\s*:?\s*$/i;
/** Ilyen blokk nem a vendégtér nyitvatartása. */
const NOT_VENUE = /konyha|kitchen|ebéd|lunch|reggeli|breakfast|brunch|ünnep|holiday|karácsony|christmas|szilveszter|new year|iroda|office|recepció|reception|webshop|ügyfélszolgálat|szállítás|delivery/i;
const STOP = /^(cím|address|kapcsolat|contact|telefon|tel\.?|phone|e-?mail|foglal|reserv|©|copyright|elérhetőség)/i;
const DATE_LINE = /\b(január|február|március|április|május|június|július|augusztus|szeptember|október|november|december|jan\.|febr?\.|márc\.|ápr\.|máj\.|jún\.|júl\.|aug\.|szept?\.|okt\.|nov\.|dec\.|january|february|march|april|june|july|august|september|october)\b|\d{4}\.\s*\d{1,2}\.|\d{1,2}\.\s*\d{1,2}\.\s*-/i;

type Tok =
  | { k: "day"; d: number; from?: boolean; at: number; end: number }
  | { k: "set"; days: number[]; at: number; end: number }
  | { k: "time"; r: Range; bare: boolean; at: number; end: number }
  | { k: "closed"; at: number; end: number }
  | { k: "dash"; at: number; end: number };

function toMinutes(h: number, m: number, suffix: string | undefined): number | null {
  const s = (suffix ?? "").toLowerCase();
  if (s === "am") h = h === 12 ? 0 : h;
  if (s === "pm") h = h === 12 ? 12 : h + 12;
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
}

function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const wordBefore = (at: number) => at > 0 && new RegExp(L, "u").test(text[at - 1]);
  while (i < text.length) {
    const rest = text.slice(i);
    const prevIsLetter = wordBefore(i);
    let m: RegExpMatchArray | null;
    if (!prevIsLetter && (m = rest.match(EVERY))) {
      out.push({ k: "set", days: [0, 1, 2, 3, 4, 5, 6], at: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if (!prevIsLetter && (m = rest.match(WEEKDAYS))) {
      out.push({ k: "set", days: [0, 1, 2, 3, 4], at: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if (!prevIsLetter && (m = rest.match(WEEKEND))) {
      out.push({ k: "set", days: [5, 6], at: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if (!prevIsLetter && (m = rest.match(CLOSED))) {
      out.push({ k: "closed", at: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if (!/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i]) && (m = rest.match(TIME_RANGE))) {
      const a = toMinutes(+m[1], +(m[2] ?? 0), m[3]);
      const b = m[7] ? (/midnight|éjfél/i.test(m[7]) ? 1440 : null) : toMinutes(+m[4], +(m[5] ?? 0), m[6]);
      if (a !== null && b !== null) {
        const end = b <= a ? b + 1440 : b;
        if (end - a <= 24 * 60 && end - a > 0) {
          const bare = m[2] === undefined && m[5] === undefined && !m[3] && !m[6] && !m[7]; // pl. „16-02”
          out.push({ k: "time", r: [a, end], bare, at: i, end: i + m[0].length });
          i += m[0].length;
          continue;
        }
      }
    }
    if (/[-–—]/.test(text[i])) {
      out.push({ k: "dash", at: i, end: i + 1 });
      i++;
      continue;
    }
    if (!prevIsLetter && new RegExp(L, "u").test(text[i])) {
      const word = rest.match(new RegExp(`^${L}+`, "u"))![0];
      const full = FULL_DAYS.find(([re]) => re.test(word));
      if (full) {
        out.push({ k: "day", d: full[1], from: /(t[óo]l|t[őo]l)$/i.test(word), at: i, end: i + word.length });
        i += word.length;
        continue;
      }
      const short = SHORT_DAYS[word.toLowerCase()];
      if (short !== undefined) {
        const tail = text.slice(i + word.length);
        const after = tail.match(/^\.?\s*(.)/s)?.[1];
        if (after === undefined || /[-–—,:/\d\n]/.test(after) || /^\.?\s*(zárva|closed)/i.test(tail)) {
          out.push({ k: "day", d: short, at: i, end: i + word.length });
          i += word.length;
          continue;
        }
      }
      i += word.length;
      continue;
    }
    i++;
  }
  return out;
}

function dayRange(a: number, b: number): number[] {
  const out: number[] = [];
  for (let d = a; ; d = (d + 1) % 7) {
    out.push(d);
    if (d === b) break;
  }
  return out;
}

const sameRanges = (x: Range[], y: Range[]) => x.length === y.length && x.every((r, i) => r[0] === y[i][0] && r[1] === y[i][1]);

/** Egy nyitvatartás-blokk szövegéből a hét napjai (0 = hétfő). null: hiányos vagy ellentmondásos. */
export function parseHoursBlock(text: string): Range[][] | null {
  const toks = tokenize(text);
  const week: (Range[] | undefined)[] = Array(7).fill(undefined);
  let pending: number[] = [];
  let last: number[] = [];
  let lastEnd = -1;
  let rangeFrom: number | null = null;
  const gap = (a: number, b: number) => text.slice(a, b);
  const assign = (days: number[], ranges: Range[], append: boolean): boolean => {
    for (const d of days) {
      const cur = week[d];
      if (append && cur) {
        // második sáv csak akkor, ha nem fedi át az elsőt („11:00–23:00 11:00–01:00” = két külön rend, nem egyértelmű)
        if (ranges.some(([a, b]) => cur.some(([c, d2]) => a < d2 && c < b))) return false;
        week[d] = [...cur, ...ranges];
      }
      else if (cur && !sameRanges(cur, ranges)) return false;
      else week[d] = ranges;
    }
    return true;
  };
  for (let t = 0; t < toks.length; t++) {
    const tok = toks[t];
    const between = lastEnd < 0 ? "" : gap(lastEnd, tok.at);
    // ha a napok és az idősáv között hosszabb szöveg áll, a napok nem ehhez tartoznak
    if (pending.length && between.replace(/\s+/g, " ").trim().length > 20) pending = [];
    if (tok.k === "day") {
      if (rangeFrom !== null) {
        pending = [...new Set([...pending, ...dayRange(rangeFrom, tok.d)])];
        rangeFrom = null;
      } else if (pending.length && toks[t - 1]?.k === "day" && (toks[t - 1] as { from?: boolean }).from && /^\s*$/.test(between)) {
        const prev = toks[t - 1] as { d: number };
        pending = [...new Set([...pending, ...dayRange(prev.d, tok.d)])];
      } else pending = [...new Set([...pending, tok.d])];
    } else if (tok.k === "dash") {
      const prev = toks[t - 1];
      if (prev?.k === "day" && /^\s*$/.test(between)) rangeFrom = prev.d;
      else continue; // magányos kötőjel (pl. „10:00-tól”) nem köti össze a napot és a távoli számokat
    } else if (tok.k === "set") {
      pending = [...new Set([...pending, ...tok.days])];
      rangeFrom = null;
    } else if (tok.k === "time" && tok.bare && between.trim().length > 2) {
      continue; // perc nélküli számpár (pl. házszám „3–4”) csak közvetlenül a napnév után számít idősávnak
    } else if (tok.k === "time" || tok.k === "closed") {
      const ranges: Range[] = tok.k === "time" ? [tok.r] : [];
      if (pending.length) {
        if (!assign(pending, ranges, false)) return null;
        last = pending;
        pending = [];
      } else if (last.length && tok.k === "time" && /^\s*(,|és|and|&|\/)?\s*$/i.test(between)) {
        if (!assign(last, ranges, true)) return null; // második sáv ugyanarra a napra (12–15, 18–23)
      } else if (tok.k === "time") {
        return null; // nap nélküli idősáv – nem tudjuk, melyik napra vonatkozik
      }
      rangeFrom = null;
    }
    lastEnd = tok.end;
  }
  if (week.some((d) => d === undefined)) return null;
  if (pending.length) return null; // idősáv nélkül maradt napok („… to midnight Friday and Saturday”) – nem egyértelmű
  if (week.every((d) => d!.length === 0)) return null; // minden nap zárva: szezonális / ideiglenes, nem heti rend
  return week as Range[][];
}

const hhmm = (min: number) => {
  if (min === 1440) return "24:00";
  const m = min % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** A hét napjaiból OSM opening_hours szöveg (azonos egymás utáni napok összevonva). */
export function toOsmHours(week: Range[][]): string {
  const key = (r: Range[]) => (r.length ? r.map(([a, b]) => `${hhmm(a)}-${hhmm(b)}`).join(",") : "off");
  const parts: string[] = [];
  let i = 0;
  while (i < 7) {
    let j = i;
    while (j + 1 < 7 && key(week[j + 1]) === key(week[i])) j++;
    parts.push(`${i === j ? OSM_DAYS[i] : `${OSM_DAYS[i]}-${OSM_DAYS[j]}`} ${key(week[i])}`);
    i = j + 1;
  }
  return parts.join("; ");
}

export interface WebsiteHours {
  openingHours: string;
  /** A forrásszöveg sorai (ellenőrzéshez). */
  text: string;
}

/**
 * A letöltött oldal szövegéből a nyitvatartás. Minden „Nyitvatartás” blokkot megnéz; ha több is értelmezhető,
 * csak egyezés esetén ad eredményt. null: nincs vagy nem egyértelmű.
 */
export function extractOpeningHours(pageText: string): WebsiteHours | null {
  const lines = pageText.split("\n");
  const found: WebsiteHours[] = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i];
    if (!HEADING.test(head) || head.length > 80) continue;
    if (NOT_VENUE.test(head) || NOT_VENUE.test(lines[i - 1] ?? "")) continue;
    if (DATE_LINE.test(head)) continue; // „Nyitvatartásunk június 20 – augusztus 20 között” – szezonális
    const block: string[] = [head.replace(/^.*?(nyitva\s*tartás|nyitvatartás|opening\s*hours|open(ing)?\s*times|open)\s*:?/i, "")];
    let misses = 0;
    for (let j = i + 1; j < Math.min(lines.length, i + 18); j++) {
      const l = lines[j].trim();
      if (!l) continue;
      if (STOP.test(l) || HEADING.test(l)) break;
      if (NOT_VENUE.test(l)) break; // pl. „Konyha nyitvatartás” – innentől már nem a vendégtér
      if (DATE_LINE.test(l)) continue;
      const useful = tokenize(l).some((t) => t.k !== "dash");
      if (!useful) {
        if (++misses >= 2 && block.join("").trim()) break;
        continue;
      }
      misses = 0;
      block.push(l);
    }
    const text = block.join("\n").trim();
    const week = text ? parseHoursBlock(text) : null;
    if (!week) continue;
    const osm = toOsmHours(week);
    if (!parseOpeningHours(osm)) continue;
    found.push({ openingHours: osm, text: text.replace(/\s+/g, " ").slice(0, 240) });
  }
  if (!found.length) return null;
  return found.every((f) => f.openingHours === found[0].openingHours) ? found[0] : null;
}

/** Két nyitvatartás ugyanazt a heti rendet írja-e le. */
export function sameWeeklyHours(a: string | undefined, b: string | undefined): boolean {
  const x = parseOpeningHours(a);
  const y = parseOpeningHours(b);
  if (!x || !y) return false;
  return x.every((r, i) => sameRanges(r as Range[], y[i] as Range[]));
}

export interface WebsiteHoursEntry extends WebsiteHours {
  url: string;
  fetchedAt: string;
}

/**
 * Egy honlap letöltött oldalaiból a nyitvatartás: az oldalak eredményének egyeznie kell (különben nincs eredmény).
 * Több helyhez tartozó (lánc-) honlapnál nem ad eredményt – nem tudjuk, melyik egység nyitvatartása.
 */
export function hoursForSite(pages: { url: string; text: string }[], placeCount: number): Omit<WebsiteHoursEntry, "fetchedAt"> | null {
  if (placeCount !== 1) return null;
  const found = pages.map((p) => ({ url: p.url, r: extractOpeningHours(p.text) })).filter((x) => x.r);
  if (!found.length) return null;
  if (!found.every((f) => f.r!.openingHours === found[0].r!.openingHours)) return null;
  return { ...found[0].r!, url: found[0].url };
}

/**
 * Új futás eredménye a korábbira: amit most megtaláltunk, felülírja; ahol a honlapot most letöltöttük, de nem volt
 * (vagy már nem egyértelmű) nyitvatartás, a régi bejegyzés törlődik; a most elérhetetlen honlapok régi adata marad.
 */
export function mergeWebsiteHours(
  prev: Record<string, WebsiteHoursEntry>,
  found: Record<string, WebsiteHoursEntry>,
  crawled: ReadonlySet<string> = new Set(),
): Record<string, WebsiteHoursEntry> {
  const kept = Object.fromEntries(Object.entries(prev).filter(([id]) => !crawled.has(id)));
  return { ...kept, ...found };
}

/** A honlap gazdagépe „www.” nélkül (a lánc-honlapok felismeréséhez). */
export function siteHost(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Hány hely tartozik egy-egy honlap gazdagépéhez – a lánc (több egység egy honlapon) akkor is lánc, ha a helyek
 * honlapcíme kicsit eltér (http / https, www, /pubok/ aloldal). Ilyen honlapról nem veszünk nyitvatartást.
 */
export function placesPerHost(results: readonly { url: string; placeIds?: readonly string[] }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of results) {
    const h = siteHost(r.url);
    if (h) m.set(h, (m.get(h) ?? 0) + (r.placeIds?.length ?? 0));
  }
  return m;
}

/**
 * Hány helyhez tartozik egy honlap a nyitvatartás szempontjából. A gyökér vagy egyszintű cím (pointerpub.hu,
 * pointerpub.hu/pubok/) a gazdagép összes helyét számolja (lánc). A hely saját aloldala csak a saját helyeit:
 * ha legalább kétszintű (elesztohaz.hu/reszeink/masikszoba/), vagy ha az utolsó része a hely nevében
 * szerepel (bestgoulashbudapest.com/bonnie/ – „… by Bonnie”).
 */
export function placeCountForSite(url: string, ownCount: number, perHost: ReadonlyMap<string, number>, names: readonly string[] = []): number {
  const host = siteHost(url);
  if (!host) return ownCount;
  let parts: string[] = [];
  try {
    parts = new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    /* siteHost már ellenőrizte */
  }
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const slug = norm(parts[parts.length - 1] ?? "");
  const ownPage = parts.length >= 2 || (slug.length >= 3 && names.some((n) => norm(n).includes(slug)));
  return ownPage ? ownCount : Math.max(ownCount, perHost.get(host) ?? 0);
}

/** A data/website-opening-hours.json egy bejegyzése, ha érvényes. */
export function websiteHoursEntry(raw: unknown): WebsiteHoursEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.openingHours !== "string" || typeof r.url !== "string" || typeof r.fetchedAt !== "string") return null;
  if (!/^https?:\/\//.test(r.url) || !parseOpeningHours(r.openingHours)) return null;
  return { openingHours: r.openingHours, url: r.url, fetchedAt: r.fetchedAt, text: typeof r.text === "string" ? r.text : "" };
}

export type HoursSource = { kind: "osm" } | { kind: "website"; url: string; fetchedAt: string };

/** Ennél régebbi honlapos nyitvatartás helyett az OpenStreetMap-é él (ha ott van). */
export const WEBSITE_HOURS_MAX_AGE_DAYS = 180;

const ageDays = (fetchedAt: string, now: Date) => (now.getTime() - new Date(fetchedAt).getTime()) / 86_400_000;

/**
 * Melyik nyitvatartást mutassuk (a felhasználó döntése, 2026-12-09: „a honlap az elsődleges”):
 * a hely honlapjáét, ha van és nem régebbi WEBSITE_HOURS_MAX_AGE_DAYS napnál; különben az OpenStreetMap-et;
 * ha az sincs, a régebbi honlaposat is. `osmDiffers`: a honlapé látszik, de az OSM-ben (értelmezhetően) más áll –
 * ez az Ellenőrző panelre kerül, hogy az OSM-et javítani lehessen.
 */
export function resolveOpeningHours(
  osm: string | undefined,
  web: WebsiteHoursEntry | null,
  now: Date = new Date(),
): { openingHours?: string; source?: HoursSource; osmDiffers?: string } {
  const osmHours = osm?.trim() ? osm : undefined;
  const fromWeb = (w: WebsiteHoursEntry) => ({
    openingHours: w.openingHours,
    source: { kind: "website" as const, url: w.url, fetchedAt: w.fetchedAt },
  });
  if (web && (!osmHours || ageDays(web.fetchedAt, now) <= WEBSITE_HOURS_MAX_AGE_DAYS)) {
    const differs = osmHours && parseOpeningHours(osmHours) && !sameWeeklyHours(osmHours, web.openingHours);
    return { ...fromWeb(web), ...(differs ? { osmDiffers: osmHours } : {}) };
  }
  if (osmHours) return { openingHours: osmHours, source: { kind: "osm" } };
  return {};
}

/** Kézi szerkesztés után a nyitvatartás már nem a honlapról / OSM-ből való: a forrás és az eltérés-jelzés törlődik. */
export function withEditedHours(info: PlaceInfo | undefined, value: string): PlaceInfo {
  const { openingHoursSource: _s, websiteHoursConflict: _c, osmOpeningHours: _o, ...rest } = info ?? {};
  return { ...rest, openingHours: value || undefined };
}

type HoursFields = Pick<PlaceInfo, "openingHours" | "openingHoursSource" | "osmOpeningHours">;

/** A helyre vonatkozó PlaceInfo-mezők az OSM-ből és a honlapról (seed). `osmOpeningHours`: az OSM nyers értéke. */
export function hoursInfo(osm: string | undefined, rawWeb: unknown, now: Date = new Date()): HoursFields {
  const r = resolveOpeningHours(osm, websiteHoursEntry(rawWeb), now);
  return {
    openingHours: r.openingHours,
    ...(r.source?.kind === "website" ? { openingHoursSource: { kind: "website" as const, url: r.source.url, fetchedAt: r.source.fetchedAt } } : {}),
    ...(osm?.trim() ? { osmOpeningHours: osm } : {}),
  };
}

/**
 * Böngészőben mentett hely nyitvatartása a beépített adathoz: ha a mentett érték nem kézi szerkesztés
 * (üres, a honlapról jött, vagy azonos az OSM-ével), a beépített (honlap-elsődleges) érték lép a helyére;
 * kézzel átírt nyitvatartáshoz nem nyúl.
 */
export function mergeHoursInfo(stored: PlaceInfo | undefined, seed: PlaceInfo | undefined): PlaceInfo | undefined {
  if (!seed) return stored;
  if (!stored) return seed;
  const fromSource =
    !stored.openingHours ||
    stored.openingHoursSource?.kind === "website" ||
    stored.openingHours === stored.osmOpeningHours ||
    stored.openingHours === seed.osmOpeningHours;
  if (!fromSource) return stored;
  const { openingHoursSource: _s, websiteHoursConflict: _c, osmOpeningHours: _o, openingHours: _h, ...rest } = stored;
  return {
    ...rest,
    openingHours: seed.openingHours,
    ...(seed.openingHoursSource ? { openingHoursSource: seed.openingHoursSource } : {}),
    ...(seed.osmOpeningHours ? { osmOpeningHours: seed.osmOpeningHours } : {}),
  };
}

/** Ellenőrző panel: a honlapos nyitvatartás látszik, de az OpenStreetMapben (értelmezhetően) más áll. */
export function osmHoursDiffer(info: PlaceInfo | undefined): string | null {
  if (!info?.openingHoursSource || info.openingHoursSource.kind !== "website" || !info.openingHours || !info.osmOpeningHours) return null;
  if (!parseOpeningHours(info.osmOpeningHours) || sameWeeklyHours(info.osmOpeningHours, info.openingHours)) return null;
  return info.osmOpeningHours;
}
