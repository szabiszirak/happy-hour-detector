import { describe, expect, it } from "vitest";
import { buildPaymentStart, buildRefund, checkPaymentState, nextStatusFromPayment, outcomeOf, paymentIdFromCallback, BARION_STATUSES } from "./barion";
const venue = { id: "v", name: "Demó", demo: true, barionPayee: "Kocsma@Example.invalid", payeeVerified: true, fee: { kind: "commission", bps: 300 }, status: "active", orderingPaused: false };
const cfg = { platformPayee: "platform@example.invalid", redirectBaseUrl: "https://app.example/#/rendeles", callbackUrl: "https://api.example/barionCallback" };
const order = {
    id: "o_1",
    venueId: "v",
    tableId: "t",
    tableLabel: "1-es asztal",
    lines: [{ itemId: "sor", name: "Sör", volume: "0,5 l", unitPriceHuf: 990, qty: 2, note: "hideg", lineTotalHuf: 1980 }],
    listSubtotalHuf: 1980,
    discountHuf: 0,
    subtotalHuf: 1980,
    tipHuf: 200,
    totalHuf: 2180,
    fee: { baseHuf: 1980, platformCommissionHuf: 59, venueNetHuf: 2121 },
    status: "pending_payment",
    pickupCode: "A7K",
    guestKeyHash: "h",
    ageConfirmed: true,
    payment: { barionPaymentId: "c2283b509e424b729cabca6437079d6e" },
    refunds: [],
    timeline: [],
    createdAt: 0,
    updatedAt: 0,
};
const okState = (o = {}) => ({
    PaymentId: "c2283b509e424b729cabca6437079d6e",
    PaymentRequestId: "o_1",
    Status: "Succeeded",
    Currency: "HUF",
    Total: 2180,
    Transactions: [{ TransactionId: "tx1", POSTransactionId: "o_1-T1", Payee: "kocsma@example.invalid", Total: 2180 }],
    ...o,
});
describe("Payment/Start", () => {
    it("a pénz a kocsmáé, a jutalék payee transaction a platformnak; a borravaló külön tétel", () => {
        const r = buildPaymentStart(order, venue, cfg);
        expect(r).toMatchObject({ PaymentType: "Immediate", GuestCheckOut: true, Currency: "HUF", Locale: "hu-HU", PaymentRequestId: "o_1", PaymentWindow: "0.00:15:00" });
        expect(r.RedirectUrl).toBe("https://app.example/#/rendeles?order=o_1");
        const t = r.Transactions[0];
        expect(t).toMatchObject({ Payee: "Kocsma@Example.invalid", Total: 2180, POSTransactionId: "o_1-T1" });
        expect(t.Items.map((i) => [i.Name, i.ItemTotal])).toEqual([["Sör", 1980], ["Borravaló", 200]]);
        expect(t.Items.reduce((s, i) => s + i.ItemTotal, 0)).toBe(t.Total);
        expect(t.PayeeTransactions).toEqual([{ POSTransactionId: "o_1-C1", Payee: "platform@example.invalid", Total: 59, Comment: "Scan & Sip jutalék" }]);
        expect(JSON.stringify(r)).not.toMatch(/POSKey/); // titok nem kerül a domainbe
    });
    it("havidíjas modellnél nincs jutalék-tranzakció; ellenőrizetlen kedvezményezettnél nincs fizetés", () => {
        expect(buildPaymentStart({ ...order, fee: { ...order.fee, platformCommissionHuf: 0 } }, venue, cfg).Transactions[0].PayeeTransactions).toEqual([]);
        expect(() => buildPaymentStart(order, { ...venue, payeeVerified: false }, cfg)).toThrow();
        expect(() => buildPaymentStart({ ...order, status: "paid" }, venue, cfg)).toThrow();
    });
});
describe("kedvezményes tételek", () => {
    it("a tételösszegek pontosan a végösszeget adják; a leírásban a kód", () => {
        const disc = {
            ...order,
            lines: [
                { itemId: "sor", name: "Sör", unitPriceHuf: 990, qty: 3, discountHuf: 297, lineTotalHuf: 2673 },
                { itemId: "szoda", name: "Szóda", unitPriceHuf: 250, qty: 1, lineTotalHuf: 250 },
            ],
            listSubtotalHuf: 3220,
            discountHuf: 297,
            promo: { codeId: "c1", code: "NYAR10", kind: "percent", value: 10 },
            subtotalHuf: 2923,
            tipHuf: 0,
            totalHuf: 2923,
            fee: { baseHuf: 2923, platformCommissionHuf: 88, venueNetHuf: 2835 },
        };
        const items = buildPaymentStart(disc, venue, cfg).Transactions[0].Items;
        expect(items[0]).toMatchObject({ Quantity: 3, UnitPrice: 891, ItemTotal: 2673 });
        expect(items[0].Description).toMatch(/NYAR10.*297 Ft/);
        expect(items.reduce((s, i) => s + i.ItemTotal, 0)).toBe(2923);
    });
});
describe("állapot-leképezés és egyezés", () => {
    it("minden Barion-állapot le van képezve", () => {
        expect(BARION_STATUSES.map(outcomeOf)).toEqual(["pending", "pending", "pending", "pending", "unexpected", "unexpected", "failed", "succeeded", "failed", "unexpected", "expired"]);
    });
    it("sikeres, egyező fizetés → paid", () => {
        const c = checkPaymentState(order, venue, okState());
        expect(c).toEqual({ ok: true, outcome: "succeeded", transactionId: "tx1" });
        expect(nextStatusFromPayment("pending_payment", c)).toBe("paid");
    });
    it("eltérő összeg / kedvezményezett / pénznem / rendelés → kézi ellenőrzés, NEM paid", () => {
        for (const bad of [
            okState({ Total: 1 }),
            okState({ Currency: "EUR" }),
            okState({ PaymentRequestId: "o_2" }),
            okState({ Transactions: [{ TransactionId: "tx1", POSTransactionId: "o_1-T1", Payee: "csalo@example.invalid", Total: 2180 }] }),
            okState({ Transactions: [] }),
            okState({ PaymentId: "ffffffffffffffffffffffffffffffff" }),
            okState({ Status: "Hacked" }),
        ]) {
            const c = checkPaymentState(order, venue, bad);
            expect(c.ok).toBe(false);
            expect(nextStatusFromPayment("pending_payment", c)).toBe("attention");
        }
    });
    it("idempotens: már feldolgozott rendelésnél nincs újabb átmenet", () => {
        const c = checkPaymentState(order, venue, okState());
        for (const s of ["paid", "accepted", "served", "refunded"])
            expect(nextStatusFromPayment(s, c)).toBeNull();
        expect(nextStatusFromPayment("pending_payment", checkPaymentState(order, venue, okState({ Status: "Started" })))).toBeNull();
        expect(nextStatusFromPayment("pending_payment", checkPaymentState(order, venue, okState({ Status: "Canceled" })))).toBe("payment_failed");
        expect(nextStatusFromPayment("pending_payment", checkPaymentState(order, venue, okState({ Status: "Expired" })))).toBe("expired");
        expect(nextStatusFromPayment("attention", c)).toBe("paid");
        // visszalépett vendég / lejárt rendelés, mégis megjött a pénz → kézi ellenőrzés, nem vész el
        expect(nextStatusFromPayment("payment_failed", c)).toBe("attention");
        expect(nextStatusFromPayment("expired", c)).toBe("attention");
        expect(nextStatusFromPayment("payment_failed", checkPaymentState(order, venue, okState({ Status: "Canceled" })))).toBeNull();
    });
});
describe("callback és visszatérítés", () => {
    it("a callbackből csak egy érvényes PaymentId-t olvas ki", () => {
        expect(paymentIdFromCallback({ PaymentId: "C2283B50-9E42-4B72-9CAB-CA6437079D6E" })).toBe("c2283b509e424b729cabca6437079d6e");
        expect(paymentIdFromCallback(undefined, { paymentId: "c2283b509e424b729cabca6437079d6e" })).toBe("c2283b509e424b729cabca6437079d6e");
        expect(paymentIdFromCallback({ PaymentId: "x' OR 1=1" })).toBeNull();
        expect(paymentIdFromCallback({ Status: "Succeeded" })).toBeNull();
    });
    it("visszatérítés csak ismert tranzakcióra, a befizetett összegen belül", () => {
        const paid = { ...order, status: "rejected", payment: { ...order.payment, barionTransactionId: "tx1" } };
        expect(buildRefund(paid, 2180, "elfogyott").TransactionsToRefund[0]).toEqual({ TransactionId: "tx1", POSTransactionId: "o_1-T1", AmountToRefund: 2180, Comment: "elfogyott" });
        expect(() => buildRefund(paid, 2181, "x")).toThrow();
        expect(() => buildRefund(paid, 0, "x")).toThrow();
        expect(() => buildRefund(order, 100, "x")).toThrow();
    });
});
