// Kocsmáros-központú árak (B): ha a helynek ellenőrzött kocsmárosa van, az ő árai (és a QR-rendelés étlapja)
// az elsődlegesek; a honlapról vagy a közösségtől származó, ugyanarra az italra vonatkozó ár mögéjük sorolódik.
// Minden tiszta függvény – a firestore.rules a szerveren ugyanezt kényszeríti ki (itallapot ellenőrzött helynél
// csak a kocsmáros vagy admin írhat; az étlapot csak a szerver írja, a helyhez kötést csak admin állítja).
import { catalogHint, hintPatch } from "./drinkCatalog";
import { isPlausibleDrink } from "./priceSource";
import type { Drink, DrinkStyle, Place } from "./types";
import type { MenuCategory, MenuItem, Venue } from "./order/types";

/** Honnan jön egy ár – ebben a sorrendben elsődleges. */
export type DrinkOrigin = "menu" | "owner" | "website" | "community";
export const ORIGIN_RANK: Record<DrinkOrigin, number> = { menu: 0, owner: 1, website: 2, community: 3 };
export const ORIGIN_LABELS: Record<DrinkOrigin, string> = {
  menu: "Kocsmáros · QR-étlap",
  owner: "Kocsmáros",
  website: "Honlapról",
  community: "Vendég adta meg",
};

/**
 * Az ital eredete. A „kocsmáros” jelzés csak ellenőrzött kocsmárosú helyen számít: máshol a `byOwner` mezőt
 * bárki beállíthatná, ezért ott közösségi árnak tekintjük.
 */
export function drinkOrigin(d: Drink, hasOwner: boolean): DrinkOrigin {
  if (d.menuOf) return "menu";
  if (d.byOwner && hasOwner) return "owner";
  if (d.source?.kind === "website") return "website";
  return "community";
}

/** Ugyanaz-e az ital: ékezet- és írásjel-független név + azonos (centiliterre kerekített) kiszerelés. */
export function drinkKey(d: Pick<Drink, "name" | "volumeL">): string {
  const name = d.name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return `${name}@${Math.round(d.volumeL * 100)}`;
}

/**
 * Elsődlegesség: ha ugyanarra az italra több ár van, a magasabb rangú forrásé marad (QR-étlap > kocsmáros >
 * honlap > vendég). A sorrend is ez lesz (rangon belül az eredeti sorrend marad).
 */
export function prioritizeDrinks(drinks: Drink[], hasOwner: boolean): Drink[] {
  const ranked = drinks.map((d, i) => ({ d, i, r: ORIGIN_RANK[drinkOrigin(d, hasOwner)] }));
  ranked.sort((a, b) => a.r - b.r || a.i - b.i);
  const seen = new Set<string>();
  const out: Drink[] = [];
  for (const { d } of ranked) {
    const k = drinkKey(d);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(d);
  }
  return out;
}

// ---------- QR-rendelés étlapja → itallap ----------

const CATEGORY_STYLE: Record<Exclude<MenuCategory, "snack">, DrinkStyle> = {
  beer: "lager",
  wine: "wine",
  shot: "shot",
  cocktail: "longdrink",
  soft: "nonalcoholic",
};

/** „0,5 l”, „3 dl”, „4 cl”, „330 ml”, „0.33l” → liter. Ismeretlen / hiányzó → undefined. */
export function menuVolumeL(volume: string | undefined): number | undefined {
  if (!volume) return undefined;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(ml|cl|dl|l)\b/i.exec(volume.trim());
  if (!m) return undefined;
  const n = Number(m[1].replace(",", "."));
  const mult = { ml: 0.001, cl: 0.01, dl: 0.1, l: 1 }[m[2].toLowerCase() as "ml" | "cl" | "dl" | "l"];
  const l = Math.round(n * mult * 1000) / 1000;
  return l > 0 ? l : undefined;
}

/**
 * A helyhez kötött (admin által összekapcsolt), aktív, NEM demó rendelési hely étlapjából itallap.
 * Csak elérhető, ital-kategóriás, megadott kiszerelésű és ésszerű árú tétel kerül át. A demó hely kitalált
 * árai soha nem kerülnek valódi helyhez.
 */
export function menuItemsToDrinks(venue: Venue, items: MenuItem[], syncedAt: number): Drink[] {
  if (venue.demo || venue.status !== "active" || !venue.hhdPlaceId) return [];
  const out: Drink[] = [];
  for (const it of items) {
    if (it.venueId !== venue.id || !it.available || it.category === "snack") continue;
    const volumeL = menuVolumeL(it.volume);
    if (volumeL === undefined) continue;
    let d: Drink = { id: `m-${venue.id}-${it.id}`, name: it.name.trim(), style: CATEGORY_STYLE[it.category], volumeL, price: it.priceHuf, menuOf: { venueId: venue.id, syncedAt } };
    if (!d.name || !isPlausibleDrink(d)) continue;
    // besorolás finomítása a névből (pl. „Soproni” → lager, „Kékfrankos” → vörösbor); az árhoz nem nyúl
    const patch = hintPatch(d, catalogHint(d.name));
    if (patch) d = { ...d, ...patch, volumeL, price: it.priceHuf };
    out.push(d);
  }
  return out;
}

/** A hely itallapja a QR-étlappal együtt, elsődlegesség szerint rendezve (a megjelenítéshez / rangsorhoz). */
export function withOwnerPriority(place: Place, hasOwner: boolean, menuDrinks: Drink[] = []): Place {
  if (!hasOwner && !menuDrinks.length) return place;
  const stored = place.drinks.filter((d) => !d.menuOf);
  const drinks = prioritizeDrinks([...menuDrinks, ...stored], hasOwner);
  return { ...place, drinks };
}

// ---------- szerkesztés ----------

/** A szerkesztőben csak a tárolt italok szerkeszthetők; a QR-étlap tételei a rendelési felületen változnak. */
export const editableDrinks = (drinks: Drink[]): Drink[] => drinks.filter((d) => !d.menuOf);

/**
 * Mentés előtti itallap: a módosított / új ital a mentőé lesz (kocsmárosnál `byOwner`, a honlap-forrás lekerül,
 * a régi megerősítések nem öröklődnek), a változatlanok maradnak. A törölt honlapos italok azonosítója
 * a `hiddenDrinkIds` listába kerül, hogy a beépített adat ne hozza vissza.
 */
export function drinksForSave(
  before: Drink[],
  after: Drink[],
  opts: { owner: boolean; userName: string; now: number },
): { drinks: Drink[]; removedSeedIds: string[] } {
  const prev = new Map(editableDrinks(before).map((d) => [d.id, d]));
  const drinks = editableDrinks(after).map((d) => {
    const old = prev.get(d.id);
    const changed =
      !old || old.price !== d.price || old.hhPrice !== d.hhPrice || old.name !== d.name || Math.abs(old.volumeL - d.volumeL) > 1e-9;
    if (!changed) return d;
    const { source: _s, byOwner: _b, ...rest } = d;
    return {
      ...rest,
      ...(opts.owner ? { byOwner: true } : {}),
      updatedAt: opts.now,
      updatedBy: opts.userName,
      lastConfirmedAt: undefined,
      confirmCount: 0,
    };
  });
  const kept = new Set(after.map((d) => d.id));
  const removedSeedIds = [...prev.values()].filter((d) => d.source?.kind === "website" && !kept.has(d.id)).map((d) => d.id);
  return { drinks, removedSeedIds };
}
