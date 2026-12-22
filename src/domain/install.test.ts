import { describe, expect, it } from "vitest";
import { INSTALL_HINT_SNOOZE_DAYS, LIVE_URL, installMode, installPageUrl, isIos, shouldShowInstallHint } from "./install";
import { cacheRule, parseByteRange, precacheName, rangeCacheKey, staleCaches } from "./pwaCache";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_FB = IPHONE.replace("Safari/604.1", "[FBAN/FBIOS;FBAV/480.0]");
const IPAD_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const DESKTOP_FF = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

describe("telepíthető app: mód", () => {
  it("telepítve; Android telepítési ablak; iPhone Safari; iPhone app-böngésző; asztali Firefox", () => {
    expect(installMode({ userAgent: ANDROID, standalone: true, hasPrompt: true })).toBe("installed");
    expect(installMode({ userAgent: ANDROID, standalone: false, hasPrompt: true })).toBe("prompt");
    expect(installMode({ userAgent: IPHONE, standalone: false, hasPrompt: false })).toBe("ios");
    expect(installMode({ userAgent: IPHONE_FB, standalone: false, hasPrompt: false })).toBe("ios-other-browser");
    expect(installMode({ userAgent: DESKTOP_FF, standalone: false, hasPrompt: false })).toBe("none");
  });
  it("az iPadOS asztali Safarinak adja ki magát – az érintőpontok száma dönt", () => {
    expect(isIos(IPAD_DESKTOP, 5)).toBe(true);
    expect(isIos(IPAD_DESKTOP, 0)).toBe(false);
  });
});

describe("telepíthető app: ajánló sáv", () => {
  const now = Date.UTC(2026, 11, 22);
  it("csak telefonon, telepíthető módban, 30 napos elrejtéssel", () => {
    expect(shouldShowInstallHint("ios", { mobile: true, now })).toBe(true);
    expect(shouldShowInstallHint("prompt", { mobile: false, now })).toBe(false); // asztalon a menüpont elég
    expect(shouldShowInstallHint("installed", { mobile: true, now })).toBe(false);
    expect(shouldShowInstallHint("none", { mobile: true, now })).toBe(false);
    expect(shouldShowInstallHint("ios", { mobile: true, now, dismissedAt: now - 5 * 86_400_000 })).toBe(false);
    expect(shouldShowInstallHint("ios", { mobile: true, now, dismissedAt: now - (INSTALL_HINT_SNOOZE_DAYS + 1) * 86_400_000 })).toBe(true);
  });
  it("a QR-kód címe: az oldal útvonal nélkül; beágyazva vagy helyben az élő oldal", () => {
    expect(installPageUrl("https://szabiszirak.github.io/happy-hour-detector/#/pult?x=1", false)).toBe(LIVE_URL);
    expect(installPageUrl("https://example.org/app/index.html#/hely/1", false)).toBe("https://example.org/app/index.html");
    expect(installPageUrl("http://localhost:5173/", false)).toBe(LIVE_URL);
    expect(installPageUrl("https://example.org/", true)).toBe(LIVE_URL);
  });
});

describe("telepíthető app: offline gyorsítótár szabályai", () => {
  const scope = "https://szabiszirak.github.io/happy-hour-detector/";
  const pre = new Set(["index.html", "assets/index-abc.js", "manifest.webmanifest"]);
  const rule = (path: string, extra: Partial<{ method: string; mode: string; hasRange: boolean }> = {}) =>
    cacheRule({ url: scope + path, method: "GET", ...extra }, scope, pre);
  it("app-fájlok előre letöltve, oldalbetöltés hálózat-először, térkép tartományonként, ikonok futás közben", () => {
    expect(rule("assets/index-abc.js")).toBe("precache");
    expect(rule("", { mode: "navigate" })).toBe("navigate");
    expect(rule("map/budapest.pmtiles", { hasRange: true })).toBe("map-range");
    expect(rule("map/budapest.pmtiles")).toBe("bypass"); // teljes letöltést nem teszünk el
    expect(rule("icons/places/osm-node-1.png")).toBe("runtime");
    expect(rule("assets/other.js")).toBe("bypass");
  });
  it("más gazdagép, más útvonal és nem-GET kérés: nem nyúlunk hozzá", () => {
    expect(cacheRule({ url: "https://firestore.googleapis.com/x", method: "GET" }, scope, pre)).toBe("bypass");
    expect(cacheRule({ url: "https://szabiszirak.github.io/masik/index.html", method: "GET" }, scope, pre)).toBe("bypass");
    expect(rule("index.html", { method: "POST" })).toBe("bypass");
  });
  it("tartomány-kulcs és -értelmezés; régi verziók törlése (a térkép marad)", () => {
    expect(rangeCacheKey(scope + "map/budapest.pmtiles", "bytes=0 - 16383")).toBe(scope + "map/budapest.pmtiles?__range=bytes%3D0-16383");
    expect(parseByteRange("bytes=100-199")).toEqual({ start: 100, end: 199 });
    expect(parseByteRange("bytes=100-")).toBeNull();
    expect(parseByteRange("bytes=0-1,5-6")).toBeNull();
    expect(staleCaches(["hhd-app-old", precacheName("new"), "hhd-map-v1", "hhd-runtime-v1", "masik"], "new")).toEqual(["hhd-app-old"]);
  });
});
