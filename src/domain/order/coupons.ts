// Kuponok (2026-12-23): vendégenkénti gyakoriság (egyszer / naponta / hetente / havonta), pultnál beváltható
// 4 karakteres kód, és a kupon kártyája a vendégnek. Tiszta függvények – a döntést mindig a szerver hozza.
import { tx } from "../text";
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

/** Mikor használhatja újra (a vendégnek kiírva). */
export function nextUseText(limit: PerGuestLimit): string {
  return {
    once: tx("Ezt a kupont már felhasználtad."),
    day: tx("Ma már felhasználtad – holnap (hajnali 5 után) újra jár."),
    week: tx("Ezen a héten már felhasználtad – jövő hétfőtől újra jár."),
    month: tx("Ebben a hónapban már felhasználtad – jövő hónaptól újra jár."),
  }[limit];
}

export function perGuestText(limit: PerGuestLimit | undefined): string {
  if (!limit) return tx("korlátlanul használható");
  return { once: tx("egyszer használható"), day: tx("naponta 1×"), week: tx("hetente 1×"), month: tx("havonta 1×") }[limit];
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
  title: string;
  deal: string;
  perGuest: string;
  until?: number;
  /** Egy italra vetítve, ha a kupon egyetlen italra szól (pl. „1390 Ft helyett 1112 Ft”). */
  example?: { itemId: string; name: string; units: number; fromHuf: number; toHuf: number };
  itemIds: string[];
  /** A vendég a mostani időszakban már felhasználta – ekkor a gomb helyett ez a szöveg. */
  usedText?: string;
}

export function couponCard(c: PromoCode, menu: readonly MenuItem[], used: boolean, describe: (c: PromoCode) => string): CouponCard {
  const items = eligibleItems(c, menu);
  const one = items.length === 1 ? items[0] : undefined;
  return {
    id: c.id,
    code: c.code,
    kind: c.kind,
    title: c.title?.trim() || describe(c),
    deal: describe(c),
    perGuest: perGuestText(c.perGuest),
    ...(c.endsAt !== undefined ? { until: c.endsAt } : {}),
    ...(one ? { example: { itemId: one.id, name: one.name, ...unitDeal(c, one.priceHuf) } } : {}),
    itemIds: items.map((m) => m.id),
    ...(used && c.perGuest ? { usedText: nextUseText(c.perGuest) } : {}),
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
