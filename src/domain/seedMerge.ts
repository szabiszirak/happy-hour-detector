// Demó módban a böngésző elmenti a helylistát (a felhasználó szerkesztéseivel együtt). Ha közben a
// beépített helylista bővül (új terület, új OSM-hely), a mentett lista mellé be kell kerülniük az új helyeknek.
import type { Drink, HappyHourSlot, Place } from "./types";
import { realHappyHours } from "./happyHour";
import { mergeHoursInfo } from "./websiteHours";

/**
 * A 2026-11-26-án a Google Térkép menüfotóiból kiolvasott (data/drinks.json) italok azonosítója:
 * „d-<hely-azonosító>-<sorszám>”. Ezeket 2026-12-05 óta nem mutatjuk (a projekt szabálya: Google-ből csak
 * place_id), ezért a böngészőben mentett demó-listából is kivesszük – kivéve, ha a felhasználó szerkesztette.
 */
const LEGACY_GOOGLE_MENU_DRINK = /^d-(osm-(node|way|relation)|web)-.+-\d+$/;
export const isLegacyGoogleMenuDrink = (d: Drink): boolean =>
  LEGACY_GOOGLE_MENU_DRINK.test(d.id) && d.updatedAt === undefined && d.updatedBy === undefined && d.source === undefined;

/**
 * Happy hour: a felhasználó / kocsmáros által megadott sávok (se nem becsült, se nem honlapos) maradnak;
 * ha ilyen nincs, a beépített valódi (honlapos) sávok érvényesek. A régen elmentett becsült sávok
 * (2026-12-08 előtt) mindkét oldalról kiesnek.
 */
export function mergeHappyHours(stored: HappyHourSlot[], seed: HappyHourSlot[]): HappyHourSlot[] {
  const own = stored.filter((h) => !h.isSynthetic && !h.source);
  return own.length ? own : realHappyHours(seed);
}

/**
 * Egy mentett hely itallapja + a beépített itallap: a honlapról származó italokat mindig a beépített (friss)
 * lista adja, a felhasználó / kocsmáros saját italai maradnak, a régi Google-menüfotós italok kimaradnak.
 */
export function mergeDrinks(stored: Drink[], seed: Drink[], hiddenIds: readonly string[] = []): Drink[] {
  const own = stored.filter((d) => d.source === undefined && !d.menuOf && !isLegacyGoogleMenuDrink(d));
  // a szerkesztett (felülírt) vagy törölt honlapos ital nem jön vissza
  const skip = new Set([...own.map((d) => d.id), ...hiddenIds]);
  const fromWebsite = seed.filter((d) => d.source?.kind === "website" && !skip.has(d.id));
  return [...own, ...fromWebsite];
}

/**
 * Összefésüli a böngészőben mentett helylistát a beépített (seed) listával:
 *  - a mentett helyek maradnak, a felhasználó szerkesztéseivel együtt;
 *  - a seedben lévő, de a mentett listából hiányzó helyek hozzáadódnak;
 *  - ha egy mentett helynek nincs happy hourja, de a seedben van, azt átveszi (a szerkesztett sávokhoz nem nyúl);
 *  - az itallapot a mergeDrinks fésüli össze (honlapos árak frissen, saját italok megmaradnak).
 */
export function mergeSeedPlaces(stored: Place[], seed: Place[]): { places: Place[]; added: number } {
  const seedById = new Map(seed.map((p) => [p.id, p]));
  const storedIds = new Set(stored.map((p) => p.id));
  const kept = stored.map((p) => {
    const s = seedById.get(p.id);
    const drinks = mergeDrinks(p.drinks, s?.drinks ?? [], p.hiddenDrinkIds);
    const withHh = s ? { ...p, happyHours: mergeHappyHours(p.happyHours, s.happyHours), info: mergeHoursInfo(p.info, s.info) } : p;
    return { ...withHh, drinks };
  });
  const missing = seed.filter((p) => !storedIds.has(p.id));
  return { places: [...kept, ...missing], added: missing.length };
}
