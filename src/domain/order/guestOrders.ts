// A vendég saját rendelései: előző rendelés ismétlése, élő állapot-lépések, aktív rendelés.
import { tx } from "../text";
import type { CartNotice } from "./cartPersist";
import { MAX_QTY } from "./cartOps";
import type { CartLine, MenuItem, OrderLine, OrderStatus, TimelineEntry } from "./types";

/** Ismételhető: ténylegesen kifizetett (és nem teljesen visszatérített) rendelés. */
export const REPEATABLE: readonly OrderStatus[] = ["paid", "accepted", "ready", "served"];
/** A vendégnek „élő” (követendő) rendelés. */
export const ACTIVE_FOR_GUEST: readonly OrderStatus[] = ["pending_payment", "paid", "accepted", "ready", "attention", "rejected", "refund_pending", "refund_failed"];

export const isRepeatable = (s: OrderStatus) => REPEATABLE.includes(s);
export const isActiveForGuest = (s: OrderStatus) => ACTIVE_FOR_GUEST.includes(s);

/**
 * Előző rendelés a kosárba, a MOSTANI étlap szerint: elfogyott / megszűnt tételt kihagy, árváltozást jelez
 * (a végösszeget úgyis a szerver számolja). A meglévő kosárhoz adja (italonként összevonva, max. 20 db).
 */
export function repeatOrder(cart: readonly CartLine[], prev: readonly Pick<OrderLine, "itemId" | "name" | "qty" | "unitPriceHuf" | "note">[], menu: readonly MenuItem[]): { cart: CartLine[]; added: number; notices: CartNotice[] } {
  const out = cart.map((l) => ({ ...l }));
  const notices: CartNotice[] = [];
  let added = 0;
  for (const p of prev) {
    const m = menu.find((x) => x.id === p.itemId);
    if (!m) {
      notices.push({ kind: "removed", name: p.name, reason: "gone" });
      continue;
    }
    if (!m.available) {
      notices.push({ kind: "removed", name: m.name, reason: "unavailable" });
      continue;
    }
    if (m.priceHuf !== p.unitPriceHuf) notices.push({ kind: "price", name: m.name, from: p.unitPriceHuf, to: m.priceHuf });
    const i = out.findIndex((l) => l.itemId === p.itemId);
    if (i >= 0) {
      const before = out[i].qty;
      out[i].qty = Math.min(MAX_QTY, before + p.qty);
      if (!out[i].note && p.note) out[i].note = p.note;
      added += out[i].qty - before;
    } else {
      out.push({ itemId: p.itemId, qty: Math.min(MAX_QTY, p.qty), ...(p.note ? { note: p.note } : {}) });
      added += Math.min(MAX_QTY, p.qty);
    }
  }
  return { cart: out, added, notices };
}

/** Rövid felsorolás: „2× Csapolt világos, 1× Nagyfröccs és még 2”. */
export function summarizeLines(lines: readonly Pick<OrderLine, "name" | "qty">[], max = 2): string {
  const head = lines.slice(0, max).map((l) => `${l.qty}× ${l.name}`);
  return head.join(", ") + (lines.length > max ? tx(" és még {p0}", { p0: lines.length - max }) : "");
}

export type StepState = "done" | "current" | "todo";
export interface GuestStep {
  key: "paid" | "accepted" | "ready" | "served";
  label: string;
  state: StepState;
  at?: number;
}

const STEPS: { key: GuestStep["key"]; label: string }[] = [
  { key: "paid", label: "Fizetve" },
  { key: "accepted", label: "Készül" },
  { key: "ready", label: "Kész" },
  { key: "served", label: "Kihozva" },
];
const RANK: Partial<Record<OrderStatus, number>> = { pending_payment: -1, paid: 0, accepted: 1, ready: 2, served: 3 };

export interface GuestProgress {
  steps: GuestStep[];
  /** Kitérő ág: sikertelen fizetés, elutasítás, visszatérítés, ellenőrzés – az ok és az időpont. */
  problem?: { status: OrderStatus; at?: number; note?: string };
}

/**
 * Az állapotoldal lépései az idővonal időpontjaival. Az elért lépések „done”, a következő várt lépés „current”
 * (villog), a többi „todo”. Kitérő ágnál (sikertelen fizetés, elutasítás, visszatérítés) nincs „current”, helyette `problem`.
 */
export function guestProgress(status: OrderStatus, timeline: readonly Pick<TimelineEntry, "status" | "at" | "note">[]): GuestProgress {
  const at = (s: OrderStatus) => [...timeline].reverse().find((t) => t.status === s)?.at;
  const rank = RANK[status];
  const reached = rank ?? Math.max(-1, ...timeline.map((t) => RANK[t.status] ?? -1));
  const steps: GuestStep[] = STEPS.map((s, i) => {
    const state: StepState = i <= reached ? "done" : rank !== undefined && i === reached + 1 ? "current" : "todo";
    const t = i <= reached ? at(s.key) : undefined;
    return { ...s, state, ...(t !== undefined ? { at: t } : {}) };
  });
  if (rank !== undefined) return { steps };
  const last = [...timeline].reverse().find((t) => t.status === status);
  const note = [...timeline].reverse().find((t) => t.status === "rejected" && t.note)?.note ?? last?.note;
  return { steps, problem: { status, ...(last ? { at: last.at } : {}), ...(note ? { note } : {}) } };
}

/** „frissítve 12 mp-e” – a vendég lássa, hogy az oldal él. */
export function freshnessText(lastMs: number, now: number): string {
  const s = Math.max(0, Math.round((now - lastMs) / 1000));
  if (s < 5) return tx("épp most frissítve");
  if (s < 60) return tx("frissítve {s} mp-e", { s });
  return tx("frissítve {p0} perce", { p0: Math.floor(s / 60) });
}
