import { describe, expect, it } from "vitest";
import { castVote, createProposal, decideProposal, evaluateProposal, proposalMode, proposalStatusText, voteOutcome, type PriceHistoryEntry, type PriceProposal } from "./priceProposals";
import { decidePriceProposal, submitPriceProposal, sweepPriceProposals, votePriceProposal, type ProposalPort } from "./priceProposalService";
import type { OwnerIndex } from "./ownership";
import type { Drink, Place } from "./types";

const DAY = 86_400_000;
const T0 = Date.parse("2026-12-07T12:00:00");
const web: Drink = { id: "w1", name: "Soproni", style: "lager", volumeL: 0.5, price: 900, hhPrice: 700, source: { kind: "website", url: "https://x.hu", fetchedAt: "2026-12-01" } };
const mkPlace = (): Place => ({ id: "p1", name: "Kocsma", lat: 0, lng: 0, address: "", vibes: [], drinks: [structuredClone(web)], happyHours: [] }) as unknown as Place;
const OWNERS: OwnerIndex = { p1: { placeId: "p1", uid: "owner", claimId: "c", businessName: "Kft", verifiedAt: 1 } };
const base = (over: Partial<PriceProposal> = {}): PriceProposal => ({ id: "x", placeId: "p1", drinkId: "w1", drinkName: "Soproni", volumeL: 0.5, style: "lager", oldPrice: 900, newPrice: 990, createdBy: "g0", createdByName: "Kati", createdAt: T0, up: ["g0"], down: [], status: "open", ...over });
const voters = (n: number, prefix = "u") => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe("jelzés létrehozása", () => {
  const ctx = (over = {}) => ({ place: mkPlace(), uid: "g0", userName: "Kati", ownerUid: undefined as string | undefined, open: [] as PriceProposal[], id: "pr1", now: T0, ...over });
  it("a bejelentő automatikusan 👍; a régi ár rögzül", () => {
    const r = createProposal({ placeId: "p1", drinkId: "w1", newPrice: 990 }, ctx());
    expect(r.ok && r.value).toMatchObject({ up: ["g0"], down: [], oldPrice: 900, newPrice: 990, drinkName: "Soproni", status: "open" });
  });
  it("tiltások: kocsmáros, azonos ár, valószerűtlen ár, nem létező ital, QR-étlapos ital", () => {
    expect(createProposal({ placeId: "p1", drinkId: "w1", newPrice: 990 }, ctx({ uid: "owner", ownerUid: "owner" })).ok).toBe(false);
    expect(createProposal({ placeId: "p1", drinkId: "w1", newPrice: 900 }, ctx()).ok).toBe(false);
    expect(createProposal({ placeId: "p1", drinkId: "w1", newPrice: 50 }, ctx()).ok).toBe(false);
    expect(createProposal({ placeId: "p1", drinkId: "nincs", newPrice: 990 }, ctx()).ok).toBe(false);
    const p = mkPlace();
    p.drinks[0].menuOf = { venueId: "v", syncedAt: 1 };
    expect(createProposal({ placeId: "p1", drinkId: "w1", newPrice: 990 }, ctx({ place: p })).ok).toBe(false);
  });
  it("új ital is jelezhető; ugyanarra az italra nem nyílik második jelzés", () => {
    const r = createProposal({ placeId: "p1", drinkName: "Kozel", volumeL: 0.5, newPrice: 1100 }, ctx());
    expect(r.ok && r.value.drinkId).toBeUndefined();
    const dup = createProposal({ placeId: "p1", drinkName: "soproni", volumeL: 0.5, newPrice: 950 }, ctx({ open: [base({ id: "old" })] }));
    expect(dup).toMatchObject({ ok: false, duplicateOf: "old" });
  });
});

describe("szavazás és döntés", () => {
  it("fiókonként egy szavazat (módosítható); bejelentő és kocsmáros nem szavaz", () => {
    let p = base();
    const r1 = castVote(p, "a", "up", "owner", T0);
    expect(r1.ok && r1.value.up).toEqual(["g0", "a"]);
    p = (r1 as { value: PriceProposal }).value;
    const r2 = castVote(p, "a", "down", "owner", T0);
    expect(r2.ok && [r2.value.up, r2.value.down]).toEqual([["g0"], ["a"]]);
    expect(castVote(p, "g0", "down", "owner", T0).ok).toBe(false);
    expect(castVote(p, "owner", "up", "owner", T0).ok).toBe(false);
    expect(castVote(base({ status: "applied" }), "b", "up", undefined, T0).ok).toBe(false);
  });
  it("küszöb: 10 👍 és ≥80%; tükörszabály 👎-ra", () => {
    expect(voteOutcome({ up: voters(9), down: [] })).toBeNull();
    expect(voteOutcome({ up: voters(10), down: [] })).toBe("apply");
    expect(voteOutcome({ up: voters(10), down: voters(3, "d") })).toBeNull(); // 77%
    expect(voteOutcome({ up: voters(12), down: voters(3, "d") })).toBe("apply"); // 80%
    expect(voteOutcome({ up: voters(2), down: voters(10, "d") })).toBe("reject");
  });
  it("kocsmárosnál 7 napig ő dönt (a szavazat nem dönt), utána a szavazás; emlékeztető egyszer", () => {
    const p = base({ up: voters(12) });
    expect(proposalMode(p, true, T0 + 6 * DAY)).toBe("owner");
    expect(evaluateProposal(p, true, T0 + 6 * DAY)).toMatchObject({ status: "open", remindOwner: false });
    expect(evaluateProposal(p, true, T0 + 7 * DAY)).toMatchObject({ status: "applied", decidedBy: "votes" });
    const quiet = base();
    expect(evaluateProposal(quiet, true, T0 + 7 * DAY).remindOwner).toBe(true);
    expect(evaluateProposal({ ...quiet, ownerRemindedAt: T0 + 7 * DAY }, true, T0 + 8 * DAY).remindOwner).toBe(false);
    expect(proposalStatusText(quiet, true, T0 + 8 * DAY)).toContain("7 napja nem reagált");
    // kocsmáros nélkül azonnal szavazás
    expect(evaluateProposal(p, false, T0)).toMatchObject({ status: "applied" });
  });
  it("14 nap után lejár; döntés csak a kocsmárostól vagy admintól", () => {
    expect(evaluateProposal(base(), false, T0 + 14 * DAY).status).toBe("expired");
    expect(decideProposal(base(), "g5", { ownerUid: "owner", accept: true, now: T0 }).ok).toBe(false);
    expect(decideProposal(base(), "owner", { ownerUid: "owner", accept: false, now: T0 + 9 * DAY })).toMatchObject({ ok: true, value: { status: "rejected", decidedBy: "owner" } });
    expect(decideProposal(base(), "adm", { ownerUid: "owner", isAdmin: true, accept: true, now: T0 })).toMatchObject({ ok: true, value: { decidedBy: "admin" } });
    expect(decideProposal(base(), "owner", { ownerUid: "owner", accept: true, now: T0 + 14 * DAY }).ok).toBe(false);
  });
});

function memPort(owners: OwnerIndex = OWNERS) {
  const state = { place: mkPlace(), proposals: new Map<string, PriceProposal>(), history: [] as PriceHistoryEntry[], now: T0, seq: 0 };
  const port: ProposalPort = {
    getPlace: async (id) => (id === "p1" ? structuredClone(state.place) : undefined),
    setPlaceDrinks: async (_id, drinks) => void (state.place = { ...state.place, drinks }),
    getOwners: async () => owners,
    getProposal: async (id) => structuredClone(state.proposals.get(id)),
    listOpen: async (placeId) => [...state.proposals.values()].filter((p) => p.status === "open" && (!placeId || p.placeId === placeId)),
    putProposal: async (p) => void state.proposals.set(p.id, structuredClone(p)),
    addHistory: async (h) => void state.history.push(h),
    newId: (k) => `${k}-${++state.seq}`,
    now: () => state.now,
  };
  return { port, state };
}

describe("folyamat (szerveroldali szolgáltatás)", () => {
  it("gazdátlan hely: 10. 👍-nál az ár cserélődik, a honlap-forrás lekerül, ártörténet készül", async () => {
    const { port, state } = memPort({});
    const r = await submitPriceProposal(port, { uid: "g0", name: "Kati" }, { placeId: "p1", drinkId: "w1", newPrice: 990 });
    expect(r.ok).toBe(true);
    const id = (r as { value: PriceProposal }).value.id;
    for (const u of voters(8)) await votePriceProposal(port, { uid: u, name: u }, id, "up");
    expect(state.place.drinks[0].price).toBe(900);
    const last = await votePriceProposal(port, { uid: "u9", name: "u9" }, id, "up");
    expect(last.ok && last.value.status).toBe("applied");
    expect(state.place.drinks[0]).toMatchObject({ id: "w1", price: 990, hhPrice: 700, updatedBy: "Vendégek (10 👍)" });
    expect(state.place.drinks[0].source).toBeUndefined();
    expect(state.history).toEqual([expect.objectContaining({ drinkId: "w1", oldPrice: 900, newPrice: 990, via: "votes", proposalId: id })]);
  });
  it("kocsmáros elfogadja → kocsmáros ár; a HH-ár marad, ha nem drágább", async () => {
    const { port, state } = memPort();
    const r = await submitPriceProposal(port, { uid: "g0", name: "Kati" }, { placeId: "p1", drinkId: "w1", newPrice: 650 });
    const id = (r as { value: PriceProposal }).value.id;
    expect((await votePriceProposal(port, { uid: "owner", name: "K" }, id, "up")).ok).toBe(false);
    const d = await decidePriceProposal(port, { uid: "owner", name: "K" }, id, true);
    expect(d.ok && d.value.decidedBy).toBe("owner");
    expect(state.place.drinks[0]).toMatchObject({ price: 650, byOwner: true, updatedBy: "Kocsmáros" });
    expect(state.place.drinks[0].hhPrice).toBeUndefined(); // 700 > 650 → érvénytelen HH-ár törölve
  });
  it("ütemezett ellenőrzés: emlékeztető 7 nap után, szavazásos döntés, lejárat", async () => {
    const { port, state } = memPort();
    const a = await submitPriceProposal(port, { uid: "g0", name: "Kati" }, { placeId: "p1", drinkId: "w1", newPrice: 990 });
    const b = await submitPriceProposal(port, { uid: "g0", name: "Kati" }, { placeId: "p1", drinkName: "Kozel", volumeL: 0.5, newPrice: 1100 });
    for (const u of voters(9)) await votePriceProposal(port, { uid: u, name: u }, (a as { value: PriceProposal }).value.id, "up");
    expect(state.place.drinks).toHaveLength(1); // a kocsmáros 7 napja még tart
    state.now = T0 + 7 * DAY;
    expect(await sweepPriceProposals(port)).toEqual({ applied: 1, rejected: 0, expired: 0, reminded: 1 });
    expect(state.place.drinks[0].price).toBe(990);
    expect(state.proposals.get((b as { value: PriceProposal }).value.id)?.ownerRemindedAt).toBe(T0 + 7 * DAY);
    state.now = T0 + 14 * DAY;
    expect(await sweepPriceProposals(port)).toEqual({ applied: 0, rejected: 0, expired: 1, reminded: 0 });
  });
});

describe("kocsmáros értesítés az ár-jelzésekről", () => {
  it("nyitott jelzés → értesítés; 7 nap után emlékeztető is; lezárt nem jelenik meg", async () => {
    const { ownerNotices } = await import("./ownerInbox");
    const place = mkPlace();
    const n = (now: number, ps: PriceProposal[]) => ownerNotices({ uid: "owner", owners: OWNERS, places: [place], reports: [], proposals: ps, now }).map((x) => x.kind);
    expect(n(T0 + DAY, [base()])).toEqual(["price_proposal"]);
    expect(n(T0 + 8 * DAY, [base()])).toEqual(["proposal_reminder", "price_proposal"]);
    expect(n(T0 + DAY, [base({ status: "applied" })])).toEqual([]);
  });
});
