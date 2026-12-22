// Telepíthető app (PWA) – a service worker regisztrálása, a telepítési ablak és a frissítés kezelése.
// A böngészős változat ugyanez az oldal: ha a böngésző nem tud telepíteni, egyszerűen weboldalként fut tovább.
import { installMode, type InstallMode } from "./domain/install";

type BeforeInstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

type PwaState = { mode: InstallMode; updateReady: boolean };

let deferred: BeforeInstallPrompt | null = null;
let waiting: ServiceWorker | null = null;
let applying = false;
const listeners = new Set<() => void>();
let state: PwaState = { mode: "none", updateReady: false };

function isStandalone(): boolean {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

function recompute() {
  state = {
    mode: installMode({ userAgent: navigator.userAgent, standalone: isStandalone(), hasPrompt: !!deferred, maxTouchPoints: navigator.maxTouchPoints }),
    updateReady: !!waiting,
  };
  listeners.forEach((f) => f());
}

export function subscribePwa(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
export const getPwaState = (): PwaState => state;

/** Telefon / tablet: érintőképernyő és keskeny kijelző, vagy iOS. */
export function isMobileDevice(): boolean {
  try {
    return (window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 1000) || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

/** Android / Chrome / Edge: a böngésző saját telepítési ablaka. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  await ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  recompute();
  return choice.outcome === "accepted";
}

/** „Frissítés”: az új verzió átveszi az irányítást, az oldal újratölt. */
export function applyUpdate(): void {
  if (!waiting) return;
  applying = true;
  waiting.postMessage({ type: "SKIP_WAITING" });
}

export function initPwa(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPrompt;
    recompute();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    recompute();
  });
  try {
    window.matchMedia("(display-mode: standalone)").addEventListener("change", recompute);
  } catch {
    /* régi böngésző */
  }
  recompute();

  // service worker: csak az élesített oldalon, nem beágyazva (pl. a claude.ai-os demóban) és nem fejlesztés közben
  if (import.meta.env.DEV || !("serviceWorker" in navigator)) return;
  if (window.self !== window.top) return;
  if (location.protocol !== "https:" && location.hostname !== "localhost") return;
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      const track = (w: ServiceWorker | null) => {
        if (!w) return;
        const check = () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            waiting = w;
            recompute();
          }
        };
        w.addEventListener("statechange", check);
        check();
      };
      track(reg.waiting);
      reg.addEventListener("updatefound", () => track(reg.installing));
      // ha a telefonon napokig nyitva marad az app, visszatéréskor megnézzük, van-e új verzió
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => undefined);
      });
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (applying) location.reload();
      });
    })
    .catch(() => undefined);
}
