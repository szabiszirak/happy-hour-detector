// A rendelés-folyamat szerveroldali logikája, portokon keresztül (adatbázis, Barion, kriptó, óra).
// Élesben Cloud Functions hívja (functions/), a demóban a böngészőbeli szimulátor – ugyanaz a kód fut.
// Alapelv: a kliens sosem igazolhat fizetést és sosem adhat árat; minden pénzügyi lépés itt történik.
import { tx } from "../text";
import { advancedStats, basicDailyStats, businessDay, hasProStats, ordersCsv, startOfLocalDay, type AdvancedStats, type BasicDailyStats } from "./stats";
import { menuItemsToDrinks } from "../ownerPricing";
import type { Drink } from "../types";
import {
  buildPaymentStart,
  buildRefund,
  checkPaymentState,
  nextStatusFromPayment,
  normalizePaymentId,
  paymentIdFromCallback,
  type BarionConfig,
  type PaymentStartRequest,
  type PaymentState,
  type RefundRequest,
} from "./barion";
import { orderingBlocks, validateMenuItem, type OrderingBlock } from "./menu";
import { feeBreakdown, formatHuf, planRefund, priceLines, sumLines, validateCart, validateTip, CART_LIMITS, type CartError } from "./money";
import { BAR_ACTIVE_STATUSES, GUEST_STATUS_TEXT, transition } from "./orderState";
import { generatePickupCode } from "./pickupCode";
import { encodeToken, isValidToken, TOKEN_BYTES } from "./tableToken";
import { applyPromoCode, canActivatePost, normalizeCode, validatePromoCode, validatePromoPost, visiblePosts, CODE_ERROR_TEXT, type CodeError } from "./promo";
import { chipsFor, normalizeChipList, validateNoteChips } from "./cartOps";
import { feedbackBlock, suggestTags, summarizeFeedback, tagCounts, validateFeedbackDraft, FEEDBACK_BLOCK_TEXT, type FeedbackDraft, type FeedbackSuggestion, type FeedbackSummary, type GuestFeedback, type TagCount } from "./feedback";
import { CATEGORY_ORDER } from "./menu";
import { validateImageMeta } from "./images";
import type { CartLine, CouponClaim, CouponRedemption, MenuCategory, MenuItem, NoteChips, Order, OrderLine, OrderStatus, PromoCode, PromoPost, RefundInfo, Table, TimelineEntry, Venue, VenueImage, VenuePlan } from "./types";
import { guestRefFor, recordOrderRedemption } from "./couponService";
import { usedByGuest } from "./coupons";

export interface Store {
  findTableByTokenHash(hash: string): Promise<Table | null>;
  getVenue(id: string): Promise<Venue | null>;
  getMenu(venueId: string): Promise<MenuItem[]>;
  activeOrders(venueId: string): Promise<Order[]>;
  createOrder(order: Order): Promise<void>;
  getOrder(id: string): Promise<Order | null>;
  findOrderByPaymentId(paymentId: string): Promise<Order | null>;
  /** Atomi módosítás (Firestore-tranzakció). A `fn` null-t adhat: akkor nincs írás. */
  mutateOrder(id: string, fn: (o: Order) => Order | null): Promise<Order | null>;
  logPaymentEvent(e: { paymentId: string; orderId?: string; at: number; result: string }): Promise<void>;
  // kínálat: képek, akció-posztok, promóciós kódok, étlap
  getImages(venueId: string): Promise<VenueImage[]>;
  getPromoPosts(venueId: string): Promise<PromoPost[]>;
  getPromoCodes(venueId: string): Promise<PromoCode[]>;
  /** Kifizetett rendelés / pultnál beváltott kupon után +1 (atomi). */
  incrementCodeUse(venueId: string, codeId: string): Promise<void>;
  // kuponok (2026-12-23): beváltások és a pultnál bediktálható rövid kódok – csak a szerver írja / olvassa
  getRedemptions(venueId: string): Promise<CouponRedemption[]>;
  addRedemption(r: CouponRedemption): Promise<void>;
  /** A hely rövid kódjai a megadott időponttól (létrehozás szerint). */
  getClaims(venueId: string, sinceMs: number): Promise<CouponClaim[]>;
  putClaim(c: CouponClaim): Promise<void>;
  /** Atomi módosítás (Firestore-tranzakció); a `fn` null-t adhat: akkor nincs írás, és null a válasz. */
  mutateClaim(venueId: string, id: string, fn: (c: CouponClaim) => CouponClaim | null): Promise<CouponClaim | null>;
  putMenuItem(item: MenuItem): Promise<void>;
  putImage(img: VenueImage): Promise<void>;
  deleteImage(venueId: string, id: string): Promise<void>;
  putPromoPost(p: PromoPost): Promise<void>;
  deletePromoPost(venueId: string, id: string): Promise<void>;
  putPromoCode(c: PromoCode): Promise<void>;
  deletePromoCode(venueId: string, id: string): Promise<void>;
  setOrderingPaused(venueId: string, paused: boolean): Promise<void>;
  setNoteChips(venueId: string, chips: NoteChips): Promise<void>;
  // vásárlói vélemények (nyilvános rész) és javaslatok (csak a személyzetnek)
  getFeedback(venueId: string): Promise<GuestFeedback[]>;
  putFeedback(f: GuestFeedback): Promise<void>;
  getSuggestions(venueId: string): Promise<FeedbackSuggestion[]>;
  putSuggestion(s: FeedbackSuggestion): Promise<void>;
  deleteSuggestion(venueId: string, id: string): Promise<void>;
  /** A térképes alkalmazás helyazonosítójához kötött rendelési hely(ek). */
  findVenuesByPlaceId(placeId: string): Promise<Venue[]>;
  /** Minden térképes helyhez kötött rendelési hely (az itallap-szinkronhoz; a kötést csak admin állítja). */
  listLinkedVenues(): Promise<Venue[]>;
  /** A hely rendelései a megadott időponttól (statisztikához; minden adatot megőrzünk). */
  listOrders(venueId: string, sinceMs: number): Promise<Order[]>;
  /** Előfizetés – élesben csak admin / fizetési webhook; a demóban a pulton váltható. */
  setPlan(venueId: string, plan: VenuePlan): Promise<void>;
}

export interface BarionPort {
  startPayment(req: PaymentStartRequest): Promise<{ PaymentId: string; GatewayUrl: string }>;
  getPaymentState(paymentId: string): Promise<PaymentState>;
  refund(req: RefundRequest): Promise<{ ok: true } | { ok: false; error: string }>;
}

export interface CryptoPort {
  sha256Hex(s: string): Promise<string>;
  randomBytes(n: number): Uint8Array;
}

export interface Deps {
  store: Store;
  barion: BarionPort;
  crypto: CryptoPort;
  config: BarionConfig;
  now: () => number;
  rand?: () => number;
}

export interface StaffUser {
  uid: string;
  venueIds: readonly string[];
}

export interface TableInfo {
  venueId: string;
  venueName: string;
  demo: boolean;
  tableLabel: string;
  blocks: OrderingBlock[];
  menu: MenuItem[];
  /** A helyhez tartozó képek (étlap-tételekhez és akciókhoz). */
  images: VenueImage[];
  /** Most látható akció-posztok (legújabb elöl). A promóciós kódokat NEM adjuk ki (titkosak). */
  posts: PromoPost[];
  /** Van-e aktív promóciós kód – csak annyi, hogy megjelenjen-e a kódmező. */
  hasCodes: boolean;
  /** A megjegyzés gyorsválasztói kategóriánként (a kocsmáros beállítása vagy az alapértelmezés). */
  noteChips: Record<MenuCategory, string[]>;
  feeText: string;
}

/** 0) Vendég: a QR-tokenből a hely, az asztal és az étlap (nyilvános adatok; a kedvezményezett e-mailje nem). */
export async function resolveTable(d: Deps, token: string): Promise<TableInfo | null> {
  if (!isValidToken(token)) return null;
  const table = await d.store.findTableByTokenHash(await d.crypto.sha256Hex(token));
  if (!table) return null;
  const venue = await d.store.getVenue(table.venueId);
  if (!venue || venue.status === "draft") return null;
  return {
    venueId: venue.id,
    venueName: venue.name,
    demo: venue.demo,
    tableLabel: table.label,
    blocks: orderingBlocks(venue, table),
    menu: await d.store.getMenu(venue.id),
    images: await d.store.getImages(venue.id),
    posts: visiblePosts(await d.store.getPromoPosts(venue.id), d.now()),
    hasCodes: (await d.store.getPromoCodes(venue.id)).some((c) => c.active),
    noteChips: Object.fromEntries(CATEGORY_ORDER.map((c) => [c, chipsFor(c, venue.noteChips)])) as Record<MenuCategory, string[]>,
    feeText: tx("A teljes összeg a hely Barion-fiókjába érkezik; a vendégre nem terhelünk külön díjat."),
  };
}

export type CreateOrderInput = {
  token: string;
  cart: CartLine[];
  tipHuf: number;
  ageConfirmed: boolean;
  promoCode?: string;
  /** Az a végösszeg, amit a vendég a képernyőn látott. Ha a szerver szerint más, nem indítunk fizetést. */
  expectedTotalHuf?: number;
  /** A vendég böngészőjének véletlen azonosítója (nem személyes adat); a szerver a hellyel együtt lenyomatolja. */
  deviceId?: string;
};
export type CreateOrderResult =
  | { ok: true; orderId: string; guestKey: string; redirectUrl: string; totalHuf: number }
  | { ok: false; error: "bad_token" | "age_not_confirmed" | "too_large" | "bad_tip" | "payment_start_failed"; message?: string }
  | { ok: false; error: "blocked"; blocks: OrderingBlock[] }
  | { ok: false; error: "bad_cart"; cartErrors: CartError[] }
  | { ok: false; error: "bad_code"; codeError: CodeError; message: string }
  | { ok: false; error: "price_changed"; newTotalHuf: number; quote: Quote };

/** Szerveroldali árajánlat: ezt mutatja a kosár, és ugyanezzel számol a rendelés. */
export interface Quote {
  lines: OrderLine[];
  listSubtotalHuf: number;
  discountHuf: number;
  subtotalHuf: number;
  promo?: Order["promo"];
}

type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: "bad_cart"; cartErrors: CartError[] } | { ok: false; error: "bad_code"; codeError: CodeError; message: string };

async function quoteFor(d: Deps, venueId: string, cart: readonly CartLine[], rawCode: string | undefined, guestRef?: string): Promise<QuoteResult> {
  const menu = await d.store.getMenu(venueId);
  const cartErrors = validateCart(cart, menu, venueId);
  if (cartErrors.length) return { ok: false, error: "bad_cart", cartErrors };
  let lines = priceLines(cart, menu);
  const listSubtotalHuf = sumLines(lines);
  let discountHuf = 0;
  let promo: Order["promo"];
  const code = rawCode ? normalizeCode(rawCode) : "";
  if (code) {
    const found = (await d.store.getPromoCodes(venueId)).find((c) => c.code === code);
    if (found?.perGuest) {
      // vendégenkénti gyakoriság: böngésző-azonosító nélkül nem tudjuk ellenőrizni
      if (!guestRef) return { ok: false, error: "bad_code", codeError: "guest_limit", message: tx("A kuponhoz engedélyezd a böngésző tárhelyét (sütiket), különben nem tudjuk, használtad-e már.") };
      if (usedByGuest(found, await d.store.getRedemptions(venueId), guestRef, d.now())) return { ok: false, error: "bad_code", codeError: "guest_limit", message: tx(CODE_ERROR_TEXT.guest_limit) };
    }
    const r = applyPromoCode(lines, found, d.now());
    if (!r.ok) {
      const message = r.error === "below_minimum" && r.minEligibleHuf ? tx("A kód {p0} feletti jogosult rendelésre érvényes.", { p0: formatHuf(r.minEligibleHuf) }) : tx(CODE_ERROR_TEXT[r.error]);
      return { ok: false, error: "bad_code", codeError: r.error, message };
    }
    lines = r.lines;
    discountHuf = r.discountHuf;
    promo = { codeId: found!.id, code: found!.code, kind: found!.kind, value: found!.value };
  }
  return { ok: true, quote: { lines, listSubtotalHuf, discountHuf, subtotalHuf: listSubtotalHuf - discountHuf, ...(promo ? { promo } : {}) } };
}

/** Vendég: árajánlat a kosárra (kóddal). Csak kijelzéshez – rendeléskor a szerver újraszámol. */
export async function quoteCart(d: Deps, token: string, cart: CartLine[], promoCode?: string, deviceId?: string): Promise<QuoteResult | { ok: false; error: "bad_token" }> {
  if (!isValidToken(token)) return { ok: false, error: "bad_token" };
  const table = await d.store.findTableByTokenHash(await d.crypto.sha256Hex(token));
  if (!table) return { ok: false, error: "bad_token" };
  return quoteFor(d, table.venueId, cart, promoCode, await guestRefFor(d, table.venueId, deviceId));
}

const randomId = (c: CryptoPort) => encodeToken(c.randomBytes(TOKEN_BYTES)).replace(/[-_]/g, "x");

/** 1) Vendég: QR-token + kosár → szerveroldali árazás → rendelés (pending_payment) → Barion-fizetés indítása. */
export async function createOrder(d: Deps, input: CreateOrderInput): Promise<CreateOrderResult> {
  if (!isValidToken(input.token)) return { ok: false, error: "bad_token" };
  const table = await d.store.findTableByTokenHash(await d.crypto.sha256Hex(input.token));
  if (!table) return { ok: false, error: "bad_token" };
  const venue = await d.store.getVenue(table.venueId);
  if (!venue) return { ok: false, error: "bad_token" };
  const blocks = orderingBlocks(venue, table);
  if (blocks.length) return { ok: false, error: "blocked", blocks };
  if (!input.ageConfirmed) return { ok: false, error: "age_not_confirmed" };

  const guestRef = await guestRefFor(d, venue.id, input.deviceId);
  const q = await quoteFor(d, venue.id, input.cart, input.promoCode, guestRef);
  if (!q.ok) return q;
  const { lines, listSubtotalHuf, discountHuf, promo } = q.quote;
  const subtotal = q.quote.subtotalHuf;
  if (validateTip(input.tipHuf, subtotal)) return { ok: false, error: "bad_tip", message: validateTip(input.tipHuf, subtotal) ?? undefined };
  const total = subtotal + input.tipHuf;
  if (total > CART_LIMITS.maxTotalHuf) return { ok: false, error: "too_large" };
  if (input.expectedTotalHuf !== undefined && input.expectedTotalHuf !== total) return { ok: false, error: "price_changed", newTotalHuf: total, quote: q.quote };

  const now = d.now();
  const active = await d.store.activeOrders(venue.id);
  const guestKey = encodeToken(d.crypto.randomBytes(TOKEN_BYTES));
  let order: Order = {
    id: `o_${now.toString(36)}_${randomId(d.crypto).slice(0, 10)}`,
    venueId: venue.id,
    tableId: table.id,
    tableLabel: table.label,
    lines,
    listSubtotalHuf,
    discountHuf,
    ...(promo ? { promo } : {}),
    subtotalHuf: subtotal,
    tipHuf: input.tipHuf,
    totalHuf: total,
    fee: feeBreakdown(subtotal, input.tipHuf, venue.fee),
    status: "pending_payment",
    pickupCode: generatePickupCode(new Set(active.map((o) => o.pickupCode)), d.rand),
    guestKeyHash: await d.crypto.sha256Hex(guestKey),
    ...(guestRef ? { guestRef } : {}),
    ageConfirmed: true,
    refunds: [],
    timeline: [{ status: "pending_payment", at: now, by: "server" }],
    createdAt: now,
    updatedAt: now,
  };
  await d.store.createOrder(order);
  try {
    const res = await d.barion.startPayment(buildPaymentStart(order, venue, d.config));
    order = (await d.store.mutateOrder(order.id, (o) => ({ ...o, payment: { barionPaymentId: normalizePaymentId(res.PaymentId) }, updatedAt: d.now() }))) ?? order;
    return { ok: true, orderId: order.id, guestKey, redirectUrl: res.GatewayUrl, totalHuf: total };
  } catch (e) {
    await d.store.mutateOrder(order.id, (o) => transition(o, "payment_failed", "server", d.now(), tx("A fizetés indítása nem sikerült.")));
    return { ok: false, error: "payment_start_failed", message: e instanceof Error ? e.message : String(e) };
  }
}

/** A fizetés állapotának szinkronizálása a Barion Payment/State alapján (callback és lekérdezés is ezt használja). */
export async function syncPayment(d: Deps, order: Order): Promise<{ order: Order; changed: boolean; result: string }> {
  if (!order.payment) return { order, changed: false, result: "no_payment" };
  const venue = await d.store.getVenue(order.venueId);
  if (!venue) return { order, changed: false, result: "no_venue" };
  const state = await d.barion.getPaymentState(order.payment.barionPaymentId);
  let result = "noop";
  const updated = await d.store.mutateOrder(order.id, (o) => {
    const check = checkPaymentState(o, venue, state);
    const next = nextStatusFromPayment(o.status, check);
    result = check.ok ? `${state.Status}${next ? ` → ${next}` : tx(" (nincs változás)")}` : tx("eltérés: {reason}", { reason: check.reason });
    if (!next) return null;
    const withPay: Order = {
      ...o,
      payment: { ...o.payment!, barionStatus: state.Status, checkedAt: d.now(), ...(check.ok && check.transactionId ? { barionTransactionId: check.transactionId } : {}) },
    };
    return transition(withPay, next, "server", d.now(), check.ok ? undefined : check.reason);
  });
  if (updated?.status === "paid" && updated.promo) {
    await d.store.incrementCodeUse(updated.venueId, updated.promo.codeId);
    await recordOrderRedemption(d, updated);
  }
  return { order: updated ?? order, changed: !!updated, result };
}

/**
 * Vendég visszalép a fizetési oldalról. Előbb a Barionnál ellenőrizzük: ha közben mégis fizetett, az az erősebb
 * (paid). Ha nem, a rendelés payment_failed lesz; ha utána mégis befutna a pénz, az attention-be kerül (visszatéríthető).
 */
export async function cancelPayment(d: Deps, orderId: string, guestKey: string): Promise<OrderStatus | null> {
  const order = await d.store.getOrder(orderId);
  if (!order || !isValidToken(guestKey) || order.guestKeyHash !== (await d.crypto.sha256Hex(guestKey))) return null;
  if (order.status !== "pending_payment") return order.status;
  const synced = order.payment ? (await syncPayment(d, order)).order : order;
  if (synced.status !== "pending_payment") return synced.status;
  const o = await d.store.mutateOrder(orderId, (x) => (x.status === "pending_payment" ? transition(x, "payment_failed", "server", d.now(), tx("A vendég visszalépett a fizetésből.")) : null));
  return o?.status ?? synced.status;
}

/** 2) Barion → szerver callback. Csak a PaymentId-t használjuk, a többit lekérdezzük. Mindig idempotens. */
export async function handleBarionCallback(d: Deps, body: unknown, query?: Record<string, unknown>): Promise<{ status: "updated" | "noop" | "unknown" | "bad_request" }> {
  const paymentId = paymentIdFromCallback(body, query);
  if (!paymentId) return { status: "bad_request" };
  const order = await d.store.findOrderByPaymentId(paymentId);
  if (!order) {
    await d.store.logPaymentEvent({ paymentId, at: d.now(), result: tx("ismeretlen fizetés") });
    return { status: "unknown" };
  }
  const r = await syncPayment(d, order);
  await d.store.logPaymentEvent({ paymentId, orderId: order.id, at: d.now(), result: r.result });
  return { status: r.changed ? "updated" : "noop" };
}

export interface GuestOrderView {
  id: string;
  status: OrderStatus;
  statusText: string;
  pickupCode: string;
  tableLabel: string;
  lines: Order["lines"];
  listSubtotalHuf: number;
  discountHuf: number;
  promoCode?: string;
  subtotalHuf: number;
  tipHuf: number;
  totalHuf: number;
  refundedHuf: number;
  /** Élő állapot-lépésekhez: mikor mi történt (a pult elutasítási indoklásával együtt). */
  timeline: Pick<TimelineEntry, "status" | "at" | "note">[];
}

/** 3) Vendég állapotoldal: a saját titkos kulcsával kérdezheti le; fizetésre várónál a szerver rákérdez a Barionra. */
export async function getGuestOrder(d: Deps, orderId: string, guestKey: string): Promise<GuestOrderView | null> {
  let order = await d.store.getOrder(orderId);
  if (!order || !isValidToken(guestKey) || order.guestKeyHash !== (await d.crypto.sha256Hex(guestKey))) return null;
  if (order.status === "pending_payment" && order.payment) order = (await syncPayment(d, order)).order;
  return {
    id: order.id,
    status: order.status,
    statusText: GUEST_STATUS_TEXT[order.status],
    pickupCode: order.pickupCode,
    tableLabel: order.tableLabel,
    lines: order.lines,
    listSubtotalHuf: order.listSubtotalHuf,
    discountHuf: order.discountHuf,
    ...(order.promo ? { promoCode: order.promo.code } : {}),
    subtotalHuf: order.subtotalHuf,
    tipHuf: order.tipHuf,
    totalHuf: order.totalHuf,
    refundedHuf: order.refunds.filter((r) => r.completedAt).reduce((s, r) => s + r.amountHuf, 0),
    timeline: order.timeline.map((t) => ({ status: t.status, at: t.at, ...(t.note && t.by === "staff" ? { note: t.note } : {}) })),
  };
}

export type StaffAction =
  | { kind: "accept" }
  | { kind: "ready" }
  | { kind: "served" }
  /** Egykattintásos „Kész”: kész + kiszolgálva, az átfutási idő ekkor rögzül. */
  | { kind: "complete" }
  /** A „Kész” visszavonása – ugyanazon a pultos napon bármikor. */
  | { kind: "reopen" }
  | { kind: "reject"; reason: string; itemIds?: string[] };

export type StaffResult =
  | { ok: true; order: Order }
  | { ok: false; error: "not_found" | "forbidden" | "bad_transition" | "bad_reason" | "undo_window"; message?: string };

/** A „Kész” visszavonható-e: csak kiszolgált, „Kész”-szel lezárt rendelés, ugyanazon a pultos napon. */
export function reopenBlock(order: Order, now: number): "not_completed" | "other_day" | null {
  const f = order.fulfillment;
  if (order.status !== "served" || f?.outcome !== "completed" || f.endedAt === undefined) return "not_completed";
  return businessDay(f.endedAt) === businessDay(now) ? null : "other_day";
}

/** 4) Pult: elfogad / kész / kihozva / elutasít (teljes vagy részleges → automatikus visszatérítés). */
export async function staffAct(d: Deps, user: StaffUser, orderId: string, action: StaffAction): Promise<StaffResult> {
  const order = await d.store.getOrder(orderId);
  if (!order) return { ok: false, error: "not_found" };
  if (!user.venueIds.includes(order.venueId)) return { ok: false, error: "forbidden" };
  try {
    if (action.kind === "complete") {
      const o = await d.store.mutateOrder(orderId, (x) => {
        const now = d.now();
        const ready = x.status === "ready" ? x : transition(x, "ready", "staff", now);
        return transition(ready, "served", "staff", now);
      });
      return { ok: true, order: o ?? order };
    }
    if (action.kind === "reopen") {
      const block = reopenBlock(order, d.now());
      if (block) return { ok: false, error: block === "other_day" ? "undo_window" : "bad_transition" };
      const o = await d.store.mutateOrder(orderId, (x) => (reopenBlock(x, d.now()) ? null : transition(x, "paid", "staff", d.now(), tx("A pult visszavonta a „Kész”-t"))));
      return o ? { ok: true, order: o } : { ok: false, error: "bad_transition" };
    }
    if (action.kind !== "reject") {
      const to = action.kind === "accept" ? "accepted" : action.kind === "ready" ? "ready" : "served";
      const o = await d.store.mutateOrder(orderId, (x) => transition(x, to, "staff", d.now()));
      return { ok: true, order: o ?? order };
    }
    const reason = action.reason.trim();
    if (reason.length < 2 || reason.length > 200) return { ok: false, error: "bad_reason" };
    const plan = planRefund(order, action.itemIds);
    if (!plan.full) {
      // részleges: a rendelés megy tovább, csak a kiesett tételek árát térítjük vissza
      if (!BAR_ACTIVE_STATUSES.includes(order.status)) return { ok: false, error: "bad_transition" };
      return { ok: true, order: await refund(d, orderId, plan.amountHuf, tx("Részben elutasítva: {reason}", { reason }), plan.lineItemIds, plan.commissionReversalHuf) };
    }
    await d.store.mutateOrder(orderId, (x) => transition(transition(x, "rejected", "staff", d.now(), reason), "refund_pending", "system", d.now()));
    return { ok: true, order: await refund(d, orderId, plan.amountHuf, tx("Elutasítva: {reason}", { reason }), [], reversalLeft(order, plan.commissionReversalHuf)) };
  } catch (e) {
    return { ok: false, error: "bad_transition", message: e instanceof Error ? e.message : String(e) };
  }
}

/** Visszatérítés végrehajtása és rögzítése. Teljes visszatérítésnél az állapot refunded / refund_failed lesz. */
/** Teljes visszatérítésnél a korábbi részleges visszatérítések jutalék-jóváírását levonjuk (ne legyen dupla). */
function reversalLeft(order: Order, full: number): number {
  const done = order.refunds.filter((r) => r.completedAt).reduce((s, r) => s + (r.commissionReversalHuf ?? 0), 0);
  return Math.max(0, full - done);
}

async function refund(d: Deps, orderId: string, amount: number, reason: string, lineItemIds: string[], commissionReversalHuf = 0): Promise<Order> {
  const current = await d.store.getOrder(orderId);
  if (!current) throw new Error("not found");
  const info: RefundInfo = { amountHuf: amount, reason, lineItemIds, commissionReversalHuf, requestedAt: d.now(), attempts: 1 };
  let res: { ok: true } | { ok: false; error: string } = { ok: true };
  if (amount > 0) {
    try {
      res = await d.barion.refund(buildRefund(current, amount, reason));
    } catch (e) {
      res = { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const done: RefundInfo = res.ok ? { ...info, completedAt: d.now() } : { ...info, error: res.error };
  const updated = await d.store.mutateOrder(orderId, (o) => {
    const withRefund = { ...o, refunds: [...o.refunds, done], updatedAt: d.now() };
    if (o.status !== "refund_pending") return withRefund; // részleges visszatérítés: állapot marad
    return transition(withRefund, res.ok ? "refunded" : "refund_failed", "server", d.now(), res.ok ? undefined : res.error);
  });
  return updated ?? current;
}

/** Elakadt teljes visszatérítés újrapróbálása (pult vagy ütemezett feladat). */
export async function retryRefund(d: Deps, user: StaffUser | "system", orderId: string): Promise<StaffResult> {
  const order = await d.store.getOrder(orderId);
  if (!order) return { ok: false, error: "not_found" };
  if (user !== "system" && !user.venueIds.includes(order.venueId)) return { ok: false, error: "forbidden" };
  if (order.status !== "refund_failed") return { ok: false, error: "bad_transition" };
  const plan = planRefund(order);
  await d.store.mutateOrder(orderId, (x) => transition(x, "refund_pending", user === "system" ? "system" : "staff", d.now()));
  return { ok: true, order: await refund(d, orderId, plan.amountHuf, tx("Újrapróbált visszatérítés"), [], reversalLeft(order, plan.commissionReversalHuf)) };
}

/** Ütemezett takarítás: a fizetési ablakon túl is függő rendeléseket a Barion alapján lezárja. */
export async function sweepPending(d: Deps, venueId: string, olderThanMs: number): Promise<number> {
  let n = 0;
  for (const o of await d.store.activeOrders(venueId)) {
    if (o.status !== "pending_payment" || d.now() - o.createdAt < olderThanMs) continue;
    if (!o.payment) {
      await d.store.mutateOrder(o.id, (x) => transition(x, "expired", "system", d.now()));
      n++;
      continue;
    }
    if ((await syncPayment(d, o)).changed) n++;
  }
  return n;
}

// ---------- Kínálat: a hely személyzete állítja be (étlap, képek, akció-posztok, promóciós kódok) ----------

export type ContentResult<T> = { ok: true; value: T } | { ok: false; error: "forbidden" | "invalid"; messages: string[] };

const forbidden = { ok: false as const, error: "forbidden" as const, messages: ["Ehhez a helyhez nincs jogosultságod."] };
const invalid = (messages: string[]) => ({ ok: false as const, error: "invalid" as const, messages });
const newId = (d: Deps, prefix: string) => `${prefix}_${randomId(d.crypto).slice(0, 12)}`;

/** Étlap-tétel mentése (új vagy módosított). Az árat a kocsmáros adja meg – a vendégnél azonnal ez jelenik meg. */
export async function staffSaveMenuItem(d: Deps, user: StaffUser, item: Omit<MenuItem, "id"> & { id?: string }): Promise<ContentResult<MenuItem>> {
  if (!user.venueIds.includes(item.venueId)) return forbidden;
  const e = validateMenuItem(item);
  if (item.imageId && !(await d.store.getImages(item.venueId)).some((i) => i.id === item.imageId)) e.push(tx("Ismeretlen kép."));
  if (e.length) return invalid(e);
  const saved: MenuItem = {
    id: item.id ?? newId(d, "i"),
    venueId: item.venueId,
    name: item.name.trim(),
    category: item.category,
    priceHuf: item.priceHuf,
    ...(item.volume?.trim() ? { volume: item.volume.trim() } : {}),
    available: item.available,
    ...(item.imageId ? { imageId: item.imageId } : {}),
  };
  await d.store.putMenuItem(saved);
  return { ok: true, value: saved };
}

export async function staffSaveImage(d: Deps, user: StaffUser, img: Omit<VenueImage, "id" | "createdAt">): Promise<ContentResult<VenueImage>> {
  if (!user.venueIds.includes(img.venueId)) return forbidden;
  const e = validateImageMeta(img);
  if (e.length) return invalid(e);
  const saved: VenueImage = { ...img, alt: img.alt.trim(), id: newId(d, "img"), createdAt: d.now() };
  await d.store.putImage(saved);
  return { ok: true, value: saved };
}

/** Kép törlése: a hivatkozó tételekről és posztokról is lekerül (posztot képpel együtt elrejtjük). */
export async function staffDeleteImage(d: Deps, user: StaffUser, venueId: string, imageId: string): Promise<ContentResult<null>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  for (const m of await d.store.getMenu(venueId))
    if (m.imageId === imageId) {
      const { imageId: _drop, ...rest } = m;
      void _drop;
      await d.store.putMenuItem(rest);
    }
  for (const p of await d.store.getPromoPosts(venueId))
    if (p.imageId === imageId) {
      const { imageId: _img, ...rest } = p;
      void _img;
      await d.store.putPromoPost({ ...rest, active: false });
    }
  await d.store.deleteImage(venueId, imageId);
  return { ok: true, value: null };
}

export async function staffSavePromoPost(d: Deps, user: StaffUser, post: Omit<PromoPost, "id" | "createdAt"> & { id?: string; createdAt?: number }): Promise<ContentResult<PromoPost>> {
  if (!user.venueIds.includes(post.venueId)) return forbidden;
  const [menu, images] = await Promise.all([d.store.getMenu(post.venueId), d.store.getImages(post.venueId)]);
  const e = validatePromoPost(post, menu, post.venueId, images.map((i) => i.id));
  if (e.length) return invalid(e);
  const saved: PromoPost = {
    id: post.id ?? newId(d, "p"),
    venueId: post.venueId,
    ...(post.imageId ? { imageId: post.imageId } : {}),
    title: post.title.trim(),
    ...(post.caption?.trim() ? { caption: post.caption.trim() } : {}),
    itemIds: [...new Set(post.itemIds)],
    active: post.active,
    ...(post.endsAt !== undefined ? { endsAt: post.endsAt } : {}),
    createdAt: post.createdAt ?? d.now(),
  };
  await d.store.putPromoPost(saved);
  return { ok: true, value: saved };
}

export async function staffDeletePromoPost(d: Deps, user: StaffUser, venueId: string, id: string): Promise<ContentResult<null>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  await d.store.deletePromoPost(venueId, id);
  return { ok: true, value: null };
}

export async function staffSavePromoCode(
  d: Deps,
  user: StaffUser,
  code: Omit<PromoCode, "id" | "createdAt" | "usedCount"> & { id?: string },
): Promise<ContentResult<PromoCode>> {
  if (!user.venueIds.includes(code.venueId)) return forbidden;
  const normalized = { ...code, code: normalizeCode(code.code) };
  const [menu, existing] = await Promise.all([d.store.getMenu(code.venueId), d.store.getPromoCodes(code.venueId)]);
  const e = validatePromoCode(normalized, menu, code.venueId);
  if (existing.some((c) => c.code === normalized.code && c.id !== code.id)) e.push(tx("Ilyen kód már van ennél a helynél."));
  if (e.length) return invalid(e);
  const prev = existing.find((c) => c.id === code.id);
  const saved: PromoCode = {
    ...normalized,
    scope: normalized.scope.all ? { all: true } : { all: false, itemIds: [...new Set(normalized.scope.itemIds)] },
    id: code.id ?? newId(d, "c"),
    usedCount: prev?.usedCount ?? 0, // a felhasználásszámot kliens nem állíthatja
    createdAt: prev?.createdAt ?? d.now(),
  };
  await d.store.putPromoCode(saved);
  return { ok: true, value: saved };
}

export async function staffDeletePromoCode(d: Deps, user: StaffUser, venueId: string, id: string): Promise<ContentResult<null>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  await d.store.deletePromoCode(venueId, id);
  return { ok: true, value: null };
}

export async function staffSetOrderingPaused(d: Deps, user: StaffUser, venueId: string, paused: boolean): Promise<ContentResult<null>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  await d.store.setOrderingPaused(venueId, paused);
  return { ok: true, value: null };
}

// ---------- Gyors műveletek a pultnak (egy érintés → azonnal a vendégnél) ----------

async function findItem(d: Deps, venueId: string, itemId: string) {
  return (await d.store.getMenu(venueId)).find((m) => m.id === itemId) ?? null;
}
async function findPost(d: Deps, venueId: string, postId: string) {
  return (await d.store.getPromoPosts(venueId)).find((p) => p.id === postId) ?? null;
}

/** Elfogyott / elérhető kapcsoló. A vendég kosarából az elfogyott tétel a következő frissítéskor kikerül (értesítéssel). */
export async function staffSetItemAvailable(d: Deps, user: StaffUser, venueId: string, itemId: string, available: boolean): Promise<ContentResult<MenuItem>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const item = await findItem(d, venueId, itemId);
  if (!item) return invalid([tx("Nincs ilyen tétel.")]);
  const saved = { ...item, available };
  await d.store.putMenuItem(saved);
  return { ok: true, value: saved };
}

/** Kép hozzárendelése / eltávolítása egy italról (null = eltávolítás; a kép a képtárban marad). */
export async function staffSetItemImage(d: Deps, user: StaffUser, venueId: string, itemId: string, imageId: string | null): Promise<ContentResult<MenuItem>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const item = await findItem(d, venueId, itemId);
  if (!item) return invalid([tx("Nincs ilyen tétel.")]);
  if (imageId && !(await d.store.getImages(venueId)).some((i) => i.id === imageId)) return invalid([tx("Ismeretlen kép.")]);
  const { imageId: _old, ...rest } = item;
  void _old;
  const saved: MenuItem = imageId ? { ...rest, imageId } : rest;
  await d.store.putMenuItem(saved);
  return { ok: true, value: saved };
}

/** Akció be/ki. Bekapcsolni csak képpel és nem lejárt akciót lehet. */
export async function staffSetPostActive(d: Deps, user: StaffUser, venueId: string, postId: string, active: boolean): Promise<ContentResult<PromoPost>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const post = await findPost(d, venueId, postId);
  if (!post) return invalid([tx("Nincs ilyen akció.")]);
  if (active) {
    const why = canActivatePost(post, (await d.store.getImages(venueId)).map((i) => i.id), d.now());
    if (why) return invalid([why]);
  }
  const saved = { ...post, active };
  await d.store.putPromoPost(saved);
  return { ok: true, value: saved };
}

/** Akció képének cseréje / eltávolítása. Eltávolításkor az akció rejtett lesz (kép nélkül nem jelenhet meg). */
export async function staffSetPostImage(d: Deps, user: StaffUser, venueId: string, postId: string, imageId: string | null): Promise<ContentResult<PromoPost>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const post = await findPost(d, venueId, postId);
  if (!post) return invalid([tx("Nincs ilyen akció.")]);
  if (imageId && !(await d.store.getImages(venueId)).some((i) => i.id === imageId)) return invalid([tx("Ismeretlen kép.")]);
  const { imageId: _old, ...rest } = post;
  void _old;
  const saved: PromoPost = imageId ? { ...rest, imageId } : { ...rest, active: false };
  await d.store.putPromoPost(saved);
  return { ok: true, value: saved };
}

/** A megjegyzés gyorsválasztóinak mentése (kategóriánként; üres lista = abban a kategóriában nincs gyorsválasztó). */
export async function staffSetNoteChips(d: Deps, user: StaffUser, venueId: string, chips: NoteChips): Promise<ContentResult<NoteChips>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const cleaned: NoteChips = {};
  for (const [cat, list] of Object.entries(chips)) cleaned[cat as MenuCategory] = Array.isArray(list) ? list.map((c) => (typeof c === "string" ? c.replace(/\s+/g, " ").trim() : c)) : list;
  const e = validateNoteChips(cleaned);
  if (e.length) return invalid(e);
  for (const k of Object.keys(cleaned)) cleaned[k as MenuCategory] = normalizeChipList(cleaned[k as MenuCategory]!);
  await d.store.setNoteChips(venueId, cleaned);
  return { ok: true, value: cleaned };
}

// ---------- Vásárlói vélemények: csak igazoltan rendelt (kifizetett + kihozott) vendég írhat ----------

export type FeedbackResult = { ok: true; feedback: GuestFeedback; suggestion?: FeedbackSuggestion } | { ok: false; error: "not_found" | "blocked" | "invalid"; messages: string[] };

async function guestOrder(d: Deps, orderId: string, guestKey: string): Promise<Order | null> {
  const order = await d.store.getOrder(orderId);
  if (!order || !isValidToken(guestKey) || order.guestKeyHash !== (await d.crypto.sha256Hex(guestKey))) return null;
  return order;
}

/** Vélemény beküldése vagy (24 órán belül) módosítása. Rendelésenként egy; a javaslat külön, privát helyre kerül. */
export async function submitFeedback(d: Deps, orderId: string, guestKey: string, draft: FeedbackDraft): Promise<FeedbackResult> {
  const order = await guestOrder(d, orderId, guestKey);
  if (!order) return { ok: false, error: "not_found", messages: [tx("Ezt a rendelést nem találjuk.")] };
  const existing = (await d.store.getFeedback(order.venueId)).find((f) => f.id === order.id);
  const block = feedbackBlock(order, d.now(), existing);
  if (block) return { ok: false, error: "blocked", messages: [FEEDBACK_BLOCK_TEXT[block]] };
  const v = validateFeedbackDraft(draft);
  if (!v.ok) return { ok: false, error: "invalid", messages: v.errors };
  const now = d.now();
  const feedback: GuestFeedback = {
    id: order.id,
    venueId: order.venueId,
    orderId: order.id,
    rating: v.rating,
    tags: v.tags,
    ...(v.comment ? { comment: v.comment } : {}),
    createdAt: existing?.createdAt ?? now,
    ...(existing ? { updatedAt: now } : {}),
    ...(existing?.hidden ? { hidden: true } : {}), // moderációt a vendég nem tud visszacsinálni
  };
  await d.store.putFeedback(feedback);
  const prevSuggestion = (await d.store.getSuggestions(order.venueId)).find((x) => x.id === order.id);
  let suggestion: FeedbackSuggestion | undefined;
  if (v.suggestion) {
    suggestion = { id: order.id, venueId: order.venueId, orderId: order.id, text: v.suggestion, createdAt: prevSuggestion?.createdAt ?? now, ...(prevSuggestion ? { updatedAt: now } : {}) };
    await d.store.putSuggestion(suggestion); // módosításkor újra olvasatlan lesz
  } else if (prevSuggestion) await d.store.deleteSuggestion(order.venueId, order.id);
  return { ok: true, feedback, ...(suggestion ? { suggestion } : {}) };
}

export interface MyFeedback {
  feedback?: GuestFeedback;
  suggestion?: string;
  /** null = írhat / módosíthat; különben miért nem. */
  block: string | null;
  /** Ennyi ideig módosítható még (ms), ha már beküldte. */
  editableForMs?: number;
}

/** A vendég saját véleménye az állapotoldalhoz (a javaslatát csak ő és a személyzet látja). */
export async function getMyFeedback(d: Deps, orderId: string, guestKey: string): Promise<MyFeedback | null> {
  const order = await guestOrder(d, orderId, guestKey);
  if (!order) return null;
  const feedback = (await d.store.getFeedback(order.venueId)).find((f) => f.id === order.id);
  const suggestion = (await d.store.getSuggestions(order.venueId)).find((x) => x.id === order.id)?.text;
  const block = feedbackBlock(order, d.now(), feedback);
  return {
    ...(feedback ? { feedback } : {}),
    ...(suggestion ? { suggestion } : {}),
    block: block ? FEEDBACK_BLOCK_TEXT[block] : null,
    ...(feedback && !block ? { editableForMs: Math.max(0, feedback.createdAt + 24 * 3600_000 - d.now()) } : {}),
  };
}

/** Nyilvános összesítő egy helyhez (vendég-étlap). A javaslatok soha nincsenek benne. */
export async function getVenueFeedback(d: Deps, venueId: string): Promise<FeedbackSummary> {
  return summarizeFeedback(await d.store.getFeedback(venueId));
}

/** Címke-ajánlás: csak más vendégek által ennél a helynél már leírt címkék. */
export async function feedbackTagSuggestions(d: Deps, orderId: string, guestKey: string, typed: string, already: string[]): Promise<TagCount[]> {
  const order = await guestOrder(d, orderId, guestKey);
  if (!order) return [];
  return suggestTags(await d.store.getFeedback(order.venueId), typed, order.id, already);
}

export interface PlaceFeedback {
  venueId: string;
  venueName: string;
  demo: boolean;
  summary: FeedbackSummary;
}

/**
 * QR-étlap → térképes itallap: a helyhez kötött, aktív, nem demó rendelési helyek étlapja italként,
 * helyazonosító szerint. A kocsmáros így egy helyen (a pulton) frissíti az árat, és az a térképen is látszik.
 */
export async function getLinkedMenuDrinks(d: Deps): Promise<Record<string, Drink[]>> {
  const venues = (await d.store.listLinkedVenues()).filter((v) => v.hhdPlaceId && !v.demo && v.status === "active");
  const out: Record<string, Drink[]> = {};
  const now = d.now();
  for (const v of venues) {
    const drinks = menuItemsToDrinks(v, await d.store.getMenu(v.id), now);
    if (drinks.length) out[v.hhdPlaceId!] = [...(out[v.hhdPlaceId!] ?? []), ...drinks];
  }
  return out;
}

/** A térképes adatlaphoz: a helyhez kötött rendelési hely vásárlói véleményei (ha van ilyen hely). */
export async function getPlaceFeedback(d: Deps, placeId: string): Promise<PlaceFeedback[]> {
  const venues = (await d.store.findVenuesByPlaceId(placeId)).filter((v) => v.status !== "draft");
  return Promise.all(venues.map(async (v) => ({ venueId: v.id, venueName: v.name, demo: v.demo, summary: await getVenueFeedback(d, v.id) })));
}

export interface FeedbackInbox {
  summary: FeedbackSummary;
  /** Minden címke darabszámmal (az egyszer használtak is – a személyzetnek). */
  allTags: TagCount[];
  feedback: GuestFeedback[];
  suggestions: FeedbackSuggestion[];
  unread: number;
}

/** Pult → Visszajelzések: vélemények, címkék, javaslatok (olvasatlan elöl). A személyzet nem ír és nem töröl véleményt. */
export async function staffFeedbackInbox(d: Deps, user: StaffUser, venueId: string): Promise<ContentResult<FeedbackInbox>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const [feedback, suggestions] = await Promise.all([d.store.getFeedback(venueId), d.store.getSuggestions(venueId)]);
  const visible = feedback.filter((f) => !f.hidden).sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
  const sorted = [...suggestions].sort((a, b) => Number(!!a.readAt) - Number(!!b.readAt) || (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
  return { ok: true, value: { summary: summarizeFeedback(visible), allTags: tagCounts(visible), feedback: visible, suggestions: sorted, unread: sorted.filter((x) => !x.readAt).length } };
}

export async function staffMarkSuggestionRead(d: Deps, user: StaffUser, venueId: string, id: string, read: boolean): Promise<ContentResult<FeedbackSuggestion>> {
  if (!user.venueIds.includes(venueId)) return forbidden;
  const s = (await d.store.getSuggestions(venueId)).find((x) => x.id === id);
  if (!s) return invalid(["Nincs ilyen javaslat."]);
  const { readAt: _r, ...rest } = s;
  void _r;
  const saved: FeedbackSuggestion = read ? { ...rest, readAt: d.now() } : rest;
  await d.store.putSuggestion(saved);
  return { ok: true, value: saved };
}

// ---------- statisztika (alap: ma, ingyenes · haladó: előfizetéssel) ----------

export type StatsResult<T> = { ok: true; value: T } | { ok: false; error: "forbidden" | "subscription_required" | "invalid" | "not_found" };

/** Alap: a mai nap – minden helynek, előfizetés nélkül is. */
export async function staffDailyStats(d: Deps, user: StaffUser, venueId: string): Promise<StatsResult<{ stats: BasicDailyStats; plan: VenuePlan }>> {
  if (!user.venueIds.includes(venueId)) return { ok: false, error: "forbidden" };
  const venue = await d.store.getVenue(venueId);
  if (!venue) return { ok: false, error: "not_found" };
  const now = d.now();
  // a folyamatban lévők miatt 2 napra visszamenőleg töltjük be (a mai összesítő ebből szűr)
  const orders = await d.store.listOrders(venueId, startOfLocalDay(now) - 24 * 3600_000);
  return { ok: true, value: { stats: basicDailyStats(orders, now), plan: venue.plan ?? "basic" } };
}

/** Haladó statisztika tetszőleges időszakra – csak előfizetéssel (a szerver dönti el, nem a böngésző). */
export async function staffAdvancedStats(
  d: Deps,
  user: StaffUser,
  venueId: string,
  q: { fromMs: number; toMs: number; targetMs?: number },
): Promise<StatsResult<AdvancedStats>> {
  if (!user.venueIds.includes(venueId)) return { ok: false, error: "forbidden" };
  const venue = await d.store.getVenue(venueId);
  if (!venue) return { ok: false, error: "not_found" };
  if (!hasProStats(venue)) return { ok: false, error: "subscription_required" };
  if (!(q.fromMs < q.toMs) || q.toMs - q.fromMs > 400 * 24 * 3600_000) return { ok: false, error: "invalid" };
  if (q.targetMs !== undefined && !(q.targetMs >= 60_000 && q.targetMs <= 3 * 3600_000)) return { ok: false, error: "invalid" };
  // az előző időszak és a visszatérő vendégek miatt minden korábbi rendelést is betöltünk
  const [orders, feedback, menu] = await Promise.all([d.store.listOrders(venueId, 0), d.store.getFeedback(venueId), d.store.getMenu(venueId)]);
  return { ok: true, value: advancedStats(orders, feedback, { fromMs: q.fromMs, toMs: q.toMs, targetMs: q.targetMs, menu }) };
}

/** CSV-export a könyveléshez – előfizetéssel. */
export async function staffOrdersCsv(d: Deps, user: StaffUser, venueId: string, q: { fromMs: number; toMs: number }): Promise<StatsResult<string>> {
  if (!user.venueIds.includes(venueId)) return { ok: false, error: "forbidden" };
  const venue = await d.store.getVenue(venueId);
  if (!venue) return { ok: false, error: "not_found" };
  if (!hasProStats(venue)) return { ok: false, error: "subscription_required" };
  if (!(q.fromMs < q.toMs)) return { ok: false, error: "invalid" };
  const orders = (await d.store.listOrders(venueId, q.fromMs)).filter((o) => o.createdAt < q.toMs);
  return { ok: true, value: ordersCsv(orders) };
}

/** Csak a kitalált demó helyen: az alap / előfizetett változat váltása (élesben ezt csak a szerver teheti). */
export async function staffSetDemoPlan(d: Deps, user: StaffUser, venueId: string, plan: VenuePlan): Promise<StatsResult<VenuePlan>> {
  if (!user.venueIds.includes(venueId)) return { ok: false, error: "forbidden" };
  const venue = await d.store.getVenue(venueId);
  if (!venue) return { ok: false, error: "not_found" };
  if (!venue.demo || (plan !== "basic" && plan !== "pro")) return { ok: false, error: "forbidden" };
  await d.store.setPlan(venueId, plan);
  return { ok: true, value: plan };
}
