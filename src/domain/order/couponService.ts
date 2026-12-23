// Kuponok – szerveroldali műveletek (élesben Cloud Functions, a demóban a böngészőben fut ugyanez).
// A vendég csak azt kéri, hogy „ezt a kupont szeretném használni”; hogy érvényes-e, és beváltható-e, itt dől el.
import { tx } from "../text";
import {
  CLAIM_TTL_MS,
  barInstruction,
  couponCard,
  couponLiveError,
  generateShortCode,
  isShortCode,
  normalizeShortCode,
  periodKey,
  perGuestText,
  publicCoupons,
  usedByGuest,
  type CouponCard,
} from "./coupons";
import { CODE_ERROR_TEXT, describeCode, normalizeCode, type CodeError } from "./promo";
import { isValidToken, encodeToken, TOKEN_BYTES } from "./tableToken";
import type { Deps, StaffUser } from "./service";
import type { CouponClaim, CouponRedemption, MenuItem, Order, PromoCode } from "./types";

/** Álnevesített vendég-azonosító helyenként (a böngésző véletlen azonosítója + hely, lenyomatolva). */
export async function guestRefFor(d: Deps, venueId: string, deviceId: string | undefined): Promise<string | undefined> {
  return isValidToken(deviceId) ? (await d.crypto.sha256Hex(`${venueId}:${deviceId}`)).slice(0, 32) : undefined;
}

const describe = (menu: readonly MenuItem[]) => (c: PromoCode) => describeCode(c, menu);

/** A hely nyilvános, most élő kuponjai a vendégnek (a már felhasználtak jelölve). */
export async function listVenueCoupons(d: Deps, venueId: string, deviceId?: string): Promise<CouponCard[]> {
  const venue = await d.store.getVenue(venueId);
  if (!venue || venue.status !== "active") return [];
  const now = d.now();
  const codes = publicCoupons(await d.store.getPromoCodes(venueId), now);
  if (!codes.length) return [];
  const [menu, guestRef] = await Promise.all([d.store.getMenu(venueId), guestRefFor(d, venueId, deviceId)]);
  const redemptions = guestRef ? await d.store.getRedemptions(venueId) : [];
  return codes.map((c) => couponCard(c, menu, usedByGuest(c, redemptions, guestRef, now), describe(menu), now));
}

export interface VenueCoupons {
  venueId: string;
  venueName: string;
  coupons: CouponCard[];
}

/** A térképes adatlaphoz: a helyhez kötött (admin által összekapcsolt), aktív, NEM demó rendelési hely kuponjai. */
export async function listPlaceCoupons(d: Deps, placeId: string, deviceId?: string): Promise<VenueCoupons[]> {
  const venues = (await d.store.findVenuesByPlaceId(placeId)).filter((v) => !v.demo && v.status === "active");
  const out: VenueCoupons[] = [];
  for (const v of venues) {
    const coupons = await listVenueCoupons(d, v.id, deviceId);
    if (coupons.length) out.push({ venueId: v.id, venueName: v.name, coupons });
  }
  return out;
}

/** Mely térképes helyeken van most nyilvános kupon (a listában 🎟️ jel). Demó hely soha. */
export async function placesWithCoupons(d: Deps): Promise<Set<string>> {
  const now = d.now();
  const out = new Set<string>();
  for (const v of await d.store.listLinkedVenues()) {
    if (v.demo || v.status !== "active" || !v.hhdPlaceId) continue;
    if (publicCoupons(await d.store.getPromoCodes(v.id), now).length) out.add(v.hhdPlaceId);
  }
  return out;
}

// ---------- pultnál beváltás: a vendég kér egy rövid kódot ----------

export type ClaimError = CodeError | "needs_device";
export type ClaimResult =
  | { ok: true; claim: { id: string; shortCode: string; expiresAt: number }; title: string; deal: string; perGuest: string }
  | { ok: false; error: ClaimError; message: string };

const NEEDS_DEVICE = (): string => tx("A kuponhoz engedélyezd a böngésző tárhelyét (sütiket), különben nem tudjuk, használtad-e már.");

/** A vendég „Kupon használata” gombja: 10 percig érvényes 4 karakteres kód, amit a pultnál bediktál / megmutat. */
export async function issueCouponClaim(d: Deps, input: { venueId: string; codeId: string; deviceId?: string }): Promise<ClaimResult> {
  const venue = await d.store.getVenue(input.venueId);
  const code = venue && venue.status === "active" ? (await d.store.getPromoCodes(input.venueId)).find((c) => c.id === input.codeId && c.visibility === "public") : undefined;
  if (!code) return { ok: false, error: "unknown", message: tx(CODE_ERROR_TEXT.unknown) };
  const now = d.now();
  const live = couponLiveError(code, now);
  if (live) return { ok: false, error: live, message: tx(CODE_ERROR_TEXT[live]) };
  const guestRef = await guestRefFor(d, input.venueId, input.deviceId);
  if (!guestRef) return { ok: false, error: "needs_device", message: NEEDS_DEVICE() };
  if (usedByGuest(code, await d.store.getRedemptions(input.venueId), guestRef, now)) return { ok: false, error: "guest_limit", message: tx(CODE_ERROR_TEXT.guest_limit) };
  const menu = await d.store.getMenu(input.venueId);
  const head = { title: code.title?.trim() || describeCode(code, menu), deal: describeCode(code, menu), perGuest: perGuestText(code.perGuest) };
  const claims = await d.store.getClaims(input.venueId, now - CLAIM_TTL_MS);
  // ugyanannak a vendégnek ugyanarra a kuponra egyszerre egy élő kódja lehet
  const mine = claims.find((c) => c.codeId === code.id && c.guestRef === guestRef && !c.redeemedAt && c.expiresAt > now);
  if (mine) return { ok: true, claim: { id: mine.id, shortCode: mine.shortCode, expiresAt: mine.expiresAt }, ...head };
  const taken = new Set(claims.filter((c) => !c.redeemedAt && c.expiresAt > now).map((c) => c.shortCode));
  const claim: CouponClaim = {
    id: `cl_${now.toString(36)}_${encodeToken(d.crypto.randomBytes(TOKEN_BYTES)).replace(/[-_]/g, "x").slice(0, 8)}`,
    venueId: input.venueId,
    codeId: code.id,
    shortCode: generateShortCode(taken, d.rand),
    guestRef,
    createdAt: now,
    expiresAt: now + CLAIM_TTL_MS,
  };
  await d.store.putClaim(claim);
  return { ok: true, claim: { id: claim.id, shortCode: claim.shortCode, expiresAt: claim.expiresAt }, ...head };
}

/** A vendég képernyője ezzel látja, hogy a pult beváltotta-e már a kódját. */
export async function getClaimStatus(
  d: Deps,
  input: { venueId: string; claimId: string; deviceId?: string },
): Promise<{ status: "waiting" | "redeemed" | "expired"; expiresAt: number; redeemedAt?: number } | null> {
  const guestRef = await guestRefFor(d, input.venueId, input.deviceId);
  const claim = (await d.store.getClaims(input.venueId, 0)).find((c) => c.id === input.claimId);
  if (!claim || !guestRef || claim.guestRef !== guestRef) return null;
  if (claim.redeemedAt) return { status: "redeemed", expiresAt: claim.expiresAt, redeemedAt: claim.redeemedAt };
  return { status: claim.expiresAt > d.now() ? "waiting" : "expired", expiresAt: claim.expiresAt };
}

// ---------- pult: beváltás ----------

export type RedeemError = CodeError | "forbidden" | "bad_input" | "claim_expired" | "already_redeemed";
export type RedeemResult =
  | { ok: true; via: "claim" | "code"; title: string; deal: string; perGuest: string; instructions: string[]; usedCount: number; maxUses?: number }
  | { ok: false; error: RedeemError; message: string };

const REDEEM_TEXT: Record<"forbidden" | "bad_input" | "claim_expired" | "already_redeemed", () => string> = {
  forbidden: () => tx("Ehhez a helyhez nincs jogosultságod."),
  bad_input: () => tx("Írd be a vendég 4 karakteres kódját (vagy a titkos kódot)."),
  claim_expired: () => tx("Ez a kód lejárt (10 percig érvényes) – a vendég kérjen újat az appban."),
  already_redeemed: () => tx("Ezt a kódot már beváltották."),
};

/**
 * Pult: a vendég 4 karakteres kódjának beváltása (nyilvános kupon), vagy egy titkos kód szavának beírása.
 * A kupon érvényességét, a vendégenkénti gyakoriságot és az összesített korlátot itt, a beváltás pillanatában
 * ellenőrizzük újra; a kód egyszer váltható be.
 */
export async function staffRedeemCoupon(d: Deps, user: StaffUser, venueId: string, raw: string): Promise<RedeemResult> {
  if (!user.venueIds.includes(venueId)) return { ok: false, error: "forbidden", message: REDEEM_TEXT.forbidden() };
  const now = d.now();
  const [codes, menu] = await Promise.all([d.store.getPromoCodes(venueId), d.store.getMenu(venueId)]);
  const short = normalizeShortCode(raw);
  const finish = async (code: PromoCode, via: "claim" | "code", guestRef?: string): Promise<RedeemResult> => {
    const r: CouponRedemption = {
      id: `rd_${now.toString(36)}_${encodeToken(d.crypto.randomBytes(TOKEN_BYTES)).replace(/[-_]/g, "x").slice(0, 6)}`,
      venueId,
      codeId: code.id,
      ...(guestRef ? { guestRef } : {}),
      ...(code.perGuest ? { periodKey: periodKey(code.perGuest, now) } : {}),
      via: "bar",
      at: now,
    };
    await d.store.addRedemption(r);
    await d.store.incrementCodeUse(venueId, code.id);
    return {
      ok: true,
      via,
      title: code.title?.trim() || describeCode(code, menu),
      deal: describeCode(code, menu),
      perGuest: perGuestText(code.perGuest),
      instructions: barInstruction(code, menu),
      usedCount: code.usedCount + 1,
      ...(code.maxUses !== undefined ? { maxUses: code.maxUses } : {}),
    };
  };

  if (isShortCode(short)) {
    const claim = (await d.store.getClaims(venueId, now - 24 * 3_600_000)).filter((c) => c.shortCode === short).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (claim) {
      if (claim.redeemedAt) return { ok: false, error: "already_redeemed", message: REDEEM_TEXT.already_redeemed() };
      if (claim.expiresAt <= now) return { ok: false, error: "claim_expired", message: REDEEM_TEXT.claim_expired() };
      const code = codes.find((c) => c.id === claim.codeId);
      if (!code) return { ok: false, error: "unknown", message: tx(CODE_ERROR_TEXT.unknown) };
      const live = couponLiveError(code, now);
      if (live) return { ok: false, error: live, message: tx(CODE_ERROR_TEXT[live]) };
      if (usedByGuest(code, await d.store.getRedemptions(venueId), claim.guestRef, now)) return { ok: false, error: "guest_limit", message: tx(CODE_ERROR_TEXT.guest_limit) };
      // atomi: csak az egyik pultos válthatja be (ha ketten egyszerre próbálják)
      const marked = await d.store.mutateClaim(venueId, claim.id, (c) => (c.redeemedAt ? null : { ...c, redeemedAt: now }));
      if (!marked) return { ok: false, error: "already_redeemed", message: REDEEM_TEXT.already_redeemed() };
      return finish(code, "claim", claim.guestRef);
    }
  }
  // titkos kód szava (pl. szórólapról) – vendégenkénti korlát nélkül, csak az összesített számít
  const word = normalizeCode(raw);
  const secret = word.length >= 3 ? codes.find((c) => c.code === word) : undefined;
  if (secret) {
    const live = couponLiveError(secret, now);
    if (live) return { ok: false, error: live, message: tx(CODE_ERROR_TEXT[live]) };
    return finish(secret, "code");
  }
  if (!short) return { ok: false, error: "bad_input", message: REDEEM_TEXT.bad_input() };
  return { ok: false, error: "unknown", message: tx("Nincs ilyen élő kód ennél a helynél.") };
}

/** Kuponstatisztika a kocsmárosnak: beváltások száma (pult / rendelés) és hány különböző vendég. */
export async function staffCouponStats(d: Deps, user: StaffUser, venueId: string): Promise<Record<string, { bar: number; order: number; guests: number }> | null> {
  if (!user.venueIds.includes(venueId)) return null;
  const out: Record<string, { bar: number; order: number; guests: number }> = {};
  const guests: Record<string, Set<string>> = {};
  for (const r of await d.store.getRedemptions(venueId)) {
    const s = (out[r.codeId] ??= { bar: 0, order: 0, guests: 0 });
    s[r.via]++;
    if (r.guestRef) (guests[r.codeId] ??= new Set()).add(r.guestRef);
  }
  for (const [id, set] of Object.entries(guests)) out[id].guests = set.size;
  return out;
}

/** Kifizetett QR-rendelés kódjának naplózása (a vendégenkénti gyakorisághoz). */
export async function recordOrderRedemption(d: Deps, order: Order): Promise<void> {
  if (!order.promo) return;
  const code = (await d.store.getPromoCodes(order.venueId)).find((c) => c.id === order.promo!.codeId);
  const at = order.payment?.checkedAt ?? d.now();
  await d.store.addRedemption({
    id: `rd_${order.id}`,
    venueId: order.venueId,
    codeId: order.promo.codeId,
    ...(order.guestRef ? { guestRef: order.guestRef } : {}),
    ...(code?.perGuest ? { periodKey: periodKey(code.perGuest, at) } : {}),
    via: "order",
    orderId: order.id,
    at,
  });
}
