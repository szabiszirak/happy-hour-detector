// Scan & Sip – közös típusok. Minden pénzösszeg egész forint (HUF), lebegőpontos számot nem tárolunk.
import type { FulfillmentTiming } from "./fulfillment";

export type Huf = number;

/** Díjmodell – a végleges döntés később születik, ezért mindhárom változat támogatott. */
export type FeeModel =
  | { kind: "subscription"; monthlyHuf: Huf } // havidíj, rendelésenként nincs jutalék
  | { kind: "commission"; bps: number; minHuf?: Huf; maxHuf?: Huf } // tranzakciós jutalék (bázispont: 100 = 1%)
  | { kind: "hybrid"; monthlyHuf: Huf; bps: number; minHuf?: Huf; maxHuf?: Huf }; // kisebb havidíj + kisebb jutalék

export type VenueStatus = "draft" | "active" | "paused";

export interface Venue {
  id: string;
  name: string;
  /** Kitalált bemutató hely. Valódi kocsmához SOHA nem rendelünk kitalált árat, készletet vagy rendelést. */
  demo: boolean;
  /** Kapcsolat a Happy Hour Detector helyéhez (pl. "osm-node-…"), ha van. */
  hhdPlaceId?: string;
  /** A kocsma Barion-fiókja (e-mail), ide érkezik a vendég pénze. Csak admin állíthatja. */
  barionPayee?: string;
  /** Admin ellenőrizte a kedvezményezettet (cégadat ↔ Barion-fiók). Enélkül nem lehet rendelni. */
  payeeVerified: boolean;
  fee: FeeModel;
  status: VenueStatus;
  /** A pult ideiglenesen leállíthatja a rendelést (pl. tömeg, záróra). */
  orderingPaused: boolean;
  /** A kocsmáros által szerkesztett gyorsválasztók a megjegyzéshez, kategóriánként (hiányzó kategória → alapértelmezés). */
  noteChips?: NoteChips;
  /** Előfizetés: alap (csak a mai nap statisztikája) vagy előfizetett (korábbi időszakok + haladó statisztika).
   *  Élesben csak a szerver / admin állíthatja; a demóban a pulton váltható. */
  plan?: VenuePlan;
}

export type VenuePlan = "basic" | "pro";

export type NoteChips = Partial<Record<MenuCategory, string[]>>;

export interface Table {
  id: string;
  venueId: string;
  label: string; // „12-es asztal”, „Pult”, „Terasz 3”
  /** A QR-token SHA-256 lenyomata – magát a tokent nem tároljuk. */
  tokenHash: string;
  active: boolean;
}

export type MenuCategory = "beer" | "wine" | "shot" | "cocktail" | "soft" | "snack";

export interface MenuItem {
  id: string;
  venueId: string;
  name: string;
  category: MenuCategory;
  /** Egész forint; csak a kocsmáros adhatja meg (demó helynél kitalált demóár). */
  priceHuf: Huf;
  volume?: string; // „0,5 l”, „4 cl”
  available: boolean;
  /** A kocsmáros által feltöltött kép (VenueImage.id). Nincs / hibás → kezdőbetűs csempe. */
  imageId?: string;
}

/** A hely személyzete által feltöltött kép (ital- vagy akciófotó). Csak saját feltöltés – kitalált / letöltött kép nem. */
export interface VenueImage {
  id: string;
  venueId: string;
  /** Élesben a saját Firebase Storage címe; a demóban kicsinyített data: URL. */
  src: string;
  width: number;
  height: number;
  mime: "image/webp" | "image/jpeg";
  bytes: number;
  alt: string;
  createdAt: number;
}

/** Akció-poszt: a kocsmáros képe + rövid szöveg, opcionálisan italokhoz kötve. Árat nem módosít – az árakat
 *  a kocsmáros az étlapon maga állítja be. Mentés után azonnal megjelenik a vendég étlapjának tetején. */
export interface PromoPost {
  id: string;
  venueId: string;
  /** Kép nélkül az akció csak rejtett lehet (a kép eltávolításakor automatikusan rejtetté válik). */
  imageId?: string;
  title: string;
  caption?: string;
  /** Ezeket az italokat a vendég egy érintéssel a kosárba teheti a posztról. */
  itemIds: string[];
  active: boolean;
  /** Opcionális lejárat (ms); utána nem jelenik meg. */
  endsAt?: number;
  createdAt: number;
}

/** Kedvezmény fajtája. percent / amount: a jogosult tételekre; fixedPrice / bogo: egy beváltás = egy ital (1+1-nél kettő). */
export type CouponKind = "percent" | "amount" | "fixedPrice" | "bogo";
/** Vendégenként milyen gyakran használható: egyszer, naponta, hetente, havonta (üres = korlátlan). */
export type PerGuestLimit = "once" | "day" | "week" | "month";

/**
 * Kupon / promóciós kód – a kocsmáros állítja be, mire és mennyi kedvezményt ad. Egy rendeléshez egy kód.
 * 2026-12-23: nyilvános kupon (a vendég az appban látja, és a pultnál egy 4 karakteres kóddal vagy a QR-rendelésnél
 * a kosárban váltja be) vagy titkos kód (csak aki ismeri – szórólap, Instagram); vendégenkénti gyakoriság.
 */
export interface PromoCode {
  id: string;
  venueId: string;
  /** Normalizált alak: nagybetű, ékezet és szóköz nélkül (A–Z, 0–9, kötőjel), 3–16 karakter. */
  code: string;
  /** A kupon neve a vendégnek (pl. „Téli Soproni-akció”); régi kódoknál üres. */
  title?: string;
  kind: CouponKind;
  /** percent: 1–90 (%); amount: levonás egész forintban; fixedPrice: az ital akciós ára (Ft); bogo: nem használt (1). */
  value: number;
  /** Mire érvényes: minden italra, vagy a kiválasztottakra. */
  scope: { all: true } | { all: false; itemIds: string[] };
  /** public: megjelenik az appban (térképes adatlap, QR-étlap); secret (alapértelmezés): csak a kód ismeretében. */
  visibility?: "public" | "secret";
  /** Vendégenként milyen gyakran (egyszer / naponta / hetente / havonta); üres = korlátlan. */
  perGuest?: PerGuestLimit;
  active: boolean;
  startsAt?: number;
  endsAt?: number;
  /** Összesen ennyi beváltás (kifizetett rendelés + pultnál beváltott kupon); üres = korlátlan. */
  maxUses?: number;
  usedCount: number;
  /** Legkisebb jogosult összeg, amitől érvényes (pl. 3000 Ft felett) – csak a QR-rendelésnél. */
  minEligibleHuf?: number;
  createdAt: number;
}

/**
 * Pultnál beváltandó kupon: a vendég a „Kupon használata” gombra kap egy rövid (4 karakteres) kódot, amit a pultos
 * beír. 10 percig érvényes, egyszer váltható be. A vendég-azonosító álnevesített (böngésző + hely lenyomata).
 */
export interface CouponClaim {
  id: string;
  venueId: string;
  codeId: string;
  shortCode: string;
  guestRef: string;
  createdAt: number;
  expiresAt: number;
  redeemedAt?: number;
}

/** Egy beváltás (pultnál vagy kifizetett QR-rendeléssel) – a vendégenkénti gyakorisághoz és a statisztikához. */
export interface CouponRedemption {
  id: string;
  venueId: string;
  codeId: string;
  guestRef?: string;
  /** A vendégenkénti korlát időszaka (pl. "day:2026-12-23"), a beváltás pillanatában számolva. */
  periodKey?: string;
  via: "bar" | "order";
  orderId?: string;
  at: number;
}

/** A vendég kosara – csak tételazonosító + darabszám + megjegyzés. Árat a kliens NEM küld. */
export interface CartLine {
  itemId: string;
  qty: number;
  note?: string;
}

/** A szerver által, az étlapból kiszámolt sor (pillanatkép: később az étlap változhat). */
export interface OrderLine {
  itemId: string;
  name: string;
  volume?: string;
  unitPriceHuf: Huf;
  qty: number;
  note?: string;
  /** Promóciós kódból erre a sorra jutó kedvezmény (egész Ft). */
  discountHuf?: Huf;
  /** Fizetendő: unitPriceHuf × qty − discountHuf. */
  lineTotalHuf: Huf;
}

export type OrderStatus =
  | "pending_payment" // a szerver létrehozta, a Barion-fizetés folyamatban
  | "paid" // a szerver a Barion Payment/State alapján igazolta
  | "accepted" // a pult elfogadta, készül
  | "ready" // kész, viszik / átvehető
  | "served" // kihozva – lezárva
  | "payment_failed" // a vendég megszakította vagy a fizetés sikertelen
  | "expired" // lejárt a fizetési ablak
  | "rejected" // a pult elutasította (pl. elfogyott) → visszatérítés
  | "refund_pending"
  | "refunded"
  | "refund_failed" // a Barion visszautasította – kézi beavatkozás / újrapróbálás
  | "attention"; // a fizetés adatai nem egyeznek a rendeléssel, vagy lemondott rendelésre jött pénz – kézi ellenőrzés

export interface FeeBreakdown {
  /** A jutalék alapja: a tételek összege (a borravalóból nem vonunk jutalékot). */
  baseHuf: Huf;
  platformCommissionHuf: Huf;
  /** Amit a kocsma kap a platform jutaléka után (a Barion saját díja a szerződéstől függ, itt nincs benne). */
  venueNetHuf: Huf;
}

export interface PaymentInfo {
  barionPaymentId: string;
  /** A Barion-oldali tranzakció azonosítója (visszatérítéshez kell). */
  barionTransactionId?: string;
  barionStatus?: string;
  checkedAt?: number;
}

export interface RefundInfo {
  amountHuf: Huf;
  reason: string;
  lineItemIds: string[]; // üres = teljes rendelés
  /** A visszatérített részre eső platform-jutalék, ami a kocsmának visszajár (elszámoláshoz). */
  commissionReversalHuf?: Huf;
  requestedAt: number;
  completedAt?: number;
  error?: string;
  attempts: number;
}

export interface TimelineEntry {
  status: OrderStatus;
  at: number;
  by: "guest" | "server" | "staff" | "system";
  note?: string;
}

export interface Order {
  id: string;
  venueId: string;
  tableId: string;
  tableLabel: string;
  lines: OrderLine[];
  /** Kedvezmény előtti tételösszeg. */
  listSubtotalHuf: Huf;
  discountHuf: Huf;
  /** A beváltott kód pillanatképe (a kód később változhat). */
  promo?: { codeId: string; code: string; kind: PromoCode["kind"]; value: number };
  /** Kedvezmény utáni tételösszeg (a jutalék alapja). */
  subtotalHuf: Huf;
  tipHuf: Huf;
  totalHuf: Huf;
  fee: FeeBreakdown;
  status: OrderStatus;
  pickupCode: string;
  /** A vendég böngészőjében tárolt titok lenyomata – ezzel kérdezheti le a saját rendelését. */
  guestKeyHash: string;
  /** A vendég kipipálta, hogy elmúlt 18 éves (a pultos kihozatalkor ellenőrizheti). */
  ageConfirmed: boolean;
  payment?: PaymentInfo;
  refunds: RefundInfo[];
  timeline: TimelineEntry[];
  /** Átfutási idő (fizetés igazolása → „Kész”). Csak a szerver írja; a vendég nézetébe nem kerül. */
  fulfillment?: FulfillmentTiming;
  /** Álnevesített vendég-azonosító helyenként (a vendég böngészőjének véletlen azonosítója + hely, lenyomatolva) –
   *  csak a „visszatérő vendégek” statisztikához; névhez, e-mailhez nem köthető, és helyek között nem követhető. */
  guestRef?: string;
  createdAt: number;
  updatedAt: number;
}
