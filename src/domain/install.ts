// Telepíthető app (PWA): mikor és hogyan ajánljuk fel a telepítést.
// A böngészős változat ugyanaz az oldal – a telepítés csak egy ikon a kezdőképernyőn, teljes képernyős nézettel.

export type InstallMode =
  /** már telepített appként (teljes képernyőn) fut */
  | "installed"
  /** a böngésző saját telepítési ablakot tud mutatni (Android / Chrome / Edge) */
  | "prompt"
  /** iPhone / iPad Safari: kézi lépések („Megosztás → Főképernyőhöz adás”) */
  | "ios"
  /** iPhone-on nem Safariban (pl. Facebook / Instagram beépített böngésző): előbb Safariban kell megnyitni */
  | "ios-other-browser"
  /** nem telepíthető (pl. asztali Firefox) – a böngészős változat marad */
  | "none";

export type InstallEnv = {
  userAgent: string;
  /** display-mode: standalone vagy iOS navigator.standalone */
  standalone: boolean;
  /** érkezett-e beforeinstallprompt esemény */
  hasPrompt: boolean;
  /** iPadOS 13+ asztali Safarinak adja ki magát: maxTouchPoints > 1 a Macintosh UA mellett */
  maxTouchPoints?: number;
};

export function isIos(ua: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
}

/** iOS-en csak a Safari (és 16.4 óta néhány más böngésző) tud kezdőképernyőre tenni; a beépített app-böngészők nem. */
export function isIosInAppBrowser(ua: string): boolean {
  return /FBAN|FBAV|Instagram|Line\/|GSA\/|Messenger|TikTok/i.test(ua);
}

export function installMode(env: InstallEnv): InstallMode {
  if (env.standalone) return "installed";
  if (env.hasPrompt) return "prompt";
  if (isIos(env.userAgent, env.maxTouchPoints)) return isIosInAppBrowser(env.userAgent) ? "ios-other-browser" : "ios";
  return "none";
}

/** Az ajánló sávot ennyi napig nem mutatjuk újra, ha a felhasználó elrejtette. */
export const INSTALL_HINT_SNOOZE_DAYS = 30;

/**
 * Mutassuk-e a telepítést ajánló sávot: csak telefonon / tableten (érintőképernyő + keskeny vagy iOS),
 * ha telepíthető, és ha a felhasználó az elmúlt 30 napban nem rejtette el. A menüpont mindig elérhető.
 */
export function shouldShowInstallHint(
  mode: InstallMode,
  opts: { mobile: boolean; dismissedAt?: number | null; now: number },
): boolean {
  if (mode === "installed" || mode === "none") return false;
  if (!opts.mobile) return false;
  if (opts.dismissedAt && opts.now - opts.dismissedAt < INSTALL_HINT_SNOOZE_DAYS * 86_400_000) return false;
  return true;
}

/** Az élő oldal címe (a beágyazott demóból és fejlesztés közben erre mutat a QR-kód). */
export const LIVE_URL = "https://szabiszirak.github.io/happy-hour-detector/";

/** A telefonon megnyitandó cím: az aktuális oldal útvonal nélkül (#/pult stb. nélkül), vagy az élő oldal. */
export function installPageUrl(href: string, embedded: boolean): string {
  if (embedded) return LIVE_URL;
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return LIVE_URL;
    u.hash = "";
    u.search = "";
    return u.toString();
  } catch {
    return LIVE_URL;
  }
}
