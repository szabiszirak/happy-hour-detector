// KITALÁLT bemutató hely. Nem valódi kocsma: a neve, az árai és a „Barion-fiókja” is csak a demóhoz készült.
// Valódi kocsmához soha nem rendelünk kitalált árat, készletet vagy rendelést (projekt-szabály).
import type { MenuItem, PromoCode, Table, Venue } from "../../domain/order/types";

export const DEMO_VENUE: Venue = {
  id: "demo-kocsma",
  name: "Demó Kocsma (kitalált)",
  demo: true,
  barionPayee: "demo-kocsma@example.invalid",
  payeeVerified: true,
  fee: { kind: "commission", bps: 300, minHuf: 20 },
  status: "active",
  orderingPaused: false,
};

/** A demó pultosa (élesben: bejelentkezett felhasználó + staff/{uid}.venueIds). */
export const DEMO_STAFF = { uid: "demo-pultos", venueIds: ["demo-kocsma"] } as const;

/** A demó QR-tokenjei nyilvánosak (a demóban nincs mit védeni); élesben véletlen és csak a lenyomatuk tárolt. */
export const DEMO_TABLES: { id: string; label: string; token: string }[] = [
  { id: "t1", label: "1-es asztal", token: "DemoAsztal1xxxxxxxxxxA" },
  { id: "t2", label: "2-es asztal", token: "DemoAsztal2xxxxxxxxxxA" },
  { id: "t3", label: "Terasz", token: "DemoTeraszxxxxxxxxxxxA" },
  { id: "pult", label: "Pult", token: "DemoPultxxxxxxxxxxxxxA" },
];

const item = (id: string, name: string, category: MenuItem["category"], priceHuf: number, volume?: string): MenuItem => ({
  id,
  venueId: DEMO_VENUE.id,
  name,
  category,
  priceHuf,
  ...(volume ? { volume } : {}),
  available: true,
});

/** Demóárak – kitalált számok, csak a működés bemutatására. */
export const DEMO_MENU: MenuItem[] = [
  item("csapolt-vilagos", "Csapolt világos (demó)", "beer", 990, "0,5 l"),
  item("csapolt-ipa", "Kézműves IPA (demó)", "beer", 1690, "0,4 l"),
  item("meggysor", "Meggysör (demó)", "beer", 1290, "0,33 l"),
  item("nagyfroccs", "Nagyfröccs (demó)", "wine", 890, "3 dl"),
  item("hazi-voros", "Házi vörös (demó)", "wine", 790, "1,5 dl"),
  item("palinka", "Barackpálinka (demó)", "shot", 1190, "4 cl"),
  item("feles", "Gyógynövénylikőr (demó)", "shot", 890, "4 cl"),
  item("gin-tonic", "Gin tonic (demó)", "cocktail", 2290),
  item("limonade", "Házi limonádé (demó)", "soft", 790, "0,4 l"),
  item("szoda", "Szóda (demó)", "soft", 250, "0,3 l"),
  item("pogacsa", "Tepertős pogácsa (demó)", "snack", 590),
];

export async function demoTables(sha256Hex: (s: string) => Promise<string>): Promise<Table[]> {
  return Promise.all(DEMO_TABLES.map(async (t) => ({ id: t.id, venueId: DEMO_VENUE.id, label: t.label, tokenHash: await sha256Hex(t.token), active: true })));
}

/**
 * Demó kuponok (2026-12-23) – csak a kitalált demó helyhez. Valódi kocsmához soha nem teszünk kitalált kupont.
 * A dátum nélküli kuponok mindig élnek, így a demóban bármikor kipróbálhatók.
 */
export const DEMO_COUPONS: PromoCode[] = [
  { id: "demo-k-ipa", venueId: DEMO_VENUE.id, code: "TELIIPA-20", title: "Téli IPA-akció", kind: "percent", value: 20, scope: { all: false, itemIds: ["csapolt-ipa"] }, visibility: "public", perGuest: "day", active: true, usedCount: 0, createdAt: 3 },
  { id: "demo-k-froccs", venueId: DEMO_VENUE.id, code: "FROCCS-690", title: "Fröccs-szerda", kind: "fixedPrice", value: 690, scope: { all: false, itemIds: ["nagyfroccs"] }, visibility: "public", perGuest: "week", active: true, usedCount: 0, createdAt: 2 },
  { id: "demo-k-1plus1", venueId: DEMO_VENUE.id, code: "VILAGOS-1P1", title: "1+1 csapolt világos", kind: "bogo", value: 1, scope: { all: false, itemIds: ["csapolt-vilagos"] }, visibility: "public", perGuest: "once", active: true, usedCount: 0, createdAt: 1 },
  { id: "demo-k-titkos", venueId: DEMO_VENUE.id, code: "SZOROLAP10", title: "Szórólapos kód", kind: "percent", value: 10, scope: { all: true }, visibility: "secret", active: true, usedCount: 0, createdAt: 0 },
];
