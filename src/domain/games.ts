// Kocsmai játékok (egy telefon körbeadva): játékosok, sorrend, pontok, eredmény, tét és a Felelsz vagy mersz pörgetése.
// - minden véletlen kívülről kapott rand()-dal dolgozik (0 ≤ x < 1), így tesztelhető;
// - a nevek csak ezen az eszközön maradnak; valódi helyhez semmilyen eredményt nem teszünk közzé.
import { distanceM } from "./geo";
import { partyEveningKey } from "./partyMode";
import { normalizeText } from "./streetSearch";
import { textLang, tx } from "./text";
import type { LatLng, Place } from "./types";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const MAX_NAME = 20;

export type MiniGameId = "reflex" | "pour" | "timing" | "catch" | "memory";
export interface MiniGame {
  id: MiniGameId;
  icon: string;
  name: string;
  rules: string;
  /** kisebb érték a jobb (idő, eltérés) */
  lowerWins: boolean;
}

export const MINI_GAMES: MiniGame[] = [
  { id: "pour", icon: "🍺", name: "Csapolj a vonalig", rules: "Tartsd nyomva a csapot, és engedd el pont a vonalnál. 3 pohár, az átlagos eltérés számít.", lowerWins: true },
  { id: "reflex", icon: "⚡", name: "Reflex", rules: "Koppints, amint zöldre vált. 3 kör átlaga számít, a korai koppintás 1000 ms.", lowerWins: true },
  { id: "timing", icon: "⏱️", name: "Belső óra", rules: "Állítsd meg az órát a megadott időnél – az első 2 másodperc után nem látod a számlálót. 2 próba.", lowerWins: true },
  { id: "catch", icon: "🥨", name: "Kapd el!", rules: "12 másodperced van: a sör és a perec +1 pont, a felmosó −1.", lowerWins: false },
  { id: "memory", icon: "🧠", name: "Pultos memória", rules: "Jegyezd meg a rendelést, és add vissza sorrendben. Minden körben eggyel hosszabb.", lowerWins: false },
];
export const miniGame = (id: MiniGameId): MiniGame => MINI_GAMES.find((g) => g.id === id)!;

/* ---------- játékosok ---------- */

export const cleanName = (raw: string): string => raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();

export type PlayersCheck = { ok: true; names: string[] } | { ok: false; error: "few" | "many" | "duplicate" };

/** Az üres sorok kimaradnak; két egyforma név nem lehet (az eredményt nem lehetne kihez kötni). */
export function checkPlayers(raw: string[]): PlayersCheck {
  const names = raw.map(cleanName).filter(Boolean);
  if (names.length < MIN_PLAYERS) return { ok: false, error: "few" };
  if (names.length > MAX_PLAYERS) return { ok: false, error: "many" };
  if (new Set(names.map((n) => n.toLocaleLowerCase("hu"))).size !== names.length) return { ok: false, error: "duplicate" };
  return { ok: true, names };
}

export const PLAYERS_ERROR: Record<"few" | "many" | "duplicate", string> = {
  few: "Legalább 2 játékos kell.",
  many: "Legfeljebb 10 játékos lehet.",
  duplicate: "Két játékosnak ugyanaz a neve – írjatok mellé egy betűt.",
};

const pickIndex = (n: number, rand: () => number): number => Math.min(n - 1, Math.max(0, Math.floor(rand() * n)));

/** Keverés (Fisher–Yates) – ki mikor következik. */
export function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = pickIndex(i + 1, rand);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- hely ---------- */

/** Helyválasztó: üres keresésnél a legközelebbiek, különben név / cím szerint (ékezet nélkül is), közelség szerint. */
export function gamePlaces(places: Place[], query: string, from: LatLng, limit = 5): Place[] {
  const q = normalizeText(query);
  return places
    .filter((p) => !q || normalizeText(`${p.name} ${p.address}`).includes(q))
    .map((p) => ({ p, d: distanceM(from, p.location) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.p);
}

/* ---------- pontok ---------- */

export interface Score {
  player: string;
  value: number;
  /** azonos eredménynél a gyorsabb nyer (ms, kisebb a jobb) */
  tie?: number;
}
export interface Ranked extends Score {
  rank: number;
}

export function rankScores(scores: Score[], lowerWins: boolean): Ranked[] {
  const cmp = (a: Score, b: Score) => (lowerWins ? a.value - b.value : b.value - a.value) || (a.tie ?? 0) - (b.tie ?? 0);
  const sorted = [...scores].sort(cmp);
  const out: Ranked[] = [];
  sorted.forEach((s, i) => out.push({ ...s, rank: i > 0 && cmp(sorted[i - 1], s) === 0 ? out[i - 1].rank : i + 1 }));
  return out;
}

export const average = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const REFLEX_EARLY_MS = 1000;
export const REFLEX_MAX_MS = 1500;
export const reflexResult = (ms: number | "early"): number => (ms === "early" ? REFLEX_EARLY_MS : Math.min(REFLEX_MAX_MS, Math.max(0, Math.round(ms))));
/** A töltés szintje (%): lassan indul, gyorsul. */
export const pourLevel = (ms: number, speed: number): number => Math.min(100, speed * (ms / 1000) * 26 + speed * (ms / 1000) ** 2 * 9);

/** A mindenkinek azonos feltételek egy játszmához (igazságos: ugyanazok a vonalak, sebességek, idő). */
export interface MatchSetup {
  pour: { target: number; speed: number }[];
  timingMs: number;
}
export function newMatchSetup(rand: () => number): MatchSetup {
  return {
    pour: [0, 1, 2].map((i) => ({ target: 60 + pickIndex(33, rand), speed: 0.9 + i * 0.35 + rand() * 0.2 })),
    timingMs: (5 + pickIndex(5, rand)) * 1000,
  };
}

const num = (v: number, digits: number, lang: "hu" | "en") => (lang === "en" ? v.toFixed(digits) : v.toFixed(digits).replace(".", ","));
export function formatScore(id: MiniGameId, value: number, lang: "hu" | "en" = textLang()): string {
  switch (id) {
    case "reflex":
      return `${Math.round(value)} ms`;
    case "pour":
      return tx("{p}% eltérés", { p: num(value, 1, lang) });
    case "timing":
      return tx("{s} mp eltérés", { s: num(value / 1000, 2, lang) });
    case "catch":
      return tx("{n} pont", { n: value });
    case "memory":
      return tx("{n} ital megjegyezve", { n: value });
  }
}

/* ---------- tét ---------- */

export type Stake = "treatWinner" | "lastTreats" | "lastDare" | "none";
export const STAKES: { id: Stake; label: string }[] = [
  { id: "treatWinner", label: "A többiek meghívják a győztest egy italra" },
  { id: "lastTreats", label: "Az utolsó hívja meg az elsőt egy italra" },
  { id: "lastDare", label: "Az utolsó kap egy kihívást" },
  { id: "none", label: "Csak a dicsőségért" },
];

export interface Outcome {
  winners: string[];
  losers: string[];
  /** holtverseny az élen: új kör dönt */
  tied: boolean;
}
export function outcome(ranked: Ranked[]): Outcome {
  const winners = ranked.filter((r) => r.rank === 1).map((r) => r.player);
  const worst = ranked.length ? ranked[ranked.length - 1].rank : 1;
  const losers = worst === 1 ? [] : ranked.filter((r) => r.rank === worst).map((r) => r.player);
  return { winners, losers, tied: winners.length !== 1 };
}

export function stakeText(stake: Stake, ranked: Ranked[]): string {
  const { winners, losers, tied } = outcome(ranked);
  if (tied) return tx("Holtverseny az élen: {names}. Egy új kör dönt!", { names: winners.join(", ") });
  const winner = winners[0];
  const rest = ranked.filter((r) => r.player !== winner).map((r) => r.player).join(", ");
  switch (stake) {
    case "treatWinner":
      return tx("{winner} nyert! A többiek ({names}) meghívják egy italra.", { winner, names: rest });
    case "lastTreats":
      return tx("{winner} nyert! Egy italra meghívja: {names}.", { winner, names: losers.join(", ") });
    case "lastDare":
      return tx("{winner} nyert! Kihívást kap: {names}.", { winner, names: losers.join(", ") });
    case "none":
      return tx("{winner} nyert! Övé a dicsőség.", { winner });
  }
}

/* ---------- Felelsz vagy mersz ---------- */

export interface Pair {
  giver: string;
  target: string;
}
/** Ki ad kinek feladatot: két különböző játékos; 3 főtől ugyanaz nem kerül sorra egymás után kétszer. */
export function drawPair(players: string[], prev: Pair | null, rand: () => number): Pair | null {
  if (players.length < 2) return null;
  const targets = players.length > 2 && prev ? players.filter((p) => p !== prev.target) : players;
  const target = targets[pickIndex(targets.length, rand)];
  const givers = players.filter((p) => p !== target);
  return { giver: givers[pickIndex(givers.length, rand)], target };
}

/** A mutató új elfordulása (fok): mindig előre forog, és pontosan a kisorsolt névre mutat. */
export function spinTo(prevDeg: number, index: number, count: number, turns = 3): number {
  const want = (index * 360) / count;
  const cur = ((prevDeg % 360) + 360) % 360;
  return prevDeg + turns * 360 + ((want - cur + 360) % 360);
}

/** Húzás ismétlés nélkül; ha a pakli elfogyott, újrakeverjük (a legutóbbi kártya akkor sem jön egyből újra). */
export function drawCard(deck: readonly string[], used: readonly string[], rand: () => number): { card: string; used: string[] } | null {
  if (!deck.length) return null;
  const fresh = deck.filter((c) => !used.includes(c));
  if (fresh.length) {
    const card = fresh[pickIndex(fresh.length, rand)];
    return { card, used: [...used, card] };
  }
  const last = used[used.length - 1];
  const again = deck.length > 1 ? deck.filter((c) => c !== last) : [...deck];
  const card = again[pickIndex(again.length, rand)];
  return { card, used: [...used.filter((c) => !deck.includes(c)), card] };
}

/* ---------- mentés (csak ezen az eszközön) ---------- */

export interface GameSession {
  placeId: string | null;
  players: string[];
  stake: Stake;
  /** kocsmás / ivós kihívások is jöhetnek (legfeljebb egy korty, alkoholmentessel is) */
  drinkCards: boolean;
  /** győzelmek ma este */
  wins: Record<string, number>;
}
export const EMPTY_SESSION: GameSession = { placeId: null, players: [], stake: "treatWinner", drinkCards: true, wins: {} };

export const serializeSession = (now: Date, s: GameSession): string => JSON.stringify({ key: partyEveningKey(now), ...s });

/** Másik estén a nevek és a beállítások megmaradnak, a hely és az állás nem. */
export function parseSession(raw: string | null | undefined, now: Date): GameSession {
  if (!raw) return EMPTY_SESSION;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const names = Array.isArray(v.players) ? v.players.filter((x): x is string => typeof x === "string").map(cleanName).filter(Boolean) : [];
    const players = [...new Set(names)].slice(0, MAX_PLAYERS);
    const same = v.key === partyEveningKey(now);
    const wins: Record<string, number> = {};
    if (same && v.wins && typeof v.wins === "object")
      for (const [k, n] of Object.entries(v.wins)) if (players.includes(k) && Number.isInteger(n) && (n as number) > 0) wins[k] = n as number;
    return {
      placeId: same && typeof v.placeId === "string" ? v.placeId : null,
      players,
      stake: STAKES.some((s) => s.id === v.stake) ? (v.stake as Stake) : "treatWinner",
      drinkCards: v.drinkCards !== false,
      wins,
    };
  } catch {
    return EMPTY_SESSION;
  }
}

export function addWin(wins: Record<string, number>, ranked: Ranked[]): Record<string, number> {
  const o = outcome(ranked);
  return o.tied ? wins : { ...wins, [o.winners[0]]: (wins[o.winners[0]] ?? 0) + 1 };
}
