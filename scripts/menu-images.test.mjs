import { describe, expect, it } from "vitest";
import { pickMenuImages } from "./menu-crawl-lib.mjs";

const PAGE = "https://pelda.hu/menu/";

describe("itallap-képek kiválasztása", () => {
  it("<img> itallapra utaló alt / fájlnév alapján; a logó és az ikon kimarad", () => {
    const html = `
      <img src="/img/logo.png" alt="Itallap logó">
      <img src="/uploads/itallap-2026.jpg" alt="">
      <img src="https://cdn.pelda.hu/x/kep1.webp" alt="Étlap">
      <img src="/uploads/terasz.jpg" alt="Terasz">
      <img src="/icons/beer-icon.png" alt="beer">`;
    expect(pickMenuImages(html, PAGE)).toEqual(["https://pelda.hu/uploads/itallap-2026.jpg", "https://cdn.pelda.hu/x/kep1.webp"]);
  });
  it("lusta betöltés és srcset: a legnagyobb kép", () => {
    const html = `<img data-src="/a/drinks-small.jpg" srcset="/a/drinks-400.jpg 400w, /a/drinks-1600.jpg 1600w" alt="Drinks">`;
    expect(pickMenuImages(html, PAGE)).toEqual(["https://pelda.hu/a/drinks-1600.jpg"]);
  });
  it("képre mutató link a linkszöveg alapján; az ital-képek kerülnek előre", () => {
    const html = `<a href="/f/etlap.png">Étlap</a> <a href="/f/2.jpg">Söreink</a> <a href="/rolunk">Rólunk</a>`;
    expect(pickMenuImages(html, PAGE)).toEqual(["https://pelda.hu/f/2.jpg", "https://pelda.hu/f/etlap.png"]);
  });
  it("data: URL, SVG, GIF és ismétlés kimarad; legfeljebb max darab", () => {
    const html = `<img src="data:image/png;base64,xx" alt="menu"><img src="/m.svg" alt="menu"><img src="/m.gif" alt="menu">
      <img src="/m1.jpg" alt="menu"><img src="/m1.jpg" alt="menu"><img src="/m2.jpg" alt="menu"><img src="/m3.jpg" alt="menu">`;
    expect(pickMenuImages(html, PAGE, 2)).toEqual(["https://pelda.hu/m1.jpg", "https://pelda.hu/m2.jpg"]);
  });
});
