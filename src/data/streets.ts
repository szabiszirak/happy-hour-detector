// Utcanév-index (data/streets.json, ~340 KB) – csak akkor töltjük be, ha valaki utcára keres (külön darab a buildben).
import type { StreetEntry } from "../domain/streetSearch";

let pending: Promise<StreetEntry[]> | null = null;

export function loadStreetIndex(): Promise<StreetEntry[]> {
  pending ??= import("../../data/streets.json").then((m) => (m.default as { streets: StreetEntry[] }).streets);
  return pending;
}
