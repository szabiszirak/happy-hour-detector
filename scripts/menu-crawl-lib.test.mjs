import { describe, expect, it } from "vitest";
import { countHappyHour, countPrices, extractLinks, guessMenuUrls, hasMenuImage, htmlToText, parseRobots, pickInfoLinks, pickMenuLinks, skipReason } from "./menu-crawl-lib.mjs";

describe("honlap-letöltő segédfüggvényei", () => {
  it("közösségi oldalakról és hibás címekről nem töltünk le", () => {
    expect(skipReason("https://www.facebook.com/valami")).toMatch(/közösségi/);
    expect(skipReason("https://instagram.com/x")).toMatch(/közösségi/);
    expect(skipReason("nem cím")).toBe("hibás cím");
    expect(skipReason("https://pelda.hu/")).toBeNull();
  });

  it("robots.txt: a mindenkire vonatkozó tiltás, a saját csoportunk felülírja", () => {
    const all = parseRobots("User-agent: *\nDisallow: /admin\nDisallow: /privat/*.pdf$\n");
    expect(all("/")).toBe(true);
    expect(all("/admin/x")).toBe(false);
    expect(all("/privat/a.pdf")).toBe(false);
    expect(all("/privat/a.pdfx")).toBe(true);
    const mine = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: HappyHourDetector-bot\nAllow: /\n");
    expect(mine("/itallap")).toBe(true);
    const blocked = parseRobots("User-agent: *\nDisallow: /\n");
    expect(blocked("/itallap")).toBe(false);
    expect(parseRobots("")("/x")).toBe(true);
    expect(parseRobots("User-agent: *\nDisallow:\n")("/x")).toBe(true);
    expect(parseRobots("User-agent: *\nDisallow: /menu\nAllow: /menu/italok\n")("/menu/italok")).toBe(true);
  });

  it("HTML → szöveg: script/style nélkül, entitásokkal, sortörésekkel", () => {
    const t = htmlToText("<style>.a{}</style><h2>Sörök</h2><ul><li>Dreher 0,5&nbsp;l <b>990 Ft</b></li><li>Kozel &amp; társai</li></ul><script>x()</script>");
    expect(t).toBe("Sörök\nDreher 0,5 l 990 Ft\nKozel & társai");
  });

  it("linkek kigyűjtése és az itallapra utalók kiválasztása", () => {
    const html = `<a href="/itallap">Itallap</a><a href="/rolunk">Rólunk</a><a href="https://cdn.pelda.net/files/drinks.pdf">Letöltés</a>
      <a href="https://masik.hu/menu">Menü máshol</a><a href="/galeria/menu.jpg">kép</a><a href="mailto:a@b.hu">menu</a><a href="/Etlap-Itallap#top">Étlap és itallap</a>`;
    const links = extractLinks(html, "https://pelda.hu/");
    const picked = pickMenuLinks(links, "https://pelda.hu/").map((l) => l.url);
    expect(picked).toEqual(["https://pelda.hu/itallap", "https://cdn.pelda.net/files/drinks.pdf", "https://pelda.hu/Etlap-Itallap"]);
  });

  it("forintár-szerű számok számlálása", () => {
    expect(countPrices("Dreher 0,5 l 990 Ft\nKozel 1 290 Ft\nPálinka 4 cl 1.490,-\nÜdítő HUF 650\nnyitva 16-24")).toBe(4);
    expect(countPrices("Alapítva 1998, 2 emelet")).toBe(0);
  });

  it("képként feltöltött itallap jele", () => {
    expect(hasMenuImage('<img src="/uploads/itallap-2025.jpg">')).toBe(true);
    expect(hasMenuImage('<img alt="Drinks menu" src="/a.png">')).toBe(true);
    expect(hasMenuImage('<img src="/logo.png">')).toBe(false);
  });

  it("happy hour említések és -linkek", () => {
    expect(countHappyHour("Happy Hour 17-19 óráig! happy-hour, HappyHour")).toBe(3);
    expect(countHappyHour("Boldog órák")).toBe(0);
    const picked = pickMenuLinks(extractLinks('<a href="/happy-hour">Akciók</a>', "https://pelda.hu/"), "https://pelda.hu/").map((l) => l.url);
    expect(picked).toEqual(["https://pelda.hu/happy-hour"]);
  });

  it("kapcsolat-/nyitvatartás-oldalak: azonos honlap, legfeljebb 2, az itallap-oldalak nélkül", () => {
    const links = extractLinks(
      '<a href="/kapcsolat">Kapcsolat</a><a href="https://facebook.com/x">Kapcsolat</a><a href="/itallap">Itallap</a><a href="/rolunk">Rólunk</a><a href="/en/contact">Contact</a><a href="/galeria">Galéria</a>',
      "https://pelda.hu/",
    );
    expect(pickInfoLinks(links, "https://pelda.hu/").map((l) => l.url)).toEqual(["https://pelda.hu/kapcsolat", "https://pelda.hu/rolunk"]);
  });

  it("bővebb itallap-kulcsszavak (kínálat, borok, food)", () => {
    const links = extractLinks('<a href="/kinalatunk">Kínálatunk</a><a href="/borok">Borok</a><a href="/food-drinks">Food & drinks</a><a href="/galeria">Galéria</a>', "https://pelda.hu/");
    expect(pickMenuLinks(links, "https://pelda.hu/").map((l) => l.url)).toEqual(["https://pelda.hu/kinalatunk", "https://pelda.hu/borok", "https://pelda.hu/food-drinks"]);
  });

  it("szokásos itallap-címek kitalálása a honlap gyökeréből", () => {
    expect(guessMenuUrls("https://www.pelda.hu/hu/fooldal").map((l) => l.url)).toEqual([
      "https://www.pelda.hu/itallap",
      "https://www.pelda.hu/menu",
      "https://www.pelda.hu/drinks",
      "https://www.pelda.hu/arlap",
    ]);
    expect(guessMenuUrls("nem cím")).toEqual([]);
  });
});

