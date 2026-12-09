// Vásárlói vélemény a teljes folyamaton át: rendelés → fizetés → kihozatal → vélemény → étlap / térkép / pult.
import { beforeEach, describe, expect, it } from "vitest";
import { createOrder, feedbackTagSuggestions, getMyFeedback, getPlaceFeedback, getVenueFeedback, handleBarionCallback, staffAct, staffFeedbackInbox, staffMarkSuggestionRead, submitFeedback, } from "./service";
import { memoryStore, emptyData } from "../../data/order/memoryStore";
import { fakeBarion, emptyFakeBarion } from "../../data/order/fakeBarion";
import { webCrypto } from "../../data/order/webCrypto";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE, demoTables } from "../../data/order/demoSeed";
let deps;
let store;
let barion;
let clock = 1000000;
const staff = { uid: "pultos", venueIds: [DEMO_VENUE.id] };
const stranger = { uid: "mas", venueIds: ["mas-hely"] };
const V = DEMO_VENUE.id;
beforeEach(async () => {
    const data = emptyData();
    data.venues.push({ ...DEMO_VENUE, hhdPlaceId: "osm-node-1" });
    data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
    data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
    store = memoryStore(data);
    barion = fakeBarion(emptyFakeBarion());
    clock = 1000000;
    deps = { store, barion, crypto: webCrypto, now: () => ++clock, config: { platformPayee: "p@example.invalid", redirectBaseUrl: "https://x/#/rendeles", callbackUrl: "https://x/cb" } };
});
async function order(serve = true) {
    const r = await createOrder(deps, { token: DEMO_TABLES[0].token, cart: [{ itemId: "szoda", qty: 1 }], tipHuf: 0, ageConfirmed: true });
    if (!r.ok)
        throw new Error(r.error);
    const pid = store.data.orders.find((o) => o.id === r.orderId).payment.barionPaymentId;
    barion.complete(pid, "Succeeded");
    await handleBarionCallback(deps, { PaymentId: pid });
    if (serve)
        for (const kind of ["accept", "ready", "served"])
            await staffAct(deps, staff, r.orderId, { kind });
    return r;
}
describe("vásárlói vélemény", () => {
    it("nincs előre feltöltött vélemény: az összesítő üres", async () => {
        expect(await getVenueFeedback(deps, V)).toMatchObject({ count: 0, tags: [], latest: [] });
        expect(store.data.feedback).toEqual([]);
    });
    it("csak kihozott, saját rendeléshez; rossz kulccsal nem", async () => {
        const r = await order(false);
        expect(await submitFeedback(deps, r.orderId, r.guestKey, { rating: 5, tags: [] })).toMatchObject({ ok: false, error: "blocked" });
        await staffAct(deps, staff, r.orderId, { kind: "accept" });
        await staffAct(deps, staff, r.orderId, { kind: "ready" });
        await staffAct(deps, staff, r.orderId, { kind: "served" });
        expect(await submitFeedback(deps, r.orderId, "rosszkulcsxxxxxxxxxxxx", { rating: 5, tags: [] })).toMatchObject({ ok: false, error: "not_found" });
        const ok = await submitFeedback(deps, r.orderId, r.guestKey, { rating: 5, tags: ["Élő zene"], comment: "Gyors kiszolgálás", suggestion: "Legyen alkoholmentes sör" });
        expect(ok).toMatchObject({ ok: true, feedback: { rating: 5, tags: ["élő zene"], comment: "Gyors kiszolgálás" } });
    });
    it("rendelésenként egy; 24 órán belül módosítható, utána nem", async () => {
        const r = await order();
        await submitFeedback(deps, r.orderId, r.guestKey, { rating: 3, tags: [] });
        const again = await submitFeedback(deps, r.orderId, r.guestKey, { rating: 4, tags: ["csendes"] });
        expect(again.ok && again.feedback).toMatchObject({ rating: 4, tags: ["csendes"] });
        expect(store.data.feedback).toHaveLength(1);
        clock += 25 * 3600000;
        expect(await submitFeedback(deps, r.orderId, r.guestKey, { rating: 1, tags: [] })).toMatchObject({ ok: false, error: "blocked" });
        expect((await getMyFeedback(deps, r.orderId, r.guestKey))?.block).toMatch(/már nem módosítható/);
    });
    it("a javaslat soha nem nyilvános; csak a hely személyzete látja", async () => {
        const r = await order();
        await submitFeedback(deps, r.orderId, r.guestKey, { rating: 4, tags: [], comment: "Jó hely", suggestion: "Több ülőhely kellene" });
        const pub = await getVenueFeedback(deps, V);
        expect(JSON.stringify(pub)).not.toContain("ülőhely");
        expect(JSON.stringify(await getPlaceFeedback(deps, "osm-node-1"))).not.toContain("ülőhely");
        expect(await staffFeedbackInbox(deps, stranger, V)).toMatchObject({ ok: false, error: "forbidden" });
        const inbox = await staffFeedbackInbox(deps, staff, V);
        expect(inbox.ok && inbox.value.suggestions.map((s) => s.text)).toEqual(["Több ülőhely kellene"]);
        expect(inbox.ok && inbox.value.unread).toBe(1);
        await staffMarkSuggestionRead(deps, staff, V, r.orderId, true);
        const after = await staffFeedbackInbox(deps, staff, V);
        expect(after.ok && after.value.unread).toBe(0);
        expect((await getMyFeedback(deps, r.orderId, r.guestKey))?.suggestion).toBe("Több ülőhely kellene");
        // a vendég kitörli a javaslatát → eltűnik a személyzettől is
        await submitFeedback(deps, r.orderId, r.guestKey, { rating: 4, tags: [], comment: "Jó hely" });
        const cleared = await staffFeedbackInbox(deps, staff, V);
        expect(cleared.ok && cleared.value.suggestions).toEqual([]);
    });
    it("címke csak két különböző vendég után nyilvános; az ajánlás más vendégek címkéiből jön", async () => {
        const a = await order();
        const b = await order();
        await submitFeedback(deps, a.orderId, a.guestKey, { rating: 5, tags: ["élő zene", "csendes"] });
        expect((await getVenueFeedback(deps, V)).tags).toEqual([]);
        expect((await feedbackTagSuggestions(deps, b.orderId, b.guestKey, "ze", [])).map((t) => t.tag)).toEqual(["élő zene"]);
        expect(await feedbackTagSuggestions(deps, a.orderId, a.guestKey, "", [])).toEqual([]); // a saját címkéit nem ajánlja vissza
        await submitFeedback(deps, b.orderId, b.guestKey, { rating: 4, tags: ["#Élő zene"] });
        const s = await getVenueFeedback(deps, V);
        expect(s).toMatchObject({ count: 2, average: 4.5, tags: [{ tag: "élő zene", count: 2 }] });
        const inbox = await staffFeedbackInbox(deps, staff, V);
        expect(inbox.ok && inbox.value.allTags.map((t) => t.tag)).toEqual(["élő zene", "csendes"]);
    });
    it("a térképes adatlap a helyhez kötött rendelési hely véleményeit kapja; más helynél nincs semmi", async () => {
        const r = await order();
        await submitFeedback(deps, r.orderId, r.guestKey, { rating: 5, tags: [], comment: "Remek fröccs" });
        const pf = await getPlaceFeedback(deps, "osm-node-1");
        expect(pf).toHaveLength(1);
        expect(pf[0]).toMatchObject({ venueId: V, demo: true, summary: { count: 1, latest: [{ comment: "Remek fröccs" }] } });
        expect(await getPlaceFeedback(deps, "osm-node-999")).toEqual([]);
    });
    it("tiltott tartalom (telefonszám) nem kerül be", async () => {
        const r = await order();
        expect(await submitFeedback(deps, r.orderId, r.guestKey, { rating: 5, tags: [], comment: "hívj: +36 30 123 4567" })).toMatchObject({ ok: false, error: "invalid" });
        expect(store.data.feedback).toEqual([]);
    });
});
