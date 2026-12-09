// Kosár megőrzése asztalonként (a vendég böngészőfülében), és egyeztetése az aktuális étlappal / árakkal.
import { tx } from "../text";
import { formatHuf } from "./money";
import type { CartLine, Huf, MenuItem } from "./types";

export interface SavedCart {
  v: 1;
  lines: CartLine[];
  /** A kosárban utoljára látott egységárak – ebből vesszük észre, ha a kocsmáros közben árat módosított. */
  seenPrices: Record<string, Huf>;
  code?: string;
}

export function serializeCart(lines: readonly CartLine[], menu: readonly MenuItem[], code?: string): string {
  const seenPrices: Record<string, Huf> = {};
  for (const l of lines) {
    const m = menu.find((x) => x.id === l.itemId);
    if (m) seenPrices[l.itemId] = m.priceHuf;
  }
  const out: SavedCart = { v: 1, lines: lines.map((l) => ({ itemId: l.itemId, qty: l.qty, ...(l.note ? { note: l.note } : {}) })), seenPrices, ...(code ? { code } : {}) };
  return JSON.stringify(out);
}

/** Sérült / idegen tartalomnál üres kosár (nem dob hibát). */
export function parseCart(raw: string | null | undefined): SavedCart {
  const empty: SavedCart = { v: 1, lines: [], seenPrices: {} };
  if (!raw) return empty;
  try {
    const x = JSON.parse(raw) as Partial<SavedCart>;
    if (x.v !== 1 || !Array.isArray(x.lines)) return empty;
    const lines = x.lines
      .filter((l): l is CartLine => !!l && typeof l.itemId === "string" && Number.isInteger(l.qty) && l.qty >= 1 && l.qty <= 20)
      .slice(0, 30)
      .map((l) => ({ itemId: l.itemId, qty: l.qty, ...(typeof l.note === "string" && l.note ? { note: l.note.slice(0, 140) } : {}) }));
    const seenPrices: Record<string, Huf> = {};
    for (const [k, v] of Object.entries(x.seenPrices ?? {})) if (Number.isSafeInteger(v)) seenPrices[k] = v as Huf;
    return { v: 1, lines, seenPrices, ...(typeof x.code === "string" ? { code: x.code.slice(0, 16) } : {}) };
  } catch {
    return empty;
  }
}

export type CartNotice =
  | { kind: "removed"; name: string; reason: "unavailable" | "gone" }
  | { kind: "price"; name: string; from: Huf; to: Huf };

/** A kosár egyeztetése az aktuális étlappal: elfogyott / megszűnt tételek ki, árváltozásról értesítés. */
export function reconcileCart(saved: SavedCart, menu: readonly MenuItem[], knownNames: Record<string, string> = {}): { lines: CartLine[]; notices: CartNotice[] } {
  const notices: CartNotice[] = [];
  const lines: CartLine[] = [];
  for (const l of saved.lines) {
    const m = menu.find((x) => x.id === l.itemId);
    if (!m) {
      notices.push({ kind: "removed", name: knownNames[l.itemId] ?? tx("Egy tétel"), reason: "gone" });
      continue;
    }
    if (!m.available) {
      notices.push({ kind: "removed", name: m.name, reason: "unavailable" });
      continue;
    }
    const seen = saved.seenPrices[l.itemId];
    if (seen !== undefined && seen !== m.priceHuf) notices.push({ kind: "price", name: m.name, from: seen, to: m.priceHuf });
    lines.push(l);
  }
  return { lines, notices };
}

export function noticeText(n: CartNotice): string {
  const ft = formatHuf;
  if (n.kind === "price") return tx("{name}: az ára {p1} helyett most {p2}.", { name: n.name, p1: ft(n.from), p2: ft(n.to) });
  return n.reason === "unavailable" ? tx("{name} elfogyott – kivettük a kosárból.", { name: n.name }) : tx("{name} már nincs az étlapon – kivettük a kosárból.", { name: n.name });
}
