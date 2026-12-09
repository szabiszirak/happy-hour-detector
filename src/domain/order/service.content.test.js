// Promóciós kód, ár-eltérés, visszalépés a fizetésből, kínálat-szerkesztés és azonnali szinkron.
import { beforeEach, describe, expect, it } from "vitest";
import { cancelPayment, createOrder, getGuestOrder, handleBarionCallback, quoteCart, resolveTable, staffAct, staffDeleteImage, staffSaveImage, staffSaveMenuItem, staffSavePromoCode, staffSavePromoPost, staffSetOrderingPaused, staffSetItemAvailable, staffSetItemImage, staffSetNoteChips, staffSetPostActive, staffSetPostImage, } from "./service";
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
const token = DEMO_TABLES[0].token;
const V = DEMO_VENUE.id;
const PNG = "data:image/png;base64,iVBORw0KGgo=";
const cart = [{ itemId: "csapolt-vilagos", qty: 2 }, { itemId: "nagyfroccs", qty: 1 }]; // 1980 + 890 = 2870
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
async function addCode(c = {}) {
    const r = await staffSavePromoCode(deps, staff, { venueId: V, code: "nyár 10", kind: "percent", value: 10, scope: { all: true }, active: true, ...c });
    if (!r.ok)
        throw new Error(r.messages.join());
    return r.value;
}
describe("promóciós kód a rendelésben", () => {
    it("a kocsmáros beállítja, a vendég beváltja; a szerver számol, a jutalék a kedvezményes összegből", async () => {
        const c = await addCode();
        expect(c.code).toBe("NYAR10");
        const q = await quoteCart(deps, token, cart, "nyar10");
        expect(q.ok && q.quote).toMatchObject({ listSubtotalHuf: 2870, discountHuf: 287, subtotalHuf: 2583, promo: { code: "NYAR10" } });
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, promoCode: "NYAR10", expectedTotalHuf: 2583 });
        expect(r).toMatchObject({ ok: true, totalHuf: 2583 });
        const o = store.data.orders[0];
        expect(o).toMatchObject({ listSubtotalHuf: 2870, discountHuf: 287, subtotalHuf: 2583, fee: { baseHuf: 2583, platformCommissionHuf: 77 } });
        expect(barion.data.payments[0].request.Transactions[0].Total).toBe(2583);
    });
    it("csak a kiválasztott italra, fix összeggel", async () => {
        await addCode({ code: "FROCCS200", kind: "amount", value: 200, scope: { all: false, itemIds: ["nagyfroccs"] } });
        const q = await quoteCart(deps, token, cart, "froccs200");
        expect(q.ok && q.quote.lines.map((l) => l.discountHuf ?? 0)).toEqual([0, 200]);
    });
    it("hibás / lejárt / elhasznált kód: érthető hiba, nincs rendelés", async () => {
        expect(await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, promoCode: "NINCS" })).toMatchObject({ ok: false, error: "bad_code", codeError: "unknown" });
        await addCode({ code: "LEJART", endsAt: 5 });
        expect(await quoteCart(deps, token, cart, "LEJART")).toMatchObject({ ok: false, codeError: "expired" });
        await addCode({ code: "MAX1", maxUses: 1 });
        expect(store.data.orders).toHaveLength(0);
    });
    it("a felhasználás csak kifizetéskor számít; a korlát után a kód nem használható", async () => {
        const c = await addCode({ code: "MAX1", maxUses: 1 });
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, promoCode: "MAX1" });
        if (!r.ok)
            throw new Error(r.error);
        expect(store.data.codes[0].usedCount).toBe(0);
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        await handleBarionCallback(deps, { PaymentId: pid });
        await handleBarionCallback(deps, { PaymentId: pid }); // ismételt értesítés nem számol duplán
        expect(store.data.codes.find((x) => x.id === c.id).usedCount).toBe(1);
        expect(await quoteCart(deps, token, cart, "MAX1")).toMatchObject({ ok: false, codeError: "used_up" });
    });
    it("a kliens nem írhatja át a felhasználásszámot; azonos kód kétszer nem lehet", async () => {
        const c = await addCode();
        store.data.codes[0].usedCount = 7;
        const r = await staffSavePromoCode(deps, staff, { id: c.id, venueId: V, code: "NYAR10", kind: "percent", value: 15, scope: { all: true }, active: true, usedCount: 0 });
        expect(r.ok && r.value.usedCount).toBe(7);
        expect(await staffSavePromoCode(deps, staff, { venueId: V, code: "nyar10", kind: "amount", value: 100, scope: { all: true }, active: true })).toMatchObject({ ok: false, error: "invalid" });
    });
    it("részleges visszatérítés kedvezményes sorra: csak a ténylegesen fizetett rész jár vissza", async () => {
        await addCode();
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, promoCode: "NYAR10" });
        if (!r.ok)
            throw new Error(r.error);
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        await handleBarionCallback(deps, { PaymentId: pid });
        const x = await staffAct(deps, staff, r.orderId, { kind: "reject", reason: "Elfogyott", itemIds: ["nagyfroccs"] });
        expect(x.ok).toBe(true);
        expect(barion.data.payments[0].refunded).toBe(890 - 89); // a fröccs kedvezményes ára
    });
});
describe("ár-eltérés fizetés előtt", () => {
    it("ha a kocsmáros közben árat módosított, nincs fizetés – új végösszeg, újra jóváhagyás", async () => {
        const before = await quoteCart(deps, token, cart);
        expect(before.ok && before.quote.subtotalHuf).toBe(2870);
        const item = store.data.menu.find((m) => m.id === "nagyfroccs");
        await staffSaveMenuItem(deps, staff, { ...item, priceHuf: 990 });
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, expectedTotalHuf: 2870 });
        expect(r).toMatchObject({ ok: false, error: "price_changed", newTotalHuf: 2970 });
        expect(store.data.orders).toHaveLength(0);
        expect(barion.data.payments).toHaveLength(0);
        expect(await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, expectedTotalHuf: 2970 })).toMatchObject({ ok: true });
    });
});
describe("visszalépés a fizetésből", () => {
    it("megszakítja a rendelést; ha utána mégis befut a pénz, kézi ellenőrzésre kerül (nem vész el)", async () => {
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error(r.error);
        expect(await cancelPayment(deps, r.orderId, r.guestKey)).toBe("payment_failed");
        expect(await cancelPayment(deps, r.orderId, "rosszkulcsxxxxxxxxxxxx")).toBeNull();
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        await handleBarionCallback(deps, { PaymentId: pid });
        expect(store.data.orders[0].status).toBe("attention");
        const x = await staffAct(deps, staff, r.orderId, { kind: "reject", reason: "Lemondott, mégis fizetett" });
        expect(x.ok && x.order.status).toBe("refunded");
    });
    it("ha közben már fizetett, a visszalépés nem bírálja felül", async () => {
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error(r.error);
        barion.complete(store.data.orders[0].payment.barionPaymentId, "Succeeded");
        expect(await cancelPayment(deps, r.orderId, r.guestKey)).toBe("paid");
        expect((await getGuestOrder(deps, r.orderId, r.guestKey))?.status).toBe("paid");
    });
});
describe("kínálat-szerkesztés → azonnal a vendégnél", () => {
    it("kép + akció-poszt mentése után a vendég étlapja rögtön mutatja; a kódokat nem adjuk ki", async () => {
        const img = await staffSaveImage(deps, staff, { venueId: V, src: PNG, width: 800, height: 600, mime: "image/webp", bytes: 1000, alt: "Happy hour sör" });
        expect(img.ok).toBe(true);
        if (!img.ok)
            return;
        const post = await staffSavePromoPost(deps, staff, { venueId: V, imageId: img.value.id, title: "Happy hour 17–19", caption: "Minden csapolt sör", itemIds: ["csapolt-vilagos"], active: true });
        expect(post.ok).toBe(true);
        await staffSaveMenuItem(deps, staff, { ...store.data.menu[0], imageId: img.value.id, priceHuf: 890 });
        await addCode();
        const info = await resolveTable(deps, token);
        expect(info?.posts.map((p) => p.title)).toEqual(["Happy hour 17–19"]);
        expect(info?.images.map((i) => i.id)).toEqual([img.value.id]);
        expect(info?.menu[0]).toMatchObject({ imageId: img.value.id, priceHuf: 890 });
        expect(info?.hasCodes).toBe(true);
        expect(JSON.stringify(info)).not.toContain("NYAR10");
    });
    it("kép törlése: lekerül a tételről, a hozzá tartozó poszt elrejtve", async () => {
        const img = await staffSaveImage(deps, staff, { venueId: V, src: PNG, width: 800, height: 600, mime: "image/webp", bytes: 1000, alt: "" });
        if (!img.ok)
            throw new Error();
        await staffSaveMenuItem(deps, staff, { ...store.data.menu[0], imageId: img.value.id });
        await staffSavePromoPost(deps, staff, { venueId: V, imageId: img.value.id, title: "Akció", itemIds: [], active: true });
        await staffDeleteImage(deps, staff, V, img.value.id);
        const info = await resolveTable(deps, token);
        expect(info?.menu[0].imageId).toBeUndefined();
        expect(info?.posts).toEqual([]);
        expect(info?.images).toEqual([]);
    });
    it("hibás adat és idegen hely: elutasítva", async () => {
        expect(await staffSaveImage(deps, staff, { venueId: V, src: "https://kulso.hu/a.jpg", width: 800, height: 600, mime: "image/webp", bytes: 1000, alt: "" })).toMatchObject({ ok: false, error: "invalid" });
        expect(await staffSaveMenuItem(deps, stranger, { ...store.data.menu[0] })).toMatchObject({ ok: false, error: "forbidden" });
        expect(await staffSaveMenuItem(deps, staff, { ...store.data.menu[0], priceHuf: 0 })).toMatchObject({ ok: false, error: "invalid" });
        expect(await staffSavePromoPost(deps, staff, { venueId: V, imageId: "nincs", title: "Akció", itemIds: [], active: true })).toMatchObject({ ok: false, error: "invalid" });
        expect(await staffSetOrderingPaused(deps, stranger, V, true)).toMatchObject({ ok: false, error: "forbidden" });
    });
    it("új tétel a kocsmárostól azonnal rendelhető, a saját árán", async () => {
        const r = await staffSaveMenuItem(deps, staff, { venueId: V, name: "Házi sör", category: "beer", priceHuf: 1450, volume: "0,5 l", available: true });
        if (!r.ok)
            throw new Error();
        const q = await quoteCart(deps, token, [{ itemId: r.value.id, qty: 2 }]);
        expect(q.ok && q.quote.subtotalHuf).toBe(2900);
    });
});
describe("gyors műveletek a pultnak", () => {
    async function withImage() {
        const img = await staffSaveImage(deps, staff, { venueId: V, src: PNG, width: 800, height: 600, mime: "image/webp", bytes: 1000, alt: "x" });
        if (!img.ok)
            throw new Error();
        return img.value.id;
    }
    it("elfogyott / elérhető: azonnal a vendég étlapján, és a fizetett rendelésbe sem kerülhet", async () => {
        expect((await staffSetItemAvailable(deps, staff, V, "nagyfroccs", false)).ok).toBe(true);
        expect((await resolveTable(deps, token))?.menu.find((m) => m.id === "nagyfroccs")?.available).toBe(false);
        expect(await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true })).toMatchObject({ ok: false, error: "bad_cart" });
        await staffSetItemAvailable(deps, staff, V, "nagyfroccs", true);
        expect((await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true })).ok).toBe(true);
        expect(await staffSetItemAvailable(deps, stranger, V, "nagyfroccs", false)).toMatchObject({ ok: false, error: "forbidden" });
        expect(await staffSetItemAvailable(deps, staff, V, "nincs", false)).toMatchObject({ ok: false, error: "invalid" });
    });
    it("kép eltávolítása italról: a kép a képtárban marad, a vendég tartalék csempét lát", async () => {
        const id = await withImage();
        await staffSetItemImage(deps, staff, V, "szoda", id);
        expect((await resolveTable(deps, token))?.menu.find((m) => m.id === "szoda")?.imageId).toBe(id);
        const r = await staffSetItemImage(deps, staff, V, "szoda", null);
        expect(r.ok && "imageId" in r.value).toBe(false);
        const info = await resolveTable(deps, token);
        expect(info?.menu.find((m) => m.id === "szoda")?.imageId).toBeUndefined();
        expect(info?.images.map((i) => i.id)).toEqual([id]);
        expect(await staffSetItemImage(deps, staff, V, "szoda", "nincs-ilyen")).toMatchObject({ ok: false, error: "invalid" });
    });
    it("kép eltávolítása akcióról: az akció rejtett lesz; kép nélkül nem kapcsolható be; új képpel igen", async () => {
        const id = await withImage();
        const p = await staffSavePromoPost(deps, staff, { venueId: V, imageId: id, title: "Happy hour", itemIds: [], active: true });
        if (!p.ok)
            throw new Error();
        const removed = await staffSetPostImage(deps, staff, V, p.value.id, null);
        expect(removed.ok && removed.value).toMatchObject({ active: false });
        expect(removed.ok && "imageId" in removed.value).toBe(false);
        expect((await resolveTable(deps, token))?.posts).toEqual([]);
        expect(await staffSetPostActive(deps, staff, V, p.value.id, true)).toMatchObject({ ok: false, error: "invalid" });
        await staffSetPostImage(deps, staff, V, p.value.id, id);
        expect((await staffSetPostActive(deps, staff, V, p.value.id, true)).ok).toBe(true);
        expect((await resolveTable(deps, token))?.posts).toHaveLength(1);
        expect((await staffSetPostActive(deps, staff, V, p.value.id, false)).ok).toBe(true);
        expect((await resolveTable(deps, token))?.posts).toHaveLength(0);
    });
    it("törlés a képtárból: lekerül az akcióról is (rejtett, kép nélkül)", async () => {
        const id = await withImage();
        const p = await staffSavePromoPost(deps, staff, { venueId: V, imageId: id, title: "Akció", itemIds: [], active: true });
        if (!p.ok)
            throw new Error();
        await staffDeleteImage(deps, staff, V, id);
        const saved = store.data.posts.find((x) => x.id === p.value.id);
        expect(saved.active).toBe(false);
        expect(saved.imageId).toBeUndefined();
    });
    it("gyorsválasztók: a kocsmáros beállítja, a vendég étlapja azonnal ezt kapja", async () => {
        expect((await resolveTable(deps, token))?.noteChips.cocktail).toContain("Jéggel");
        const r = await staffSetNoteChips(deps, staff, V, { cocktail: ["  Extra  menta ", "Jéggel"], beer: [] });
        expect(r.ok && r.value).toEqual({ cocktail: ["Extra menta", "Jéggel"], beer: [] });
        const info = await resolveTable(deps, token);
        expect(info?.noteChips.cocktail).toEqual(["Extra menta", "Jéggel"]);
        expect(info?.noteChips.beer).toEqual([]);
        expect(info?.noteChips.soft).toContain("Szívószál nélkül");
        expect(await staffSetNoteChips(deps, staff, V, { cocktail: ["Jéggel", "jéggel"] })).toMatchObject({ ok: false, error: "invalid" });
        expect(await staffSetNoteChips(deps, stranger, V, { beer: [] })).toMatchObject({ ok: false, error: "forbidden" });
    });
    it("a vendég az állapotoldalon látja az idővonalat és a pult indoklását", async () => {
        const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true });
        if (!r.ok)
            throw new Error();
        const pid = store.data.orders[0].payment.barionPaymentId;
        barion.complete(pid, "Succeeded");
        await handleBarionCallback(deps, { PaymentId: pid });
        await staffAct(deps, staff, r.orderId, { kind: "reject", reason: "Elfogyott a sör" });
        const v = await getGuestOrder(deps, r.orderId, r.guestKey);
        expect(v?.timeline.map((t) => t.status)).toEqual(["pending_payment", "paid", "rejected", "refund_pending", "refunded"]);
        expect(v?.timeline.find((t) => t.status === "rejected")?.note).toBe("Elfogyott a sör");
    });
});
