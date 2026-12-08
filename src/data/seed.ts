// Kezdő adatok: a valódi helyek az MVP-négyszögből (OpenStreetMap + webes kiegészítés).
// Forrás: data/places.osm.json – frissítése: .github/workflows/import-osm.yml
// Happy hour idősávok: data/happy-hours.json (valós adatok + normál eloszlással becsült, megjelölt idősávok).
// Nyitvatartás: OpenStreetMap; ahol hiányzik, a hely saját honlapjáról (data/website-opening-hours.json).
// Itallapok: 2026-12-05 óta csak forrással ellátott ár (a hely saját honlapja: data/website-prices.json).
// A korábbi data/drinks.json (Google Térkép menüfotóiból kiolvasott árak, 2026-12-07-én törölve) nem használható: a projekt szabálya szerint
// Google-ből csak place_id-t használunk (lásd docs/menu-megerosites.md).
import type { Drink, HappyHourSlot, Place, Report } from "../domain/types";
import raw from "../../data/places.osm.json";
import happyHoursByPlace from "../../data/happy-hours.json";
import websitePrices from "../../data/website-prices.json";
import websiteHH from "../../data/website-happy-hours.json";
import websiteHours from "../../data/website-opening-hours.json";
import { websiteDrinks, websiteHappyHours } from "../domain/priceSource";
import { hoursInfo } from "../domain/websiteHours";

interface RawPlace {
  id: string;
  osmId?: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  vibes: Place["vibes"];
  osm: {
    missingSince?: string;
    amenity?: string;
    openingHours?: string;
    website?: string;
    phone?: string;
    source?: string;
    inMvp: boolean;
    checkNeeded?: boolean;
  };
}

/** Csak a négyszögön belüli helyek kerülnek az MVP-be. */
/**
 * Havi ár-frissítés: a legutóbb változott helyek korábbi honlapos itallapja (data/website-prices.json `_previous`).
 * Kocsmárosú helyen ebből látszik, mi változott – a kocsmáros jóváhagyásáig ez marad érvényben.
 */
export const WEBSITE_PREVIOUS: Record<string, Drink[]> = Object.fromEntries(
  Object.entries(((websitePrices as Record<string, unknown>)._previous ?? {}) as Record<string, unknown>)
    .map(([id, raw]) => [id, websiteDrinks(raw)] as const)
    .filter(([, d]) => d.length),
);

export function seedPlaces(): Place[] {
  return (raw as RawPlace[])
    .filter((p) => p.osm.inMvp)
    .map((p) => ({
      id: p.id,
      osmId: p.osmId,
      name: p.name,
      address: p.address.startsWith("1") || !p.address ? p.address : `Budapest, ${p.address}`,
      location: p.location,
      vibes: p.vibes ?? [],
      info: {
        kind: p.osm.amenity,
        // OSM-nyitvatartás; ha hiányzik, a hely honlapjáról (forrással), eltérésnél OSM + jelzés
        ...hoursInfo(p.osm.openingHours || undefined, (websiteHours as Record<string, unknown>)[p.id]),
        website: p.osm.website || undefined,
        phone: p.osm.phone || undefined,
        source: p.osm.source,
        checkNeeded: p.osm.checkNeeded,
        ...(p.osm.missingSince ? { missingSince: p.osm.missingSince } : {}),
      },
      drinks: websiteDrinks((websitePrices as Record<string, unknown>)[p.id]),
      // valódi (honlapos) idősáv, ha van; különben a jelölt becsült sáv
      happyHours: (() => {
        const real = websiteHappyHours((websiteHH as Record<string, unknown>)[p.id]);
        return real.length ? real : ((happyHoursByPlace as Record<string, HappyHourSlot[]>)[p.id] ?? []);
      })(),
    }));
}

/** Valódi helyekhez nem találunk ki bejelentéseket. */
export function seedReports(): Report[] {
  return [];
}
