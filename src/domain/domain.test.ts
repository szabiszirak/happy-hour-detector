import { describe, expect, it } from "vitest";
import { areaAt, AREA_CORNERS, AREAS, isInsideArea, isInsidePolygon, MVP_POLYGON, distanceM } from "./geo";
import { happyHourStatus, slotMinutesLeft } from "./happyHour";
import { cheapestBeer, currentPrice, pricePerLiter } from "./pricing";
import { applyVote, extractPrice, reportStatus } from "./reports";
import { activeSponsored, DEFAULT_FILTER, searchDrinks } from "./search";
import { matchScore } from "./match";
import { seedPlaces } from "./fixtures";
import type { Place, Report } from "./types";

// 2026-11-20 péntek
const fri = (h: number, m = 0) => new Date(2026, 10, 20, h, m);
const sat = (h: number, m = 0) => new Date(2026, 10, 21, h, m);

describe("geo", () => {
  it("minden demó hely a területeken belül van", () => {
    for (const p of seedPlaces()) expect(isInsideArea(p.location), p.name).toBe(true);
  });
  it("a Margitsziget 2026-12-09 óta saját terület (az első területnek nem része)", () => {
    expect(isInsidePolygon({ lat: 47.527, lng: 19.047 }, MVP_POLYGON)).toBe(false);
    expect(areaAt({ lat: 47.527, lng: 19.047 })?.id).toBe("margitsziget");
  });
  it("harmincegy terület: Pest a Róbert Károly – Hungária – Könyves Kálmán körútig; Budán Óbudától Albertfalváig; Margitsziget", () => {
    expect(AREAS.map((a) => a.id)).toEqual(["ferencvaros", "belvaros-del", "palotanegyed", "belso-erzsebetvaros", "kozepso-ferencvaros", "kozepso-jozsefvaros", "belvaros-eszak", "lipotvaros", "terezvaros", "kulso-erzsebetvaros", "ujlipotvaros", "angyalfold", "kulso-terezvaros", "zuglo-belso", "erzsebetvaros-fasor", "nepszinhaz", "kulso-jozsefvaros", "kulso-ferencvaros", "bartok-negyed", "lagymanyos", "feneketlen-to", "vizivaros", "krisztinavaros", "var", "ujlak", "obuda", "kelenfold", "albertfalva", "varosmajor", "romai", "margitsziget"]);
    expect(AREAS[1].corners.map((c) => c.name)).toEqual(["Március 15. tér", "Astoria", "Kálvin tér", "Fővám tér"]);
    // a közös sarkok egyszer szerepelnek
    expect(AREA_CORNERS.map((c) => c.name).sort()).toEqual(
      ["Astoria", "Boráros tér", "Corvin negyed", "Fővám tér", "Kálvin tér", "Március 15. tér", "Blaha Lujza tér", "Deák Ferenc tér", "Király utca / Erzsébet körút", "Nagyvárad tér", "Haller utca / Soroksári út", "Orczy tér", "József Attila utca / Bajcsy-Zsilinszky út", "Széchenyi István tér", "Nyugati tér", "Jászai Mari tér", "Király utca / Rottenbiller utca", "Rákóczi út / Rottenbiller utca", "Váci út / Dráva utca", "Dráva utca (rakpart)", "Hősök tere", "Kacsóh Pongrác út / Hermina út", "Kacsóh Pongrác út / Hungária körút", "Róbert Károly körút / Hungária körút", "Árpád híd", "Dózsa György út / Városligeti fasor", "Dózsa György út / Thököly út", "Baross tér", "Thököly út / Hungária körút", "Dózsa György út / Kerepesi út", "Kerepesi út / Hungária körút", "Hungária körút / Kőbányai út", "Könyves Kálmán körút / Üllői út", "Könyves Kálmán körút / Soroksári út", "Szent Gellért tér (budai hídfő)", "Kelenhegyi út / Mányoki út", "Mányoki út / Ménesi út", "Ménesi út / Himfy utca", "Himfy utca / Villányi út", "Móricz Zsigmond körtér / Karinthy Frigyes út", "Karinthy Frigyes út / Irinyi József utca", "Petőfi híd (budai hídfő)", "Fehérvári út / Móricz Zsigmond körtér", "Fehérvári út / Hamzsabégi út", "Fehérvári út / Dombóvári út", "Rákóczi híd (budai hídfő)", "Villányi út / Tas vezér utca", "Tas vezér utca / Bartók Béla út", "Bukarest utca / Bartók Béla út", "Bukarest utca / Hamzsabégi út", "Margit híd (budai hídfő)", "Margit körút / Keleti Károly utca", "Keleti Károly utca / Marczibányi tér", "Marczibányi tér / Garas utca", "Garas utca / Szilágyi Erzsébet fasor", "Szilágyi Erzsébet fasor / Széll Kálmán tér", "Széll Kálmán tér / Krisztina körút", "Várfok utca / Batthyány utca", "Batthyány utca / Donáti utca", "Donáti utca / Hunyadi János út", "Clark Ádám tér (budai hídfő)", "Attila út / Krisztina körút (észak)", "Krisztina tér", "Attila út / Döbrentei tér", "Hegyalja út / Döbrentei tér", "Erzsébet híd (budai hídfő)", "Hegyalja út / Jagelló út", "Jagelló út / Böszörményi út", "Böszörményi út (Déli pályaudvar)", "Városmajor utca / Krisztina körút", "Városmajor utca / Csaba utca", "Krisztina körút / Csaba utca", "Szemlőhegy utca / Vérhalom utca", "Vérhalom utca / Kavics utca", "Kavics utca / Frankel Leó út", "Frankel Leó út / Zsigmond tér", "Zsigmond tér / Bécsi út", "Bécsi út / Szépvölgyi út (Kolosy tér)", "Bécsi út / Nagyszombat utca", "Nagyszombat utca / Árpád fejedelem útja", "Bécsi út / Vörösvári út", "Hévízi út / Vörösvári út", "Hévízi út / Bogdáni út", "Bogdáni út / Szentendrei út", "Bartók Béla út (Etele tér)", "Galvani utca / Budafoki út", "Galvani utca / Fehérvári út", "Andor utca / Egér út", "Jagelló út / Németvölgyi út", "Kútvölgyi út / Szilágyi Erzsébet fasor", "Pasaréti út / Radna utca", "Szentendrei út / Czetz János köz", "Czetz János köz / Czetz János utca", "Czetz János utca / Pozsonyi utca", "Pozsonyi utca / Királyok útja"].sort(),
    );
  });
  it("bővítés (2026-12-05): Palotanegyed és Belső-Erzsébetváros a Blaha Lujza térig", () => {
    expect(areaAt({ lat: 47.4925, lng: 19.0640 })?.id).toBe("palotanegyed"); // Múzeum körút keleti oldala (VIII. ker.)
    expect(areaAt({ lat: 47.4970, lng: 19.0633 })?.id).toBe("belso-erzsebetvaros"); // Kazinczy utca
    expect(areaAt({ lat: 47.5, lng: 19.07 })?.id).toBe("kulso-erzsebetvaros"); // az Erzsébet körúton túl (2026-12-08 óta bent)
    expect(areaAt({ lat: 47.4940, lng: 19.0740 })?.id).toBe("kozepso-jozsefvaros"); // a József körút külső oldala (2026-12-05 óta a Középső-Józsefváros)
    expect(areaAt({ lat: 47.4995, lng: 19.0575 })?.id).toBe("terezvaros"); // a Király utcától északra (VI. ker., 2026-12-08 óta bent)
  });
  it("melyik terület: Ferenciek tere / Egyetem tér → Belváros-dél; Ráday utca → Ferencváros", () => {
    expect(areaAt({ lat: 47.4915, lng: 19.0565 })?.id).toBe("belvaros-del"); // Egyetem tér környéke
    expect(areaAt({ lat: 47.4905, lng: 19.0545 })?.id).toBe("belvaros-del"); // Váci utca déli része
    expect(areaAt({ lat: 47.4865, lng: 19.0635 })?.id).toBe("ferencvaros"); // Ráday utca
  });
  it("a Kossuth Lajos utca – Szabad sajtó út középvonala választja el a két belvárosi területet (2026-12-08)", () => {
    expect(areaAt({ lat: 47.49246, lng: 19.054166 })?.id).toBe("belvaros-del"); // The Duchess, az úttól délre
    expect(areaAt({ lat: 47.494247, lng: 19.058881 })?.id).toBe("belvaros-eszak"); // Beer Brothers, az úttól északra
    expect(areaAt({ lat: 47.4952, lng: 19.0589 })?.id).toBe("belvaros-eszak");
  });
  it("Belváros-dél nyugati határa a Duna: a Belgrád rakpart házsora bent van, a budai part nincs", () => {
    expect(areaAt({ lat: 47.487811, lng: 19.055745 })?.id).toBe("belvaros-del"); // Belgrád rakpart 3-4
    expect(areaAt({ lat: 47.4900, lng: 19.0530 })?.id).toBe("belvaros-del"); // Belgrád rakpart, Molnár utca vonala
    expect(areaAt({ lat: 47.4842, lng: 19.0515 })?.id).toBe("bartok-negyed"); // Gellért tér (Buda) – 2026-12-08 óta a Bartók negyed
    expect(areaAt({ lat: 47.4895, lng: 19.0465 })?.id).toBe("kelenfold"); // budai rakpart (Rudas) – 2026-12-09 óta Gellérthegy–Kelenföld
  });
  it("a határoló utcák túloldala kívül esik", () => {
    expect(areaAt({ lat: 47.4925, lng: 19.0640 })?.id).not.toBe("belvaros-del"); // Múzeum körút keleti oldala (VIII. ker.) – 2026-12-05 óta a Palotanegyed
    expect(areaAt({ lat: 47.4955, lng: 19.0560 })?.id).toBe("belvaros-eszak"); // Kossuth Lajos utcától északra (2026-12-08 óta bent)
    expect(areaAt({ lat: 47.5031, lng: 19.0565 })?.id).toBe("terezvaros"); // a Bajcsy-Zsilinszky út túloldala (2026-12-08 óta bent)
    expect(areaAt({ lat: 47.5125, lng: 19.0525 })?.id).toBe("ujlipotvaros"); // a Szent István körúton túl (2026-12-08 óta bent)
    expect(areaAt({ lat: 47.5080, lng: 19.0640 })?.id).toBe("kulso-terezvaros"); // a Teréz körúton túl (2026-12-08 óta bent)
    expect(areaAt({ lat: 47.5040, lng: 19.0800 })?.id).toBe("erzsebetvaros-fasor"); // a Rottenbiller utcán túl (2026-12-08 óta bent)
    expect(isInsideArea({ lat: 47.5200, lng: 19.0950 })).toBe(false); // a Hungária körúton túl
    expect(isInsideArea({ lat: 47.4700, lng: 19.0900 })).toBe(false); // a Könyves Kálmán körúton túl
    expect(isInsideArea({ lat: 47.5400, lng: 19.0700 })).toBe(false); // a Róbert Károly körúton túl
    expect(isInsideArea({ lat: 47.5450, lng: 19.0540 })).toBe(false); // a Hajógyári-sziget
  });
  it("Kálvin tér – Boráros tér kb. 1 km", () => {
    const d = distanceM(MVP_POLYGON[1], MVP_POLYGON[3]);
    expect(d).toBeGreaterThan(800);
    expect(d).toBeLessThan(1200);
  });
});

describe("happy hour", () => {
  const slot = { id: "x", days: [5], start: "22:00", end: "00:30", note: "" };
  it("éjfélen átnyúló sáv: péntek 23:00-kor aktív, 90 perc van hátra", () => {
    expect(slotMinutesLeft(slot, fri(23))).toBe(90);
  });
  it("éjfélen átnyúló sáv: szombat 00:15-kor még a pénteki sáv aktív", () => {
    expect(slotMinutesLeft(slot, sat(0, 15))).toBe(15);
  });
  it("szombat 23:00-kor nem aktív (csak péntek)", () => {
    expect(slotMinutesLeft(slot, sat(23))).toBeNull();
  });
  it("hamarosan induló jelzés 3 órán belül", () => {
    const p = seedPlaces().find((x) => x.id === "p1")!; // H–P 16–18
    expect(happyHourStatus(p, fri(14)).kind).toBe("upcoming");
    expect(happyHourStatus(p, fri(16, 30))).toMatchObject({ kind: "active", minutesLeft: 90 });
    expect(happyHourStatus(p, fri(19)).kind).toBe("none");
  });
});

describe("árak", () => {
  const places = seedPlaces();
  const p1 = places.find((p) => p.id === "p1")!;
  it("happy hour alatt a kedvezményes ár él", () => {
    const aa = p1.drinks[0];
    expect(currentPrice(aa, p1, fri(17))).toEqual({ price: 690, isHH: true });
    expect(currentPrice(aa, p1, fri(20))).toEqual({ price: 890, isHH: false });
  });
  it("Ft/liter: 0,3 l 690 Ft drágább literre, mint 0,5 l 990 Ft", () => {
    expect(pricePerLiter(690, 0.3)).toBe(2300);
    expect(pricePerLiter(990, 0.5)).toBe(1980);
  });
  it("legolcsóbb sör literárral", () => {
    expect(cheapestBeer(p1, fri(17))?.perL).toBe(1380);
  });
});

describe("kereső", () => {
  const places = seedPlaces();
  const pos = MVP_POLYGON[1];
  it("pilsner, legolcsóbb elöl, 2 km-en belül", () => {
    const res = searchDrinks(places, { ...DEFAULT_FILTER, styles: ["pilsner"] }, pos, fri(20));
    expect(res.length).toBeGreaterThan(0);
    expect(res.every((r) => r.drink.style === "pilsner")).toBe(true);
    for (let i = 1; i < res.length; i++) expect(res[i].perL).toBeGreaterThanOrEqual(res[i - 1].perL);
  });
  it("márkára ékezet nélkül is talál", () => {
    const res = searchDrinks(places, { ...DEFAULT_FILTER, brandQuery: "arany aszok" }, pos, fri(20));
    expect(res.length).toBe(3);
  });
  it("a szponzoráció nem változtat a sorrenden", () => {
    const base = searchDrinks(places, DEFAULT_FILTER, pos, fri(20)).map((r) => `${r.place.id}/${r.drink.id}`);
    const unsponsored: Place[] = places.map((p) => ({ ...p, sponsored: undefined }));
    const other = searchDrinks(unsponsored, DEFAULT_FILTER, pos, fri(20)).map((r) => `${r.place.id}/${r.drink.id}`);
    expect(base).toEqual(other);
    expect(activeSponsored(places, fri(20)).map((p) => p.id)).toEqual(["p3"]);
  });
  it("maximum ár szűrő a mostani (HH) árra vonatkozik", () => {
    const res = searchDrinks(places, { ...DEFAULT_FILTER, maxPrice: 700, maxDistanceM: undefined }, pos, fri(17));
    expect(res.every((r) => r.price <= 700)).toBe(true);
    expect(res.some((r) => r.isHH)).toBe(true);
  });
});

describe("bejelentések", () => {
  const now = Date.now();
  const r: Report = {
    id: "r", placeId: "p1", userId: "u", userName: "U", text: "", createdAt: now, expiresAt: now + 1000,
    confirms: [], denies: [],
  };
  it("lejárat", () => expect(reportStatus(r, now + 2000)).toBe("expired"));
  it("két megerősítés után „Megerősítve”", () => {
    const v = applyVote(applyVote(r, "a", "confirm"), "b", "confirm");
    expect(reportStatus(v, now)).toBe("confirmed");
  });
  it("egy felhasználó csak egyszer szavaz, és átszavazhat", () => {
    const v = applyVote(applyVote(r, "a", "confirm"), "a", "deny");
    expect(v.confirms).toEqual([]);
    expect(v.denies).toEqual(["a"]);
  });
  it("ár kiolvasása a szövegből", () => {
    expect(extractPrice("gyertek ide, ma csak 700 forint az arany ászok")).toBe(700);
    expect(extractPrice("tele van")).toBeUndefined();
  });
});

describe("MatchScore", () => {
  const places = seedPlaces();
  it("olcsó sörös profilnak a söröző jobban passzol, mint a koktélbár", () => {
    const profile = { version: 3 as const, categories: ["beer" as const], prefs: {}, budgets: { beer: 800 }, completedAt: 0 };
    const soror = matchScore(places.find((p) => p.id === "p5")!, profile, fri(20));
    const bar = matchScore(places.find((p) => p.id === "p8")!, profile, fri(20));
    expect(soror).toBeGreaterThan(bar);
    expect(soror).toBe(100);
  });
});

import { formatOpeningHours, openState, parseOpeningHours } from "./openingHours";
import { seedPlaces as realPlaces } from "../data/seed";

describe("nyitvatartás (OSM opening_hours)", () => {
  // 2026-11-20 péntek, 2026-11-21 szombat
  it("egyszerű hétköznapi sáv", () => {
    expect(openState("Mo-Fr 16:00-24:00", fri(17))).toMatchObject({ kind: "open", closesAt: "00:00" });
    expect(openState("Mo-Fr 16:00-24:00", fri(10))).toMatchObject({ kind: "closed", opensAt: "16:00", opensToday: true });
    expect(openState("Mo-Fr 16:00-24:00", sat(12))).toMatchObject({ kind: "closed", opensToday: false });
  });
  it("éjfélen átnyúló sáv a következő napra is érvényes", () => {
    expect(openState("Mo-Th 16:00-01:00, Fr,Sa 16:00-02:00, Su 16:00-24:00", sat(1, 30))).toMatchObject({ kind: "open", closesAt: "02:00" });
    expect(openState("Su-Tu 14:00-00:00; We-Sa 14:00-02:00", fri(23))).toMatchObject({ kind: "open", closesAt: "02:00" });
  });
  it("éjfélkor folytatódó sávok összefűzése (P 16–24 + Szo 00–02)", () => {
    const s = "Mo-Fr 16:00-24:00; Sa 00:00-02:00,16:00-24:00; Su 00:00-02:00";
    expect(openState(s, fri(23, 30))).toMatchObject({ kind: "open", closesAt: "02:00" });
    expect(openState(s, sat(1))).toMatchObject({ kind: "open", closesAt: "02:00" });
    expect(openState(s, sat(3))).toMatchObject({ kind: "closed", opensAt: "16:00" });
  });
  it("napmegjelölés nélkül minden nap; 24/7; ismeretlen", () => {
    expect(openState("14:00-24:00", sat(15)).kind).toBe("open");
    expect(openState("24/7", sat(4)).kind).toBe("open");
    expect(openState(undefined, sat(4)).kind).toBe("unknown");
    expect(openState("by appointment", sat(4)).kind).toBe("unknown");
  });
  it("a későbbi szabály felülírja a korábbit, PH off kimarad", () => {
    expect(parseOpeningHours("Mo-Su 11:00-23:00; Fr,Sa 11:00-24:00; PH off")![4]).toEqual([[660, 1440]]);
  });
  it("szezonális szabályok: télen zárva / csak nyáron (2026-12-22)", () => {
    const dec = new Date(2026, 11, 22, 19, 0); // kedd
    const jul = new Date(2026, 6, 15, 19, 0); // szerda
    const evezos = "Mo-Th 11:00-23:00; Fr,Sa 11:00-23:45; Su 11:00-23:00; Oct-Mar off";
    expect(openState(evezos, dec)).toMatchObject({ kind: "closed", offSeason: true });
    expect(openState(evezos, jul)).toMatchObject({ kind: "open", closesAt: "23:00" });
    expect(openState("Apr-Oct Mo-Su 16:00-00:00", dec)).toMatchObject({ kind: "closed", offSeason: true }); // csak nyáron
    expect(openState("Apr-Oct Mo-Su 16:00-00:00", jul)).toMatchObject({ kind: "open" });
    expect(openState("Mar-Sep 11:00-20:00", jul)).toMatchObject({ kind: "open", closesAt: "20:00" }); // a 11 nem nap
    expect(openState("Mar-Sep 11:00-20:00", dec)).toMatchObject({ kind: "closed", offSeason: true });
    const fellini = "Mo-Th 14:00-00:00; Fr 12:00-00:00; Sa-Su 10:00-00:00; Oct 01-Apr 30 off";
    expect(openState(fellini, new Date(2026, 3, 30, 15)).kind).toBe("closed");
    expect(openState(fellini, new Date(2026, 4, 1, 15)).kind).toBe("open"); // május 1. péntek
    const raqpart = "May 27-Sep 28 Mo-Th,Su 12:00-01:00, May 27-Sep 28 Fr-Sa 12:00-03:00";
    expect(openState(raqpart, new Date(2026, 4, 26, 20)).kind).toBe("closed");
    expect(openState(raqpart, new Date(2026, 4, 29, 23, 30))).toMatchObject({ kind: "open", closesAt: "03:00" }); // péntek
    const konyvtar = "Oct-Apr: Mo-We 08:00-01:30, Th-Fr 08:00-03:30, Sa 18:00-03:30";
    expect(openState(konyvtar, dec)).toMatchObject({ kind: "open", closesAt: "01:30" });
    expect(openState(konyvtar, jul)).toMatchObject({ kind: "closed", offSeason: true });
  });
  it("szezonális szabály: a nyári hétköznapi sáv felülírja az alapot; a szezon utolsó éjszakája átnyúlik", () => {
    const andersen = "Mo-Fr 14:00-02:00; Sa 16:00-02:00; Jun 23-Aug 31 Mo-Sa 16:00-02:00";
    expect(openState(andersen, new Date(2026, 6, 15, 15))).toMatchObject({ kind: "closed", opensAt: "16:00" }); // nyáron 16-tól
    expect(openState(andersen, new Date(2026, 11, 22, 15)).kind).toBe("open"); // télen 14-től
    // szept. 28. (hétfő) 12:00-01:00 → szept. 29. 00:30-kor még nyitva, bár a 29. már szezonon kívül van
    expect(openState("May 27-Sep 28 Mo-Th,Su 12:00-01:00", new Date(2026, 8, 29, 0, 30))).toMatchObject({ kind: "open", closesAt: "01:00" });
  });
  it("szezonális szabály dátum nélkül: a szezontól független szabályok; megjelenítés hónapnevekkel", () => {
    expect(parseOpeningHours("Mo-Su 11:00-23:00; Oct-Mar off")![0]).toEqual([[660, 1380]]);
    expect(parseOpeningHours("Apr-Oct Mo-Su 16:00-00:00")).not.toBeNull();
    expect(formatOpeningHours("Mo-Su 11:00-23:00; Oct-Mar off")).toBe("H–V 11:00–23:00 · okt.–márc. zárva");
    expect(formatOpeningHours("Mar 19-Oct 03 Mo-Su 11:00-05:00")).toBe("márc. 19–okt. 03 H–V 11:00–05:00");
  });
  it("magyar megjelenítés", () => {
    expect(formatOpeningHours("Mo-Fr 16:00-24:00; Sa 17:00-02:00")).toBe("H–P 16:00–24:00 · Szo 17:00–02:00");
  });
  it("a valódi helyek összes nyitvatartása értelmezhető", () => {
    for (const p of realPlaces()) {
      if (!p.info?.openingHours) continue;
      expect(parseOpeningHours(p.info.openingHours), `${p.name}: ${p.info.openingHours}`).not.toBeNull();
    }
  });
});

describe("valódi helyek", () => {
  it("legalább 33 hely, mind a területeken belül, érvényes itallap és HH adatokkal", () => {
    const ps = realPlaces();
    expect(ps.length).toBeGreaterThanOrEqual(33);
    let withDrinks = 0;
    for (const p of ps) {
      expect(isInsideArea(p.location), p.name).toBe(true);
      expect(p.sponsored).toBeUndefined();
      if (p.drinks.length > 0) withDrinks++;
      for (const d of p.drinks) {
        expect(d.price).toBeGreaterThan(0);
        expect(d.volumeL).toBeGreaterThan(0);
        // valódi helyhez csak forrással ellátott ár kerülhet be (2026-12-05 óta: a hely saját honlapja)
        expect(d.source?.kind, `${p.name}: ${d.name}`).toBe("website");
        expect(d.source?.url).toMatch(/^https?:\/\//);
      }
    }
    expect(withDrinks).toBeGreaterThanOrEqual(20); // honlapos árak (data/website-prices.json)
  });
});

import { classifyError, classifyFix, distanceToAreasM } from "./location";

describe("helymeghatározás", () => {
  it("a környéken (Ráday utca) követjük a valódi helyet", () => {
    expect(classifyFix({ lat: 47.4867, lng: 19.0636 }, 20)).toEqual({ usePosition: true, status: { kind: "tracking", accuracy: 20 } });
  });
  it("messziről (Békásmegyer) nem használjuk, hanem jelezzük", () => {
    const r = classifyFix({ lat: 47.600, lng: 19.045 }, 30);
    expect(r.usePosition).toBe(false);
    expect(r.status.kind).toBe("faraway");
  });
  it("a terület széleiről (Dráva utca, Nagyvárad tér) és 1,5 km-en belül követjük; a mért távolság a legközelebbi területtől számít", () => {
    expect(classifyFix({ lat: 47.5235, lng: 19.0600 }, 20).usePosition).toBe(true); // Újlipótváros, Dráva utca
    expect(classifyFix({ lat: 47.4790, lng: 19.0890 }, 20).usePosition).toBe(true); // Nagyvárad tér
    expect(classifyFix({ lat: 47.5130, lng: 19.0780 }, 20).usePosition).toBe(true); // Városliget széle, ~1 km
    expect(distanceToAreasM({ lat: 47.4888, lng: 19.0622 })).toBe(0); // Kálvin tér
    expect(distanceToAreasM({ lat: 47.600, lng: 19.045 })).toBeGreaterThan(1500); // Békásmegyer
  });
  it("a gyűrű széleiről (Árpád híd, Puskás Aréna, Könyves Kálmán krt.) is követjük", () => {
    expect(classifyFix({ lat: 47.5350, lng: 19.0620 }, 20).usePosition).toBe(true);
    expect(classifyFix({ lat: 47.5030, lng: 19.1000 }, 20).usePosition).toBe(true);
    expect(classifyFix({ lat: 47.4760, lng: 19.0960 }, 20).usePosition).toBe(true);
  });
  it("letiltás vs. egyéb hiba", () => {
    expect(classifyError(1).kind).toBe("denied");
    expect(classifyError(2).kind).toBe("unavailable");
    expect(classifyError(3).kind).toBe("unavailable");
  });
});

import { groupNearby } from "./geo";

describe("egymáshoz közeli helyek csoportosítása", () => {
  it("azonos címen lévő kocsmák egy csoportba kerülnek", () => {
    const groups = groupNearby(realPlaces(), 25);
    const names = (n: string) => groups.find((g) => g.some((p) => p.name === n))!.map((p) => p.name);
    expect(names("Jaffa")).toContain("Bar Oriental");
    expect(names("Gravity")).toContain("Szamárpad");
    expect(names("Harat's Pub")).toHaveLength(1);
  });
  it("minden hely pontosan egy csoportban van", () => {
    const ps = realPlaces();
    const groups = groupNearby(ps, 25);
    expect(groups.flat().length).toBe(ps.length);
    expect(new Set(groups.flat().map((p) => p.id)).size).toBe(ps.length);
  });
});
