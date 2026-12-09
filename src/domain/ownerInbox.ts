// Kocsmáros értesítési központ (csak az appon belül): a saját helyeihez tartozó, teendőt jelentő események.
// Tiszta függvény – az értesítések a meglévő adatokból (bejelentések, itallap) állnak elő, így nem kell külön
// szerveroldali értesítés-írás; az olvasottságot a kocsmáros eszköze tárolja („utoljára megnézve” időpont).
// A vendégek ár-változás jelzései és a havi automatikus frissítés javaslatai (D, C) ide érkeznek majd.
import { tx } from "./text";
import { PRICE_STALE_DAYS } from "./priceSource";
import { reportStatus } from "./reports";
import type { Drink, Place, Report } from "./types";
import type { OwnerIndex } from "./ownership";
import { ownerDeadline, ownerSilent, type PriceProposal } from "./priceProposals";
import type { PendingWebsiteUpdate } from "./websiteUpdate";

export type OwnerNoticeKind = "website_update" | "price_proposal" | "proposal_reminder" | "guest_report" | "stale_prices" | "no_prices";

export interface OwnerNotice {
  id: string;
  placeId: string;
  placeName: string;
  kind: OwnerNoticeKind;
  title: string;
  body: string;
  /** Mikor keletkezett (stabil: ugyanarra az eseményre mindig ugyanaz – az olvasottság ehhez mér). */
  at: number;
}

const DAY_MS = 86_400_000;

/** Mikor rögzítették / töltötték le az árat (ms). Ismeretlen → undefined. */
export function drinkPriceTime(d: Drink): number | undefined {
  if (d.updatedAt) return d.updatedAt;
  if (d.source?.fetchedAt) {
    const t = Date.parse(`${d.source.fetchedAt}T00:00:00`);
    return Number.isFinite(t) ? t : undefined;
  }
  return undefined;
}

/** Az adott felhasználó ellenőrzött helyei. */
export const ownedPlaceIds = (uid: string, owners: OwnerIndex): string[] =>
  Object.values(owners)
    .filter((o) => o.uid === uid)
    .map((o) => o.placeId);

export function ownerNotices(input: { uid: string; owners: OwnerIndex; places: Place[]; reports: Report[]; proposals?: PriceProposal[]; websiteUpdates?: Record<string, PendingWebsiteUpdate>; now: number }): OwnerNotice[] {
  const { uid, owners, places, reports, now, proposals = [], websiteUpdates = {} } = input;
  const mine = new Set(ownedPlaceIds(uid, owners));
  const out: OwnerNotice[] = [];
  for (const p of places) {
    if (!mine.has(p.id)) continue;
    // havi ár-frissítés: a honlap szerint változott árak jóváhagyásra várnak
    const wu = websiteUpdates[p.id];
    if (wu) {
      const t = Date.parse(`${wu.fetchedAt}T00:00:00`);
      out.push({
        id: `website-${p.id}-${wu.fetchedAt}`,
        placeId: p.id,
        placeName: p.name,
        kind: "website_update",
        title: tx("A honlapod szerint {length} ár változott", { length: wu.changes.length }),
        body: tx("Az adatlapon átveheted az új árakat, vagy megtarthatod a mostaniakat. Addig a vendégek a korábbi árat látják."),
        at: Number.isFinite(t) ? t : now,
      });
    }
    // vendégek ár-változás jelzései: 7 napig a kocsmáros dönt; utána emlékeztető, és a szavazatok döntenek
    for (const pr of proposals) {
      if (pr.placeId !== p.id || pr.status !== "open") continue;
      const change = `${pr.oldPrice !== undefined ? `${pr.oldPrice} → ` : ""}${pr.newPrice} Ft`;
      out.push({
        id: `proposal-${pr.id}`,
        placeId: p.id,
        placeName: p.name,
        kind: "price_proposal",
        title: tx("Ár-jelzés: {drinkName} {change}", { drinkName: pr.drinkName, change }),
        body: tx("{length} 👍 · {length1} 👎 – az adatlapon elfogadhatod vagy elutasíthatod.", { length: pr.up.length, length1: pr.down.length }),
        at: pr.createdAt,
      });
      if (ownerSilent(pr, true, now))
        out.push({
          id: `remind-${pr.id}`,
          placeId: p.id,
          placeName: p.name,
          kind: "proposal_reminder",
          title: tx("Emlékeztető: 7 napja vár egy ár-jelzés ({drinkName})", { drinkName: pr.drinkName }),
          body: tx("Mivel nem reagáltál, most a vendégek szavazata dönt. Az adatlapon még elfogadhatod vagy elutasíthatod."),
          at: ownerDeadline(pr),
        });
    }
    // vendég-bejelentések (élő, nem lejárt) – ár-állításnál kiemelve
    for (const r of reports) {
      if (r.placeId !== p.id || r.userId === uid || reportStatus(r, now) === "expired") continue;
      const priced = r.price !== undefined;
      out.push({
        id: `report-${r.id}`,
        placeId: p.id,
        placeName: p.name,
        kind: "guest_report",
        title: priced ? tx("Vendég szerint {p0}{price} Ft", { p0: r.drinkName ? `${r.drinkName}: ` : "", price: r.price ?? "" }) : tx("Új vendég-bejelentés"),
        body: r.text,
        at: r.createdAt,
      });
    }
    // itallap: hiányzik, vagy régi árak (a QR-étlap mindig friss)
    const stored = p.drinks.filter((d) => !d.menuOf);
    if (!p.drinks.length) {
      out.push({
        id: `no-prices-${p.id}`,
        placeId: p.id,
        placeName: p.name,
        kind: "no_prices",
        title: tx("Még nincs ár a helyednél"),
        body: tx("Add meg a fő italok árát – ár nélkül a hely nem jelenik meg az ár szerinti keresésben."),
        at: owners[p.id]?.verifiedAt ?? 0,
      });
      continue;
    }
    const stale = stored.filter((d) => {
      const t = drinkPriceTime(d);
      return t !== undefined && now - t > PRICE_STALE_DAYS * DAY_MS;
    });
    if (stale.length) {
      const oldest = Math.min(...stale.map((d) => drinkPriceTime(d)!));
      out.push({
        id: `stale-${p.id}-${oldest}`,
        placeId: p.id,
        placeName: p.name,
        kind: "stale_prices",
        title: tx("{length} ár {PRICE_STALE_DAYS} napnál régebbi", { length: stale.length, PRICE_STALE_DAYS }),
        body: tx("Nézd át az itallapot: a mentett vagy megerősített ár frissnek számít."),
        at: oldest + PRICE_STALE_DAYS * DAY_MS,
      });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Olvasatlan értesítések száma (az utolsó megnyitás óta keletkezettek). */
export const unreadNotices = (notices: OwnerNotice[], seenAt: number): number => notices.filter((n) => n.at > seenAt).length;
