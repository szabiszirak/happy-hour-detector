// Firestore-adapter a Store porthoz (Admin SDK: a biztonsági szabályokat megkerüli, ezért csak a szerveren fut).
// Gyűjtemények: venues/{v}, venues/{v}/tables/{t}, venues/{v}/menu/{i}, orders/{o}, paymentEvents/{auto}, staff/{uid},
// kuponok: promoCodes/{v}/codes/{c}, couponRedemptions/{v}/items/{r}, couponClaims/{v}/items/{c} (kliensről nem olvashatók).
import type { Firestore } from "firebase-admin/firestore";
import { FINAL_STATUSES } from "../../src/domain/order/orderState";
import type { Store } from "../../src/domain/order/service";
import { FieldValue } from "firebase-admin/firestore";
import type { FeedbackSuggestion, GuestFeedback } from "../../src/domain/order/feedback";
import type { CouponClaim, CouponRedemption, MenuItem, Order, PromoCode, PromoPost, Table, Venue, VenueImage } from "../../src/domain/order/types";

const ACTIVE = ["pending_payment", "paid", "accepted", "ready", "rejected", "refund_pending", "refund_failed", "attention"].filter(
  (s) => !(FINAL_STATUSES as readonly string[]).includes(s),
);

export function firestoreStore(db: Firestore): Store {
  const orders = db.collection("orders");
  return {
    async findTableByTokenHash(hash) {
      const q = await db.collectionGroup("tables").where("tokenHash", "==", hash).limit(1).get();
      if (q.empty) return null;
      const doc = q.docs[0];
      return { ...(doc.data() as Omit<Table, "id">), id: doc.id };
    },
    async getVenue(id) {
      const s = await db.doc(`venues/${id}`).get();
      return s.exists ? ({ ...(s.data() as Omit<Venue, "id">), id: s.id } as Venue) : null;
    },
    async getMenu(venueId) {
      const q = await db.collection(`venues/${venueId}/menu`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<MenuItem, "id">), id: d.id }) as MenuItem);
    },
    async activeOrders(venueId) {
      const q = await orders.where("venueId", "==", venueId).where("status", "in", ACTIVE).get();
      return q.docs.map((d) => d.data() as Order);
    },
    async createOrder(order) {
      await orders.doc(order.id).create(order); // create: létező azonosítóra hibát dob
    },
    async getOrder(id) {
      const s = await orders.doc(id).get();
      return s.exists ? (s.data() as Order) : null;
    },
    async findOrderByPaymentId(paymentId) {
      const q = await orders.where("payment.barionPaymentId", "==", paymentId).limit(1).get();
      return q.empty ? null : (q.docs[0].data() as Order);
    },
    async mutateOrder(id, fn) {
      return db.runTransaction(async (tx) => {
        const ref = orders.doc(id);
        const s = await tx.get(ref);
        if (!s.exists) return null;
        const next = fn(s.data() as Order);
        if (!next) return null;
        tx.set(ref, next);
        return next;
      });
    },
    async logPaymentEvent(e) {
      await db.collection("paymentEvents").add(e);
    },
    async getImages(venueId) {
      const q = await db.collection(`venues/${venueId}/images`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<VenueImage, "id">), id: d.id }) as VenueImage);
    },
    async getPromoPosts(venueId) {
      const q = await db.collection(`venues/${venueId}/posts`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<PromoPost, "id">), id: d.id }) as PromoPost);
    },
    async getPromoCodes(venueId) {
      // a kódok külön, kliensről nem olvasható gyűjteményben (promoCodes/{venueId}/codes)
      const q = await db.collection(`promoCodes/${venueId}/codes`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<PromoCode, "id">), id: d.id }) as PromoCode);
    },
    async incrementCodeUse(venueId, codeId) {
      await db.doc(`promoCodes/${venueId}/codes/${codeId}`).update({ usedCount: FieldValue.increment(1) });
    },
    async putMenuItem(item) {
      const { id, ...rest } = item;
      await db.doc(`venues/${item.venueId}/menu/${id}`).set(rest);
    },
    async putImage(img) {
      const { id, ...rest } = img;
      await db.doc(`venues/${img.venueId}/images/${id}`).set(rest);
    },
    async deleteImage(venueId, id) {
      await db.doc(`venues/${venueId}/images/${id}`).delete();
    },
    async putPromoPost(p) {
      const { id, ...rest } = p;
      await db.doc(`venues/${p.venueId}/posts/${id}`).set(rest);
    },
    async deletePromoPost(venueId, id) {
      await db.doc(`venues/${venueId}/posts/${id}`).delete();
    },
    async putPromoCode(c) {
      const { id, ...rest } = c;
      await db.doc(`promoCodes/${c.venueId}/codes/${id}`).set(rest);
    },
    async deletePromoCode(venueId, id) {
      await db.doc(`promoCodes/${venueId}/codes/${id}`).delete();
    },
    async getRedemptions(venueId) {
      const q = await db.collection(`couponRedemptions/${venueId}/items`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<CouponRedemption, "id">), id: d.id }) as CouponRedemption);
    },
    async addRedemption(r) {
      const { id, ...rest } = r;
      await db.doc(`couponRedemptions/${r.venueId}/items/${id}`).set(rest);
    },
    async getClaims(venueId, sinceMs) {
      const q = await db.collection(`couponClaims/${venueId}/items`).where("createdAt", ">=", sinceMs).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<CouponClaim, "id">), id: d.id }) as CouponClaim);
    },
    async putClaim(c) {
      const { id, ...rest } = c;
      await db.doc(`couponClaims/${c.venueId}/items/${id}`).set(rest);
    },
    async mutateClaim(venueId, id, fn) {
      const ref = db.doc(`couponClaims/${venueId}/items/${id}`);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const next = fn({ ...(snap.data() as Omit<CouponClaim, "id">), id: snap.id } as CouponClaim);
        if (!next) return null;
        const { id: _id, ...rest } = next;
        void _id;
        tx.set(ref, rest);
        return next;
      });
    },
    // nyilvános vélemény: venues/{v}/feedback/{orderId}; javaslat (csak személyzet): feedbackPrivate/{v}/items/{orderId}
    async getFeedback(venueId) {
      const q = await db.collection(`venues/${venueId}/feedback`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<GuestFeedback, "id">), id: d.id }) as GuestFeedback);
    },
    async putFeedback(f) {
      const { id, ...rest } = f;
      await db.doc(`venues/${f.venueId}/feedback/${id}`).set(rest);
    },
    async getSuggestions(venueId) {
      const q = await db.collection(`feedbackPrivate/${venueId}/items`).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<FeedbackSuggestion, "id">), id: d.id }) as FeedbackSuggestion);
    },
    async putSuggestion(x) {
      const { id, ...rest } = x;
      await db.doc(`feedbackPrivate/${x.venueId}/items/${id}`).set(rest);
    },
    async deleteSuggestion(venueId, id) {
      await db.doc(`feedbackPrivate/${venueId}/items/${id}`).delete();
    },
    async findVenuesByPlaceId(placeId) {
      const q = await db.collection("venues").where("hhdPlaceId", "==", placeId).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Venue, "id">), id: d.id }) as Venue);
    },
    async listLinkedVenues() {
      // csak aktív helyek – a kötést (hhdPlaceId) csak admin állítja
      const q = await db.collection("venues").where("status", "==", "active").get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Venue, "id">), id: d.id }) as Venue).filter((v) => !!v.hhdPlaceId);
    },
    async setNoteChips(venueId, chips) {
      await db.doc(`venues/${venueId}`).update({ noteChips: chips });
    },
    async listOrders(venueId, sinceMs) {
      const q = await orders.where("venueId", "==", venueId).where("createdAt", ">=", sinceMs).get();
      return q.docs.map((d) => d.data() as Order);
    },
    async setPlan(venueId, plan) {
      await db.doc(`venues/${venueId}`).update({ plan });
    },
    async setOrderingPaused(venueId, paused) {
      await db.doc(`venues/${venueId}`).update({ orderingPaused: paused });
    },
  };
}
