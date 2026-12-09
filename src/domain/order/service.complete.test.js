// Egykattintásos „Kész” és a visszavonás (ugyanazon a pultos napon) a teljes folyamaton át.
import { beforeEach, describe, expect, it } from "vitest";
import { createOrder, getGuestOrder, getMyFeedback, handleBarionCallback, reopenBlock, staffAct } from "./service";
import { memoryStore, emptyData } from "../../data/order/memoryStore";
import { fakeBarion, emptyFakeBarion } from "../../data/order/fakeBarion";
import { webCrypto } from "../../data/order/webCrypto";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE, demoTables } from "../../data/order/demoSeed";
import { businessDay } from "./stats";
let deps;
let store;
let barion;
let clock = 0;
const staff = { uid: "pultos", venueIds: [DEMO_VENUE.id] };
const MIN = 60000;
// 2026-12-04 péntek 22:00 Budapest
const T0 = Date.UTC(2026, 11, 4, 21, 0);
beforeEach(async () => {
    const data = emptyData();
    data.venues.push({ ...DEMO_VENUE });
    data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
    data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
    store = memoryStore(data);
    barion = fakeBarion(emptyFakeBarion());
    clock = T0;
    deps = { store, barion, crypto: webCrypto, now: () => clock, config: { platformPayee: "p@example.invalid", redirectBaseUrl: "https://x/#/rendeles", callbackUrl: "https://x/cb" } };
});
async function paidOrder() {
    const r = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
    if (!r.ok)
        throw new Error(r.error);
    const pid = store.data.orders.find((o) => o.id === r.orderId).payment.barionPaymentId;
    barion.complete(pid, "Succeeded");
    await handleBarionCallback(deps, { PaymentId: pid });
    return r;
}
const get = (id) => store.data.orders.find((o) => o.id === id);
describe("egykattintásos „Kész”", () => {
    it("új (fizetett) rendelést egy kattintással lezár; az idő a kattintáskor rögzül", async () => {
        const r = await paidOrder();
        clock += 6 * MIN + 5000;
        const res = await staffAct(deps, staff, r.orderId, { kind: "complete" });
        expect(res.ok).toBe(true);
        const o = get(r.orderId);
        expect(o.status).toBe("served");
        expect(o.fulfillment).toMatchObject({ outcome: "completed", durationMs: 6 * MIN + 5000, readyAt: clock, servedAt: clock });
        expect(o.fulfillment.acceptedAt).toBeUndefined();
    });
    it("a régi, már elfogadott vagy kész rendelést is lezárja", async () => {
        const a = await paidOrder();
        await staffAct(deps, staff, a.orderId, { kind: "accept" });
        clock += MIN;
        expect((await staffAct(deps, staff, a.orderId, { kind: "complete" })).ok).toBe(true);
        const b = await paidOrder();
        await staffAct(deps, staff, b.orderId, { kind: "accept" });
        await staffAct(deps, staff, b.orderId, { kind: "ready" });
        expect((await staffAct(deps, staff, b.orderId, { kind: "complete" })).ok).toBe(true);
        expect(get(a.orderId).status).toBe("served");
        expect(get(b.orderId).status).toBe("served");
    });
    it("lezárt, fizetetlen vagy elutasított rendelésen nem működik; a dupla kattintás nem ír felül", async () => {
        const r = await paidOrder();
        clock += 2 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        clock += 5 * MIN;
        expect((await staffAct(deps, staff, r.orderId, { kind: "complete" })).ok).toBe(false);
        expect(get(r.orderId).fulfillment.durationMs).toBe(2 * MIN);
        const unpaid = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!unpaid.ok)
            throw new Error();
        expect((await staffAct(deps, staff, unpaid.orderId, { kind: "complete" })).ok).toBe(false);
        const rej = await paidOrder();
        await staffAct(deps, staff, rej.orderId, { kind: "reject", reason: "Elfogyott" });
        expect((await staffAct(deps, staff, rej.orderId, { kind: "complete" })).ok).toBe(false);
    });
    it("a vendég „Kihozva” állapotot lát, és írhat véleményt", async () => {
        const r = await paidOrder();
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        expect((await getGuestOrder(deps, r.orderId, r.guestKey))?.status).toBe("served");
        expect((await getMyFeedback(deps, r.orderId, r.guestKey))?.block).toBeNull();
    });
    it("az „Elfogyott” (részleges) visszatérítés továbbra is működik", async () => {
        const r = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }, { itemId: "csapolt-vilagos", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        const pid = get(r.orderId).payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        await handleBarionCallback(deps, { PaymentId: pid });
        const res = await staffAct(deps, staff, r.orderId, { kind: "reject", reason: "Elfogyott", itemIds: ["szoda"] });
        expect(res.ok).toBe(true);
        expect(get(r.orderId).refunds).toHaveLength(1);
        expect((await staffAct(deps, staff, r.orderId, { kind: "complete" })).ok).toBe(true);
    });
});
describe("a „Kész” visszavonása (ugyanazon a pultos napon)", () => {
    it("visszavonás után újra a teendők között van, a mérés az eredeti kezdéstől fut", async () => {
        const r = await paidOrder();
        clock += 3 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        clock += 40 * MIN; // jóval később is (nincs időkorlát a napon belül)
        const res = await staffAct(deps, staff, r.orderId, { kind: "reopen" });
        expect(res.ok).toBe(true);
        const o = get(r.orderId);
        expect(o.status).toBe("paid");
        expect(o.fulfillment).toEqual({ startedAt: T0, reopened: 1 });
        expect(o.timeline[o.timeline.length - 1]).toMatchObject({ status: "paid", by: "staff" });
        clock += 2 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        expect(get(r.orderId).fulfillment).toMatchObject({ durationMs: 45 * MIN, reopened: 1 });
    });
    it("a pultos nap hajnali 6-ig tart: éjfél után még, reggel 6 után már nem vonható vissza", async () => {
        const r = await paidOrder();
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        clock = Date.UTC(2026, 11, 4, 23, 30); // szombat 00:30 Budapest – még ugyanaz a pultos nap
        expect(businessDay(clock)).toBe(businessDay(T0));
        expect(reopenBlock(get(r.orderId), clock)).toBeNull();
        clock = Date.UTC(2026, 11, 5, 5, 30); // szombat 06:30 Budapest – új pultos nap
        expect(await staffAct(deps, staff, r.orderId, { kind: "reopen" })).toEqual({ ok: false, error: "undo_window" });
        expect(get(r.orderId).status).toBe("served");
    });
    it("csak „Kész”-szel lezárt rendelés vonható vissza; idegen hely pultosa nem vonhatja vissza", async () => {
        const r = await paidOrder();
        expect((await staffAct(deps, staff, r.orderId, { kind: "reopen" })).ok).toBe(false);
        await staffAct(deps, staff, r.orderId, { kind: "complete" });
        expect((await staffAct(deps, { uid: "mas", venueIds: ["mas"] }, r.orderId, { kind: "reopen" })).ok).toBe(false);
        const rej = await paidOrder();
        await staffAct(deps, staff, rej.orderId, { kind: "reject", reason: "Elfogyott" });
        expect((await staffAct(deps, staff, rej.orderId, { kind: "reopen" })).ok).toBe(false);
    });
});
