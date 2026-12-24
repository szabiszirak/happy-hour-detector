// Kuponok (2026-12-23): vendégenkénti gyakoriság (egyszer / naponta / hetente / havonta), pultnál beváltható
// 4 karakteres kód, és a kupon kártyája a vendégnek. Tiszta függvények – a döntést mindig a szerver hozza.
import { textLang, tx } from "../text";
import { formatHuf } from "./money";
import type { CodeError } from "./promo";
import type { CouponRedemption, MenuItem, PerGuestLimit, PromoCode } from "./types";

// ---------- pultnál beváltható rövid kód ----------

/** Félreolvasható jelek (0/O, 1/I/L, 2/Z, 5/S, 8/B) nélkül – ugyanaz, mint az átvételi kódé. */
export const SHORT_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";
export const SHORT_LENGTH = 4;
/** Ennyi ideig érvényes a vendég képernyőjén mutatott kód (képernyőfotóval így nem használható újra és újra). */
export const CLAIM_TTL_MS = 10 * 60_000;

/** `rand` 0 ≤ x < 1 (tesztben determinisztikus). Az épp élő kódokkal nem ütközhet. */
export function generateShortCode(taken: ReadonlySet<string>, rand: () => number = Math.random, maxTries = 500): string {
  for (let i = 0; i < maxTries; i++) {
    let code = "";
    for (let j = 0; j < SHORT_LENGTH; j++) code += SHORT_ALPHABET[Math.floor(rand() * SHORT_ALPHABET.length) % SHORT_ALPHABET.length];
    if (!taken.has(code)) return code;
  }
  throw new Error(tx("Nincs szabad beváltókód."));
}

/** A pultos beírása: kis/nagybetű és szóköz nem számít; a gyakori elírásokat (O→0 helyett) nem javítjuk. */
export function normalizeShortCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const isShortCode = (s: unknown): s is string =>
  typeof s === "string" && s.length === SHORT_LENGTH && [...s].every((c) => SHORT_ALPHABET.includes(c));

// ---------- vendégenkénti gyakoriság ----------

/** A kocsmai nap hajnali 5-kor fordul (a péntek éjjel 1-kor még „pénteknek” számít). */
export const DAY_START_HOUR = 5;
const TZ = "Europe/Budapest";

function localDate(ms: number): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** ISO-hét (hétfőtől vasárnapig) egy naptári napra. */
function isoWeek(y: number, m: number, d: number): { year: number; week: number } {
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // 0 = hétfő
  date.setUTCDate(date.getUTCDate() - dow + 3); // a hét csütörtökje dönti el az évet
  const year = date.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((date.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return { year, week };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Az időszak kulcsa, amelyben a beváltás számít (budapesti idő, hajnali 5-ös napfordulóval). */
export function periodKey(limit: PerGuestLimit, at: number): string {
  if (limit === "once") return "once";
  const { y, m, d } = localDate(at - DAY_START_HOUR * 3_600_000);
  if (limit === "day") return `day:${y}-${pad(m)}-${pad(d)}`;
  if (limit === "month") return `month:${y}-${pad(m)}`;
  const w = isoWeek(y, m, d);
  return `week:${w.year}-W${pad(w.week)}`;
}

/** Felhasználta-e már a vendég a kupont a mostani időszakban (korlátlan kuponnál soha). */
export function usedByGuest(code: Pick<PromoCode, "id" | "perGuest">, redemptions: readonly CouponRedemption[], guestRef: string | undefined, now: number): boolean {
  if (!code.perGuest || !guestRef) return false;
  const key = periodKey(code.perGuest, now);
  return redemptions.some((r) => r.codeId === code.id && r.guestRef === guestRef && (code.perGuest === "once" || r.periodKey === key));
}

/** Mikor használhatja újra (a vendégnek kiírva) – a pontos időpontot a couponUseNote adja. */
export function nextUseText(limit: PerGuestLimit, now?: number): string {
  if (limit === "once" || now === undefined) return tx("Ezt a kupont már felhasználtad.");
  return tx("Felhasználtad. Újra használhatod: {when}", { when: nextUseLabel(nextUseAt(limit, now), now) });
}

export function perGuestText(limit: PerGuestLimit | undefined): string {
  if (!limit) return tx("korlátlanul használható");
  return { once: tx("egyszer használható"), day: tx("naponta egyszer használható"), week: tx("hetente egyszer használható"), month: tx("havonta egyszer használható") }[limit];
}

// ---------- egy rendelésben egy adag ----------

/** Hány jogosult darab kell a kuponhoz (1+1-nél a pár). */
export const couponNeed = (kind: PromoCode["kind"]) => (kind === "bogo" ? 2 : 1);

/** Egy rendelésben legfeljebb ennyi darabra jár a kupon: vendégenként korlátozott kuponnál (egyszer / naponta /
 *  hetente / havonta) egy adag – 1 ital, 1+1-nél a pár; korlátlan kuponnál nincs felső határ (undefined). */
export function couponPortion(c: { kind: PromoCode["kind"]; limit?: PerGuestLimit }): number | undefined {
  return c.limit ? couponNeed(c.kind) : undefined;
}

/** A kupon által fedett darabok italonként, a megadott sorrendben kiosztva, legfeljebb az adagig.
 *  Az e fölötti darabok (pl. az étlapról betett további sörök) teljes árúak. */
export function couponCovered(c: { kind: PromoCode["kind"]; limit?: PerGuestLimit }, itemIds: readonly string[], qtyOf: (id: string) => number): Record<string, number> {
  let left = couponPortion(c) ?? Infinity;
  const out: Record<string, number> = {};
  for (const id of itemIds) {
    const n = Math.min(qtyOf(id), left);
    out[id] = n;
    left -= n;
  }
  return out;
}

// ---------- a következő használat pontos időpontja (budapesti idő) ----------

/** A budapesti óra eltérése az UTC-től az adott pillanatban (ms). */
function tzOffsetMs(ms: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(ms / 1000) * 1000;
}

/** Budapesti falióra-idő → időpont (a nap / hónap túlcsordulhat, pl. dec. 32. = jan. 1.; nyári időre is jó). */
export function budapestTime(y: number, m: number, d: number, h: number): number {
  const wall = Date.UTC(y, m - 1, d, h);
  const first = wall - tzOffsetMs(wall);
  return wall - tzOffsetMs(first);
}

/** Mikortól használható újra a kupon, ha MOST váltották be (vagy a mostani időszakban már beváltották):
 *  a következő kocsmai nap / hét (hétfő) / hónap eleje, hajnali 5 óra. Egyszeri kuponnál nincs ilyen. */
export function nextUseAt(limit: Exclude<PerGuestLimit, "once">, now: number): number {
  const { y, m, d } = localDate(now - DAY_START_HOUR * 3_600_000);
  if (limit === "day") return budapestTime(y, m, d + 1, DAY_START_HOUR);
  if (limit === "month") return budapestTime(y, m + 1, 1, DAY_START_HOUR);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = hétfő
  return budapestTime(y, m, d + 7 - dow, DAY_START_HOUR);
}

const dayKey = (ms: number) => {
  const { y, m, d } = localDate(ms);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** „ma 5:00‑tól” / „holnap 5:00‑tól” / „hétfő, dec. 28. 5:00‑tól” (budapesti idő, a választott nyelven). */
export function nextUseLabel(at: number, now: number): string {
  const locale = textLang() === "en" ? "en-GB" : "hu-HU";
  const time = new Intl.DateTimeFormat(locale, { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(at));
  const diff = dayKey(at) - dayKey(now);
  if (diff === 0) return tx("ma {time}‑tól", { time });
  if (diff === 1) return tx("holnap {time}‑tól", { time });
  const date = new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "long", month: "short", day: "numeric" }).format(new Date(at));
  return tx("{date} {time}‑tól", { date, time });
}

/** A kupon kártyáján a gyakoriság alatti sor: felhasználta-e már, és mikor használhatja újra.
 *  Ha a következő időszak már az akció vége utánra esne, azt írjuk ki. */
export function couponUseNote(c: Pick<CouponCard, "limit" | "used" | "until">, now: number): { used: boolean; text?: string } {
  if (!c.limit) return { used: false };
  if (c.limit === "once") return c.used ? { used: true, text: tx("Felhasználtad – ez egyszer használható kupon.") } : { used: false };
  const at = nextUseAt(c.limit, now);
  const over = c.until !== undefined && at >= c.until;
  if (c.used)
    return { used: true, text: over ? tx("Felhasználtad. Az akció addigra véget ér, újra már nem használható.") : tx("Felhasználtad. Újra használhatod: {when}", { when: nextUseLabel(at, now) }) };
  return { used: false, text: over ? tx("Beváltás után az akció végéig már nem használható újra.") : tx("Ha most beváltod, legközelebb: {when}", { when: nextUseLabel(at, now) }) };
}

// ---------- érvényesség ----------

/** Él-e most a kupon (be van kapcsolva, elkezdődött, nem járt le, nem fogyott el). null = igen. */
export function couponLiveError(c: Pick<PromoCode, "active" | "startsAt" | "endsAt" | "maxUses" | "usedCount">, now: number): CodeError | null {
  if (!c.active) return "inactive";
  if (c.startsAt !== undefined && now < c.startsAt) return "not_started";
  if (c.endsAt !== undefined && now >= c.endsAt) return "expired";
  if (c.maxUses !== undefined && c.usedCount >= c.maxUses) return "used_up";
  return null;
}

/** A vendégnek mutatható kuponok: nyilvános és most élő. A titkos kódokat soha nem adjuk ki. */
export function publicCoupons(codes: readonly PromoCode[], now: number): PromoCode[] {
  return codes.filter((c) => c.visibility === "public" && !couponLiveError(c, now)).sort((a, b) => b.createdAt - a.createdAt);
}

// ---------- egy italra vetítve (a pultnak és a kupon kártyájának) ----------

/** Egy beváltás egy italra: hány darab, mennyi helyett mennyi. bogo: 2 darab, az egyik ingyen. */
export function unitDeal(c: Pick<PromoCode, "kind" | "value">, priceHuf: number): { units: number; fromHuf: number; toHuf: number } {
  switch (c.kind) {
    case "percent":
      return { units: 1, fromHuf: priceHuf, toHuf: priceHuf - Math.floor((priceHuf * c.value) / 100) };
    case "amount":
      return { units: 1, fromHuf: priceHuf, toHuf: Math.max(0, priceHuf - c.value) };
    case "fixedPrice":
      return { units: 1, fromHuf: priceHuf, toHuf: Math.min(priceHuf, c.value) };
    case "bogo":
      return { units: 2, fromHuf: priceHuf * 2, toHuf: priceHuf };
  }
}

/** A kupon jogosult tételei a helyi étlapról (minden italra szóló kuponnál az összes elérhető ital, falatok nélkül;
 *  kiválasztott tételeknél azok, ha épp elérhetők). */
export function eligibleItems(c: Pick<PromoCode, "scope">, menu: readonly MenuItem[]): MenuItem[] {
  const scope = c.scope;
  if (scope.all) return menu.filter((m) => m.available && m.category !== "snack");
  return menu.filter((m) => m.available && scope.itemIds.includes(m.id));
}

/** A kupon kártyájának adatai a vendégnek (név, mit ad, meddig, milyen gyakran). */
export interface CouponCard {
  id: string;
  /** A kupon kódja (csak nyilvános kuponnál kerül a vendéghez – a QR-rendelésnél ezzel kerül a kosárba). */
  code: string;
  kind: PromoCode["kind"];
  /** A kedvezmény értéke (% / Ft / akciós ár) – az italonkénti ár kiírásához. */
  value: number;
  title: string;
  deal: string;
  perGuest: string;
  until?: number;
  /** Egy italra vetítve, ha a kupon egyetlen italra szól (pl. „1390 Ft helyett 1112 Ft”). */
  example?: { itemId: string; name: string; units: number; fromHuf: number; toHuf: number };
  itemIds: string[];
  /** A vendég a mostani időszakban már felhasználta – ekkor a gomb helyett ez a szöveg. */
  usedText?: string;
  /** Vendégenkénti gyakoriság (a „mikor használhatod újra” kiírásához a vendég nyelvén / idejében). */
  limit?: PerGuestLimit;
  /** A vendég a mostani időszakban már felhasználta. */
  used?: boolean;
}

export function couponCard(c: PromoCode, menu: readonly MenuItem[], used: boolean, describe: (c: PromoCode) => string, now?: number): CouponCard {
  const items = eligibleItems(c, menu);
  const one = items.length === 1 ? items[0] : undefined;
  return {
    id: c.id,
    code: c.code,
    kind: c.kind,
    value: c.value,
    title: c.title?.trim() || describe(c),
    deal: describe(c),
    perGuest: perGuestText(c.perGuest),
    ...(c.endsAt !== undefined ? { until: c.endsAt } : {}),
    ...(one ? { example: { itemId: one.id, name: one.name, ...unitDeal(c, one.priceHuf) } } : {}),
    itemIds: items.map((m) => m.id),
    ...(used && c.perGuest ? { usedText: nextUseText(c.perGuest, now), used: true } : {}),
    ...(c.perGuest ? { limit: c.perGuest } : {}),
  };
}

/** A pultosnak: mit adjon (pl. „Kézműves IPA (demó): 1690 Ft helyett 1352 Ft”). */
export function barInstruction(c: PromoCode, menu: readonly MenuItem[]): string[] {
  const items = eligibleItems(c, menu);
  if (!items.length) return [];
  return items.slice(0, 6).map((m) => {
    const d = unitDeal(c, m.priceHuf);
    return d.units === 2
      ? tx("{name}: 2 db {from} helyett {to}", { name: m.name, from: formatHuf(d.fromHuf), to: formatHuf(d.toHuf) })
      : tx("{name}: {from} helyett {to}", { name: m.name, from: formatHuf(d.fromHuf), to: formatHuf(d.toHuf) });
  });
}

// ---------- dátumok a kocsmárosi űrlaphoz (helyi idő) ----------

/** „2026-12-31” → a nap kezdete (helyi idő, 00:00). */
export function startOfDateInput(s: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : undefined;
}

/** „2026-12-31” → az utolsó nap éjszakája is belefér: a következő nap hajnali 5 óra (helyi idő). */
export function endOfDateInput(s: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1, DAY_START_HOUR).getTime() : undefined;
}

const dateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Vissza az űrlapba: kezdés → az a nap; lejárat → az utolsó érvényes (kocsmai) nap. */
export const startToDateInput = (ms?: number) => (ms === undefined ? "" : dateInput(new Date(ms)));
export const endToDateInput = (ms?: number) => (ms === undefined ? "" : dateInput(new Date(ms - DAY_START_HOUR * 3_600_000 - 1)));

/** Könnyen bediktálható kupon-kód javaslat (pl. „TEL-7KQ3”). */
export function suggestCode(title: string, rand: () => number = Math.random): string {
  const word = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  let tail = "";
  for (let i = 0; i < 4; i++) tail += SHORT_ALPHABET[Math.floor(rand() * SHORT_ALPHABET.length) % SHORT_ALPHABET.length];
  return word.length >= 2 ? `${word}-${tail}` : `KUPON-${tail}`;
}
