// Kuponok (2026-12-23): fix ár, 1+1, vendégenkénti gyakoriság (egyszer / naponta / hetente / havonta),
// pultnál beváltható 4 karakteres kód, titkos kód a pultnál, QR-rendelés a kuponnal.
import { beforeEach, describe, expect, it } from "vitest";
import { applyPromoCode, describeCode, validatePromoCode } from "./promo";
import {
  CLAIM_TTL_MS,
  barInstruction,
  couponCovered,
  couponPortion,
  couponUseNote,
  nextUseAt,
  nextUseLabel,
  couponLiveError,
  generateShortCode,
  isShortCode,
  normalizeShortCode,
  periodKey,
  publicCoupons,
  unitDeal,
  usedByGuest,
} from "./coupons";
import { getClaimStatus, issueCouponClaim, listPlaceCoupons, listVenueCoupons, placesWithCoupons, staffCouponStats, staffRedeemCoupon } from "./couponService";
import { createOrder, handleBarionCallback, quoteCart, staffSavePromoCode, type Deps } from "./service";
import { memoryStore, emptyData } from "../../data/order/memoryStore";
import { fakeBarion, emptyFakeBarion } from "../../data/order/fakeBarion";
import { webCrypto } from "../../data/order/webCrypto";
import { DEMO_MENU, DEMO_TABLES, DEMO_VENUE, demoTables } from "../../data/order/demoSeed";
import type { CouponRedemption, OrderLine, PromoCode } from "./types";

// 2026-12-23 (szerda) 20:00 budapesti idő = 19:00 UTC
const WED_20 = Date.UTC(2026, 11, 23, 19, 0);
const H = 3_600_000;

const code = (c: Partial<PromoCode> = {}): PromoCode => ({
  id: "k1",
  venueId: "v",
  code: "TEL",
  kind: "percent",
  value: 20,
  scope: { all: true },
  active: true,
  usedCount: 0,
  createdAt: 0,
  ...c,
});
const line = (itemId: string, unitPriceHuf: number, qty: number): OrderLine => ({ itemId, name: itemId, unitPriceHuf, qty, lineTotalHuf: unitPriceHuf * qty }) as OrderLine;

describe("kupon: kedvezményfajták", () => {
  it("fix ár: egy ital (a legdrágább jogosult) lesz akciós; ha nincs drágább a fix árnál, nem érvényes", () => {
    const r = applyPromoCode([line("ipa", 1690, 2), line("sor", 990, 1)], code({ kind: "fixedPrice", value: 990 }), 0);
    expect(r.ok && r.discountHuf).toBe(700);
    expect(r.ok && r.lines.map((l) => l.discountHuf ?? 0)).toEqual([700, 0]);
    expect(applyPromoCode([line("sor", 990, 3)], code({ kind: "fixedPrice", value: 990 }), 0)).toMatchObject({ ok: false, error: "no_eligible_items" });
  });
  it("1+1: két jogosult ital kell, a legolcsóbb ingyenes (egyszer)", () => {
    expect(applyPromoCode([line("sor", 990, 1)], code({ kind: "bogo", value: 1 }), 0)).toMatchObject({ ok: false, error: "need_two" });
    const r = applyPromoCode([line("ipa", 1690, 1), line("sor", 990, 3)], code({ kind: "bogo", value: 1 }), 0);
    expect(r.ok && r.discountHuf).toBe(990);
    expect(r.ok && r.lines[1]).toMatchObject({ discountHuf: 990, lineTotalHuf: 1980 });
  });
  it("egy italra vetítve a pultnak", () => {
    expect(unitDeal(code(), 1690)).toEqual({ units: 1, fromHuf: 1690, toHuf: 1352 });
    expect(unitDeal(code({ kind: "amount", value: 300 }), 990)).toEqual({ units: 1, fromHuf: 990, toHuf: 690 });
    expect(unitDeal(code({ kind: "fixedPrice", value: 990 }), 1690)).toEqual({ units: 1, fromHuf: 1690, toHuf: 990 });
    expect(unitDeal(code({ kind: "bogo", value: 1 }), 990)).toEqual({ units: 2, fromHuf: 1980, toHuf: 990 });
    expect(barInstruction(code({ kind: "bogo", value: 1, scope: { all: false, itemIds: ["csapolt-vilagos"] } }), DEMO_MENU)).toEqual(["Csapolt világos (demó): 2 db 1980\u00a0Ft helyett 990\u00a0Ft"]);
  });
  it("leírás és ellenőrzés", () => {
    const menu = [{ id: "sor", name: "Soproni", venueId: "v", priceHuf: 1290 }];
    expect(describeCode(code({ kind: "fixedPrice", value: 990, scope: { all: false, itemIds: ["sor"] } }), menu)).toBe("Soproni: 990\u00a0Ft-ért");
    expect(describeCode(code({ kind: "bogo", value: 1 }), menu)).toBe("1+1 minden italra");
    const base = { code: "TEL", value: 990, scope: { all: false as const, itemIds: ["sor"] }, active: true };
    expect(validatePromoCode({ ...base, kind: "fixedPrice", value: 1500 }, menu, "v")).toContain("Az akciós ár legyen kisebb a kiválasztott italok áránál.");
    expect(validatePromoCode({ ...base, kind: "fixedPrice" }, menu, "v")).toEqual([]);
    expect(validatePromoCode({ ...base, kind: "bogo", perGuest: "hourly" as never }, menu, "v")).toContain("Ismeretlen gyakoriság.");
    expect(validatePromoCode({ ...base, kind: "percent", value: 20, title: "x".repeat(41) }, menu, "v")).toContain("A kupon neve legfeljebb 40 karakter.");
  });
});

describe("kupon: vendégenkénti gyakoriság (budapesti idő, a kocsmai nap hajnali 5-kor fordul)", () => {
  it("időszak-kulcsok", () => {
    expect(periodKey("day", WED_20)).toBe("day:2026-12-23");
    expect(periodKey("day", WED_20 + 6 * H)).toBe("day:2026-12-23"); // csütörtök hajnali 2 – még szerda éjszaka
    expect(periodKey("day", WED_20 + 9 * H)).toBe("day:2026-12-24"); // csütörtök reggel 5 után
    expect(periodKey("week", WED_20)).toBe("week:2026-W52");
    expect(periodKey("week", WED_20 + 5 * 24 * H)).toBe("week:2026-W53"); // hétfő 28.
    expect(periodKey("month", WED_20)).toBe("month:2026-12");
    expect(periodKey("week", Date.UTC(2027, 0, 1, 12))).toBe("week:2026-W53"); // jan. 1. péntek még 2026 utolsó hete
    expect(periodKey("day", Date.UTC(2026, 6, 15, 2, 30))).toBe("day:2026-07-14"); // nyári idő: 04:30 helyi → előző nap
  });
  it("felhasználta-e", () => {
    const red = (periodKey: string): CouponRedemption => ({ id: "r", venueId: "v", codeId: "k1", guestRef: "g", periodKey, via: "bar", at: 0 });
    expect(usedByGuest(code({ perGuest: "day" }), [red("day:2026-12-23")], "g", WED_20)).toBe(true);
    expect(usedByGuest(code({ perGuest: "day" }), [red("day:2026-12-22")], "g", WED_20)).toBe(false);
    expect(usedByGuest(code({ perGuest: "day" }), [red("day:2026-12-23")], "masik", WED_20)).toBe(false);
    expect(usedByGuest(code({ perGuest: "once" }), [red("once")], "g", WED_20 + 400 * 24 * H)).toBe(true);
    expect(usedByGuest(code(), [red("x")], "g", WED_20)).toBe(false); // korlátlan
  });
  it("élő kupon és a nyilvános lista (titkos kód soha)", () => {
    expect(couponLiveError(code({ startsAt: WED_20 + H }), WED_20)).toBe("not_started");
    expect(couponLiveError(code({ endsAt: WED_20 }), WED_20)).toBe("expired");
    expect(couponLiveError(code({ maxUses: 2, usedCount: 2 }), WED_20)).toBe("used_up");
    const list = publicCoupons([code({ id: "a", visibility: "public" }), code({ id: "b" }), code({ id: "c", visibility: "public", active: false })], WED_20);
    expect(list.map((c) => c.id)).toEqual(["a"]);
  });
  it("4 karakteres kód: félreolvasható jelek nélkül, nem ütközik", () => {
    let i = 0;
    const seq = [0, 0, 0, 0, 0, 0, 0, 0.5, 0.1, 0.2, 0.3];
    const taken = new Set(["AAAA"]);
    const c = generateShortCode(taken, () => seq[i++ % seq.length]);
    expect(c).not.toBe("AAAA");
    expect(isShortCode(c)).toBe(true);
    expect(isShortCode("A0O1")).toBe(false);
    expect(normalizeShortCode(" k7p 3 ")).toBe("K7P3");
  });
});

// ---------- szerveroldali folyamat ----------

let deps: Deps;
let store: ReturnType<typeof memoryStore>;
let barion: ReturnType<typeof fakeBarion>;
let clock = WED_20;
const staff = { uid: "pultos", venueIds: [DEMO_VENUE.id] };
const V = DEMO_VENUE.id;
const token = DEMO_TABLES[0].token;
const DEV_A = "AAAAAAAAAAAAAAAAAAAAAA";
const DEV_B = "BBBBBBBBBBBBBBBBBBBBBB";

beforeEach(async () => {
  const data = emptyData();
  data.venues.push({ ...DEMO_VENUE });
  data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
  data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
  store = memoryStore(data);
  barion = fakeBarion(emptyFakeBarion());
  clock = WED_20;
  deps = { store, barion, crypto: webCrypto, now: () => clock, config: { platformPayee: "p@example.invalid", redirectBaseUrl: "https://x/#/rendeles", callbackUrl: "https://x/cb" } };
});

async function addCoupon(c: Partial<Parameters<typeof staffSavePromoCode>[2]> = {}) {
  const r = await staffSavePromoCode(deps, staff, {
    venueId: V,
    code: "IPA20",
    title: "Téli IPA-akció",
    kind: "percent",
    value: 20,
    scope: { all: false, itemIds: ["csapolt-ipa"] },
    visibility: "public",
    perGuest: "day",
    active: true,
    ...c,
  });
  if (!r.ok) throw new Error(r.messages.join());
  return r.value;
}

describe("kupon a pultnál: a vendég kér egy 4 karakteres kódot, a pultos beváltja", () => {
  it("teljes folyamat: kód → beváltás → a vendégnél „beváltva”; ugyanaznap másodszor nem, másnap igen", async () => {
    const c = await addCoupon();
    const cards = await listVenueCoupons(deps, V, DEV_A);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: "Téli IPA-akció", perGuest: "naponta egyszer használható", limit: "day", example: { name: "Kézműves IPA (demó)", fromHuf: 1690, toHuf: 1352 } });
    const claim = await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A });
    if (!claim.ok) throw new Error(claim.message);
    expect(isShortCode(claim.claim.shortCode)).toBe(true);
    expect(claim.claim.expiresAt).toBe(WED_20 + CLAIM_TTL_MS);
    // újra kérve ugyanazt a kódot kapja (egyszerre egy élő kód)
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A })).toMatchObject({ ok: true, claim: { shortCode: claim.claim.shortCode } });

    clock += 60_000;
    const r = await staffRedeemCoupon(deps, staff, V, claim.claim.shortCode.toLowerCase());
    expect(r).toMatchObject({ ok: true, via: "claim", title: "Téli IPA-akció", instructions: ["Kézműves IPA (demó): 1690\u00a0Ft helyett 1352\u00a0Ft"], usedCount: 1 });
    expect(await getClaimStatus(deps, { venueId: V, claimId: claim.claim.id, deviceId: DEV_A })).toMatchObject({ status: "redeemed" });
    expect(await getClaimStatus(deps, { venueId: V, claimId: claim.claim.id, deviceId: DEV_B })).toBeNull(); // más nem kérdezheti le
    expect(await staffRedeemCoupon(deps, staff, V, claim.claim.shortCode)).toMatchObject({ ok: false, error: "already_redeemed" });

    // ugyanaznap este (éjjel 2-kor is) már nem jár; a kártyán jelölve
    clock = WED_20 + 6 * H;
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A })).toMatchObject({ ok: false, error: "guest_limit" });
    // csütörtök hajnali 2 – a kocsmai nap még szerda, újra ma (csütörtök) 5:00‑tól
    expect(await listVenueCoupons(deps, V, DEV_A)).toMatchObject([{ used: true, usedText: "Felhasználtad. Újra használhatod: ma 5:00‑tól" }]);
    // másik vendégnek jár
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_B })).toMatchObject({ ok: true });
    // másnap reggel 5 után újra jár
    clock = WED_20 + 9 * H;
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A })).toMatchObject({ ok: true });
    expect(await staffCouponStats(deps, staff, V)).toEqual({ [c.id]: { bar: 1, order: 0, guests: 1 } });
  });
  it("lejárt (10 perc) kód, idegen hely, ismeretlen kód, titkos kód és összesített korlát", async () => {
    const c = await addCoupon({ maxUses: 1 });
    const claim = await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A });
    if (!claim.ok) throw new Error(claim.message);
    clock += CLAIM_TTL_MS + 1;
    expect(await staffRedeemCoupon(deps, staff, V, claim.claim.shortCode)).toMatchObject({ ok: false, error: "claim_expired" });
    expect(await staffRedeemCoupon(deps, { uid: "x", venueIds: ["mas"] }, V, claim.claim.shortCode)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await staffRedeemCoupon(deps, staff, V, "QQQQ")).toMatchObject({ ok: false, error: "unknown" });
    // titkos kód szava a pultnál – vendégenkénti korlát nélkül, csak az összesített számít
    await addCoupon({ code: "SZORO-LAP", visibility: "secret", perGuest: undefined, title: undefined });
    expect(await staffRedeemCoupon(deps, staff, V, "szoro-lap")).toMatchObject({ ok: true, via: "code" });
    // az összesített korlát (1) elfogyott → új kódot sem kap
    const c2 = await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_B });
    expect(c2).toMatchObject({ ok: true });
    if (!c2.ok) return;
    expect(await staffRedeemCoupon(deps, staff, V, c2.claim.shortCode)).toMatchObject({ ok: true });
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: "CCCCCCCCCCCCCCCCCCCCCC" })).toMatchObject({ ok: false, error: "used_up" });
  });
  it("titkos kódra nem lehet „kupont kérni”; böngésző-azonosító nélkül nem jár", async () => {
    const secret = await addCoupon({ code: "TITOK", visibility: "secret" });
    expect(await issueCouponClaim(deps, { venueId: V, codeId: secret.id, deviceId: DEV_A })).toMatchObject({ ok: false, error: "unknown" });
    expect(await listVenueCoupons(deps, V, DEV_A)).toEqual([]);
    const pub = await addCoupon({ code: "NYILT" });
    expect(await issueCouponClaim(deps, { venueId: V, codeId: pub.id })).toMatchObject({ ok: false, error: "needs_device" });
  });
  it("a demó hely kuponja soha nem kerül valódi térképes helyhez", async () => {
    store.data.venues[0].hhdPlaceId = "osm-node-1"; // demó hely, összekötve
    await addCoupon();
    expect(await listPlaceCoupons(deps, "osm-node-1", DEV_A)).toEqual([]);
    expect(await placesWithCoupons(deps)).toEqual(new Set());
    store.data.venues[0].demo = false; // valódi, összekötött hely
    expect((await listPlaceCoupons(deps, "osm-node-1", DEV_A))[0].coupons).toHaveLength(1);
    expect(await placesWithCoupons(deps)).toEqual(new Set(["osm-node-1"]));
  });
});

describe("kupon a QR-rendelésben: a kosárba tehető, vendégenként korlátozott", () => {
  it("fix áras kupon a kosárban; fizetés után ugyanaznap ugyanaz a vendég nem használhatja újra", async () => {
    await addCoupon({ code: "IPA990", kind: "fixedPrice", value: 990, perGuest: "day" });
    const cart = [{ itemId: "csapolt-ipa", qty: 2 }];
    const q = await quoteCart(deps, token, cart, "IPA990", DEV_A);
    expect(q.ok && q.quote).toMatchObject({ listSubtotalHuf: 3380, discountHuf: 700, subtotalHuf: 2680 });
    expect(await quoteCart(deps, token, cart, "IPA990")).toMatchObject({ ok: false, codeError: "guest_limit" }); // böngésző-azonosító nélkül nem
    const r = await createOrder(deps, { token, cart, tipHuf: 0, ageConfirmed: true, promoCode: "IPA990", deviceId: DEV_A, expectedTotalHuf: 2680 });
    expect(r).toMatchObject({ ok: true });
    const pid = store.data.orders[0].payment!.barionPaymentId;
    barion.complete(pid, "Succeeded");
    await handleBarionCallback(deps, { PaymentId: pid });
    await handleBarionCallback(deps, { PaymentId: pid }); // ismételt értesítés nem számol duplán
    expect(store.data.redemptions).toHaveLength(1);
    expect(store.data.redemptions[0]).toMatchObject({ via: "order", periodKey: "day:2026-12-23" });
    expect(await quoteCart(deps, token, cart, "IPA990", DEV_A)).toMatchObject({ ok: false, codeError: "guest_limit" });
    expect(await quoteCart(deps, token, cart, "IPA990", DEV_B)).toMatchObject({ ok: true });
    // a pultnál sem jár ma neki
    const c = store.data.codes[0];
    expect(await issueCouponClaim(deps, { venueId: V, codeId: c.id, deviceId: DEV_A })).toMatchObject({ ok: false, error: "guest_limit" });
  });
});

describe("kupon: dátumok az űrlapon és kódjavaslat", () => {
  it("a lejárat napja éjszakára is érvényes (másnap hajnali 5-ig), és visszafelé ugyanaz a nap jön", async () => {
    const { endOfDateInput, endToDateInput, startOfDateInput, startToDateInput, suggestCode } = await import("./coupons");
    const end = endOfDateInput("2026-12-31")!;
    expect(new Date(end).getDate()).toBe(1);
    expect(new Date(end).getHours()).toBe(5);
    expect(endToDateInput(end)).toBe("2026-12-31");
    expect(startToDateInput(startOfDateInput("2026-12-24"))).toBe("2026-12-24");
    expect(endOfDateInput("31.12.2026")).toBeUndefined();
    expect(suggestCode("Téli Soproni-akció", () => 0)).toBe("TELISO-AAAA");
    expect(suggestCode("", () => 0)).toBe("KUPON-AAAA");
  });
});

describe("mikor használhatja újra a vendég (budapesti idő, hajnali 5-ös napforduló)", () => {
  const at = (iso: string) => new Date(iso).getTime();
  it("napi: másnap 5:00, éjjel 2-kor még ugyanaznap 5:00; nyári időszámítás váltásakor is helyi 5:00", () => {
    expect(nextUseAt("day", WED_20)).toBe(at("2026-12-24T04:00:00Z")); // dec. 24. 5:00 CET
    expect(nextUseAt("day", WED_20 + 6 * H)).toBe(at("2026-12-24T04:00:00Z"));
    expect(nextUseAt("day", at("2027-03-27T20:00:00Z"))).toBe(at("2027-03-28T03:00:00Z")); // márc. 28. 5:00 CEST
  });
  it("heti: a következő hétfő 5:00; vasárnap éjjel 3-kor még az aznapi hétfő 5:00", () => {
    expect(nextUseAt("week", WED_20)).toBe(at("2026-12-28T04:00:00Z"));
    expect(nextUseAt("week", at("2026-12-28T02:00:00Z"))).toBe(at("2026-12-28T04:00:00Z")); // hétfő 3:00 → hétfő 5:00
    expect(nextUseAt("week", at("2026-12-28T05:00:00Z"))).toBe(at("2027-01-04T04:00:00Z")); // hétfő 6:00 → jövő hétfő
  });
  it("havi: a következő hónap 1-je 5:00 (évfordulón is)", () => {
    expect(nextUseAt("month", WED_20)).toBe(at("2027-01-01T04:00:00Z"));
    expect(nextUseAt("month", at("2027-01-01T02:00:00Z"))).toBe(at("2027-01-01T04:00:00Z")); // jan. 1. 3:00 még decemberi nap
  });
  it("felirat: ma / holnap / napnévvel és dátummal", () => {
    expect(nextUseLabel(at("2026-12-24T04:00:00Z"), WED_20)).toBe("holnap 5:00‑tól");
    expect(nextUseLabel(at("2026-12-24T04:00:00Z"), WED_20 + 6 * H)).toBe("ma 5:00‑tól");
    expect(nextUseLabel(at("2026-12-28T04:00:00Z"), WED_20)).toMatch(/^(?=.*hétfő)(?=.*dec\. 28)/);
    expect(nextUseLabel(at("2026-12-28T04:00:00Z"), WED_20)).toMatch(/ 5:00‑tól$/);
  });
  it("a kártya sora: egyszeri / újra mikor / az akció addigra lejár / korlátlan", () => {
    expect(couponUseNote({ limit: "once" }, WED_20)).toEqual({ used: false }); // az „egyszer használható” már a gyakoriság sorában áll
    expect(couponUseNote({ limit: "once", used: true }, WED_20)).toEqual({ used: true, text: "Felhasználtad – ez egyszer használható kupon." });
    expect(couponUseNote({ limit: "day" }, WED_20)).toEqual({ used: false, text: "Ha most beváltod, legközelebb: holnap 5:00‑tól" });
    expect(couponUseNote({ limit: "day", used: true }, WED_20)).toEqual({ used: true, text: "Felhasználtad. Újra használhatod: holnap 5:00‑tól" });
    expect(couponUseNote({ limit: "week", used: true, until: at("2026-12-26T04:00:00Z") }, WED_20).text).toBe("Felhasználtad. Az akció addigra véget ér, újra már nem használható.");
    expect(couponUseNote({}, WED_20)).toEqual({ used: false });
  });
});

describe("egy rendelésben egy adag (a korlátozott kupon nem tehető be többször)", () => {
  it("adag: korlátozott kuponnál 1 ital, 1+1-nél a pár; korlátlannál nincs határ", () => {
    expect(couponPortion({ kind: "percent", limit: "once" })).toBe(1);
    expect(couponPortion({ kind: "bogo", limit: "once" })).toBe(2);
    expect(couponPortion({ kind: "fixedPrice", limit: "week" })).toBe(1);
    expect(couponPortion({ kind: "percent" })).toBeUndefined();
  });
  it("a fedett darabok az adagig, az étlapról betett további darabok teljes árúak", () => {
    const q: Record<string, number> = { sor: 3, ipa: 1 };
    expect(couponCovered({ kind: "bogo", limit: "once" }, ["sor", "ipa"], (id) => q[id] ?? 0)).toEqual({ sor: 2, ipa: 0 });
    expect(couponCovered({ kind: "percent", limit: "day" }, ["ipa", "sor"], (id) => q[id] ?? 0)).toEqual({ ipa: 1, sor: 0 });
    expect(couponCovered({ kind: "percent" }, ["ipa", "sor"], (id) => q[id] ?? 0)).toEqual({ ipa: 1, sor: 3 });
  });
  it("a szerver is csak egy italra adja: korlátozott százalékos kupon a legdrágább jogosult italra, korlátlan az egészre", () => {
    const lines = [line("ipa", 1690, 3), line("sor", 990, 1)];
    expect(applyPromoCode(lines, code({ kind: "percent", value: 20, perGuest: "once" }), 0)).toMatchObject({ ok: true, discountHuf: 338 });
    expect(applyPromoCode(lines, code({ kind: "percent", value: 20 }), 0)).toMatchObject({ ok: true, discountHuf: Math.floor(((1690 * 3 + 990) * 20) / 100) });
    expect(applyPromoCode([line("sor", 990, 5)], code({ kind: "bogo", value: 1, perGuest: "once" }), 0)).toMatchObject({ ok: true, discountHuf: 990 });
  });
});
