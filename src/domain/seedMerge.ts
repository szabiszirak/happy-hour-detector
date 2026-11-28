// Demó módban a böngésző elmenti a helylistát (a felhasználó szerkesztéseivel együtt). Ha közben a
// beépített helylista bővül (új terület, új OSM-hely), a mentett lista mellé be kell kerülniük az új helyeknek.
import type { Place } from "./types";

/**
 * Összefésüli a böngészőben mentett helylistát a beépített (seed) listával:
 *  - a mentett helyek maradnak, a felhasználó szerkesztéseivel együtt;
 *  - a seedben lévő, de a mentett listából hiányzó helyek hozzáadódnak;
 *  - ha egy mentett helynek nincs happy hourja, de a seedben van, azt átveszi (a szerkesztett sávokhoz nem nyúl).
 */
export function mergeSeedPlaces(stored: Place[], seed: Place[]): { places: Place[]; added: number } {
  const seedById = new Map(seed.map((p) => [p.id, p]));
  const storedIds = new Set(stored.map((p) => p.id));
  const kept = stored.map((p) => {
    const s = seedById.get(p.id);
    return s && p.happyHours.length === 0 && s.happyHours.length > 0 ? { ...p, happyHours: s.happyHours } : p;
  });
  const missing = seed.filter((p) => !storedIds.has(p.id));
  return { places: [...kept, ...missing], added: missing.length };
}
