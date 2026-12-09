// Barion-szimulátor a tesztekhez és a demóhoz. NEM valódi fizetés: semmilyen pénz nem mozog.
// Ugyanazt a portot valósítja meg, mint az éles HTTP-adapter, így a szerveroldali logika változatlanul fut.
import { tx } from "../../domain/text";
import type { PaymentStartRequest, PaymentState, RefundRequest } from "../../domain/order/barion";
import type { BarionPort } from "../../domain/order/service";

export interface FakePayment {
  id: string;
  request: PaymentStartRequest;
  status: string;
  transactionId: string;
  refunded: number;
  /** Teszthez: hamis összeg / kedvezményezett a Payment/State válaszban. */
  tamper?: { total?: number; payee?: string };
}

export interface FakeBarionData {
  payments: FakePayment[];
  seq: number;
  /** Teszthez / demóhoz: a következő visszatérítés hibával térjen vissza. */
  failNextRefund?: string;
}

export const emptyFakeBarion = (): FakeBarionData => ({ payments: [], seq: 0 });

const hex32 = (n: number, salt: string) => {
  let h = 2166136261 ^ n;
  let out = "";
  for (let i = 0; out.length < 32; i++) {
    h = Math.imul(h ^ (salt.charCodeAt(i % salt.length) + i), 16777619) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return out.slice(0, 32);
};

export function fakeBarion(data: FakeBarionData, gatewayBase = "#/barion-szimulator/", onChange?: () => void): BarionPort & {
  data: FakeBarionData;
  /** A „vendég” fizet / megszakít a szimulált fizetőoldalon. */
  complete(paymentId: string, outcome: "Succeeded" | "Canceled" | "Expired"): void;
} {
  const find = (id: string) => {
    const p = data.payments.find((x) => x.id === id);
    if (!p) throw new Error(tx("Ismeretlen fizetés."));
    return p;
  };
  return {
    data,
    async startPayment(request) {
      if (request.Transactions.some((t) => t.Total <= 0)) throw new Error(tx("Érvénytelen összeg."));
      data.seq++;
      const id = hex32(data.seq, request.PaymentRequestId);
      data.payments.push({ id, request: JSON.parse(JSON.stringify(request)), status: "Prepared", transactionId: hex32(data.seq + 1000, "tx" + id), refunded: 0 });
      onChange?.();
      return { PaymentId: id, GatewayUrl: `${gatewayBase}${id}` };
    },
    async getPaymentState(paymentId): Promise<PaymentState> {
      const p = find(paymentId);
      const t = p.request.Transactions[0];
      return {
        PaymentId: p.id,
        PaymentRequestId: p.request.PaymentRequestId,
        Status: p.status,
        Currency: p.request.Currency,
        Total: p.tamper?.total ?? t.Total,
        Transactions: [{ TransactionId: p.transactionId, POSTransactionId: t.POSTransactionId, Payee: p.tamper?.payee ?? t.Payee, Total: p.tamper?.total ?? t.Total, Status: p.status }],
      };
    },
    async refund(req: RefundRequest) {
      if (data.failNextRefund) {
        const error = data.failNextRefund;
        delete data.failNextRefund;
        onChange?.();
        return { ok: false as const, error };
      }
      const p = find(req.PaymentId);
      if (p.status !== "Succeeded") return { ok: false as const, error: tx("Csak sikeres fizetés téríthető vissza.") };
      const amount = req.TransactionsToRefund.reduce((s, t) => s + t.AmountToRefund, 0);
      if (p.refunded + amount > p.request.Transactions[0].Total) return { ok: false as const, error: tx("A visszatérítés több lenne, mint a befizetett összeg.") };
      p.refunded += amount;
      onChange?.();
      return { ok: true as const };
    },
    complete(paymentId, outcome) {
      const p = find(paymentId);
      if (p.status === "Prepared" || p.status === "Started") p.status = outcome;
      onChange?.();
    },
  };
}
