// CSAK A KITALÁLT DEMÓ HELYHEZ: minta-rendelések az elmúlt napokra, hogy a statisztika kipróbálható legyen.
// Valódi helyhez soha nem generálunk rendelést. Minden minta azonosítója „minta-” kezdetű, és egy gombbal törölhető.
import { feeBreakdown } from "../../domain/order/money";
import { transition } from "../../domain/order/orderState";
export const SAMPLE_PREFIX = "minta-";
const MIN = 60000;
const DAY = 24 * 60 * MIN;
/** Determinisztikus véletlen (mulberry32). */
function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export function generateDemoSamples(venue, menu, tables, now, days = 30, seed = 42) {
    if (!venue.demo)
        throw new Error("Minta-rendelés csak a kitalált demó helyhez generálható.");
    const r = rng(seed);
    const items = menu.filter((m) => m.venueId === venue.id);
    const guests = Array.from({ length: 90 }, (_, i) => (i * 2654435761 + seed).toString(16).padStart(8, "0").repeat(4).slice(0, 32));
    const out = [];
    const startDay = new Date(now - days * DAY);
    startDay.setHours(0, 0, 0, 0);
    for (let d = 0; d < days; d++) {
        const dayStart = startDay.getTime() + d * DAY;
        const wd = new Date(dayStart).getDay(); // 0 = vasárnap
        const n = Math.round((wd === 5 || wd === 6 ? 26 : wd === 0 ? 10 : 15) * (0.75 + r() * 0.5));
        for (let k = 0; k < n; k++) {
            // esti csúcs: 16–24 óra között, 20–22 óra körül sűrűbb
            const hour = 16 + Math.min(7.99, Math.abs((r() + r() + r()) / 3 - 0.5) * 6 + (r() < 0.5 ? 4 : 3.5) * r());
            const created = dayStart + Math.floor(hour * 60 * MIN);
            if (created >= now - 5 * MIN)
                continue;
            const lineCount = 1 + Math.floor(r() * 3);
            const lines = [];
            for (let l = 0; l < lineCount; l++) {
                const m = items[Math.floor(r() * r() * items.length)]; // a lista eleje gyakoribb
                if (!m || lines.some((x) => x.itemId === m.id))
                    continue;
                const qty = 1 + Math.floor(r() * r() * 4);
                lines.push({ itemId: m.id, name: m.name, ...(m.volume ? { volume: m.volume } : {}), unitPriceHuf: m.priceHuf, qty, lineTotalHuf: m.priceHuf * qty });
            }
            const subtotal = lines.reduce((s, l) => s + l.lineTotalHuf, 0);
            const tip = r() < 0.35 ? Math.round((subtotal * (0.05 + r() * 0.1)) / 10) * 10 : 0;
            const table = tables[Math.floor(r() * tables.length)];
            const id = `${SAMPLE_PREFIX}${d}-${k}`;
            let o = {
                id, venueId: venue.id, tableId: table.id, tableLabel: table.label, lines,
                listSubtotalHuf: subtotal, discountHuf: 0, subtotalHuf: subtotal, tipHuf: tip, totalHuf: subtotal + tip,
                fee: feeBreakdown(subtotal, tip, venue.fee), status: "pending_payment",
                pickupCode: `M${String(k).padStart(3, "0")}`, guestKeyHash: "minta", ageConfirmed: true,
                payment: { barionPaymentId: `minta-pay-${id}`, barionStatus: "Succeeded" }, refunds: [],
                timeline: [{ status: "pending_payment", at: created, by: "server" }],
                guestRef: guests[Math.floor(r() * r() * guests.length)],
                createdAt: created, updatedAt: created,
            };
            const paid = created + Math.floor(20000 + r() * 70000);
            o = transition(o, "paid", "server", paid);
            if (r() < 0.04) {
                o = transition(transition(o, "rejected", "staff", paid + Math.floor(r() * 3 * MIN), "Elfogyott"), "refund_pending", "system", paid + 3 * MIN);
                o = { ...transition(o, "refunded", "server", paid + 4 * MIN), refunds: [{ amountHuf: o.totalHuf, reason: "Elfogyott", lineItemIds: [], requestedAt: paid + 3 * MIN, completedAt: paid + 4 * MIN, attempts: 1, commissionReversalHuf: o.fee.platformCommissionHuf }] };
            }
            else {
                // csúcsidőben lassabb a pult
                const busy = hour >= 20 && hour < 23 ? 1.6 : 1;
                const wait = Math.floor((20000 + r() * 100000) * busy);
                const prep = Math.floor((90000 + lineCount * 60000 + r() * 4 * MIN) * busy);
                o = transition(o, "accepted", "staff", paid + wait);
                o = transition(o, "ready", "staff", paid + wait + prep);
                o = transition(o, "served", "staff", paid + wait + prep + Math.floor(30000 + r() * 120000));
            }
            out.push(o);
        }
    }
    return out;
}
export const isSampleOrder = (o) => o.id.startsWith(SAMPLE_PREFIX);
