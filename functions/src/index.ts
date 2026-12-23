// Cloud Functions belépési pontok – vékony réteg; a logika a src/domain/service.ts-ben van (tesztelt).
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  cancelPayment,
  createOrder,
  getGuestOrder,
  handleBarionCallback,
  quoteCart,
  resolveTable,
  retryRefund,
  staffAct,
  staffDeleteImage,
  staffDeletePromoCode,
  staffDeletePromoPost,
  staffSaveImage,
  staffSaveMenuItem,
  staffSavePromoCode,
  staffSavePromoPost,
  staffSetOrderingPaused,
  staffSetItemAvailable,
  staffSetItemImage,
  staffSetNoteChips,
  staffSetPostActive,
  staffSetPostImage,
  sweepPending,
  submitFeedback,
  getMyFeedback,
  getVenueFeedback,
  getPlaceFeedback,
  feedbackTagSuggestions,
  staffFeedbackInbox,
  staffDailyStats,
  staffAdvancedStats,
  staffOrdersCsv,
  staffMarkSuggestionRead,
  type Deps,
  type StaffAction,
} from "../../src/domain/order/service";
import { getClaimStatus, issueCouponClaim, listPlaceCoupons, listVenueCoupons, staffCouponStats, staffRedeemCoupon } from "../../src/domain/order/couponService";
import { getStorage } from "firebase-admin/storage";
import { webCrypto } from "../../src/data/order/webCrypto";
import { barionHttp } from "./barionHttp";
import { firestoreStore } from "./firestoreStore";
import { proposalPort } from "./priceProposalStore";
import { decidePriceProposal, submitPriceProposal, sweepPriceProposals, votePriceProposal } from "../../src/domain/priceProposalService";
import type { ProposalInput } from "../../src/domain/priceProposals";

initializeApp();
const db = getFirestore();

const BARION_POS_KEY = defineSecret("BARION_POS_KEY");
const BARION_ENV = defineString("BARION_ENV", { default: "test" }); // "test" | "live"
const PLATFORM_PAYEE = defineString("PLATFORM_PAYEE"); // a platform Barion-fiókja (jutalék)
const PUBLIC_BASE_URL = defineString("PUBLIC_BASE_URL"); // pl. https://scan-and-sip.web.app/
const CALLBACK_URL = defineString("CALLBACK_URL"); // a barionCallback függvény nyilvános címe

const REGION = "europe-west3";
const opts = { region: REGION, secrets: [BARION_POS_KEY] };

function deps(): Deps {
  const env = BARION_ENV.value() === "live" ? "live" : "test";
  return {
    store: firestoreStore(db),
    barion: barionHttp(env, BARION_POS_KEY.value()),
    crypto: webCrypto,
    now: () => Date.now(),
    config: {
      platformPayee: PLATFORM_PAYEE.value(),
      redirectBaseUrl: `${PUBLIC_BASE_URL.value().replace(/\/?$/, "/")}#/rendeles`,
      callbackUrl: CALLBACK_URL.value(),
    },
  };
}

/** A pultos jogosultságai: staff/{uid}.venueIds – csak admin írhatja (Admin SDK / konzol). */
async function staffUser(uid: string | undefined) {
  if (!uid) throw new HttpsError("unauthenticated", "Bejelentkezés szükséges.");
  const s = await db.doc(`staff/${uid}`).get();
  const venueIds = (s.get("venueIds") as string[] | undefined) ?? [];
  if (!venueIds.length) throw new HttpsError("permission-denied", "Nincs pultos jogosultság.");
  return { uid, venueIds };
}

/** Vendég: QR-token → hely, asztal, étlap. */
export const resolveTableFn = onCall(opts, async (req) => {
  const { token } = (req.data ?? {}) as Record<string, unknown>;
  const info = typeof token === "string" ? await resolveTable(deps(), token) : null;
  if (!info) throw new HttpsError("not-found", "Ez a QR-kód nem érvényes.");
  return info;
});

/** Vendég: rendelés + fizetés indítása. Bejelentkezés nem kell (QR-token + 18+ jelölés). */
export const createOrderFn = onCall({ ...opts, enforceAppCheck: false }, async (req) => {
  const { token, cart, tipHuf, ageConfirmed, promoCode, expectedTotalHuf, deviceId } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof token !== "string" || !Array.isArray(cart) || typeof tipHuf !== "number") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return createOrder(deps(), {
    token,
    cart: cart.slice(0, 50),
    tipHuf,
    ageConfirmed: ageConfirmed === true,
    ...(typeof promoCode === "string" && promoCode ? { promoCode: promoCode.slice(0, 20) } : {}),
    ...(typeof expectedTotalHuf === "number" ? { expectedTotalHuf } : {}),
    ...(typeof deviceId === "string" ? { deviceId: deviceId.slice(0, 40) } : {}),
  });
});

/** Vendég: árajánlat a kosárra (kóddal). Kódpróbálgatás ellen élesben App Check + mennyiségkorlát ajánlott. */
export const quoteCartFn = onCall(opts, async (req) => {
  const { token, cart, promoCode, deviceId } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof token !== "string" || !Array.isArray(cart)) throw new HttpsError("invalid-argument", "Hibás kérés.");
  return quoteCart(deps(), token, cart.slice(0, 50), typeof promoCode === "string" ? promoCode.slice(0, 20) : undefined, typeof deviceId === "string" ? deviceId.slice(0, 40) : undefined);
});

/**
 * Vendég: kuponok (2026-12-23). list – a hely / térképes hely nyilvános kuponjai; claim – 4 karakteres beváltókód
 * a pulthoz (10 percig); status – beváltották-e már. A vendég azonosítója a böngésző véletlen azonosítója.
 */
export const couponFn = onCall(opts, async (req) => {
  const x = (req.data ?? {}) as Record<string, unknown>;
  const deviceId = typeof x.deviceId === "string" ? x.deviceId.slice(0, 40) : undefined;
  const d = deps();
  switch (x.op) {
    case "listVenue":
      if (typeof x.venueId !== "string") break;
      return listVenueCoupons(d, x.venueId, deviceId);
    case "listPlace":
      if (typeof x.placeId !== "string") break;
      return listPlaceCoupons(d, x.placeId, deviceId);
    case "claim":
      if (typeof x.venueId !== "string" || typeof x.codeId !== "string") break;
      return issueCouponClaim(d, { venueId: x.venueId, codeId: x.codeId, ...(deviceId ? { deviceId } : {}) });
    case "status":
      if (typeof x.venueId !== "string" || typeof x.claimId !== "string") break;
      return getClaimStatus(d, { venueId: x.venueId, claimId: x.claimId, ...(deviceId ? { deviceId } : {}) });
  }
  throw new HttpsError("invalid-argument", "Hibás kérés.");
});

/** Pult: kupon beváltása (a vendég 4 karakteres kódja vagy titkos kód) és kuponstatisztika. */
export const staffCouponFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const x = (req.data ?? {}) as Record<string, unknown>;
  if (typeof x.venueId !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  if (x.op === "redeem" && typeof x.code === "string") return staffRedeemCoupon(deps(), user, x.venueId, x.code.slice(0, 20));
  if (x.op === "stats") return staffCouponStats(deps(), user, x.venueId);
  throw new HttpsError("invalid-argument", "Hibás kérés.");
});

/** Vendég: visszalépés a fizetési oldalról (a szerver ellenőrzi a Barionnál, mielőtt megszakítja). */
export const cancelPaymentFn = onCall(opts, async (req) => {
  const { orderId, guestKey } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof orderId !== "string" || typeof guestKey !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return { status: await cancelPayment(deps(), orderId, guestKey) };
});

/** Vendég: saját rendelés állapota (titkos kulccsal). */
export const getOrderFn = onCall(opts, async (req) => {
  const { orderId, guestKey } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof orderId !== "string" || typeof guestKey !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  const view = await getGuestOrder(deps(), orderId, guestKey);
  if (!view) throw new HttpsError("not-found", "Nincs ilyen rendelés.");
  return view;
});

/** Barion → szerver értesítés. Mindig 200-zal válaszol (a Barion különben újrapróbálja); a feldolgozás idempotens. */
export const barionCallback = onRequest({ ...opts, cors: false }, async (req, res) => {
  try {
    const r = await handleBarionCallback(deps(), req.body, req.query as Record<string, unknown>);
    res.status(r.status === "bad_request" ? 400 : 200).send(r.status);
  } catch (e) {
    console.error("barionCallback", e);
    res.status(500).send("error"); // átmeneti hiba: a Barion újraküldi
  }
});

/** Pult: elfogad / kész / kihozva / elutasít (visszatérítéssel). */
export const staffActionFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const { orderId, action } = (req.data ?? {}) as { orderId?: unknown; action?: StaffAction };
  if (typeof orderId !== "string" || !action || typeof action !== "object") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return staffAct(deps(), user, orderId, action);
});

export const retryRefundFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const { orderId } = (req.data ?? {}) as { orderId?: unknown };
  if (typeof orderId !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return retryRefund(deps(), user, orderId);
});

/** 10 percenként: a fizetési ablakon (15 perc) túl függő rendelések lezárása a Barion-állapot alapján. */
export const sweepPendingFn = onSchedule({ ...opts, schedule: "every 10 minutes" }, async () => {
  const venues = await db.collection("venues").where("status", "==", "active").get();
  for (const v of venues.docs) await sweepPending(deps(), v.id, 20 * 60_000);
});

// ---------- Kínálat (kocsmáros): étlap, képek, akció-posztok, promóciós kódok ----------
// A kliens közvetlenül nem írhatja ezeket (firestore.rules); a szerver a domain-ellenőrzésekkel menti.

type ContentOp =
  | { op: "saveMenuItem"; item: Parameters<typeof staffSaveMenuItem>[2] }
  | { op: "savePost"; post: Parameters<typeof staffSavePromoPost>[2] }
  | { op: "deletePost"; venueId: string; id: string }
  | { op: "saveCode"; code: Parameters<typeof staffSavePromoCode>[2] }
  | { op: "deleteCode"; venueId: string; id: string }
  | { op: "deleteImage"; venueId: string; id: string }
  | { op: "setOrderingPaused"; venueId: string; paused: boolean }
  | { op: "setItemAvailable"; venueId: string; itemId: string; available: boolean }
  | { op: "setItemImage"; venueId: string; itemId: string; imageId: string | null }
  | { op: "setPostActive"; venueId: string; postId: string; active: boolean }
  | { op: "setPostImage"; venueId: string; postId: string; imageId: string | null }
  | { op: "setNoteChips"; venueId: string; chips: Parameters<typeof staffSetNoteChips>[3] };

export const staffContentFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const x = (req.data ?? {}) as ContentOp;
  const d = deps();
  switch (x.op) {
    case "saveMenuItem":
      return staffSaveMenuItem(d, user, x.item);
    case "savePost":
      return staffSavePromoPost(d, user, x.post);
    case "deletePost":
      return staffDeletePromoPost(d, user, x.venueId, x.id);
    case "saveCode":
      return staffSavePromoCode(d, user, x.code);
    case "deleteCode":
      return staffDeletePromoCode(d, user, x.venueId, x.id);
    case "deleteImage": {
      const img = (await d.store.getImages(x.venueId)).find((i) => i.id === x.id);
      const r = await staffDeleteImage(d, user, x.venueId, x.id);
      const path = img?.src.match(/\/o\/([^?]+)/)?.[1];
      if (r.ok && path && decodeURIComponent(path).startsWith(`venues/${x.venueId}/images/`))
        await getStorage().bucket().file(decodeURIComponent(path)).delete({ ignoreNotFound: true });
      return r;
    }
    case "setOrderingPaused":
      return staffSetOrderingPaused(d, user, x.venueId, x.paused === true);
    case "setItemAvailable":
      return staffSetItemAvailable(d, user, x.venueId, x.itemId, x.available === true);
    case "setItemImage":
      return staffSetItemImage(d, user, x.venueId, x.itemId, typeof x.imageId === "string" ? x.imageId : null);
    case "setPostActive":
      return staffSetPostActive(d, user, x.venueId, x.postId, x.active === true);
    case "setPostImage":
      return staffSetPostImage(d, user, x.venueId, x.postId, typeof x.imageId === "string" ? x.imageId : null);
    case "setNoteChips":
      return staffSetNoteChips(d, user, x.venueId, x.chips && typeof x.chips === "object" ? x.chips : {});
    default:
      throw new HttpsError("invalid-argument", "Ismeretlen művelet.");
  }
});

/**
 * Feltöltött kép regisztrálása: a kliens a Storage-ba tölti (venues/{v}/images/{uploadId}.webp, a storage.rules szerint
 * csak a hely személyzete, csak kép, max. 1,5 MB), majd ez a függvény a fájl valódi metaadataiból menti a képet.
 */
export const registerImageFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const { venueId, uploadId, width, height, alt } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof venueId !== "string" || typeof uploadId !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(uploadId)) throw new HttpsError("invalid-argument", "Hibás kérés.");
  const file = getStorage().bucket().file(`venues/${venueId}/images/${uploadId}.webp`);
  const [meta] = await file.getMetadata();
  const mime = meta.contentType === "image/jpeg" ? "image/jpeg" : "image/webp";
  const token = meta.metadata?.firebaseStorageDownloadTokens;
  if (typeof token !== "string") throw new HttpsError("failed-precondition", "A feltöltött fájl nem érhető el.");
  return staffSaveImage(deps(), user, {
    venueId,
    src: `https://firebasestorage.googleapis.com/v0/b/${file.bucket.name}/o/${encodeURIComponent(file.name)}?alt=media&token=${encodeURIComponent(token.split(",")[0])}`,
    width: Number(width),
    height: Number(height),
    mime,
    bytes: Number(meta.size),
    alt: typeof alt === "string" ? alt.slice(0, 120) : "",
  });
});

// ---------- Vásárlói vélemények (csak igazoltan rendelt vendég írhat; a javaslat csak a személyzeté) ----------

export const submitFeedbackFn = onCall(opts, async (req) => {
  const { orderId, guestKey, rating, tags, comment, suggestion } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof orderId !== "string" || typeof guestKey !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return submitFeedback(deps(), orderId, guestKey, {
    rating: Number(rating),
    tags: Array.isArray(tags) ? tags.filter((t): t is string => typeof t === "string").slice(0, 10) : [],
    comment: typeof comment === "string" ? comment.slice(0, 400) : undefined,
    suggestion: typeof suggestion === "string" ? suggestion.slice(0, 400) : undefined,
  });
});

export const myFeedbackFn = onCall(opts, async (req) => {
  const { orderId, guestKey } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof orderId !== "string" || typeof guestKey !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return getMyFeedback(deps(), orderId, guestKey);
});

export const feedbackTagsFn = onCall(opts, async (req) => {
  const { orderId, guestKey, typed, already } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof orderId !== "string" || typeof guestKey !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  return feedbackTagSuggestions(deps(), orderId, guestKey, typeof typed === "string" ? typed.slice(0, 30) : "", Array.isArray(already) ? already.filter((t): t is string => typeof t === "string") : []);
});

/** Nyilvános összesítő: a vendég étlapjához (venueId) vagy a térképes adatlaphoz (placeId). */
export const publicFeedbackFn = onCall(opts, async (req) => {
  const { venueId, placeId } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof venueId === "string") return getVenueFeedback(deps(), venueId);
  if (typeof placeId === "string") return getPlaceFeedback(deps(), placeId);
  throw new HttpsError("invalid-argument", "Hibás kérés.");
});

export const staffFeedbackFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const { op, venueId, id, read } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof venueId !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  if (op === "inbox") return staffFeedbackInbox(deps(), user, venueId);
  if (op === "markRead" && typeof id === "string") return staffMarkSuggestionRead(deps(), user, venueId, id, read === true);
  throw new HttpsError("invalid-argument", "Ismeretlen művelet.");
});

// ---------- Statisztika: alap (ma) mindenkinek, haladó és CSV csak előfizetéssel (a szerver ellenőrzi) ----------

export const staffStatsFn = onCall(opts, async (req) => {
  const user = await staffUser(req.auth?.uid);
  const { op, venueId, fromMs, toMs, targetMs } = (req.data ?? {}) as Record<string, unknown>;
  if (typeof venueId !== "string") throw new HttpsError("invalid-argument", "Hibás kérés.");
  if (op === "daily") return staffDailyStats(deps(), user, venueId);
  if (typeof fromMs !== "number" || typeof toMs !== "number") throw new HttpsError("invalid-argument", "Hibás időszak.");
  if (op === "advanced") return staffAdvancedStats(deps(), user, venueId, { fromMs, toMs, ...(typeof targetMs === "number" ? { targetMs } : {}) });
  if (op === "csv") return staffOrdersCsv(deps(), user, venueId, { fromMs, toMs });
  throw new HttpsError("invalid-argument", "Ismeretlen művelet.");
});

// ---------- Vendégek ár-változás jelzései (D) ----------
// A kliens nem írhatja a priceProposals / priceHistory gyűjteményt és a gazdás hely itallapját; minden döntés itt,
// tranzakcióban születik (domain/priceProposalService.ts – ugyanaz a logika, mint a demóban).

type ProposalOp =
  | { op: "submit"; input: ProposalInput }
  | { op: "vote"; id: string; vote: "up" | "down" }
  | { op: "decide"; id: string; accept: boolean };

export const priceProposalFn = onCall({ region: REGION }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Bejelentkezés szükséges.");
  const who = { uid, name: String(req.auth?.token.name ?? "Vendég").slice(0, 60), isAdmin: req.auth?.token.admin === true };
  const d = (req.data ?? {}) as Partial<ProposalOp> & Record<string, unknown>;
  return db.runTransaction(async (tx) => {
    const port = proposalPort(db, tx);
    if (d.op === "submit" && d.input && typeof d.input === "object") {
      const i = d.input as ProposalInput;
      if (typeof i.placeId !== "string" || typeof i.newPrice !== "number") throw new HttpsError("invalid-argument", "Hibás kérés.");
      return submitPriceProposal(port, who, i);
    }
    if (d.op === "vote" && typeof d.id === "string" && (d.vote === "up" || d.vote === "down")) return votePriceProposal(port, who, d.id, d.vote);
    if (d.op === "decide" && typeof d.id === "string" && typeof d.accept === "boolean") return decidePriceProposal(port, who, d.id, d.accept);
    throw new HttpsError("invalid-argument", "Hibás kérés.");
  });
});

/** Óránként: lejárat (14 nap), a kocsmáros 7 napos határideje utáni szavazásos döntés, emlékeztető. */
export const sweepPriceProposalsFn = onSchedule({ region: REGION, schedule: "every 60 minutes" }, async () => {
  await db.runTransaction((tx) => sweepPriceProposals(proposalPort(db, tx)));
});
