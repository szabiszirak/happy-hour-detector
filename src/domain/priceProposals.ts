// Vendégek ár-változás jelzései (D): „Itt már 990 a Soproni” → szavazás 👍/👎 → az ár cserélődik vagy marad.
// A döntés szerveroldali (Cloud Function / demóban a LocalRepo ugyanezzel a logikával): kliensről senki nem tud
// árat cserélni vagy szavazatot hamisítani (firestore.rules: priceProposals / priceHistory írása tiltott).
//
// Szabályok (a felhasználóval egyeztetve, 2026-12):
//  - fiókonként egy szavazat; a bejelentő automatikusan 👍; a hely kocsmárosa nem szavazhat;
//  - ha a helynek van ellenőrzött kocsmárosa, 7 napig ő dönt (elfogad / elutasít). Ha addig nem reagál,
//    a vendégek látják, hogy a döntés a szavazatokra száll, és a kocsmáros emlékeztetőt kap;
//  - szavazás: legalább 10 👍 és legalább 80% 👍 → az ár cserélődik; ugyanez 👎-ra → elutasítva;
//  - 14 nap után a nyitott jelzés lejár;
//  - minden árváltozás bekerül az ártörténetbe.
import { tx } from "./text";
import { isPlausibleDrink } from "./priceSource";
import { drinkKey } from "./ownerPricing";
import type { Drink, DrinkStyle, Place } from "./types";

export const OWNER_WINDOW_DAYS = 7;
export const PROPOSAL_TTL_DAYS = 14;
export const VOTE_MIN = 10;
export const VOTE_RATIO = 0.8;
const DAY_MS = 86_400_000;

export type ProposalStatus = "open" | "applied" | "rejected" | "expired";
export type DecidedBy = "owner" | "votes" | "admin" | "expiry";

export interface PriceProposal {
  id: string;
  placeId: string;
  /** Meglévő ital azonosítója; új italnál nincs. */
  drinkId?: string;
  drinkName: string;
  volumeL: number;
  style: DrinkStyle;
  oldPrice?: number;
  newPrice: number;
  note?: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  up: string[];
  down: string[];
  status: ProposalStatus;
  decidedAt?: number;
  decidedBy?: DecidedBy;
  /** Mikor kapott a kocsmáros emlékeztetőt (a 7 napos határidő lejártakor egyszer). */
  ownerRemindedAt?: number;
}

export interface PriceHistoryEntry {
  id: string;
  placeId: string;
  drinkId: string;
  drinkName: string;
  volumeL: number;
  oldPrice?: number;
  newPrice: number;
  at: number;
  via: DecidedBy;
  proposalId: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export const expiresAt = (p: Pick<PriceProposal, "createdAt">) => p.createdAt + PROPOSAL_TTL_DAYS * DAY_MS;
export const ownerDeadline = (p: Pick<PriceProposal, "createdAt">) => p.createdAt + OWNER_WINDOW_DAYS * DAY_MS;

/** Ki dönt most: a kocsmáros (7 napig, ha van), vagy a szavazatok. */
export function proposalMode(p: PriceProposal, hasOwner: boolean, now: number): "owner" | "vote" {
  return hasOwner && now < ownerDeadline(p) ? "owner" : "vote";
}

/** A kocsmáros nem reagált a határidőig – a vendégeknek ezt jelezni kell. */
export const ownerSilent = (p: PriceProposal, hasOwner: boolean, now: number) => hasOwner && p.status === "open" && now >= ownerDeadline(p);

export interface ProposalInput {
  placeId: string;
  drinkId?: string;
  drinkName?: string;
  volumeL?: number;
  style?: DrinkStyle;
  newPrice: number;
  note?: string;
}

/**
 * Új jelzés. Ha ugyanarra az italra már van nyitott jelzés, nem jön létre új: a felhasználó arra szavazhat
 * (`duplicateOf`). A kocsmáros nem jelez – ő közvetlenül szerkeszti az itallapot.
 */
export function createProposal(
  input: ProposalInput,
  ctx: { place: Place; uid: string; userName: string; ownerUid?: string; open: PriceProposal[]; id: string; now: number },
): Result<PriceProposal> | { ok: false; error: string; duplicateOf: string } {
  const { place, uid, ownerUid, now } = ctx;
  if (ownerUid === uid) return fail(tx("A saját helyed árát a Szerkesztés gombbal módosíthatod."));
  const existing = input.drinkId ? place.drinks.find((d) => d.id === input.drinkId) : undefined;
  if (input.drinkId && !existing) return fail(tx("Ez az ital már nincs az itallapon."));
  if (existing?.menuOf) return fail(tx("Ez az ár a hely QR-rendelési étlapjáról jön, mindig friss."));
  const drinkName = (existing?.name ?? input.drinkName ?? "").trim();
  const volumeL = existing?.volumeL ?? input.volumeL ?? 0;
  const style = existing?.style ?? input.style ?? "lager";
  if (!drinkName) return fail(tx("Add meg az ital nevét."));
  const price = Math.round(input.newPrice);
  if (!isPlausibleDrink({ price, volumeL })) return fail(tx("Az ár (200–20 000 Ft) vagy a kiszerelés nem tűnik valósnak."));
  if (existing && existing.price === price) return fail(tx("Ez megegyezik a jelenlegi árral – nyomd meg inkább a „Stimmel” gombot."));
  const key = drinkKey({ name: drinkName, volumeL });
  const dup = ctx.open.find((p) => p.placeId === place.id && p.status === "open" && drinkKey({ name: p.drinkName, volumeL: p.volumeL }) === key);
  if (dup) return { ok: false, error: tx("Erre az italra már van nyitott jelzés – szavazz rá!"), duplicateOf: dup.id };
  const note = input.note?.trim().slice(0, 200);
  return {
    ok: true,
    value: {
      id: ctx.id,
      placeId: place.id,
      ...(existing ? { drinkId: existing.id, oldPrice: existing.price } : {}),
      drinkName,
      volumeL,
      style,
      newPrice: price,
      ...(note ? { note } : {}),
      createdBy: uid,
      createdByName: ctx.userName,
      createdAt: now,
      up: [uid],
      down: [],
      status: "open",
    },
  };
}

/** Szavazás (fiókonként egy; módosítható). A bejelentő 👍-ja rögzített; a kocsmáros nem szavaz. */
export function castVote(p: PriceProposal, uid: string, vote: "up" | "down", ownerUid: string | undefined, now: number): Result<PriceProposal> {
  if (p.status !== "open" || now >= expiresAt(p)) return fail(tx("Ez a jelzés már lezárult."));
  if (ownerUid === uid) return fail(tx("A hely kocsmárosa nem szavaz – ő elfogadhatja vagy elutasíthatja a jelzést."));
  if (p.createdBy === uid) return fail(tx("A saját jelzésed automatikusan 👍-nak számít."));
  const up = p.up.filter((x) => x !== uid);
  const down = p.down.filter((x) => x !== uid);
  (vote === "up" ? up : down).push(uid);
  return { ok: true, value: { ...p, up, down } };
}

/** Szavazás állása: döntő-e már. */
export function voteOutcome(p: Pick<PriceProposal, "up" | "down">): "apply" | "reject" | null {
  const total = p.up.length + p.down.length;
  if (!total) return null;
  if (p.up.length >= VOTE_MIN && p.up.length / total >= VOTE_RATIO) return "apply";
  if (p.down.length >= VOTE_MIN && p.down.length / total >= VOTE_RATIO) return "reject";
  return null;
}

/** Mi a teendő egy nyitott jelzéssel most (ütemezett ellenőrzés / szavazás után). */
export function evaluateProposal(p: PriceProposal, hasOwner: boolean, now: number): { status: ProposalStatus; decidedBy?: DecidedBy; remindOwner: boolean } {
  if (p.status !== "open") return { status: p.status, decidedBy: p.decidedBy, remindOwner: false };
  if (proposalMode(p, hasOwner, now) === "vote") {
    const o = voteOutcome(p);
    if (o) return { status: o === "apply" ? "applied" : "rejected", decidedBy: "votes", remindOwner: false };
  }
  if (now >= expiresAt(p)) return { status: "expired", decidedBy: "expiry", remindOwner: false };
  return { status: "open", remindOwner: ownerSilent(p, hasOwner, now) && !p.ownerRemindedAt };
}

/** A kocsmáros (vagy admin) dönt – nyitott jelzésnél bármikor, a 7 nap után is. */
export function decideProposal(p: PriceProposal, uid: string, ctx: { ownerUid?: string; isAdmin?: boolean; accept: boolean; now: number }): Result<PriceProposal> {
  if (p.status !== "open" || ctx.now >= expiresAt(p)) return fail(tx("Ez a jelzés már lezárult."));
  const by: DecidedBy | null = ctx.ownerUid === uid ? "owner" : ctx.isAdmin ? "admin" : null;
  if (!by) return fail(tx("Ezt a jelzést csak a hely kocsmárosa bírálhatja el."));
  return { ok: true, value: { ...p, status: ctx.accept ? "applied" : "rejected", decidedAt: ctx.now, decidedBy: by } };
}

/**
 * Elfogadott jelzés alkalmazása az itallapra + ártörténet. A meglévő ital ára cserélődik (a honlap-forrás
 * lekerül, a megerősítések nullázódnak); ha az ital azóta eltűnt vagy új italról szól, új ital jön létre.
 * Kocsmáros döntésénél az ár „kocsmáros” árrá válik.
 */
export function applyProposal(place: Place, p: PriceProposal, ctx: { now: number; drinkId: string; historyId: string }): { drinks: Drink[]; history: PriceHistoryEntry } {
  const by = p.decidedBy ?? "votes";
  const who = by === "owner" ? tx("Kocsmáros") : by === "admin" ? tx("Ellenőrző") : tx("Vendégek ({length} 👍)", { length: p.up.length });
  const target = (p.drinkId && place.drinks.find((d) => d.id === p.drinkId && !d.menuOf)) || undefined;
  const base: Drink = target ?? { id: ctx.drinkId, name: p.drinkName, style: p.style, volumeL: p.volumeL, price: p.newPrice };
  const { source: _s, byOwner: _b, ...rest } = base;
  const hhStillOk = rest.hhPrice !== undefined && rest.hhPrice <= p.newPrice;
  const updated: Drink = {
    ...rest,
    price: p.newPrice,
    ...(hhStillOk ? {} : { hhPrice: undefined }),
    ...(by === "owner" ? { byOwner: true } : {}),
    updatedAt: ctx.now,
    updatedBy: who,
    lastConfirmedAt: undefined,
    confirmCount: 0,
  };
  const drinks = target ? place.drinks.map((d) => (d.id === target.id ? updated : d)) : [...place.drinks, updated];
  return {
    drinks,
    history: {
      id: ctx.historyId,
      placeId: place.id,
      drinkId: updated.id,
      drinkName: updated.name,
      volumeL: updated.volumeL,
      ...(target ? { oldPrice: target.price } : {}),
      newPrice: p.newPrice,
      at: ctx.now,
      via: by,
      proposalId: p.id,
    },
  };
}

/** Vendégnek megjelenő állapot-szöveg. */
export function proposalStatusText(p: PriceProposal, hasOwner: boolean, now: number): string {
  if (p.status === "applied") return p.decidedBy === "owner" ? tx("A kocsmáros elfogadta – az ár frissült.") : tx("A szavazatok alapján az ár frissült.");
  if (p.status === "rejected") return p.decidedBy === "owner" ? tx("A kocsmáros elutasította.") : tx("A szavazatok alapján elutasítva.");
  if (p.status === "expired") return tx("Lejárt – nem gyűlt össze elég szavazat.");
  const left = Math.max(0, VOTE_MIN - p.up.length);
  const votes = `${p.up.length} 👍 · ${p.down.length} 👎`;
  if (proposalMode(p, hasOwner, now) === "owner") return tx("{votes} · a kocsmáros dönt ({p1} napon belül)", { votes, p1: Math.min(OWNER_WINDOW_DAYS, Math.max(1, Math.ceil((ownerDeadline(p) - now) / DAY_MS))) });
  const silent = ownerSilent(p, hasOwner, now) ? tx("A kocsmáros 7 napja nem reagált – most a szavazatok döntenek. ") : "";
  return `${silent}${votes} · ${left ? tx("még {left} 👍 kell (és legalább 80%)", { left }) : tx("a 80%-os aránynál cserélődik")}`;
}
