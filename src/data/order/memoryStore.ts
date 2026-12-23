// Memóriabeli Store – a tesztekhez és a böngészős demóhoz. Élesben Firestore-adapter (functions/src/firestoreStore.ts).
import { FINAL_STATUSES } from "../../domain/order/orderState";
import type { Store } from "../../domain/order/service";
import type { FeedbackSuggestion, GuestFeedback } from "../../domain/order/feedback";
import type { CouponClaim, CouponRedemption, MenuItem, Order, PromoCode, PromoPost, Table, Venue, VenueImage } from "../../domain/order/types";

export interface MemoryData {
  venues: Venue[];
  tables: Table[];
  menu: MenuItem[];
  orders: Order[];
  images: VenueImage[];
  posts: PromoPost[];
  codes: PromoCode[];
  feedback: GuestFeedback[];
  suggestions: FeedbackSuggestion[];
  paymentEvents: { paymentId: string; orderId?: string; at: number; result: string }[];
  redemptions: CouponRedemption[];
  claims: CouponClaim[];
}

export const emptyData = (): MemoryData => ({ venues: [], tables: [], menu: [], orders: [], images: [], posts: [], codes: [], feedback: [], suggestions: [], paymentEvents: [], redemptions: [], claims: [] });

/** Régebbi mentésből hiányzó gyűjtemények pótlása. */
export function upgradeData(d: Partial<MemoryData>): MemoryData {
  return { ...emptyData(), ...d } as MemoryData;
}

function upsert<T extends { id: string; venueId: string }>(list: T[], x: T) {
  const i = list.findIndex((y) => y.id === x.id && y.venueId === x.venueId);
  if (i >= 0) list[i] = JSON.parse(JSON.stringify(x)) as T;
  else list.push(JSON.parse(JSON.stringify(x)) as T);
}
function remove<T extends { id: string; venueId: string }>(list: T[], venueId: string, id: string) {
  const i = list.findIndex((y) => y.id === id && y.venueId === venueId);
  if (i >= 0) list.splice(i, 1);
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** `onChange`: minden írás után meghívódik (a demó ezzel menti localStorage-ba és értesíti a többi fület). */
export function memoryStore(data: MemoryData, onChange?: (d: MemoryData) => void): Store & { data: MemoryData } {
  const changed = () => onChange?.(data);
  return {
    data,
    async findTableByTokenHash(hash) {
      return clone(data.tables.find((t) => t.tokenHash === hash) ?? null);
    },
    async getVenue(id) {
      return clone(data.venues.find((v) => v.id === id) ?? null);
    },
    async getMenu(venueId) {
      return clone(data.menu.filter((m) => m.venueId === venueId));
    },
    async activeOrders(venueId) {
      return clone(data.orders.filter((o) => o.venueId === venueId && !FINAL_STATUSES.includes(o.status)));
    },
    async createOrder(order) {
      if (data.orders.some((o) => o.id === order.id)) throw new Error("duplicate order id");
      data.orders.push(clone(order));
      changed();
    },
    async getOrder(id) {
      return clone(data.orders.find((o) => o.id === id) ?? null);
    },
    async findOrderByPaymentId(paymentId) {
      return clone(data.orders.find((o) => o.payment?.barionPaymentId === paymentId) ?? null);
    },
    async mutateOrder(id, fn) {
      const i = data.orders.findIndex((o) => o.id === id);
      if (i < 0) return null;
      const next = fn(clone(data.orders[i]));
      if (!next) return null;
      data.orders[i] = clone(next);
      changed();
      return clone(next);
    },
    async getImages(venueId) {
      return clone(data.images.filter((x) => x.venueId === venueId));
    },
    async getPromoPosts(venueId) {
      return clone(data.posts.filter((x) => x.venueId === venueId));
    },
    async getPromoCodes(venueId) {
      return clone(data.codes.filter((x) => x.venueId === venueId));
    },
    async incrementCodeUse(venueId, codeId) {
      const c = data.codes.find((x) => x.id === codeId && x.venueId === venueId);
      if (c) c.usedCount++;
      changed();
    },
    async getRedemptions(venueId) {
      return clone(data.redemptions.filter((x) => x.venueId === venueId));
    },
    async addRedemption(r) {
      upsert(data.redemptions, r);
      changed();
    },
    async getClaims(venueId, sinceMs) {
      return clone(data.claims.filter((x) => x.venueId === venueId && x.createdAt >= sinceMs));
    },
    async putClaim(c) {
      upsert(data.claims, c);
      // a demóban a régi (egy napnál régebbi) kódokat kidobjuk, hogy a mentés kicsi maradjon
      const cutoff = c.createdAt - 24 * 3_600_000;
      for (let i = data.claims.length - 1; i >= 0; i--) if (data.claims[i].createdAt < cutoff) data.claims.splice(i, 1);
      changed();
    },
    async mutateClaim(venueId, id, fn) {
      const i = data.claims.findIndex((x) => x.id === id && x.venueId === venueId);
      if (i < 0) return null;
      const next = fn(clone(data.claims[i]));
      if (!next) return null;
      data.claims[i] = clone(next);
      changed();
      return clone(next);
    },
    async putMenuItem(item) {
      upsert(data.menu, item);
      changed();
    },
    async putImage(img) {
      upsert(data.images, img);
      changed();
    },
    async deleteImage(venueId, id) {
      remove(data.images, venueId, id);
      changed();
    },
    async putPromoPost(p) {
      upsert(data.posts, p);
      changed();
    },
    async deletePromoPost(venueId, id) {
      remove(data.posts, venueId, id);
      changed();
    },
    async putPromoCode(c) {
      upsert(data.codes, c);
      changed();
    },
    async deletePromoCode(venueId, id) {
      remove(data.codes, venueId, id);
      changed();
    },
    async listOrders(venueId, sinceMs) {
      return clone(data.orders.filter((o) => o.venueId === venueId && o.createdAt >= sinceMs));
    },
    async setPlan(venueId, plan) {
      const v = data.venues.find((x) => x.id === venueId);
      if (v) v.plan = plan;
      changed();
    },
    async setOrderingPaused(venueId, paused) {
      const v = data.venues.find((x) => x.id === venueId);
      if (v) v.orderingPaused = paused;
      changed();
    },
    async setNoteChips(venueId, chips) {
      const v = data.venues.find((x) => x.id === venueId);
      if (v) v.noteChips = JSON.parse(JSON.stringify(chips));
      changed();
    },
    async getFeedback(venueId) {
      return clone(data.feedback.filter((x) => x.venueId === venueId));
    },
    async putFeedback(f) {
      upsert(data.feedback, f);
      changed();
    },
    async getSuggestions(venueId) {
      return clone(data.suggestions.filter((x) => x.venueId === venueId));
    },
    async putSuggestion(x) {
      upsert(data.suggestions, x);
      changed();
    },
    async deleteSuggestion(venueId, id) {
      remove(data.suggestions, venueId, id);
      changed();
    },
    async findVenuesByPlaceId(placeId) {
      return clone(data.venues.filter((v) => v.hhdPlaceId === placeId));
    },
    async listLinkedVenues() {
      return clone(data.venues.filter((v) => !!v.hhdPlaceId));
    },
    async logPaymentEvent(e) {
      data.paymentEvents.push(e);
      if (data.paymentEvents.length > 500) data.paymentEvents.splice(0, data.paymentEvents.length - 500);
      changed();
    },
  };
}
