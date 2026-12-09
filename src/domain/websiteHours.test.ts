import { describe, expect, it } from "vitest";
import { extractOpeningHours, hoursForSite, hoursInfo, mergeHoursInfo, mergeWebsiteHours, osmHoursDiffer, placeCountForSite, placesPerHost, siteHost, parseHoursBlock, resolveOpeningHours, sameWeeklyHours, toOsmHours, websiteHoursEntry, withEditedHours } from "./websiteHours";
import { parseOpeningHours } from "./openingHours";

const hours = (page: string) => extractOpeningHours(page)?.openingHours ?? null;

describe("nyitvatartás a honlap szövegéből", () => {
  it("magyar napnevek, tartományok, éjfél utáni zárás", () => {
    expect(hours("NYITVATARTÁS\nHétfő-Kedd: 08:00–00:00\nSzerda: 08:00–01:00\nCsütörtök-Szombat: 08:00–04:00\nVasárnap: 10:00-00:00")).toBe(
      "Mo-Tu 08:00-24:00; We 08:00-01:00; Th-Sa 08:00-04:00; Su 10:00-24:00",
    );
  });

  it("nagybetűs, „-IG” végű sorok", () => {
    expect(hours("Nyitvatartás\nHÉTFŐ-CSÜTÖRTÖK: 17:00-24:00\nPÉNTEK-SZOMBAT: 12:00-02:00\nVASÁRNAP: 12:00-22:30-IG\nKONYHA NYITVATARTÁS\nHétfő-Vasárnap: 12:00-21:00")).toBe(
      "Mo-Th 17:00-24:00; Fr-Sa 12:00-02:00; Su 12:00-22:30",
    );
  });

  it("rövidítések és minden nap", () => {
    expect(hours("Nyitvatartás:\nH-V: 16:00–5:00\n06 20 200 1000")).toBe("Mo-Su 16:00-05:00");
    expect(hours("NYITVATARTÁS\nMinden nap:\n12:00 – 23:00\nCÍM")).toBe("Mo-Su 12:00-23:00");
    expect(hours("Nyitvatartás\nHé - Ke - Sze 16:00 - 0:00\nCs-Szo 16:00-02:00\nV zárva")).toBe("Mo-We 16:00-24:00; Th-Sa 16:00-02:00; Su off");
  });

  it("nap és idősáv külön sorban; zárt napok", () => {
    expect(
      hours("NYITVA TARTÁS\nHÉTFŐ\n11:00 - 19:00\nKEDD\n11:00 - 19:00\nSZERDA\n11:00 - 19:00\nCSÜTÖRTÖK\n11:00 - 19:00\nPÉNTEK\n11:00 - 22:00\nSZOMBAT\n11:00 - 22:00\nVASÁRNAP\nZÁRVA"),
    ).toBe("Mo-Th 11:00-19:00; Fr-Sa 11:00-22:00; Su off");
  });

  it("angol szöveg: every day … to midnight", () => {
    expect(hours("Opening hours\nOpen every day, 11:00 to midnight\nAddress: Budapest")).toBe("Mo-Su 11:00-24:00");
  });

  it("„-tól … -ig” tartomány és két sáv egy napon", () => {
    expect(hours("Nyitvatartás\nHétfőtől csütörtökig 12:00-15:00, 18:00-23:00\nPéntek-Vasárnap 12:00-24:00")).toBe(
      "Mo-Th 12:00-15:00,18:00-23:00; Fr-Su 12:00-24:00",
    );
  });

  it("hiányzó nap → nincs eredmény (nem találgat)", () => {
    expect(hours("NYITVATARTÁS\nKedd-péntek 18:00-23:00\nSzombat 17:00-23:00\nCÍM")).toBeNull();
  });

  it("két külön egység eltérő sávval (biliárdszalon / koktélbár) → nincs eredmény", () => {
    expect(
      hours("Nyitvatartás\nBiliárdszalon\ncsütörtök–szombat 10:00–04:00\nvasárnap–szerda 10:00–02:00\nKoktélbár\nkedd–szerda 16:00–00:00\ncsütörtök–szombat 16:00–02:00"),
    ).toBeNull();
  });

  it("konyha / ünnepi nyitvatartás nem a hely nyitvatartása", () => {
    expect(hours("Konyha nyitvatartás\nH-V 12:00-21:00")).toBeNull();
    expect(hours("Ünnepi nyitvatartás\nDecember 24. zárva\nH-V 12:00-21:00")).toBeNull();
  });

  it("dátumos sor kimarad, a rendes nyitvatartás megmarad", () => {
    expect(hours("Nyitvatartás\nH-V: 16:00-02:00\nDecember 24-26. zárva")).toBe("Mo-Su 16:00-02:00");
  });

  it("szezonális vagy kivételes nyitvatartás nem kerül be", () => {
    expect(hours("Nyitvatartásunk június 20 - augusztus 20 között.\nKedd 15-24h Szerda 15-24h Csütörtök 15-24h Péntek 15-24h Szombat 15-24h Vasárnap-hétfő zárva")).toBeNull();
    expect(hours("Nyitvatartás május 1-től\nHétfő - Vasárnap: 11:00 - 22:00")).toBeNull();
    expect(hours("Opening hours\nOpen daily, 11am to 11pm, to midnight Friday and Saturday")).toBeNull();
    expect(hours("Nyitvatartás\nHétfő Zárva Kedd Zárva Szerda Zárva Csütörtök Zárva Péntek Zárva Szombat Zárva Vasárnap Zárva")).toBeNull();
  });

  it("egymást átfedő két sáv ugyanarra a napra nem egyértelmű", () => {
    expect(hours("Nyitvatartás\nHétfő–vasárnap 11:00–23:00 11:00–01:00")).toBeNull();
  });

  it("házszám nem idősáv („Minden nap 10:00-tól Belgrád rakpart 3–4.”)", () => {
    expect(hours("Nyitvatartás\nKávé nappal Minden nap 10:00-tól Belgrád rakpart 3–4. · nyitva 10:00-tól")).toBeNull();
  });

  it("nap nélküli idősáv vagy menüsor nem nyitvatartás", () => {
    expect(hours("Nyitvatartás\n12:00-24:00")).toBeNull();
    expect(hours("Nyitvatartás\nBeerselection Club\nFizetés és Szállítás\nAkciós termékek")).toBeNull();
  });

  it("ha két blokk ellentmond, nincs eredmény; ha egyezik (magyar + angol), van", () => {
    expect(hours("Nyitvatartás\nH-V 12:00-24:00\n\n\n\nOpening hours\nMon-Sun 12:00-24:00")).toBe("Mo-Su 12:00-24:00");
    expect(hours("Nyitvatartás\nH-V 12:00-24:00\n\n\n\nOpening hours\nMon-Sun 14:00-24:00")).toBeNull();
  });

  it("a napnevek nem „esnek bele” az előző idősávba (…22:00 Hétfő)", () => {
    expect(parseHoursBlock("Vasárnap 12:00-22:00 Hétfő 16:00-24:00 Kedd-Szombat 16:00-02:00")).not.toBeNull();
  });

  it("az eredmény érvényes OSM-szöveg, és a meglévő értelmező ugyanazt olvassa ki", () => {
    const week = parseHoursBlock("H-Cs 16-02, P-Szo 16-04, V zárva")!;
    const osm = toOsmHours(week);
    expect(osm).toBe("Mo-Th 16:00-02:00; Fr-Sa 16:00-04:00; Su off");
    expect(parseOpeningHours(osm)).not.toBeNull();
  });
});

describe("OSM és honlap összevetése", () => {
  it("azonos heti rend különböző írásmóddal is egyezik", () => {
    expect(sameWeeklyHours("Mo-Su 12:00-24:00", "Mo-Fr 12:00-24:00; Sa,Su 12:00-24:00")).toBe(true);
    expect(sameWeeklyHours("Mo-Su 12:00-24:00", "Mo-Su 12:00-23:00")).toBe(false);
    expect(sameWeeklyHours(undefined, "Mo-Su 12:00-23:00")).toBe(false);
  });
});

const WEB = { openingHours: "Mo-Su 12:00-23:00", url: "https://pelda.hu/", fetchedAt: "2026-12-08", text: "Minden nap 12:00-23:00" };

const NOW = new Date("2026-12-09T10:00:00Z");
const SRC = { kind: "website" as const, url: WEB.url, fetchedAt: WEB.fetchedAt };

describe("honlapos nyitvatartás az appban (2026-12-09 óta a honlap az elsődleges)", () => {
  it("OSM-hiánynál a honlapé, forrással", () => {
    expect(resolveOpeningHours(undefined, WEB, NOW)).toEqual({ openingHours: WEB.openingHours, source: SRC });
    expect(hoursInfo("", WEB, NOW).openingHoursSource).toEqual(SRC);
  });

  it("van OSM is: a honlapé látszik; eltérésnél az OSM-érték jelezve, egyezésnél nem", () => {
    const diff = resolveOpeningHours("Mo-Su 16:00-02:00", WEB, NOW);
    expect(diff).toEqual({ openingHours: WEB.openingHours, source: SRC, osmDiffers: "Mo-Su 16:00-02:00" });
    expect(resolveOpeningHours("Mo-Fr 12:00-23:00; Sa,Su 12:00-23:00", WEB, NOW).osmDiffers).toBeUndefined();
    expect(hoursInfo("Mo-Su 16:00-02:00", WEB, NOW)).toEqual({ openingHours: WEB.openingHours, openingHoursSource: SRC, osmOpeningHours: "Mo-Su 16:00-02:00" });
  });

  it("fél évnél régebbi honlapos adat helyett az OSM él; ha OSM nincs, a régi honlapos is jó", () => {
    const old = { ...WEB, fetchedAt: "2026-05-01" };
    expect(resolveOpeningHours("Mo-Su 16:00-02:00", old, NOW)).toEqual({ openingHours: "Mo-Su 16:00-02:00", source: { kind: "osm" } });
    expect(resolveOpeningHours(undefined, old, NOW).openingHours).toBe(old.openingHours);
    expect(resolveOpeningHours("Mo-Su 16:00-02:00", null, NOW)).toEqual({ openingHours: "Mo-Su 16:00-02:00", source: { kind: "osm" } });
  });

  it("értelmezhetetlen OSM-szövegnél nem jelez eltérést", () => {
    expect(resolveOpeningHours("by appointment", WEB, NOW).osmDiffers).toBeUndefined();
    expect(osmHoursDiffer(hoursInfo("by appointment", WEB, NOW))).toBeNull();
  });

  it("Ellenőrző panel: csak honlapos érték + eltérő OSM esetén", () => {
    expect(osmHoursDiffer(hoursInfo("Mo-Su 16:00-02:00", WEB, NOW))).toBe("Mo-Su 16:00-02:00");
    expect(osmHoursDiffer(hoursInfo("Mo-Su 12:00-23:00", WEB, NOW))).toBeNull();
    expect(osmHoursDiffer(hoursInfo("Mo-Su 16:00-02:00", null, NOW))).toBeNull();
    expect(osmHoursDiffer(undefined)).toBeNull();
  });

  it("mentett hely: a forrásból jött értéket frissíti, a kézzel átírtat nem", () => {
    const seed = { kind: "bar", ...hoursInfo("Mo-Su 16:00-02:00", WEB, NOW) };
    // régi mentés: akkor még az OSM-érték látszott → most a honlapé
    expect(mergeHoursInfo({ kind: "bar", openingHours: "Mo-Su 16:00-02:00", website: "https://pelda.hu/" }, seed)).toEqual({
      kind: "bar", website: "https://pelda.hu/", openingHours: WEB.openingHours, openingHoursSource: SRC, osmOpeningHours: "Mo-Su 16:00-02:00",
    });
    // üres mentett érték → a beépített
    expect(mergeHoursInfo({ kind: "bar" }, seed)?.openingHours).toBe(WEB.openingHours);
    // kézzel átírt → marad
    const edited = withEditedHours({ kind: "bar", openingHours: "Mo-Su 16:00-02:00" }, "Mo-Fr 18:00-24:00");
    expect(mergeHoursInfo(edited, seed)).toEqual(edited);
    // nincs beépített adat → a mentett marad
    expect(mergeHoursInfo(edited, undefined)).toEqual(edited);
  });

  it("hibás bejegyzés nem kerül be", () => {
    expect(websiteHoursEntry({ ...WEB, url: "javascript:alert(1)" })).toBeNull();
    expect(websiteHoursEntry({ ...WEB, openingHours: "valami" })).toBeNull();
    expect(websiteHoursEntry({ url: WEB.url })).toBeNull();
    expect(websiteHoursEntry(WEB)).toEqual(WEB);
    expect(hoursInfo(undefined, { url: WEB.url }, NOW)).toEqual({ openingHours: undefined });
  });

  it("kézi szerkesztés után nincs „honlapról” címke és eltérés-jelzés", () => {
    const info = { kind: "bar", ...hoursInfo("Mo-Su 16:00-02:00", WEB, NOW) };
    expect(withEditedHours(info, "Mo-Fr 18:00-24:00")).toEqual({ kind: "bar", openingHours: "Mo-Fr 18:00-24:00" });
    expect(withEditedHours(undefined, "")).toEqual({ openingHours: undefined });
  });
});

describe("lánc-honlapok", () => {
  it("a gazdagép www és séma nélkül; ugyanazon gazdagép helyei összeadódnak", () => {
    expect(siteHost("https://www.Pointerpub.hu/kapcsolat/")).toBe("pointerpub.hu");
    expect(siteHost("nem url")).toBeNull();
    const m = placesPerHost([
      { url: "https://pointerpub.hu/", placeIds: ["a", "b"] },
      { url: "http://pointerpub.hu/pubok/", placeIds: ["c"] },
      { url: "https://www.pointerpub.hu", placeIds: ["d"] },
      { url: "https://kobuci.hu/", placeIds: ["e"] },
    ]);
    expect(m.get("pointerpub.hu")).toBe(4);
    expect(m.get("kobuci.hu")).toBe(1);
  });
  it("a gyökér és az egyszintű cím lánc; a kétszintű aloldal a hely saját oldala", () => {
    const m = new Map([["pointerpub.hu", 8], ["elesztohaz.hu", 2]]);
    expect(placeCountForSite("https://www.pointerpub.hu/", 1, m)).toBe(8);
    expect(placeCountForSite("http://pointerpub.hu/pubok/", 1, m)).toBe(8);
    expect(placeCountForSite("https://elesztohaz.hu/reszeink/masikszoba/", 1, m)).toBe(1);
    expect(placeCountForSite("http://www.elesztohaz.hu/", 1, m)).toBe(2);
    expect(placeCountForSite("https://kobuci.hu/", 1, new Map())).toBe(1);
    const g = new Map([["bestgoulashbudapest.com", 2]]);
    expect(placeCountForSite("https://bestgoulashbudapest.com/bonnie/", 1, g, ["Traditional Goulash & Langosh Bar by Bonnie"])).toBe(1);
    expect(placeCountForSite("https://bestgoulashbudapest.com/bazilika/", 1, g, ["Bazilika - Goulash & Langosh Bar"])).toBe(1);
    expect(placeCountForSite("http://pointerpub.hu/pubok/", 1, m, ["The Pointer Pub"])).toBe(8); // a „pubok” nem a hely neve
  });
});

describe("honlaponkénti kiolvasás", () => {
  const page = (url: string, text: string) => ({ url, text });
  it("lánc-honlap (több hely) → nincs eredmény", () => {
    expect(hoursForSite([page("https://a.hu/", "Nyitvatartás\nH-V 12:00-24:00")], 2)).toBeNull();
  });
  it("az oldalak eredménye egyezik → az első forrással; ellentmond → nincs", () => {
    expect(hoursForSite([page("https://a.hu/", "semmi"), page("https://a.hu/kapcsolat", "Nyitvatartás\nH-V 12:00-24:00")], 1)).toMatchObject({
      openingHours: "Mo-Su 12:00-24:00",
      url: "https://a.hu/kapcsolat",
    });
    expect(hoursForSite([page("https://a.hu/", "Nyitvatartás\nH-V 12:00-24:00"), page("https://a.hu/en", "Opening hours\nMon-Sun 14:00-24:00")], 1)).toBeNull();
  });
  it("új futás felülírja a megtaláltakat; a letöltött, de már nyitvatartás nélküli hely kikerül; az elérhetetlen marad", () => {
    const b2 = { ...WEB, openingHours: "Mo-Su 10:00-20:00" };
    expect(mergeWebsiteHours({ a: WEB, b: WEB, c: WEB }, { b: b2 }, new Set(["b", "c"]))).toEqual({ a: WEB, b: b2 });
  });
});
