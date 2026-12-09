// Rövid átvételi kód (pl. „A7K”), amit a pult kiabál / a vendég mutat. Félreolvasható jelek (0/O, 1/I/L, 2/Z, 5/S, 8/B) nélkül.
import { tx } from "../text";
export const PICKUP_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";
export const PICKUP_LENGTH = 3;

/** `rand` 0 ≤ x < 1 értékeket ad (tesztben determinisztikus). Az épp aktív kódokkal nem ütközhet. */
export function generatePickupCode(active: ReadonlySet<string>, rand: () => number = Math.random, maxTries = 200): string {
  for (let i = 0; i < maxTries; i++) {
    let code = "";
    for (let j = 0; j < PICKUP_LENGTH; j++) code += PICKUP_ALPHABET[Math.floor(rand() * PICKUP_ALPHABET.length) % PICKUP_ALPHABET.length];
    if (!active.has(code)) return code;
  }
  throw new Error(tx("Nincs szabad átvételi kód."));
}

export const isPickupCode = (s: unknown): s is string =>
  typeof s === "string" && s.length === PICKUP_LENGTH && [...s].every((c) => PICKUP_ALPHABET.includes(c));
