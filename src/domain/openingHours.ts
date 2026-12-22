// OpenStreetMap opening_hours értelmező – a gyakori formákat kezeli:
//   "Mo-Fr 16:00-24:00; Sa 00:00-02:00,16:00-24:00"
//   "Mo-Th 16:00-01:00, Fr,Sa 16:00-02:00, Su 16:00-24:00"   (vesszővel elválasztott szabályok)
//   "14:00-24:00"  (minden nap)   "24/7"   "Mo off"   "PH off" (ünnepnap – figyelmen kívül)
// Szezonális szabályok (2026-12-22): "Oct-Mar off", "Apr-Oct Mo-Su 16:00-00:00", "May-Sep: We-Sa 23:00-05:00",
//   "Mar 19-Oct 03 Mo-Su 11:00-05:00", "Oct 01-Apr 30 off" – a hónap- / dátumtartomány csak a saját szabályára
//   vonatkozik (a következő „;”-ig vagy a következő tartományig); ha egy napra egyik szabály sem érvényes, a hely zárva.
// Az éjfélen átnyúló sávot (16:00-02:00) a következő napra is átvezeti.
// Ismeretlen formánál "unknown" állapotot ad, nem találgat.

import { textLang, tx } from "./text";
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
type Range = [number, number]; // percben, end > start (lehet > 1440)

export type OpenState =
  | { kind: "open"; closesAt: string; minutesLeft: number }
  | { kind: "closed"; opensAt?: string; opensToday: boolean; offSeason?: boolean }
  | { kind: "unknown" };

const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const fmt = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

function expandDays(sel: string): number[] {
  const out = new Set<number>();
  for (const part of sel.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (part === "PH") continue;
    const [a, b] = part.split("-").map((s) => s.trim());
    const ia = DAYS.indexOf(a as (typeof DAYS)[number]);
    if (ia < 0) continue;
    if (!b) {
      out.add(ia);
      continue;
    }
    const ib = DAYS.indexOf(b as (typeof DAYS)[number]);
    if (ib < 0) continue;
    for (let i = ia; ; i = (i + 1) % 7) {
      out.add(i);
      if (i === ib) break;
    }
  }
  return [...out];
}

/** Hetente napi idősávok egy (hónap-tartomány nélküli) szabálylistából. null, ha nem értelmezhető. */
function parseRules(s: string): Range[][] | null {
  if (s.trim() === "24/7") return Array.from({ length: 7 }, () => [[0, 1440] as Range]);
  const week: (Range[] | undefined)[] = Array(7).fill(undefined);
  const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)";
  const re = new RegExp(
    `(${DAY}(?:\\s*[-,]\\s*${DAY})*)?\\s*((?:\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}(?:\\s*,\\s*(?=\\d))?)+|off|closed)`,
    "g",
  );
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    matched = true;
    const days = m[1] ? expandDays(m[1]) : [0, 1, 2, 3, 4, 5, 6];
    if (m[1] && days.length === 0) continue; // csak "PH"
    const ranges: Range[] =
      m[2] === "off" || m[2] === "closed"
        ? []
        : m[2]
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .map((t) => {
              const [a, b] = t.split("-").map((x) => toMin(x.trim()));
              return [a, b <= a ? b + 1440 : b] as Range;
            });
    for (const d of days) week[d] = ranges; // a későbbi szabály felülírja a korábbit (OSM-szabály)
  }
  if (!matched) return null;
  return week.map((r) => r ?? []);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MON = `(?:${MONTHS.join("|")})`;
/** Hónap- / dátumtartomány egy szabály elején: "Oct-Mar", "Mar 19-Oct 03", "May-Sep:", "Dec". */
// a nap száma után nem állhat „:” (a "Mar-Sep 11:00-20:00" 11-e már időpont)
const SEASON_RE = new RegExp(`\\b(${MON})(?:\\s+(\\d{1,2})(?![\\d:]))?(?:\\s*-\\s*(${MON})(?:\\s+(\\d{1,2})(?![\\d:]))?)?\\s*:?`, "g");

/** [kezdet, vég] hónap*100+nap formában (a vég lehet a kezdet előtt: év fordulóján átnyúló tartomány). */
type Season = [number, number];
type Segment = { season: Season | null; text: string };

function segments(src: string): Segment[] {
  const out: Segment[] = [];
  for (const group of src.split(";")) {
    const sels = [...group.matchAll(SEASON_RE)];
    let pos = 0;
    let season: Season | null = null;
    for (const m of sels) {
      const before = group.slice(pos, m.index);
      if (before.replace(/[\s,]/g, "")) out.push({ season, text: before });
      const fm = MONTHS.indexOf(m[1] as (typeof MONTHS)[number]) + 1;
      const tm = m[3] ? MONTHS.indexOf(m[3] as (typeof MONTHS)[number]) + 1 : fm;
      const fd = m[2] ? Number(m[2]) : 1;
      const td = m[4] ? Number(m[4]) : m[3] ? 31 : m[2] ? fd : 31;
      season = [fm * 100 + fd, tm * 100 + td];
      pos = (m.index ?? 0) + m[0].length;
    }
    const rest = group.slice(pos);
    if (rest.replace(/[\s,]/g, "")) out.push({ season, text: rest });
  }
  return out;
}

function inSeason([f, t]: Season, date: Date): boolean {
  const k = (date.getMonth() + 1) * 100 + date.getDate();
  return f <= t ? k >= f && k <= t : k >= f || k <= t;
}

type DayWeek = { week: Range[][]; offSeason: boolean };

/** Az adott napon érvényes heti sávok; offSeason, ha a hely szezonon kívül van (egész napra zárva). */
function weekFor(src: string, date: Date): DayWeek | null {
  const segs = segments(src);
  if (!segs.some((x) => x.season)) {
    const week = parseRules(src);
    return week ? { week, offSeason: false } : null;
  }
  const active = segs.filter((x) => !x.season || inSeason(x.season, date));
  if (!active.length) {
    // minden szabály szezonhoz kötött, és most egyik sem érvényes → szezonon kívül
    return parseRules(segs.map((x) => x.text).join("; ")) ? { week: Array.from({ length: 7 }, () => []), offSeason: true } : null;
  }
  const week = parseRules(active.map((x) => x.text).join("; "));
  if (!week) return null;
  // egy éppen érvényes szezonális „off” szabály (pl. "Oct-Mar off") → szezonon kívül
  const offSeason = active.some((x) => x.season && /^\s*(off|closed)\s*$/.test(x.text));
  return { week, offSeason };
}

/**
 * Hetente napi idősávok (0 = hétfő). null, ha a szöveg nem értelmezhető.
 * Dátummal az adott napon érvényes szezonális szabályokkal; dátum nélkül a szezontól független szabályokkal
 * (ha minden szabály szezonhoz kötött, mindegyikkel).
 */
export function parseOpeningHours(src: string | undefined, date?: Date): Range[][] | null {
  if (!src || !src.trim()) return null;
  const s = src.trim();
  if (date) return weekFor(s, date)?.week ?? null;
  const segs = segments(s);
  if (!segs.some((x) => x.season)) return parseRules(s);
  const base = segs.filter((x) => !x.season);
  return parseRules((base.length ? base : segs).map((x) => x.text).join("; "));
}

/** Nyitva van-e a hely az adott időpontban. */
export function openState(src: string | undefined, now: Date): OpenState {
  if (!src || !src.trim()) return { kind: "unknown" };
  const today = weekFor(src.trim(), now);
  if (!today) return { kind: "unknown" };
  const shift = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  const yesterday = weekFor(src.trim(), shift(-1))?.week ?? today.week;
  const tomorrow = weekFor(src.trim(), shift(1))?.week ?? today.week;
  const week = today.week;
  const day = (now.getDay() + 6) % 7;
  const prev = (day + 6) % 7;
  const t = now.getHours() * 60 + now.getMinutes();

  // ma kezdődő sávok, és a tegnapról átnyúlók (a tegnapi szezon szerint)
  const candidates: Range[] = [...week[day], ...yesterday[prev].filter(([, e]) => e > 1440).map(([a, e]) => [a - 1440, e - 1440] as Range)];
  // egymásba érő sávok összefűzése (pl. Sa 00:00-02:00 + Fr 16:00-24:00)
  candidates.sort((a, b) => a[0] - b[0]);
  const merged: Range[] = [];
  for (const r of candidates) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  for (const [a, e] of merged) {
    if (t >= a && t < e) {
      // ha holnap 00:00-kor folytatódik, azt is hozzávesszük
      let end = e;
      if (end === 1440) {
        const next = tomorrow[(day + 1) % 7].find(([na]) => na === 0);
        if (next) end = 1440 + next[1];
      }
      return { kind: "open", closesAt: fmt(end), minutesLeft: end - t };
    }
  }
  const later = merged.filter(([a]) => a > t);
  if (later.length) return { kind: "closed", opensAt: fmt(later[0][0]), opensToday: true };
  if (today.offSeason && merged.length === 0) return { kind: "closed", opensToday: false, offSeason: true };
  return { kind: "closed", opensToday: false };
}

const HU_DAYS: Record<string, string> = { Mo: "H", Tu: "K", We: "Sze", Th: "Cs", Fr: "P", Sa: "Szo", Su: "V", PH: "ünnep" };
const EN_DAYS: Record<string, string> = { Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun", PH: "holiday" };
const HU_MONTHS: Record<string, string> = { Jan: "jan.", Feb: "febr.", Mar: "márc.", Apr: "ápr.", May: "máj.", Jun: "jún.", Jul: "júl.", Aug: "aug.", Sep: "szept.", Oct: "okt.", Nov: "nov.", Dec: "dec." };

/** Olvasható magyar forma: "H–P 16:00–24:00 · Szo 00:00–02:00, 16:00–24:00". */
export function formatOpeningHours(src: string | undefined): string {
  if (!src) return "";
  if (src.trim() === "24/7") return tx("Éjjel-nappal");
  return src
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => (textLang() === "en" ? EN_DAYS : HU_DAYS)[d])
    .replace(/(\d)-(\d)/g, "$1–$2")
    .replace(/([A-Za-zé]+)-([A-Za-zé]+)/g, "$1–$2")
    .replace(/(\d)-([A-Z])/g, "$1–$2")
    .replace(new RegExp(`\\b${MON}\\b`, "g"), (m) => (textLang() === "en" ? m : HU_MONTHS[m]))
    .replace(/\boff\b/g, tx("zárva"))
    .replace(/;\s*/g, " · ");
}
