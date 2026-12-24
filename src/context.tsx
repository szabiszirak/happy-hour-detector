import type { ClosureDecision } from "./domain/closure";
import type { PriceProposal } from "./domain/priceProposals";
import type { PendingWebsiteUpdate } from "./domain/websiteUpdate";
import { createContext, useContext } from "react";
import type { AppUser, LatLng, Place, Report, TasteProfile } from "./domain/types";
import type { Repo } from "./data/repo";
import type { OwnerClaim, OwnerIndex } from "./domain/ownership";
import type { DrinkPromotion } from "./domain/pricing";
import type { AccountMode, Capabilities, OwnerAccount } from "./domain/account";
import type { Review } from "./domain/reviews";

export interface AppCtx {
  repo: Repo;
  user: AppUser;
  profile: TasteProfile;
  places: Place[];
  reports: Report[];
  now: Date;
  pos: LatLng;
  setPos: (p: LatLng) => void;
  openPlace: (id: string) => void;
  /** Kocsmai játékok ezzel a hellyel. */
  openGames: (placeId: string) => void;
  /** Utcakeresés: a talált utca kiemelése a térképen (null: kiemelés törlése). */
  showStreet?: (s: { name: string; lines: number[][]; include?: LatLng[] } | null) => void;
  toast: (msg: string) => void;
  /** Keresési kör sugara méterben (a `pos` körül). */
  radiusM: number;
  setRadiusM: (m: number) => void;
  /** „Csak nyitva” – a `now` időpontra (most, vagy a fejlécben beállított nap/óra). */
  openOnly: boolean;
  setOpenOnly: (v: boolean) => void;
  /** „Csak árral rendelkező helyek” szűrő (lista + térkép). */
  pricedOnly: boolean;
  /** Az ellenőrző „bezárt / nyitva” döntései (a bezártak már nincsenek a `places`-ben). */
  closures: Record<string, ClosureDecision>;
  /** Vendégek ár-változás jelzései (nyitott + friss lezártak). */
  proposals: PriceProposal[];
  /** Kocsmárosú helyek: a honlap szerinti, jóváhagyásra váró árváltozás (helyazonosító szerint). */
  websiteUpdates: Record<string, PendingWebsiteUpdate>;
  /** A hely tárolt változata (a megjelenítési rétegek – QR-étlap, elsőbbség, jóváhagyásra váró ár – nélkül). Mentéshez. */
  storedPlace: (id: string) => Place | undefined;
  setPricedOnly: (v: boolean) => void;
  /** Ellenőrzött kocsmárosok helyenként (owners/{placeId}). */
  owners: OwnerIndex;
  /** Látható kiemelések: az élők + a felhasználó saját kérései. */
  promotions: DrinkPromotion[];
  /** A most élő kiemelések `placeId/drinkId` kulccsal (pricing.livePromotionIndex). */
  livePromos: Map<string, DrinkPromotion>;
  myClaims: OwnerClaim[];
  /** „Ez az én helyem” folyamat megnyitása (csak kocsmáros fiókkal). */
  openClaim: (placeId: string) => void;
  /** Aktív fiók: vendég / kocsmáros (fiókváltással). */
  accountMode: AccountMode;
  ownerAccount: OwnerAccount | undefined;
  /** Mit tehet a felhasználó az aktív fiókjával (domain/account.ts). */
  caps: Capabilities;
  openOwnerDashboard: () => void;
  /** Saját (appbeli) értékelések – Google-értékeléseket nem tárolunk. */
  reviews: Review[];
  /** Kedvenc helyek (a böngészőben tárolva, felhasználónként). */
  favorites: string[];
  toggleFavorite: (placeId: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppCtx hiányzik");
  return c;
}
