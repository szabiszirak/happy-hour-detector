// Barion-integráció tiszta része: kérés-összeállítás, állapot-leképezés, egyezés-ellenőrzés.
// A hálózati hívás a functions/ adapterben van. Forrás: docs.barion.com (Payment/Start v2, PaymentStatus,
// Payment/Refund v2, Callback mechanism, Payee transactions). A jelölt mezőneveket élesítés előtt a
// Barion tesztkörnyezetében ellenőrizni kell.
import { tx as ttx } from "../text";
/** A Barion PaymentStatus értékei (docs.barion.com/PaymentStatus). */
export const BARION_STATUSES = [
    "Prepared",
    "Started",
    "InProgress",
    "Waiting",
    "Reserved",
    "Authorized",
    "Canceled",
    "Succeeded",
    "Failed",
    "PartiallySucceeded",
    "Expired",
];
export const isBarionStatus = (s) => typeof s === "string" && BARION_STATUSES.includes(s);
/**
 * Azonnali (Immediate) fizetésnél: Succeeded = kifizetve; Canceled/Failed = sikertelen; Expired = lejárt.
 * Reserved/Authorized/PartiallySucceeded azonnali fizetésnél nem fordulhat elő → kézi ellenőrzés.
 */
export function outcomeOf(status) {
    switch (status) {
        case "Prepared":
        case "Started":
        case "InProgress":
        case "Waiting":
            return "pending";
        case "Succeeded":
            return "succeeded";
        case "Canceled":
        case "Failed":
            return "failed";
        case "Expired":
            return "expired";
        default:
            return "unexpected";
    }
}
export const posTransactionId = (orderId) => `${orderId}-T1`;
export const commissionTransactionId = (orderId) => `${orderId}-C1`;
/**
 * A Payment/Start kérés törzse (a POSKey-t az adapter teszi hozzá, a domainbe titok nem kerül).
 * A kedvezményezett (Payee) a KOCSMA Barion-fiókja – a pénz közvetlenül hozzá érkezik;
 * a platform jutaléka a kocsma tranzakciójához kapcsolt payee transaction.
 */
export function buildPaymentStart(order, venue, cfg) {
    if (!venue.barionPayee || !venue.payeeVerified)
        throw new Error(ttx("A helynek nincs ellenőrzött Barion-kedvezményezettje."));
    if (order.status !== "pending_payment")
        throw new Error(ttx("Csak fizetésre váró rendeléshez indítható fizetés."));
    const items = order.lines.map((l) => ({
        Name: l.name.slice(0, 250),
        Description: [l.volume, l.note, l.discountHuf ? ttx("kedvezmény ({p0}): −{discountHuf} Ft", { p0: order.promo?.code ?? "kód", discountHuf: l.discountHuf }) : ""].filter(Boolean).join(" – ").slice(0, 500) || l.name.slice(0, 500),
        Quantity: l.qty,
        Unit: "db",
        // kedvezményes sornál a tényleges egységár (2 tizedesre); a tételösszeg mindig egész forint
        UnitPrice: l.discountHuf ? Math.round((l.lineTotalHuf / l.qty) * 100) / 100 : l.unitPriceHuf,
        ItemTotal: l.lineTotalHuf,
        SKU: l.itemId.slice(0, 100),
    }));
    if (order.tipHuf > 0)
        items.push({ Name: ttx("Borravaló"), Description: ttx("Borravaló a személyzetnek"), Quantity: 1, Unit: "db", UnitPrice: order.tipHuf, ItemTotal: order.tipHuf });
    const commission = order.fee.platformCommissionHuf;
    return {
        PaymentType: "Immediate",
        GuestCheckOut: true,
        FundingSources: ["All"],
        PaymentRequestId: order.id,
        OrderNumber: `${order.pickupCode}-${order.id.slice(-6)}`,
        PaymentWindow: cfg.paymentWindow ?? "0.00:15:00",
        RedirectUrl: `${cfg.redirectBaseUrl}${cfg.redirectBaseUrl.includes("?") ? "&" : "?"}order=${encodeURIComponent(order.id)}`,
        CallbackUrl: cfg.callbackUrl,
        Currency: "HUF",
        Locale: cfg.locale ?? "hu-HU",
        Transactions: [
            {
                POSTransactionId: posTransactionId(order.id),
                Payee: venue.barionPayee,
                Total: order.totalHuf,
                Comment: `${venue.name} – ${order.tableLabel}`,
                Items: items,
                PayeeTransactions: commission > 0
                    ? [{ POSTransactionId: commissionTransactionId(order.id), Payee: cfg.platformPayee, Total: commission, Comment: ttx("Scan & Sip jutalék") }]
                    : [],
            },
        ],
    };
}
/**
 * A Barion-állapot összevetése a rendeléssel. Csak akkor fogadjuk el a fizetést, ha MINDEN egyezik:
 * fizetés-azonosító, rendelés-azonosító, pénznem, végösszeg, kedvezményezett és tranzakció-összeg.
 */
export function checkPaymentState(order, venue, state) {
    if (!order.payment || normalizePaymentId(state.PaymentId ?? "") !== normalizePaymentId(order.payment.barionPaymentId))
        return { ok: false, reason: ttx("Más fizetés-azonosító.") };
    if (state.PaymentRequestId !== order.id)
        return { ok: false, reason: ttx("Más rendelés-azonosító.") };
    if (!isBarionStatus(state.Status))
        return { ok: false, reason: ttx("Ismeretlen Barion-állapot: {Status}", { Status: state.Status }) };
    const outcome = outcomeOf(state.Status);
    if (outcome !== "succeeded")
        return { ok: true, outcome };
    if (state.Currency !== "HUF")
        return { ok: false, reason: ttx("Nem forintos fizetés.") };
    if (state.Total !== order.totalHuf)
        return { ok: false, reason: ttx("Eltérő összeg: {Total} ≠ {totalHuf}", { Total: state.Total, totalHuf: order.totalHuf }) };
    const tx = state.Transactions?.find((t) => t.POSTransactionId === posTransactionId(order.id));
    if (!tx)
        return { ok: false, reason: ttx("Hiányzik a kocsma tranzakciója.") };
    if (!venue.barionPayee || (tx.Payee ?? "").toLowerCase() !== venue.barionPayee.toLowerCase())
        return { ok: false, reason: ttx("Eltérő kedvezményezett.") };
    if (tx.Total !== undefined && tx.Total !== order.totalHuf)
        return { ok: false, reason: ttx("Eltérő tranzakció-összeg.") };
    return { ok: true, outcome, ...(tx.TransactionId ? { transactionId: tx.TransactionId } : {}) };
}
/**
 * Melyik rendelésállapot következik a Barion-állapotból. `null`: nincs teendő (még folyamatban, vagy már
 * feldolgoztuk – idempotens: ugyanaz a callback kétszer nem változtat semmin).
 */
export function nextStatusFromPayment(current, check) {
    // a vendég visszalépett / lejárt, de a pénz mégis megérkezett → kézi ellenőrzés (a pult visszatérítheti)
    if ((current === "payment_failed" || current === "expired") && check.ok && check.outcome === "succeeded")
        return "attention";
    if (current !== "pending_payment" && current !== "attention")
        return null; // már feldolgozva
    if (!check.ok)
        return current === "attention" ? null : "attention";
    switch (check.outcome) {
        case "succeeded":
            return "paid";
        case "failed":
            return "payment_failed";
        case "expired":
            return current === "pending_payment" ? "expired" : "payment_failed";
        case "unexpected":
            return current === "attention" ? null : "attention";
        default:
            return null;
    }
}
/** Barion PaymentId egységes alakja: 32 hexa karakter, kötőjel nélkül, kisbetűvel. */
export const normalizePaymentId = (id) => id.replace(/-/g, "").toLowerCase();
/** A callbackből csak a PaymentId-t vesszük át; minden mást a Payment/State lekérdezés ad. */
export function paymentIdFromCallback(body, query) {
    const pick = (o) => (o && typeof o === "object" ? o.PaymentId ?? o.paymentId : undefined);
    const raw = pick(body) ?? pick(query);
    if (typeof raw !== "string")
        return null;
    const id = normalizePaymentId(raw);
    return /^[0-9a-f]{32}$/.test(id) ? id : null;
}
/** Payment/Refund v2 kérés (csak Succeeded fizetésre). Az AmountToRefund mezőnevet élesítés előtt ellenőrizni. */
export function buildRefund(order, amount, comment) {
    if (!order.payment?.barionTransactionId)
        throw new Error(ttx("Nincs Barion-tranzakció a visszatérítéshez."));
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > order.totalHuf)
        throw new Error(ttx("Érvénytelen visszatérítési összeg."));
    return {
        PaymentId: order.payment.barionPaymentId,
        TransactionsToRefund: [
            { TransactionId: order.payment.barionTransactionId, POSTransactionId: posTransactionId(order.id), AmountToRefund: amount, Comment: comment.slice(0, 200) },
        ],
    };
}
