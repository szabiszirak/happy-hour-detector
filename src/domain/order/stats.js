// Kocsmárosi statisztika. Alap: a mai nap (ingyenes). Haladó: tetszőleges korábbi időszak + részletes elemzések
// (csak előfizetéssel – a hozzáférést a szerver dönti el, lásd service.ts). Minden számítás tiszta függvény.
import { tx } from "../text";
import { fulfillmentOf, phaseDurations } from "./fulfillment";
export const STATS_TZ = "Europe/Budapest";
// ---------- segédfüggvények ----------
const fmtCache = new Map();
function parts(ms, tz) {
    let f = fmtCache.get(tz);
    if (!f) {
        f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
        fmtCache.set(tz, f);
    }
    const o = {};
    for (const p of f.formatToParts(new Date(ms)))
        o[p.type] = p.value;
    const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(o.weekday);
    return { day: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour) % 24, weekday: wd };
}
/** Helyi nap (YYYY-MM-DD) a megadott időzónában. */
export const localDay = (ms, tz = STATS_TZ) => parts(ms, tz).day;
/** Helyi óra (0–23) és a hét napja (0 = hétfő). */
export const localHourWeekday = (ms, tz = STATS_TZ) => {
    const p = parts(ms, tz);
    return { hour: p.hour, weekday: p.weekday };
};
/** Pultos nap: hajnali 6-ig az előző naphoz tartozik (a „Ma lezárt” lista és a visszavonás határa). */
export const BUSINESS_DAY_START_HOUR = 6;
export const businessDay = (ms, tz = STATS_TZ) => localDay(ms - BUSINESS_DAY_START_HOUR * 3600000, tz);
/** A helyi nap kezdete (ms) – a mai statisztika határa. */
export function startOfLocalDay(now, tz = STATS_TZ) {
    const day = localDay(now, tz);
    // a nap eleje: visszalépünk, amíg még ugyanaz a nap (óránként, majd percre pontosan)
    let t = now - (now % 60000);
    while (localDay(t - 3600000, tz) === day)
        t -= 3600000;
    while (localDay(t - 60000, tz) === day)
        t -= 60000;
    return t;
}
export function median(xs) {
    if (!xs.length)
        return undefined;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
/** Percentilis (legközelebbi rang módszer). */
export function percentile(xs, p) {
    if (!xs.length)
        return undefined;
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);
/** Sikeresen kifizetett rendelés (csak ezek számítanak). */
export const isPaidOrder = (o) => o.payment?.barionStatus === "Succeeded";
const refundedHuf = (o) => o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + r.amountHuf, 0);
const netHuf = (o) => o.totalHuf - refundedHuf(o);
const commissionHuf = (o) => o.fee.platformCommissionHuf - o.refunds.filter((r) => r.completedAt).reduce((a, r) => a + (r.commissionReversalHuf ?? 0), 0);
const fullyRejected = (o) => fulfillmentOf(o)?.outcome === "rejected" || ["rejected", "refund_pending", "refund_failed", "refunded"].includes(o.status);
/** Lezárt („Kész”) rendelés átfutási ideje, ha van. */
export function completedDurationMs(o) {
    const f = fulfillmentOf(o);
    return f?.outcome === "completed" ? f.durationMs : undefined;
}
function itemTotals(orders) {
    const m = new Map();
    for (const o of orders)
        for (const l of o.lines) {
            if (o.refunds.some((r) => r.completedAt && r.lineItemIds.includes(l.itemId)))
                continue;
            const cur = m.get(l.itemId) ?? { itemId: l.itemId, name: l.name, qty: 0, revenueHuf: 0 };
            cur.qty += l.qty;
            cur.revenueHuf += l.lineTotalHuf;
            m.set(l.itemId, cur);
        }
    return [...m.values()].sort((a, b) => b.qty - a.qty || b.revenueHuf - a.revenueHuf || a.name.localeCompare(b.name, "hu"));
}
export function basicDailyStats(all, now, tz = STATS_TZ) {
    const from = startOfLocalDay(now, tz);
    const today = all.filter((o) => isPaidOrder(o) && o.createdAt >= from && o.createdAt <= now);
    const durations = today.map((o) => ({ o, ms: completedDurationMs(o) })).filter((x) => x.ms !== undefined);
    const slow = durations.reduce((a, x) => (!a || x.ms > a.ms ? x : a), undefined);
    const running = all.filter((o) => {
        const f = fulfillmentOf(o);
        return f && f.endedAt === undefined && ["paid", "accepted"].includes(o.status);
    });
    const oldest = running.reduce((a, o) => {
        const s = fulfillmentOf(o).startedAt;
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
export const DEFAULT_TARGET_MS = 10 * 60000;
export const LOAD_BUCKETS = [
    { label: "0–1 másik", max: 1 },
    { label: "2–3 másik", max: 3 },
    { label: "4–6 másik", max: 6 },
    { label: "7+ másik", max: Infinity },
];
function totalsOf(orders) {
    const ds = orders.map(completedDurationMs).filter((x) => x !== undefined);
    return {
        orders: orders.length,
        revenueHuf: orders.reduce((s, o) => s + netHuf(o), 0),
        avgBasketHuf: avg(orders.map(netHuf)),
        tipsHuf: orders.reduce((s, o) => s + o.tipHuf, 0),
        avgMs: avg(ds),
        medianMs: median(ds),
    };
}
export function advancedStats(all, feedback, o) {
    const tz = o.tz ?? STATS_TZ;
    const targetMs = o.targetMs ?? DEFAULT_TARGET_MS;
    const paid = all.filter(isPaidOrder);
    const inRange = paid.filter((x) => x.createdAt >= o.fromMs && x.createdAt < o.toMs);
    const len = o.toMs - o.fromMs;
    const prev = paid.filter((x) => x.createdAt >= o.fromMs - len && x.createdAt < o.fromMs);
    // napi bontás
    const byDay = new Map();
    for (const x of inRange) {
        const d = localDay(x.createdAt, tz);
        byDay.set(d, [...(byDay.get(d) ?? []), x]);
    }
    const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, os]) => ({ day, ...totalsOf(os) }));
    // csúcsidők
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const x of inRange) {
        const { hour, weekday } = localHourWeekday(x.createdAt, tz);
        heatmap[weekday][hour]++;
    }
    // gyorsaság részletesen
    const fs = inRange.map((x) => fulfillmentOf(x)).filter((f) => f?.outcome === "completed");
    const ph = fs.map((f) => phaseDurations(f));
    const durations = fs.map((f) => f.durationMs).filter((x) => x !== undefined);
    const hit = durations.filter((ms) => ms <= targetMs).length;
    // terhelés: hány másik rendelés volt folyamatban, amikor ez megjelent a pulton
    const intervals = paid.map((x) => fulfillmentOf(x)).filter((f) => !!f).map((f) => ({ s: f.startedAt, e: f.endedAt ?? Infinity }));
    const loadGroups = LOAD_BUCKETS.map((b) => ({ label: b.label, ms: [] }));
    for (const x of inRange) {
        const f = fulfillmentOf(x);
        if (f?.outcome !== "completed" || f.durationMs === undefined)
            continue;
        const others = intervals.filter((i) => i.s < f.startedAt && i.e > f.startedAt).length;
        loadGroups[LOAD_BUCKETS.findIndex((b) => others <= b.max)].ms.push(f.durationMs);
    }
    // termékek
    const live = inRange.filter((x) => !fullyRejected(x));
    const items = itemTotals(live);
    const never = (o.menu ?? []).filter((m) => !items.some((i) => i.itemId === m.id)).map((m) => ({ name: m.name, qty: 0, revenueHuf: 0 }));
    const strip = ({ name, qty, revenueHuf }) => ({ name, qty, revenueHuf });
    const bottom = [...never, ...[...items].reverse().map(strip)].slice(0, 5);
    // akciók
    const codeMap = new Map();
    for (const x of live) {
        if (!x.promo)
            continue;
        const c = codeMap.get(x.promo.code) ?? { code: x.promo.code, uses: 0, discountHuf: 0 };
        c.uses++;
        c.discountHuf += x.discountHuf;
        codeMap.set(x.promo.code, c);
    }
    // asztalok
    const tableMap = new Map();
    for (const x of inRange) {
        const t = tableMap.get(x.tableId) ?? { label: x.tableLabel, orders: 0, revenueHuf: 0 };
        t.orders++;
        t.revenueHuf += netHuf(x);
        tableMap.set(x.tableId, t);
    }
    // vélemények
    const fbIn = feedback.filter((f) => !f.hidden && f.createdAt >= o.fromMs && f.createdAt < o.toMs);
    const fbDays = new Map();
    for (const f of fbIn) {
        const d = localDay(f.createdAt, tz);
        fbDays.set(d, [...(fbDays.get(d) ?? []), f.rating]);
    }
    const orderById = new Map(paid.map((x) => [x.id, x]));
    const fast = [];
    const slow = [];
    for (const f of fbIn) {
        const ms = orderById.get(f.orderId) && completedDurationMs(orderById.get(f.orderId));
        if (ms === undefined)
            continue;
        (ms <= targetMs ? fast : slow).push(f.rating);
    }
    const avg1 = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : undefined);
    // visszatérő vendégek: a rendelés előtt ugyanannál a helynél volt már rendelése (bármikor korábban)
    const firstSeen = new Map();
    for (const x of [...paid].sort((a, b) => a.createdAt - b.createdAt))
        if (x.guestRef && !firstSeen.has(x.guestRef))
            firstSeen.set(x.guestRef, x.createdAt);
    const withRef = inRange.filter((x) => x.guestRef);
    const returningOrders = withRef.filter((x) => firstSeen.get(x.guestRef) < x.createdAt);
    const guests = new Set(withRef.map((x) => x.guestRef));
    const returningGuests = new Set(returningOrders.map((x) => x.guestRef));
    return {
        fromMs: o.fromMs,
        toMs: o.toMs,
        totals: totalsOf(inRange),
        previous: totalsOf(prev),
        days,
        heatmap,
        phases: { waitMs: avg(ph.map((p) => p.waitMs).filter((x) => x !== undefined)), prepMs: avg(ph.map((p) => p.prepMs).filter((x) => x !== undefined)), deliveryMs: avg(ph.map((p) => p.deliveryMs).filter((x) => x !== undefined)) },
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
            days: [...fbDays.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, r]) => ({ day, avgStars: avg1(r), count: r.length })),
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
export const hasProStats = (v) => v?.plan === "pro";
// ---------- CSV export (könyveléshez) ----------
const csvCell = (v) => {
    const s = v === undefined ? "" : String(v);
    // képlet-injekció ellen: =, +, -, @ kezdetű szöveg elé aposztróf
    const safe = /^[=+\-@]/.test(s) && typeof v === "string" ? `'${s}` : s;
    return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function ordersCsv(orders, tz = STATS_TZ) {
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
