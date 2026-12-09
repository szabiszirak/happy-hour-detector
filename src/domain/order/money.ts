// Kosár → szerveroldali árazás, borravaló, platform-jutalék, visszatérítési összeg. Minden egész forint.
import { tx } from "../text";
import type { CartLine, FeeBreakdown, FeeModel, Huf, MenuItem, Order, OrderLine } from "./types";

export const CART_LIMITS = {
  maxLines: 30,
  maxQtyPerLine: 20,
  maxNoteLength: 140,
  /** Egy rendelés felső határa (visszaélés, elütés ellen). */
  maxTotalHuf: 300_000,
  /** A borravaló legfeljebb a részösszeg fele lehet. */
  maxTipRatio: 0.5,
} as const;

export type CartError =
  | { code: "empty" }
  | { code: "too_many_lines" }
  | { code: "unknown_item"; itemId: string }
  | { code: "unavailable"; itemId: string }
  | { code: "bad_qty"; itemId: string }
  | { code: "note_too_long"; itemId: string }
  | { code: "duplicate_line"; itemId: string };

export const isHuf = (n: unknown): n is Huf => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** Kerekítés egész forintra, fél felfelé (pozitív számokra). */
export const roundHuf = (x: number): Huf => Math.floor(x + 0.5);

/** A kosár ellenőrzése az étlap alapján. A kliens által küldött árakat figyelmen kívül hagyjuk – árat nem is fogadunk. */
export function validateCart(cart: readonly CartLine[], menu: readonly MenuItem[], venueId: string): CartError[] {
  const errors: CartError[] = [];
  if (!cart.length) return [{ code: "empty" }];
  if (cart.length > CART_LIMITS.maxLines) errors.push({ code: "too_many_lines" });
  const seen = new Set<string>();
  for (const l of cart) {
    const key = `${l.itemId}\u0000${(l.note ?? "").trim()}`;
    if (seen.has(key)) errors.push({ code: "duplicate_line", itemId: l.itemId });
    seen.add(key);
    const item = menu.find((m) => m.id === l.itemId && m.venueId === venueId);
    if (!item) {
      errors.push({ code: "unknown_item", itemId: l.itemId });
      continue;
    }
    if (!item.available) errors.push({ code: "unavailable", itemId: l.itemId });
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > CART_LIMITS.maxQtyPerLine) errors.push({ code: "bad_qty", itemId: l.itemId });
    if ((l.note ?? "").length > CART_LIMITS.maxNoteLength) errors.push({ code: "note_too_long", itemId: l.itemId });
  }
  return errors;
}

/** Sorok árazása az étlap aktuális áraival (pillanatkép a rendelésbe). Előtte validateCart kell. */
export function priceLines(cart: readonly CartLine[], menu: readonly MenuItem[]): OrderLine[] {
  return cart.map((l) => {
    const item = menu.find((m) => m.id === l.itemId);
    if (!item) throw new Error(`unknown item ${l.itemId}`);
    const note = l.note?.trim() || undefined;
    return {
      itemId: item.id,
      name: item.name,
      ...(item.volume ? { volume: item.volume } : {}),
      unitPriceHuf: item.priceHuf,
      qty: l.qty,
      ...(note ? { note } : {}),
      lineTotalHuf: item.priceHuf * l.qty,
    };
  });
}

export const sumLines = (lines: readonly Pick<OrderLine, "lineTotalHuf">[]): Huf => lines.reduce((s, l) => s + l.lineTotalHuf, 0);

/** Borravaló-választó: nincs / 5 / 10 / 15 %, 10 Ft-ra kerekítve. */
export function tipOptions(subtotal: Huf): { percent: number; huf: Huf }[] {
  return [0, 5, 10, 15].map((percent) => ({ percent, huf: Math.round((subtotal * percent) / 100 / 10) * 10 }));
}

export function validateTip(tip: number, subtotal: Huf): string | null {
  if (!isHuf(tip)) return tx("A borravaló egész forint és nem negatív.");
  if (tip > Math.floor(subtotal * CART_LIMITS.maxTipRatio)) return tx("A borravaló legfeljebb a rendelés fele lehet.");
  return null;
}

/** Platform-jutalék a díjmodell szerint. Alap: a tételek összege (borravaló nélkül). */
export function commissionFor(base: Huf, model: FeeModel): Huf {
  if (model.kind === "subscription") return 0;
  let c = roundHuf((base * model.bps) / 10_000);
  if (model.minHuf !== undefined) c = Math.max(c, model.minHuf);
  if (model.maxHuf !== undefined) c = Math.min(c, model.maxHuf);
  return Math.min(c, base);
}

export function feeBreakdown(subtotal: Huf, tip: Huf, model: FeeModel): FeeBreakdown {
  const platformCommissionHuf = commissionFor(subtotal, model);
  return { baseHuf: subtotal, platformCommissionHuf, venueNetHuf: subtotal + tip - platformCommissionHuf };
}

/** A díjmodell egymondatos, vendégnek / kocsmárosnak is érthető leírása. */
export function describeFeeModel(m: FeeModel): string {
  const pct = (bps: number) => `${String(bps / 100).replace(".", ",")}%`;
  const huf = formatHuf;
  const limits = (x: { minHuf?: Huf; maxHuf?: Huf }) =>
    [x.minHuf !== undefined ? `min. ${huf(x.minHuf)}` : "", x.maxHuf !== undefined ? `max. ${huf(x.maxHuf)}` : ""].filter(Boolean).join(", ");
  if (m.kind === "subscription") return tx("Havidíj {p0}, rendelésenként nincs jutalék.", { p0: huf(m.monthlyHuf) });
  const l = limits(m);
  if (m.kind === "commission") return tx("Rendelésenként {p0} jutalék{p1}, havidíj nincs.", { p0: pct(m.bps), p1: l ? ` (${l})` : "" });
  return tx("Havidíj {p0} + rendelésenként {p1} jutalék{p2}.", { p0: huf(m.monthlyHuf), p1: pct(m.bps), p2: l ? ` (${l})` : "" });
}

export interface RefundPlan {
  amountHuf: Huf;
  /** Ennyi platform-jutalékot kell a kocsmának jóváírni (a visszatérített rész jutaléka). */
  commissionReversalHuf: Huf;
  lineItemIds: string[];
  full: boolean;
}

/**
 * Visszatérítés kiszámítása. Teljes elutasításnál a teljes összeg (borravalóval).
 * Részleges elutasításnál (pl. egy ital elfogyott) a kiesett sorok ára + a borravaló arányos része.
 * A már korábban visszatérített összeget levonjuk, így többször sem térítünk vissza többet, mint amit fizettek.
 */
export function planRefund(order: Pick<Order, "lines" | "subtotalHuf" | "tipHuf" | "totalHuf" | "fee" | "refunds">, rejectedItemIds?: readonly string[]): RefundPlan {
  const already = order.refunds.filter((r) => !r.error || r.completedAt).reduce((s, r) => s + r.amountHuf, 0);
  const remaining = Math.max(0, order.totalHuf - already);
  const ids = rejectedItemIds?.length ? [...new Set(rejectedItemIds)] : [];
  const full = ids.length === 0 || order.lines.every((l) => ids.includes(l.itemId));
  let amount: Huf;
  let base: Huf;
  if (full) {
    amount = remaining;
    base = order.subtotalHuf;
  } else {
    base = sumLines(order.lines.filter((l) => ids.includes(l.itemId)));
    const tipShare = order.subtotalHuf > 0 ? roundHuf((order.tipHuf * base) / order.subtotalHuf) : 0;
    amount = Math.min(remaining, base + tipShare);
  }
  const commissionReversalHuf =
    order.subtotalHuf > 0 ? Math.min(order.fee.platformCommissionHuf, roundHuf((order.fee.platformCommissionHuf * base) / order.subtotalHuf)) : 0;
  return { amountHuf: amount, commissionReversalHuf, lineItemIds: full ? [] : ids, full };
}

/**
 * Forint-formázás a magyar szokás szerint, a böngésző nyelvi beállításától függetlenül:
 * 4 jegyig csoportosítás nélkül (990 Ft, 2180 Ft), 5 jegytől nem törő szóközzel (12 500 Ft).
 */
export function formatHuf(n: Huf, lang: "hu" | "en" = "hu"): string {
  const sign = n < 0 ? "-" : "";
  const digits = String(Math.abs(Math.trunc(n)));
  const sep = lang === "en" ? "," : "\u00a0";
  const grouped = digits.length <= 4 && lang === "hu" ? digits : digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${sign}${grouped}\u00a0Ft`;
}
