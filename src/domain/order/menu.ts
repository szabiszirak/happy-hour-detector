// Étlap-tételek ellenőrzése és csoportosítása. Árat csak a kocsmáros ad meg (demó helynél kitalált demóár).
import { tx } from "../text";
import type { MenuCategory, MenuItem, Table, Venue } from "./types";

export const CATEGORY_LABEL: Record<MenuCategory, string> = {
  beer: "Sör",
  wine: "Bor / fröccs",
  shot: "Rövid",
  cocktail: "Koktél",
  soft: "Üdítő",
  snack: "Rágcsa",
};
export const CATEGORY_ORDER: MenuCategory[] = ["beer", "wine", "shot", "cocktail", "soft", "snack"];
export const MAX_ITEM_PRICE_HUF = 100_000;

export function validateMenuItem(i: Partial<MenuItem>): string[] {
  const e: string[] = [];
  const name = (i.name ?? "").trim();
  if (name.length < 1 || name.length > 60) e.push(tx("A név 1–60 karakter."));
  if (!i.category || !(i.category in CATEGORY_LABEL)) e.push(tx("Ismeretlen kategória."));
  if (!Number.isSafeInteger(i.priceHuf) || (i.priceHuf ?? 0) < 1 || (i.priceHuf ?? 0) > MAX_ITEM_PRICE_HUF) e.push(tx("Az ár 1 és 100 000 Ft közötti egész szám."));
  if ((i.volume ?? "").length > 20) e.push(tx("A kiszerelés legfeljebb 20 karakter."));
  return e;
}

export function groupMenu(items: readonly MenuItem[]): { category: MenuCategory; label: string; items: MenuItem[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABEL[category],
    items: items.filter((i) => i.category === category).sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name, "hu")),
  })).filter((g) => g.items.length > 0);
}

export type OrderingBlock = "venue_draft" | "venue_paused" | "ordering_paused" | "payee_unverified" | "table_inactive";

export const BLOCK_TEXT: Record<OrderingBlock, string> = {
  venue_draft: "Ez a hely még nem fogad rendelést.",
  venue_paused: "A hely átmenetileg nem fogad rendelést.",
  ordering_paused: "A pult most szünetelteti a rendelést – kérd a pultnál.",
  payee_unverified: "A hely fizetési fiókja még ellenőrzés alatt van.",
  table_inactive: "Ez a QR-kód már nem érvényes – kérj újat a személyzettől.",
};

/** Lehet-e most rendelni ennél a helynél / asztalnál. Üres lista = igen. */
export function orderingBlocks(venue: Venue, table: Table): OrderingBlock[] {
  const b: OrderingBlock[] = [];
  if (venue.status === "draft") b.push("venue_draft");
  if (venue.status === "paused") b.push("venue_paused");
  if (venue.orderingPaused) b.push("ordering_paused");
  if (!venue.barionPayee || !venue.payeeVerified) b.push("payee_unverified");
  if (!table.active || table.venueId !== venue.id) b.push("table_inactive");
  return b;
}
