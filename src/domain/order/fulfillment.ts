// Rendelési átfutási idő: a fizetés szerveroldali igazolásától (ekkor jelenik meg a pulton)
// a „Kész” gombig. A mezőket csak a szerver írja (az állapotgép átmeneteivel együtt); a vendég nem látja.
import { tx } from "../text";
import type { Order, OrderStatus, TimelineEntry } from "./types";

export interface FulfillmentTiming {
  /** A fizetést a szerver igazolta → megjelent a pulton. Itt indul a mérés. */
  startedAt: number;
  /** „Elfogad” */
  acceptedAt?: number;
  /** „Kész” – itt áll meg a mérés. */
  readyAt?: number;
  /** „Kihozva” (külön adat, az átfutási időbe nem számít bele). */
  servedAt?: number;
  /** A mérés vége: „Kész” vagy (teljes) elutasítás. */
  endedAt?: number;
  outcome?: "completed" | "rejected";
  /** endedAt − startedAt, rögzítve; soha nem negatív. */
  durationMs?: number;
  /** Ha a záró időpont a kezdő elé esett (óraeltérés), a durationMs 0 és ez jelzi. */
  clockSkew?: boolean;
  /** Hányszor vonta vissza a pult a „Kész”-t (a mérés az eredeti kezdéstől fut tovább). */
  reopened?: number;
}

type Timed = { fulfillment?: FulfillmentTiming };

/** Az átmenethez tartozó időmérési frissítés. Csak még üres mezőt tölt ki – ismételt lépés nem írja felül. */
export function applyTiming(prev: FulfillmentTiming | undefined, to: OrderStatus, at: number): FulfillmentTiming | undefined {
  if (to === "paid") {
    if (prev?.startedAt === undefined) return { startedAt: at };
    if (prev.endedAt === undefined) return prev;
    // visszavonás: a mérés újra fut az eredeti kezdéstől; a lezárás adatai törlődnek
    const { startedAt, acceptedAt } = prev;
    return { startedAt, ...(acceptedAt !== undefined ? { acceptedAt } : {}), reopened: (prev.reopened ?? 0) + 1 };
  }
  if (!prev) return prev; // fizetés nélkül nincs mérés
  if (to === "accepted") return prev.acceptedAt !== undefined ? prev : { ...prev, acceptedAt: at };
  if (to === "ready") return prev.endedAt !== undefined ? prev : { ...prev, readyAt: at, ...close(prev.startedAt, at, "completed") };
  if (to === "served") return prev.servedAt !== undefined ? prev : { ...prev, servedAt: at };
  if (to === "rejected") return prev.endedAt !== undefined ? prev : { ...prev, ...close(prev.startedAt, at, "rejected") };
  return prev;
}

function close(start: number, end: number, outcome: "completed" | "rejected"): Partial<FulfillmentTiming> {
  const raw = end - start;
  return { endedAt: end, outcome, durationMs: Math.max(0, raw), ...(raw < 0 ? { clockSkew: true } : {}) };
}

/** Régi (mérés előtti) rendelésnél az eseménynaplóból számolja vissza ugyanezt. */
export function timingFromTimeline(timeline: Pick<TimelineEntry, "status" | "at">[]): FulfillmentTiming | undefined {
  let f: FulfillmentTiming | undefined;
  for (const e of [...timeline].sort((a, b) => a.at - b.at)) f = applyTiming(f, e.status, e.at);
  return f;
}

export function fulfillmentOf(order: Timed & Pick<Order, "timeline">): FulfillmentTiming | undefined {
  return order.fulfillment ?? timingFromTimeline(order.timeline);
}

/** Eltelt idő: lezárt mérésnél a rögzített érték, folyamatban lévőnél a kezdés óta (újratöltés után is pontos). */
export function elapsedMs(f: FulfillmentTiming | undefined, now: number): number | null {
  if (!f) return null;
  if (f.endedAt !== undefined) return f.durationMs ?? Math.max(0, f.endedAt - f.startedAt);
  return Math.max(0, now - f.startedAt);
}

export const isTimingRunning = (f: FulfillmentTiming | undefined) => !!f && f.endedAt === undefined;

/** Részidők (ms), ahol értelmezhető. */
export function phaseDurations(f: FulfillmentTiming): { waitMs?: number; prepMs?: number; deliveryMs?: number } {
  const d = (a?: number, b?: number) => (a !== undefined && b !== undefined ? Math.max(0, b - a) : undefined);
  return { waitMs: d(f.startedAt, f.acceptedAt), prepMs: d(f.acceptedAt, f.readyAt), deliveryMs: d(f.readyAt, f.servedAt) };
}

/** „8 p 16 mp”, „45 mp”, „1 ó 5 p” */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} mp`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} p ${s % 60} mp` : `${m} p`;
  const h = Math.floor(m / 60);
  return m % 60 ? tx("{h} ó {p1} p", { h, p1: m % 60 }) : tx("{h} ó", { h });
}

/** Számláló: „4:12”, „1:04:12” */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
