// Akció-posztok (kép + szöveg) és promóciós kódok. A kocsmáros állítja be; az árat mindig a szerver számolja.
import { tx } from "../text";
import { formatHuf } from "./money";
import type { Huf, MenuItem, OrderLine, PromoCode, PromoPost } from "./types";

// ---------- promóciós kód ----------

export const CODE_RE = /^[A-Z0-9-]{3,16}$/;

/** Kód normalizálása: kis/nagybetű és ékezet nem számít, szóköz kimarad („nyár 10” → „NYAR10”). */
export function normalizeCode(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

export function validatePromoCode(c: Partial<PromoCode>, menu: readonly (Pick<MenuItem, "id" | "venueId"> & { priceHuf?: number })[], venueId: string): string[] {
  const e: string[] = [];
  if (!c.code || !CODE_RE.test(c.code)) e.push(tx("A kód 3–16 karakter: betű, szám, kötőjel."));
  if (c.kind === "percent") {
    if (!Number.isInteger(c.value) || (c.value ?? 0) < 1 || (c.value ?? 0) > 90) e.push(tx("A százalék 1 és 90 közötti egész szám."));
  } else if (c.kind === "amount") {
    if (!Number.isSafeInteger(c.value) || (c.value ?? 0) < 1 || (c.value ?? 0) > 100_000) e.push(tx("Az összeg 1 és 100 000 Ft közötti egész szám."));
  } else if (c.kind === "fixedPrice") {
    if (!Number.isSafeInteger(c.value) || (c.value ?? 0) < 1 || (c.value ?? 0) > 100_000) e.push(tx("Az akciós ár 1 és 100 000 Ft közötti egész szám."));
    else if (c.scope && !c.scope.all && c.scope.itemIds.length) {
      const prices = c.scope.itemIds.map((id) => menu.find((m) => m.id === id)?.priceHuf);
      if (prices.every((p) => p !== undefined && p <= (c.value ?? 0))) e.push(tx("Az akciós ár legyen kisebb a kiválasztott italok áránál."));
    }
  } else if (c.kind !== "bogo") e.push(tx("Válaszd ki a kedvezmény fajtáját."));
  if (c.title !== undefined && c.title.trim().length > 40) e.push(tx("A kupon neve legfeljebb 40 karakter."));
  if (c.visibility !== undefined && c.visibility !== "public" && c.visibility !== "secret") e.push(tx("Ismeretlen láthatóság."));
  if (c.perGuest !== undefined && !["once", "day", "week", "month"].includes(c.perGuest)) e.push(tx("Ismeretlen gyakoriság."));
  if (!c.scope) e.push(tx("Add meg, mire érvényes."));
  else if (!c.scope.all) {
    if (!c.scope.itemIds.length) e.push(tx("Válassz legalább egy italt, vagy legyen érvényes mindenre."));
    if (c.scope.itemIds.some((id) => !menu.some((m) => m.id === id && m.venueId === venueId))) e.push(tx("Ismeretlen ital a kiválasztottak között."));
  }
  if (c.maxUses !== undefined && (!Number.isInteger(c.maxUses) || c.maxUses < 1)) e.push(tx("A felhasználási korlát pozitív egész szám."));
  if (c.minEligibleHuf !== undefined && (!Number.isSafeInteger(c.minEligibleHuf) || c.minEligibleHuf < 0)) e.push(tx("A minimum összeg nem negatív egész."));
  if (c.startsAt !== undefined && c.endsAt !== undefined && c.endsAt <= c.startsAt) e.push(tx("A lejárat a kezdés utáni legyen."));
  return e;
}

export type CodeError = "unknown" | "inactive" | "not_started" | "expired" | "used_up" | "no_eligible_items" | "below_minimum" | "need_two" | "guest_limit";

export const CODE_ERROR_TEXT: Record<CodeError, string> = {
  unknown: "Nincs ilyen kód ennél a helynél.",
  inactive: "Ez a kód most nem érvényes.",
  not_started: "Ez a kód még nem érvényes.",
  expired: "Ez a kód lejárt.",
  used_up: "Ezt a kódot már elhasználták.",
  no_eligible_items: "A kosárban nincs olyan ital, amire ez a kód érvényes.",
  below_minimum: "A kód csak nagyobb rendelésre érvényes.",
  need_two: "Az 1+1 kuponhoz két jogosult ital kell a kosárban.",
  guest_limit: "Ezt a kupont most már nem használhatod (vendégenként korlátozott).",
};

export type CodeResult = { ok: true; lines: OrderLine[]; discountHuf: Huf; eligibleHuf: Huf } | { ok: false; error: CodeError; minEligibleHuf?: Huf };

const eligible = (c: PromoCode, itemId: string) => c.scope.all || c.scope.itemIds.includes(itemId);

/**
 * Kód alkalmazása a (szerver által árazott) sorokra. A kedvezményt a jogosult sorokra osztjuk szét arányosan,
 * egész forintokra, a legnagyobb maradék módszerével – így a sorok összege pontosan a teljes kedvezmény,
 * és részleges visszatérítésnél is pontosan tudjuk, melyik sorra mennyi jutott.
 */
export function applyPromoCode(lines: readonly OrderLine[], code: PromoCode | undefined, now: number): CodeResult {
  if (!code) return { ok: false, error: "unknown" };
  if (!code.active) return { ok: false, error: "inactive" };
  if (code.startsAt !== undefined && now < code.startsAt) return { ok: false, error: "not_started" };
  if (code.endsAt !== undefined && now >= code.endsAt) return { ok: false, error: "expired" };
  if (code.maxUses !== undefined && code.usedCount >= code.maxUses) return { ok: false, error: "used_up" };
  const base = lines.map((l) => (eligible(code, l.itemId) ? l.unitPriceHuf * l.qty : 0));
  const eligibleHuf = base.reduce((s, x) => s + x, 0);
  if (eligibleHuf === 0) return { ok: false, error: "no_eligible_items" };
  if (code.minEligibleHuf !== undefined && eligibleHuf < code.minEligibleHuf) return { ok: false, error: "below_minimum", minEligibleHuf: code.minEligibleHuf };
  let shares: number[];
  let total: number;
  // vendégenként korlátozott (egyszer / naponta / …) százalékos kupon: egy beváltás = egy ital, mint a pultnál
  const onePercent = code.kind === "percent" && code.perGuest !== undefined;
  if (code.kind === "fixedPrice" || code.kind === "bogo" || onePercent) {
    // egy beváltás = egy ital: fix árnál / százaléknál a legdrágább jogosult ital lesz akciós, 1+1-nél a legolcsóbb ingyenes
    const units = lines.flatMap((l, i) => (eligible(code, l.itemId) ? Array.from({ length: l.qty }, () => ({ i, price: l.unitPriceHuf })) : []));
    shares = lines.map(() => 0);
    if (onePercent) {
      const best = [...units].sort((a, b) => b.price - a.price || a.i - b.i)[0];
      shares[best.i] = Math.floor((best.price * code.value) / 100);
    } else if (code.kind === "fixedPrice") {
      const best = units.filter((u) => u.price > code.value).sort((a, b) => b.price - a.price || a.i - b.i)[0];
      if (!best) return { ok: false, error: "no_eligible_items" };
      shares[best.i] = best.price - code.value;
    } else {
      if (units.length < 2) return { ok: false, error: "need_two" };
      const cheapest = [...units].sort((a, b) => a.price - b.price || a.i - b.i)[0];
      shares[cheapest.i] = cheapest.price;
    }
    total = shares.reduce((s, x) => s + x, 0);
  } else {
    total = code.kind === "percent" ? Math.floor((eligibleHuf * code.value) / 100) : Math.min(code.value, eligibleHuf);
    shares = splitProportionally(total, base);
  }
  const out = lines.map((l, i) => {
    const list = l.unitPriceHuf * l.qty;
    const d = shares[i];
    const { discountHuf: _old, ...rest } = l;
    void _old;
    return d > 0 ? { ...rest, discountHuf: d, lineTotalHuf: list - d } : { ...rest, lineTotalHuf: list };
  });
  return { ok: true, lines: out, discountHuf: total, eligibleHuf };
}

/** `total` szétosztása a súlyok arányában, egészekre (legnagyobb maradék; döntetlennél az előbbi sor). */
export function splitProportionally(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const floor = exact.map(Math.floor);
  let left = total - floor.reduce((s, x) => s + x, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (weights[i] > 0) {
      floor[i]++;
      left--;
    }
  }
  return floor;
}

export function describeCode(c: Pick<PromoCode, "kind" | "value" | "scope">, menu: readonly Pick<MenuItem, "id" | "name">[]): string {
  const ids = c.scope.all ? [] : c.scope.itemIds;
  const names = ids.map((id) => menu.find((m) => m.id === id)?.name ?? "?");
  const list = `${names.slice(0, 3).join(", ")}${names.length > 3 ? tx(" és még {p0}", { p0: names.length - 3 }) : ""}`;
  switch (c.kind) {
    case "fixedPrice":
      return c.scope.all ? tx("Bármelyik ital {p0}-ért", { p0: formatHuf(c.value) }) : tx("{list}: {p0}-ért", { list, p0: formatHuf(c.value) });
    case "bogo":
      return c.scope.all ? tx("1+1 minden italra") : tx("1+1: {list}", { list });
    default: {
      const amount = c.kind === "percent" ? `−${c.value}%` : `−${formatHuf(c.value)}`;
      return c.scope.all ? tx("{amount} minden italra", { amount }) : `${amount}: ${list}`;
    }
  }
}

// ---------- akció-poszt ----------

export function validatePromoPost(p: Partial<PromoPost>, menu: readonly Pick<MenuItem, "id" | "venueId">[], venueId: string, imageIds: readonly string[]): string[] {
  const e: string[] = [];
  // kép nélkül csak rejtett akció menthető (pl. a kép eltávolítása után)
  if (p.imageId ? !imageIds.includes(p.imageId) : p.active) e.push(tx("Tölts fel vagy válassz egy képet – kép nélkül az akció csak rejtett lehet."));
  const title = (p.title ?? "").trim();
  if (title.length < 2 || title.length > 40) e.push(tx("A cím 2–40 karakter."));
  if ((p.caption ?? "").length > 140) e.push(tx("A leírás legfeljebb 140 karakter."));
  if ((p.itemIds ?? []).length > 6) e.push(tx("Legfeljebb 6 ital köthető egy akcióhoz."));
  if ((p.itemIds ?? []).some((id) => !menu.some((m) => m.id === id && m.venueId === venueId))) e.push(tx("Ismeretlen ital az akcióban."));
  return e;
}

/** A vendégnek látható posztok: aktív, nem lejárt, legújabb elöl. */
export function visiblePosts(posts: readonly PromoPost[], now: number): PromoPost[] {
  return posts.filter((p) => p.active && !!p.imageId && (p.endsAt === undefined || now < p.endsAt)).sort((a, b) => b.createdAt - a.createdAt);
}

/** Bekapcsolható-e az akció. null = igen; különben az ok. */
export function canActivatePost(p: Pick<PromoPost, "imageId" | "endsAt">, imageIds: readonly string[], now: number): string | null {
  if (!p.imageId || !imageIds.includes(p.imageId)) return tx("Kép nélkül az akció nem kapcsolható be – előbb adj hozzá képet.");
  if (p.endsAt !== undefined && now >= p.endsAt) return tx("Ez az akció lejárt – állíts be új lejáratot, vagy töröld.");
  return null;
}
