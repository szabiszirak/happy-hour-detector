// Kosárműveletek (tiszta függvények) és a megjegyzés gyorsválasztói.
import { tx } from "../text";
import type { CartLine, MenuCategory, NoteChips } from "./types";

export const MAX_QTY = 20;
export const MAX_NOTE = 140;

/** Tétel hozzáadása / darabszám módosítása. Italonként egy sor; 0-nál a sor kikerül; a sorrend megmarad. */
export function changeQty(cart: readonly CartLine[], itemId: string, delta: number): CartLine[] {
  const i = cart.findIndex((l) => l.itemId === itemId);
  if (i < 0) return delta > 0 ? [...cart, { itemId, qty: Math.min(MAX_QTY, delta) }] : [...cart];
  const qty = Math.max(0, Math.min(MAX_QTY, cart[i].qty + delta));
  return qty === 0 ? cart.filter((_, j) => j !== i) : cart.map((l, j) => (j === i ? { ...l, qty } : l));
}

export interface RemovedLine {
  line: CartLine;
  index: number;
}

/** Sor eltávolítása – a visszavonáshoz visszaadja a sort és a helyét. */
export function removeLine(cart: readonly CartLine[], itemId: string): { cart: CartLine[]; removed: RemovedLine | null } {
  const index = cart.findIndex((l) => l.itemId === itemId);
  if (index < 0) return { cart: [...cart], removed: null };
  return { cart: cart.filter((_, j) => j !== index), removed: { line: cart[index], index } };
}

/** Visszavonás: az eltávolított sor az eredeti helyére kerül; ha közben újra kosárba tették, összevonjuk. */
export function restoreLine(cart: readonly CartLine[], removed: RemovedLine): CartLine[] {
  const existing = cart.findIndex((l) => l.itemId === removed.line.itemId);
  if (existing >= 0) return cart.map((l, j) => (j === existing ? { ...l, qty: Math.min(MAX_QTY, l.qty + removed.line.qty), note: l.note || removed.line.note } : l));
  const out = [...cart];
  out.splice(Math.min(removed.index, out.length), 0, removed.line);
  return out;
}

export function setNote(cart: readonly CartLine[], itemId: string, note: string): CartLine[] {
  return cart.map((l) => (l.itemId === itemId ? { ...l, note: note.slice(0, MAX_NOTE) } : l));
}

export function cartSummary(cart: readonly CartLine[]): { count: number; kinds: number } {
  return { count: cart.reduce((s, l) => s + l.qty, 0), kinds: cart.length };
}

// ---------- gyorsválasztók a megjegyzéshez (a kocsmáros szerkeszti) ----------

export const DEFAULT_NOTE_CHIPS: Record<MenuCategory, string[]> = {
  beer: ["Hideg pohárba", "Kevés habbal"],
  wine: ["Jéggel", "Hideg pohárba"],
  shot: ["Jéggel", "Kevés jéggel", "Jég nélkül", "Citrommal"],
  cocktail: ["Jéggel", "Kevés jéggel", "Jég nélkül", "Citrommal", "Szívószál nélkül"],
  soft: ["Jéggel", "Kevés jéggel", "Jég nélkül", "Citrommal", "Szívószál nélkül"],
  snack: [],
};

export const CHIP_LIMITS = { perCategory: 8, maxLength: 24 } as const;
const SEP = ", ";

/** A hely gyorsválasztói egy kategóriára: ha a kocsmáros beállította (akár üresre), az; különben az alapértelmezés. */
export function chipsFor(category: MenuCategory, venueChips: NoteChips | undefined): string[] {
  return venueChips?.[category] ?? DEFAULT_NOTE_CHIPS[category];
}

/** Szóközök rendbetétele, üresek és (kis/nagybetűtől független) ismétlődések elhagyása. */
export function normalizeChipList(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const c = raw.replace(/\s+/g, " ").trim();
    const key = c.toLocaleLowerCase("hu");
    if (!c || seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

export function validateNoteChips(chips: NoteChips): string[] {
  const e: string[] = [];
  for (const [cat, list] of Object.entries(chips)) {
    if (!(cat in DEFAULT_NOTE_CHIPS)) {
      e.push(tx("Ismeretlen kategória: {cat}", { cat }));
      continue;
    }
    if (!Array.isArray(list)) {
      e.push(tx("Hibás lista."));
      continue;
    }
    if (list.length > CHIP_LIMITS.perCategory) e.push(tx("Kategóriánként legfeljebb {perCategory} gyorsválasztó lehet.", { perCategory: CHIP_LIMITS.perCategory }));
    for (const c of list) {
      if (typeof c !== "string" || !c.trim()) e.push(tx("Üres gyorsválasztó nem lehet."));
      else if (c.length > CHIP_LIMITS.maxLength) e.push(tx("„{p0}” túl hosszú (max. {maxLength} karakter).", { p0: c.slice(0, 30), maxLength: CHIP_LIMITS.maxLength }));
      else if (c.includes(",")) e.push(tx("„{c}”: a vessző nem megengedett.", { c }));
    }
    if (normalizeChipList(list).length !== list.length) e.push(tx("Ugyanaz a gyorsválasztó kétszer szerepel."));
  }
  return [...new Set(e)];
}

const parts = (note: string | undefined) =>
  (note ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
const same = (a: string, b: string) => a.toLocaleLowerCase("hu") === b.toLocaleLowerCase("hu");

export const hasChip = (note: string | undefined, chip: string) => parts(note).some((p) => same(p, chip));

/** Gyorsválasztó be/ki: hozzáfűzi a megjegyzéshez, vagy kiveszi belőle. A kézzel írt szöveg megmarad. */
export function toggleNoteChip(note: string | undefined, chip: string): { note: string; ok: boolean } {
  const list = parts(note);
  const next = hasChip(note, chip) ? list.filter((p) => !same(p, chip)) : [...list, chip];
  const joined = next.join(SEP);
  if (joined.length > MAX_NOTE) return { note: note ?? "", ok: false };
  return { note: joined, ok: true };
}
