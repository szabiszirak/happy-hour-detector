// Kocsmárosi statisztika. Alap: a mai nap (ingyenes). Haladó: tetszőleges korábbi időszak + részletes elemzések
// (csak előfizetéssel – a hozzáférést a szerver dönti el, lásd service.ts). Minden számítás tiszta függvény.
import { tx } from "../text";
import type { GuestFeedback } from "./feedback";
import type { MenuItem, Order, Venue } from "./types";
import { fulfillmentOf, phaseDurations } from "./fulfillment";

export const STATS_TZ = "Europe/Budapest";

// ---------- segédfüggvények ----------

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
    fmtCache.set(tz, f);
  }
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(o.weekday);
  return { day: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour) % 24, weekday: wd };
}
/** Helyi nap (YYYY-MM-DD) a megadott időzónában. */
export const localDay = (ms: number, tz = STATS_TZ) => parts(ms, tz).day;
/** Helyi óra (0–23) és a hét napja (0 = hétfő). */
export const localHourWeekday = (ms: number, tz = STATS_TZ) => {
  const p = parts(ms, tz);
  return { hour: p.hour, weekday: p.weekday };
};

/** Pultos nap: hajnali 6-ig az előző naphoz tartozik (a „Ma lezárt” lista és a visszavonás határa). */
export const BUSINESS_DAY_START_HOUR = 6;
export const businessDay = (ms: number, tz = STATS_TZ) => localDay(ms - BUSINESS_DAY_START_HOUR * 3_600_000, tz);

/** A helyi nap kezdete (ms) – a mai statisztika határa. */
export function startOfLocalDay(now: number, tz = STATS_TZ): number {
  const day = localDay(now, tz);
  // a nap eleje: visszalépünk, amíg még ugyanaz a nap (óránként, majd percre pontosan)
  let t = now - (now % 60_000);
  while (localDay(t - 3_600_000, tz) === day) t -= 3_600_000;
  while (localDay(t - 60_000, tz) === day) t -= 60_000;
  return t;
}

export function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
/** Percentilis (legközelebbi rang módszer). */
export function percentile(xs: number[], p: number): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);

/** Sikeresen kifizetett rendelés (csak ezek számítanak). */
export const isPaidOrder = (o: Order) => o.payment?.barionStatus === "Succeeded";
const refundedHuf = (o: Order) => o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + r.amountHuf, 0);
const netHuf = (o: Order) => o.totalHuf - refundedHuf(o);
const commissionHuf = (o: Order) =>
  o.fee.platformCommissionHuf - o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + (r.commissionReversalHuf ?? 0), 0);
const fullyRejected = (o: Order) => fulfillmentOf(o)?.outcome === "rejected" || ["rejected", "refund_pending", "refund_failed", "refunded"].includes(o.status);
/** Lezárt („Kész”) rendelés átfutási ideje, ha van. */
export function completedDurationMs(o: Order): number | undefined {
  const f = fulfillmentOf(o);
  return f?.outcome === "completed" ? f.durationMs : undefined;
}

function itemTotals(orders: Order[]) {
  const m = new Map<string, { itemId: string; name: string; qty: number; revenueHuf: number }>();
  for (const o of orders)
    for (const l of o.lines) {
      if (o.refunds.some((r) => r.completedAt && r.lineItemIds.includes(l.itemId))) continue;
      const cur = m.get(l.itemId) ?? { itemId: l.itemId, name: l.name, qty: 0, revenueHuf: 0 };
      cur.qty += l.qty;
      cur.revenueHuf += l.lineTotalHuf;
      m.set(l.itemId, cur);
    }
  return [...m.values()].sort((a, b) => b.qty - a.qty || b.revenueHuf - a.revenueHuf || a.name.localeCompare(b.name, "hu"));
}

// ---------- alap: a mai nap ----------

export interface BasicDailyStats {
  day: string;
  orders: number;
  revenueHuf: number;
  commissionHuf: number;
  avgBasketHuf?: number;
  tipsHuf: number;
  completed: number;
  avgMs?: number;
  medianMs?: number;
  slowest?: { orderId: string; pickupCode: string; ms: number };
  inProgress: number;
  oldestWaitingMs?: number;
  topItems: { name: string; qty: number }[];
  rejected: number;
  refunds: { count: number; huf: number };
}

export function basicDailyStats(all: Order[], now: number, tz = STATS_TZ): BasicDailyStats {
  const from = startOfLocalDay(now, tz);
  const today = all.filter((o) => isPaidOrder(o) && o.createdAt >= from && o.createdAt <= now);
  const durations = today.map((o) => ({ o, ms: completedDurationMs(o) })).filter((x): x is { o: Order; ms: number } => x.ms !== undefined);
  const slow = durations.reduce<{ o: Order; ms: number } | undefined>((a, x) => (!a || x.ms > a.ms ? x : a), undefined);
  const running = all.filter((o) => {
    const f = fulfillmentOf(o);
    return f && f.endedAt === undefined && ["paid", "accepted"].includes(o.status);
  });
  const oldest = running.reduce<number | undefined>((a, o) => {
    const s = fulfillmentOf(o)!.startedAt;
    return a === undefined || s < a ? s : a;
  }, undefined);
  const refundList = today.flatMap((o) => o.refunds.filter((r) => r.completedAt));
  return {
    day: localDay(now, tz),
    orders: today.length,
    revenueHuf: today.reduce((s, o) => s + netHuf(o), 0),
    commissionHuf: today.reduce((s, o) => s + commissionHuf(o), 0),
    avgBasketHuf: avg(today.map(netHuf)),
    tipsHuf: today.reduce((s, o) => s + o.tipHuf, 0),
    completed: durations.length,
    avgMs: avg(durations.map((x) => x.ms)),
    medianMs: median(durations.map((x) => x.ms)),
    ...(slow ? { slowest: { orderId: slow.o.id, pickupCode: slow.o.pickupCode, ms: slow.ms } } : {}),
    inProgress: running.length,
    ...(oldest !== undefined ? { oldestWaitingMs: Math.max(0, now - oldest) } : {}),
    topItems: itemTotals(today.filter((o) => !fullyRejected(o))).slice(0, 3).map(({ name, qty }) => ({ name, qty })),
    rejected: today.filter(fullyRejected).length,
    refunds: { count: refundList.length, huf: refundList.reduce((s, r) => s + r.amountHuf, 0) },
  };
}

// ---------- haladó: tetszőleges időszak ----------

export interface AdvancedStatsOptions {
  fromMs: number;
  toMs: number;
  /** Célidő a „Kész”-ig (alap: 10 perc). */
  targetMs?: number;
  tz?: string;
  /** A teljes étlap (a sosem rendelt tételekhez a „legkevésbé fogyó” listában). */
  menu?: MenuItem[];
}

export const DEFAULT_TARGET_MS = 10 * 60_000;
export const LOAD_BUCKETS = [
  { label: "0–1 másik", max: 1 },
  { label: "2–3 másik", max: 3 },
  { label: "4–6 másik", max: 6 },
  { label: "7+ másik", max: Infinity },
] as const;

export interface PeriodTotals {
  orders: number;
  revenueHuf: number;
  avgBasketHuf?: number;
  tipsHuf: number;
  avgMs?: number;
  medianMs?: number;
}

export interface AdvancedStats {
  fromMs: number;
  toMs: number;
  totals: PeriodTotals;
  /** Az ugyanilyen hosszú előző időszak (összehasonlításhoz). */
  previous: PeriodTotals;
  days: (PeriodTotals & { day: string })[];
  /** [hét napja 0=hétfő][óra 0–23] → rendelésszám */
  heatmap: number[][];
  phases: { waitMs?: number; prepMs?: number; deliveryMs?: number };
  p90Ms?: number;
  target: { targetMs: number; hit: number; total: number; rate?: number };
  load: { label: string; avgMs?: number; count: number }[];
  items: { top: { name: string; qty: number; revenueHuf: number }[]; bottom: { name: string; qty: number; revenueHuf: number }[] };
  promos: { codes: { code: string; uses: number; discountHuf: number }[]; avgBasketWithHuf?: number; avgBasketWithoutHuf?: number };
  tables: { label: string; orders: number; revenueHuf: number }[];
  feedback: {
    days: { day: string; avgStars: number; count: number }[];
    fast: { avgStars?: number; count: number };
    slow: { avgStars?: number; count: number };
  };
  returning: { guests: number; returningGuests: number; orders: number; returningOrders: number; rate?: number };
}

function totalsOf(orders: Order[]): PeriodTotals {
  const ds = orders.map(completedDurationMs).filter((x): x is number => x !== undefined);
  return {
    orders: orders.length,
    revenueHuf: orders.reduce((s, o) => s + netHuf(o), 0),
    avgBasketHuf: avg(orders.map(netHuf)),
    tipsHuf: orders.reduce((s, o) => s + o.tipHuf, 0),
    avgMs: avg(ds),
    medianMs: median(ds),
  };
}

export function advancedStats(all: Order[], feedback: GuestFeedback[], o: AdvancedStatsOptions): AdvancedStats {
  const tz = o.tz ?? STATS_TZ;
  const targetMs = o.targetMs ?? DEFAULT_TARGET_MS;
  const paid = all.filter(isPaidOrder);
  const inRange = paid.filter((x) => x.createdAt >= o.fromMs && x.createdAt < o.toMs);
  const len = o.toMs - o.fromMs;
  const prev = paid.filter((x) => x.createdAt >= o.fromMs - len && x.createdAt < o.fromMs);

  // napi bontás
  const byDay = new Map<string, Order[]>();
  for (const x of inRange) {
    const d = localDay(x.createdAt, tz);
    byDay.set(d, [...(byDay.get(d) ?? []), x]);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, os]) => ({ day, ...totalsOf(os) }));

  // csúcsidők
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const x of inRange) {
    const { hour, weekday } = localHourWeekday(x.createdAt, tz);
    heatmap[weekday][hour]++;
  }

  // gyorsaság részletesen
  const fs = inRange.map((x) => fulfillmentOf(x)).filter((f) => f?.outcome === "completed");
  const ph = fs.map((f) => phaseDurations(f!));
  const durations = fs.map((f) => f!.durationMs!).filter((x) => x !== undefined);
  const hit = durations.filter((ms) => ms <= targetMs).length;

  // terhelés: hány másik rendelés volt folyamatban, amikor ez megjelent a pulton
  const intervals = paid.map((x) => fulfillmentOf(x)).filter((f): f is NonNullable<typeof f> => !!f).map((f) => ({ s: f.startedAt, e: f.endedAt ?? Infinity }));
  const loadGroups = LOAD_BUCKETS.map((b) => ({ label: b.label, ms: [] as number[] }));
  for (const x of inRange) {
    const f = fulfillmentOf(x);
    if (f?.outcome !== "completed" || f.durationMs === undefined) continue;
    const others = intervals.filter((i) => i.s < f.startedAt && i.e > f.startedAt).length;
    loadGroups[LOAD_BUCKETS.findIndex((b) => others <= b.max)].ms.push(f.durationMs);
  }

  // termékek
  const live = inRange.filter((x) => !fullyRejected(x));
  const items = itemTotals(live);
  const never = (o.menu ?? []).filter((m) => !items.some((i) => i.itemId === m.id)).map((m) => ({ name: m.name, qty: 0, revenueHuf: 0 }));
  const strip = ({ name, qty, revenueHuf }: { name: string; qty: number; revenueHuf: number }) => ({ name, qty, revenueHuf });
  const bottom = [...never, ...[...items].reverse().map(strip)].slice(0, 5);

  // akciók
  const codeMap = new Map<string, { code: string; uses: number; discountHuf: number }>();
  for (const x of live) {
    if (!x.promo) continue;
    const c = codeMap.get(x.promo.code) ?? { code: x.promo.code, uses: 0, discountHuf: 0 };
    c.uses++;
    c.discountHuf += x.discountHuf;
    codeMap.set(x.promo.code, c);
  }

  // asztalok
  const tableMap = new Map<string, { label: string; orders: number; revenueHuf: number }>();
  for (const x of inRange) {
    const t = tableMap.get(x.tableId) ?? { label: x.tableLabel, orders: 0, revenueHuf: 0 };
    t.orders++;
    t.revenueHuf += netHuf(x);
    tableMap.set(x.tableId, t);
  }

  // vélemények
  const fbIn = feedback.filter((f) => !f.hidden && f.createdAt >= o.fromMs && f.createdAt < o.toMs);
  const fbDays = new Map<string, number[]>();
  for (const f of fbIn) {
    const d = localDay(f.createdAt, tz);
    fbDays.set(d, [...(fbDays.get(d) ?? []), f.rating]);
  }
  const orderById = new Map(paid.map((x) => [x.id, x]));
  const fast: number[] = [];
  const slow: number[] = [];
  for (const f of fbIn) {
    const ms = orderById.get(f.orderId) && completedDurationMs(orderById.get(f.orderId)!);
    if (ms === undefined) continue;
    (ms <= targetMs ? fast : slow).push(f.rating);
  }
  const avg1 = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : undefined);

  // visszatérő vendégek: a rendelés előtt ugyanannál a helynél volt már rendelése (bármikor korábban)
  const firstSeen = new Map<string, number>();
  for (const x of [...paid].sort((a, b) => a.createdAt - b.createdAt)) if (x.guestRef && !firstSeen.has(x.guestRef)) firstSeen.set(x.guestRef, x.createdAt);
  const withRef = inRange.filter((x) => x.guestRef);
  const returningOrders = withRef.filter((x) => firstSeen.get(x.guestRef!)! < x.createdAt);
  const guests = new Set(withRef.map((x) => x.guestRef!));
  const returningGuests = new Set(returningOrders.map((x) => x.guestRef!));

  return {
    fromMs: o.fromMs,
    toMs: o.toMs,
    totals: totalsOf(inRange),
    previous: totalsOf(prev),
    days,
    heatmap,
    phases: { waitMs: avg(ph.map((p) => p.waitMs).filter((x): x is number => x !== undefined)), prepMs: avg(ph.map((p) => p.prepMs).filter((x): x is number => x !== undefined)), deliveryMs: avg(ph.map((p) => p.deliveryMs).filter((x): x is number => x !== undefined)) },
    p90Ms: percentile(durations, 90),
    target: { targetMs, hit, total: durations.length, ...(durations.length ? { rate: hit / durations.length } : {}) },
    load: loadGroups.map((g) => ({ label: g.label, avgMs: avg(g.ms), count: g.ms.length })),
    items: { top: items.slice(0, 5).map(strip), bottom },
    promos: {
      codes: [...codeMap.values()].sort((a, b) => b.uses - a.uses),
      avgBasketWithHuf: avg(live.filter((x) => x.promo).map(netHuf)),
      avgBasketWithoutHuf: avg(live.filter((x) => !x.promo).map(netHuf)),
    },
    tables: [...tableMap.values()].sort((a, b) => b.revenueHuf - a.revenueHuf),
    feedback: {
      days: [...fbDays.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, r]) => ({ day, avgStars: avg1(r)!, count: r.length })),
      fast: { avgStars: avg1(fast), count: fast.length },
      slow: { avgStars: avg1(slow), count: slow.length },
    },
    returning: {
      guests: guests.size,
      returningGuests: returningGuests.size,
      orders: withRef.length,
      returningOrders: returningOrders.length,
      ...(withRef.length ? { rate: returningOrders.length / withRef.length } : {}),
    },
  };
}

// ---------- előfizetés ----------

/** Haladó statisztika és korábbi időszakok: csak előfizetéssel. */
export const hasProStats = (v: Pick<Venue, "plan"> | null | undefined) => v?.plan === "pro";

// ---------- CSV export (könyveléshez) ----------

const csvCell = (v: string | number | undefined) => {
  const s = v === undefined ? "" : String(v);
  // képlet-injekció ellen: =, +, -, @ kezdetű szöveg elé aposztróf
  const safe = /^[=+\-@]/.test(s) && typeof v === "string" ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function ordersCsv(orders: Order[], tz = STATS_TZ): string {
  const head = [tx("rendelés"), tx("nap"), tx("idő"), "asztal", tx("átvételi kód"), tx("tételösszeg"), tx("kedvezmény"), tx("kód"), tx("borravaló"), tx("végösszeg"), tx("visszatérítve"), tx("jutalék"), tx("átfutás (mp)"), tx("állapot")];
  const rows = orders
    .filter(isPaidOrder)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((o) => {
      const t = new Intl.DateTimeFormat("hu-HU", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(o.createdAt));
      const ms = completedDurationMs(o);
      return [o.id, localDay(o.createdAt, tz), t, o.tableLabel, o.pickupCode, o.listSubtotalHuf, o.discountHuf, o.promo?.code, o.tipHuf, o.totalHuf, refundedHuf(o), commissionHuf(o), ms === undefined ? undefined : Math.round(ms / 1000), o.status];
    });
  return [head, ...rows].map((r) => r.map(csvCell).join(";")).join("\n") + "\n";
}
