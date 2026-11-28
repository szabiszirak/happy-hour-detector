// Éles Barion-adapter (HTTP). A POSKey Secret Managerből jön, soha nem kerül a kliensbe vagy a repóba.
// Végpontok (docs.barion.com): POST /v2/Payment/Start, GET /v4/payment/{id}/paymentstate (x-pos-key fejléc),
// POST /v2/Payment/Refund. Élesítés előtt a Barion tesztkörnyezetében (api.test.barion.com) végig kell próbálni.
import type { PaymentStartRequest, PaymentState, RefundRequest } from "../../src/domain/order/barion";
import type { BarionPort } from "../../src/domain/order/service";

export const BARION_BASE = { test: "https://api.test.barion.com", live: "https://api.barion.com" } as const;

interface BarionError {
  Title?: string;
  Description?: string;
  ErrorCode?: string;
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const body = (await res.json().catch(() => ({}))) as T & { Errors?: BarionError[] };
  if (!res.ok || (body.Errors && body.Errors.length)) {
    const e = body.Errors?.[0];
    throw new Error(`Barion ${res.status}: ${e?.ErrorCode ?? ""} ${e?.Title ?? ""}`.trim());
  }
  return body;
}

export function barionHttp(env: keyof typeof BARION_BASE, posKey: string): BarionPort {
  const base = BARION_BASE[env];
  const json = { "content-type": "application/json" };
  return {
    async startPayment(req: PaymentStartRequest) {
      const r = await call<{ PaymentId: string; GatewayUrl: string }>(`${base}/v2/Payment/Start`, {
        method: "POST",
        headers: json,
        body: JSON.stringify({ POSKey: posKey, ...req }),
      });
      return { PaymentId: r.PaymentId, GatewayUrl: r.GatewayUrl };
    },
    async getPaymentState(paymentId: string): Promise<PaymentState> {
      return call<PaymentState>(`${base}/v4/payment/${encodeURIComponent(paymentId)}/paymentstate`, {
        method: "GET",
        headers: { "x-pos-key": posKey },
      });
    },
    async refund(req: RefundRequest) {
      try {
        await call(`${base}/v2/Payment/Refund`, { method: "POST", headers: json, body: JSON.stringify({ POSKey: posKey, ...req }) });
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
      }
    },
  };
}
