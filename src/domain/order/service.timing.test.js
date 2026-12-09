// Átfutási idő és statisztika a teljes folyamaton át (szerveroldali logika, memóriatárolóval).
import { beforeEach, describe, expect, it } from "vitest";
import { createOrder, getGuestOrder, handleBarionCallback, staffAct, staffAdvancedStats, staffDailyStats, staffOrdersCsv, staffSetDemoPlan, } from "./service";
import { memoryStore, emptyData } from "../../data/order/memoryStore";
import { fakeBarion, emptyFakeBarion } from "../../data/order/fakeBarion";
import { webCrypto } from "../../data/order/webCrypto";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE, demoTables } from "../../data/order/demoSeed";
let deps;
let store;
let barion;
let clock = Date.UTC(2026, 11, 4, 17, 0); // péntek 18:00 Budapest
const staff = { uid: "pultos", venueIds: [DEMO_VENUE.id] };
const stranger = { uid: "mas", venueIds: ["mas-hely"] };
const V = DEMO_VENUE.id;
const MIN = 60000;
const DEVICE = "AbCdEfGhIjKlMnOpQrStUv";
beforeEach(async () => {
    const data = emptyData();
    data.venues.push({ ...DEMO_VENUE });
    data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
    data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
    store = memoryStore(data);
    barion = fakeBarion(emptyFakeBarion());
    clock = Date.UTC(2026, 11, 4, 17, 0);
    deps = { store, barion, crypto: webCrypto, now: () => clock, config: { platformPayee: "p@example.invalid", redirectBaseUrl: "https://x/#/rendeles", callbackUrl: "https://x/cb" } };
});
async function paidOrder(deviceId) {
    const r = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true, ...(deviceId ? { deviceId } : {}) });
    if (!r.ok)
        throw new Error(r.error);
    const pid = store.data.orders.find((o) => o.id === r.orderId).payment.barionPaymentId;
    barion.complete(pid, "Succeeded");
    await handleBarionCallback(deps, { PaymentId: pid });
    return r;
}
const get = (id) => store.data.orders.find((o) => o.id === id);
describe("átfutási idő a rendelés életciklusában", () => {
    it("a fizetés szerveroldali igazolásakor indul, a „Kész”-nél rögzül", async () => {
        const r = await paidOrder();
        expect(get(r.orderId).fulfillment).toEqual({ startedAt: clock });
        clock += MIN;
        await staffAct(deps, staff, r.orderId, { kind: "accept" });
        clock += 6 * MIN + 30000;
        await staffAct(deps, staff, r.orderId, { kind: "ready" });
        clock += 2 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "served" });
        expect(get(r.orderId).fulfillment).toMatchObject({ outcome: "completed", durationMs: 7.5 * MIN, servedAt: clock });
    });
    it("fizetetlen rendelésnél nincs mérés (nem is látszik a pulton)", async () => {
        const r = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        expect(get(r.orderId).fulfillment).toBeUndefined();
    });
    it("dupla „Kész” nem írja felül a rögzített időt", async () => {
        const r = await paidOrder();
        await staffAct(deps, staff, r.orderId, { kind: "accept" });
        clock += 3 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "ready" });
        clock += 5 * MIN;
        expect((await staffAct(deps, staff, r.orderId, { kind: "ready" })).ok).toBe(false);
        expect(get(r.orderId).fulfillment.durationMs).toBe(3 * MIN);
    });
    it("a vendég nézetében nincs időmérés és álnevesített azonosító", async () => {
        const r = await paidOrder(DEVICE);
        await staffAct(deps, staff, r.orderId, { kind: "accept" });
        await staffAct(deps, staff, r.orderId, { kind: "ready" });
        const view = (await getGuestOrder(deps, r.orderId, r.guestKey));
        expect(view).not.toHaveProperty("fulfillment");
        expect(view).not.toHaveProperty("guestRef");
        expect(JSON.stringify(view)).not.toContain("durationMs");
        expect(get(r.orderId).guestRef).toMatch(/^[0-9a-f]{32}$/);
    });
    it("az álnevesített azonosító helyhez kötött, és nem maga a böngésző-azonosító", async () => {
        const r = await paidOrder(DEVICE);
        const ref = get(r.orderId).guestRef;
        expect(ref).not.toContain(DEVICE);
        expect(ref).toBe((await webCrypto.sha256Hex(`${V}:${DEVICE}`)).slice(0, 32));
        const bad = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true, deviceId: "<rossz>" });
        if (!bad.ok)
            throw new Error();
        expect(get(bad.orderId).guestRef).toBeUndefined();
    });
});
describe("statisztika: alap ingyen, haladó előfizetéssel", () => {
    it("alap napi összesítő mindenkinek; idegen helyhez nem", async () => {
        const r = await paidOrder();
        await staffAct(deps, staff, r.orderId, { kind: "accept" });
        clock += 4 * MIN;
        await staffAct(deps, staff, r.orderId, { kind: "ready" });
        const s = await staffDailyStats(deps, staff, V);
        expect(s.ok && s.value).toMatchObject({ plan: "basic", stats: { orders: 1, completed: 1, avgMs: 4 * MIN } });
        expect((await staffDailyStats(deps, stranger, V)).ok).toBe(false);
    });
    it("haladó és CSV előfizetés nélkül nem érhető el", async () => {
        const q = { fromMs: clock - 7 * 24 * 60 * MIN, toMs: clock + MIN };
        expect(await staffAdvancedStats(deps, staff, V, q)).toEqual({ ok: false, error: "subscription_required" });
        expect(await staffOrdersCsv(deps, staff, V, q)).toEqual({ ok: false, error: "subscription_required" });
    });
    it("a demó helyen váltható az előfizetett változat; valódi helyen a pult nem kapcsolhatja be", async () => {
        expect((await staffSetDemoPlan(deps, staff, V, "pro")).ok).toBe(true);
        await paidOrder(DEVICE);
        const q = { fromMs: clock - 60 * MIN, toMs: clock + MIN };
        const adv = await staffAdvancedStats(deps, staff, V, q);
        expect(adv.ok && adv.value.totals.orders).toBe(1);
        const csv = await staffOrdersCsv(deps, staff, V, q);
        expect(csv.ok && csv.value.split("\n")[0]).toContain("átfutás (mp)");
        store.data.venues[0].demo = false;
        expect(await staffSetDemoPlan(deps, staff, V, "pro")).toEqual({ ok: false, error: "forbidden" });
    });
    it("hibás időszakot elutasít", async () => {
        await staffSetDemoPlan(deps, staff, V, "pro");
        expect((await staffAdvancedStats(deps, staff, V, { fromMs: clock, toMs: clock - 1 })).ok).toBe(false);
        expect((await staffAdvancedStats(deps, staff, V, { fromMs: clock - MIN, toMs: clock, targetMs: 5 })).ok).toBe(false);
    });
});
