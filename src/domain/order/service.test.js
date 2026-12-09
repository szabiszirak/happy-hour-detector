import { beforeEach, describe, expect, it } from "vitest";
import { createOrder, getGuestOrder, resolveTable, handleBarionCallback, retryRefund, staffAct, sweepPending } from "./service";
import { memoryStore, emptyData } from "../../data/order/memoryStore";
import { fakeBarion, emptyFakeBarion } from "../../data/order/fakeBarion";
import { webCrypto } from "../../data/order/webCrypto";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE, demoTables } from "../../data/order/demoSeed";
let deps;
let store;
let barion;
let clock = 1000000;
const staff = { uid: "pultos", venueIds: [DEMO_VENUE.id] };
const token = DEMO_TABLES[0].token;
beforeEach(async () => {
    const data = emptyData();
    data.venues.push({ ...DEMO_VENUE });
    data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
    data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
    store = memoryStore(data);
    barion = fakeBarion(emptyFakeBarion());
    clock = 1000000;
    deps = { store, barion, crypto: webCrypto, now: () => ++clock, config: { platformPayee: "platform@example.invalid", redirectBaseUrl: "https://x/#/rendeles", callbackUrl: "https://x/cb" } };
});
async function paidOrder(cart = [{ itemId: "csapolt-vilagos", qty: 2 }, { itemId: "nagyfroccs", qty: 1 }], tipHuf = 290) {
    const r = await createOrder(deps, { token, cart, tipHuf, ageConfirmed: true });
    if (!r.ok)
        throw new Error(r.error);
    const o = (await store.getOrder(r.orderId));
    barion.complete(o.payment.barionPaymentId, "Succeeded");
    await handleBarionCallback(deps, { PaymentId: o.payment.barionPaymentId });
    return { r, order: (await store.getOrder(r.orderId)) };
}
describe("rendelés létrehozása", () => {
    it("QR-token → hely, asztal, étlap (kedvezményezett nélkül)", async () => {
        const info = await resolveTable(deps, token);
        expect(info).toMatchObject({ venueName: DEMO_VENUE.name, tableLabel: "1-es asztal", blocks: [], demo: true });
        expect(JSON.stringify(info)).not.toContain("example.invalid");
        expect(await resolveTable(deps, "nincsilyentokenxxxxxxx")).toBeNull();
        expect(await resolveTable(deps, "rövid")).toBeNull();
    });
    it("szerveroldali ár, jutalék, fizetés indítása; a pult még nem látja", async () => {
        const r = await createOrder(deps, { token, cart: [{ itemId: "csapolt-vilagos", qty: 2, priceHuf: 1 }], tipHuf: 0, ageConfirmed: true });
        expect(r.ok).toBe(true);
        if (!r.ok)
            return;
        expect(r.totalHuf).toBe(1980);
        expect(r.redirectUrl).toMatch(/^#\/barion-szimulator\//);
        const o = (await store.getOrder(r.orderId));
        expect(o).toMatchObject({ status: "pending_payment", tableLabel: "1-es asztal", fee: { platformCommissionHuf: 59 } });
        expect(o.guestKeyHash).not.toBe(r.guestKey);
        expect(barion.data.payments[0].request.Transactions[0].Payee).toBe(DEMO_VENUE.barionPayee);
    });
    it("hibás token, 18+, szüneteltetett rendelés, rossz kosár, túl nagy borravaló", async () => {
        expect(await createOrder(deps, { token: "xxxxxxxxxxxxxxxxxxxxxx", cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true })).toMatchObject({ error: "bad_token" });
        expect(await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: false })).toMatchObject({ error: "age_not_confirmed" });
        expect(await createOrder(deps, { token, cart: [], tipHuf: 0, ageConfirmed: true })).toMatchObject({ error: "bad_cart" });
        expect(await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 1000, ageConfirmed: true })).toMatchObject({ error: "bad_tip" });
        store.data.venues[0].orderingPaused = true;
        expect(await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true })).toMatchObject({ error: "blocked", blocks: ["ordering_paused"] });
    });
    it("ha a fizetés nem indul el, a rendelés payment_failed", async () => {
        deps.barion = { ...barion, startPayment: async () => { throw new Error("Barion nem elérhető"); } };
        const r = await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        expect(r).toMatchObject({ ok: false, error: "payment_start_failed" });
        expect(store.data.orders[0].status).toBe("payment_failed");
    });
});
describe("fizetés igazolása", () => {
    it("callback → Payment/State → paid; a második callback már nem változtat", async () => {
        const { order } = await paidOrder();
        expect(order.status).toBe("paid");
        expect(order.payment?.barionTransactionId).toBeTruthy();
        expect(await handleBarionCallback(deps, { PaymentId: order.payment.barionPaymentId })).toEqual({ status: "noop" });
        expect(store.data.orders[0].timeline.filter((t) => t.status === "paid")).toHaveLength(1);
    });
    it("a vendég visszairányítása önmagában nem igazol: fizetés nélkül pending marad", async () => {
        const r = await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        const view = await getGuestOrder(deps, r.orderId, r.guestKey);
        expect(view?.status).toBe("pending_payment");
        expect(await getGuestOrder(deps, r.orderId, "rosszkulcsxxxxxxxxxxxx")).toBeNull();
    });
    it("a vendég állapotlekérdezése is a Barionra kérdez rá (ha a callback késik)", async () => {
        const r = await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        barion.complete(store.data.orders[0].payment.barionPaymentId, "Succeeded");
        expect((await getGuestOrder(deps, r.orderId, r.guestKey))?.status).toBe("paid");
    });
    it("manipulált összeg → attention, a pult nem kapja meg", async () => {
        const r = await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        barion.data.payments[0].tamper = { total: 1 };
        await handleBarionCallback(deps, { PaymentId: pid });
        expect(store.data.orders[0].status).toBe("attention");
        expect(store.data.paymentEvents[store.data.paymentEvents.length - 1]?.result).toMatch(/eltérés/);
    });
    it("megszakított fizetés → payment_failed; ismeretlen PaymentId naplózva", async () => {
        const r = await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Canceled");
        expect(await handleBarionCallback(deps, { PaymentId: pid })).toEqual({ status: "updated" });
        expect(store.data.orders[0].status).toBe("payment_failed");
        expect(await handleBarionCallback(deps, { PaymentId: "0".repeat(32) })).toEqual({ status: "unknown" });
        expect(await handleBarionCallback(deps, { foo: 1 })).toEqual({ status: "bad_request" });
    });
    it("lejárt, függő rendelések takarítása", async () => {
        await createOrder(deps, { token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
        barion.complete(store.data.orders[0].payment.barionPaymentId, "Expired");
        clock += 30 * 60000;
        expect(await sweepPending(deps, DEMO_VENUE.id, 20 * 60000)).toBe(1);
        expect(store.data.orders[0].status).toBe("expired");
    });
});
describe("pult és visszatérítés", () => {
    it("elfogad → kész → kihozva; más hely pultosa nem nyúlhat hozzá", async () => {
        const { order } = await paidOrder();
        expect(await staffAct(deps, { uid: "x", venueIds: ["mas-hely"] }, order.id, { kind: "accept" })).toMatchObject({ ok: false, error: "forbidden" });
        for (const kind of ["accept", "ready", "served"])
            expect((await staffAct(deps, staff, order.id, { kind })).ok).toBe(true);
        expect(store.data.orders[0].status).toBe("served");
        expect(await staffAct(deps, staff, order.id, { kind: "accept" })).toMatchObject({ ok: false, error: "bad_transition" });
    });
    it("teljes elutasítás → automatikus, teljes visszatérítés", async () => {
        const { order } = await paidOrder();
        const r = await staffAct(deps, staff, order.id, { kind: "reject", reason: "Elfogyott a csapolt sör" });
        expect(r.ok && r.order.status).toBe("refunded");
        expect(barion.data.payments[0].refunded).toBe(order.totalHuf);
        expect((await store.getOrder(order.id)).refunds[0]).toMatchObject({ amountHuf: order.totalHuf, lineItemIds: [] });
    });
    it("részleges elutasítás: a rendelés megy tovább, csak a kiesett tétel jár vissza", async () => {
        const { order } = await paidOrder();
        await staffAct(deps, staff, order.id, { kind: "accept" });
        const r = await staffAct(deps, staff, order.id, { kind: "reject", reason: "Fröccs elfogyott", itemIds: ["nagyfroccs"] });
        expect(r.ok && r.order.status).toBe("accepted");
        expect(barion.data.payments[0].refunded).toBe(890 + 90);
        expect((await store.getOrder(order.id)).refunds[0].commissionReversalHuf).toBe(27);
        // utána a maradék teljes elutasításánál sem térít vissza többet a befizetettnél
        const full = await staffAct(deps, staff, order.id, { kind: "reject", reason: "Zárunk" });
        expect(full.ok && full.order.status).toBe("refunded");
        expect(barion.data.payments[0].refunded).toBe(order.totalHuf);
        const reversals = (await store.getOrder(order.id)).refunds.reduce((s, r) => s + (r.commissionReversalHuf ?? 0), 0);
        expect(reversals).toBe(order.fee.platformCommissionHuf); // összesen sem több, mint a teljes jutalék
    });
    it("elakadt visszatérítés → refund_failed, majd újrapróbálás", async () => {
        const { order } = await paidOrder();
        barion.data.failNextRefund = "Barion átmenetileg nem elérhető";
        const r = await staffAct(deps, staff, order.id, { kind: "reject", reason: "Elfogyott" });
        expect(r.ok && r.order.status).toBe("refund_failed");
        const again = await retryRefund(deps, staff, order.id);
        expect(again.ok && again.order.status).toBe("refunded");
        expect(barion.data.payments[0].refunded).toBe(order.totalHuf);
    });
    it("indoklás nélkül nincs elutasítás", async () => {
        const { order } = await paidOrder();
        expect(await staffAct(deps, staff, order.id, { kind: "reject", reason: " " })).toMatchObject({ ok: false, error: "bad_reason" });
    });
});
