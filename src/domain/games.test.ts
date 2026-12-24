import { describe, expect, it } from "vitest";
import {
  addWin, checkPlayers, drawCard, drawPair, EMPTY_SESSION, formatScore, gamePlaces, MINI_GAMES, newMatchSetup, outcome, parseSession, PLAYERS_ERROR,
  pourLevel, rankScores, reflexResult, serializeSession, shuffle, spinTo, STAKES, stakeText,
} from "./games";
import { DARE_CARDS, dareDeck, PUB_CARDS, TRUTH_CARDS } from "./gameCards";
import { EN } from "../i18n/en";
import type { Place } from "./types";

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};
const place = (id: string, name: string, lat: number): Place =>
  ({ id, name, address: "Ráday utca 1.", location: { lat, lng: 19.06 }, vibes: [], drinks: [], happyHours: [] }) as unknown as Place;

describe("játékosok és hely", () => {
  it("üres sorok kimaradnak, a hibás lista okot ad", () => {
    expect(checkPlayers([" Anna ", "", "Bence   K"])).toEqual({ ok: true, names: ["Anna", "Bence K"] });
    expect(checkPlayers(["Anna"])).toEqual({ ok: false, error: "few" });
    expect(checkPlayers(["Anna", "anna"])).toEqual({ ok: false, error: "duplicate" });
    expect(checkPlayers(Array.from({ length: 11 }, (_, i) => `J${i}`))).toEqual({ ok: false, error: "many" });
  });
  it("a keverés mindenkit megtart", () => {
    expect(shuffle(["a", "b", "c", "d"], Math.random).sort()).toEqual(["a", "b", "c", "d"]);
    expect(shuffle(["a", "b", "c"], () => 0.999)).toEqual(["a", "b", "c"]);
  });
  it("hely: a legközelebbiek, illetve keresés ékezet nélkül", () => {
    const ps = [place("1", "Távoli", 47.6), place("2", "Közeli Söröző", 47.49), place("3", "Közép", 47.52)];
    expect(gamePlaces(ps, "", { lat: 47.48, lng: 19.06 }, 2).map((p) => p.id)).toEqual(["2", "3"]);
    expect(gamePlaces(ps, "kozeli", { lat: 47.48, lng: 19.06 }).map((p) => p.id)).toEqual(["2"]);
    expect(gamePlaces(ps, "nincs ilyen", { lat: 47.48, lng: 19.06 })).toEqual([]);
  });
});

describe("eredmény", () => {
  it("kisebb vagy nagyobb nyer, holtversenynél azonos helyezés", () => {
    expect(rankScores([{ player: "A", value: 300 }, { player: "B", value: 250 }], true).map((r) => r.player)).toEqual(["B", "A"]);
    expect(rankScores([{ player: "A", value: 5 }, { player: "B", value: 9 }, { player: "C", value: 5 }], false).map((r) => [r.player, r.rank])).toEqual([["B", 1], ["A", 2], ["C", 2]]);
  });
  it("azonos pontnál a gyorsabb nyer", () => {
    expect(rankScores([{ player: "A", value: 5, tie: 900 }, { player: "B", value: 5, tie: 500 }], false).map((r) => [r.player, r.rank])).toEqual([["B", 1], ["A", 2]]);
  });
  const r = rankScores([{ player: "A", value: 1 }, { player: "B", value: 2 }, { player: "C", value: 3 }], true);
  it("a tét szövege: a többiek, illetve az utolsó hívja meg a győztest", () => {
    expect(stakeText("treatWinner", r)).toBe("A nyert! A többiek (B, C) meghívják egy italra.");
    expect(stakeText("lastTreats", r)).toBe("A nyert! Egy italra meghívja: C.");
    expect(stakeText("lastDare", r)).toBe("A nyert! Kihívást kap: C.");
  });
  it("holtverseny az élen: nincs győztes, nem jár győzelem", () => {
    const t = rankScores([{ player: "A", value: 1 }, { player: "B", value: 1 }], true);
    expect(outcome(t)).toEqual({ winners: ["A", "B"], losers: [], tied: true });
    expect(stakeText("lastTreats", t)).toContain("Holtverseny");
    expect(addWin({ A: 1 }, t)).toEqual({ A: 1 });
    expect(addWin({ A: 1 }, r)).toEqual({ A: 2 });
  });
  it("pontok kiírása és határai", () => {
    expect(reflexResult("early")).toBe(1000);
    expect(reflexResult(9999)).toBe(1500);
    expect(formatScore("reflex", 231.4)).toBe("231 ms");
    expect(formatScore("pour", 2.34)).toBe("2,3% eltérés");
    expect(formatScore("timing", 450)).toBe("0,45 mp eltérés");
  });
  it("a csapolás szintje nő, és 100%-nál megáll; a vonalak elérhetők", () => {
    expect(pourLevel(0, 1)).toBe(0);
    expect(pourLevel(1000, 1)).toBeGreaterThan(pourLevel(500, 1));
    expect(pourLevel(60000, 1)).toBe(100);
    for (let i = 0; i < 50; i++) {
      const m = newMatchSetup(Math.random);
      expect(m.pour).toHaveLength(3);
      for (const p of m.pour) expect(p.target >= 60 && p.target <= 92).toBe(true);
      expect(m.timingMs >= 5000 && m.timingMs <= 9000).toBe(true);
    }
  });
});

describe("Felelsz vagy mersz", () => {
  it("két különböző játékos, és 3 főtől nem ugyanaz a célpont kétszer", () => {
    let prev = null;
    for (let i = 0; i < 200; i++) {
      const p = drawPair(["A", "B", "C"], prev, Math.random)!;
      expect(p.giver).not.toBe(p.target);
      if (prev) expect(p.target).not.toBe((prev as { target: string }).target);
      prev = p as never;
    }
    expect(drawPair(["A"], null, Math.random)).toBeNull();
    expect(drawPair(["A", "B"], { giver: "B", target: "A" }, seq(0))).toEqual({ giver: "B", target: "A" });
  });
  it("a mutató előre forog, és a kisorsolt névre áll", () => {
    const a = spinTo(0, 2, 5);
    expect(a).toBe(3 * 360 + 144);
    const b = spinTo(a, 0, 5);
    expect(b).toBeGreaterThan(a);
    expect(b % 360).toBeCloseTo(0);
  });
  it("a kártyák nem ismétlődnek, amíg a pakli el nem fogy", () => {
    let used: string[] = [];
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const d = drawCard(["x", "y", "z"], used, Math.random)!;
      used = d.used;
      seen.push(d.card);
    }
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
    expect(seen[3]).not.toBe(seen[2]);
    expect(drawCard([], [], Math.random)).toBeNull();
  });
  it("ivós kihívás csak bekapcsolva kerül a pakliba", () => {
    expect(dareDeck(false)).toEqual(DARE_CARDS);
    expect(dareDeck(true)).toHaveLength(DARE_CARDS.length + PUB_CARDS.length);
    expect([...TRUTH_CARDS, ...DARE_CARDS].some((c) => /korty/.test(c))).toBe(false);
  });
  it("minden kártyának, játéknak, tétnek és hibának van angol párja, és nincs dupla kártya", () => {
    const all = [...TRUTH_CARDS, ...DARE_CARDS, ...PUB_CARDS];
    expect(new Set(all).size).toBe(all.length);
    const texts = [...all, ...MINI_GAMES.flatMap((g) => [g.name, g.rules]), ...STAKES.map((s) => s.label), ...Object.values(PLAYERS_ERROR)];
    expect(texts.filter((c) => !(c in EN))).toEqual([]);
  });
});

describe("mentés", () => {
  const now = new Date(2026, 11, 24, 22, 0);
  const s = { placeId: "p1", players: ["A", "B"], stake: "lastTreats" as const, drinkCards: false, wins: { A: 2 } };
  it("ugyanazon az estén (éjfél után is) minden visszajön", () => {
    expect(parseSession(serializeSession(now, s), new Date(2026, 11, 25, 2, 0))).toEqual(s);
  });
  it("másnap a nevek maradnak, a hely és az állás nem", () => {
    expect(parseSession(serializeSession(now, s), new Date(2026, 11, 25, 20, 0))).toEqual({ ...s, placeId: null, wins: {} });
  });
  it("hibás mentésnél üres kezdés", () => {
    expect(parseSession("{rossz", now)).toEqual(EMPTY_SESSION);
    expect(parseSession(null, now)).toEqual(EMPTY_SESSION);
  });
});
