// Telepíthető app: ajánló sáv telefonon, menüpont, iOS-es útmutató, asztalon QR-kód, és „Új verzió” sáv.
import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore } from "react";
import { installPageUrl, shouldShowInstallHint, type InstallMode } from "../domain/install";
import { t } from "../i18n";
import { applyUpdate, getPwaState, isMobileDevice, promptInstall, subscribePwa } from "../pwa";

const HINT_KEY = "hhd.installHint.dismissedAt";

export function usePwa() {
  return useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
}

function readDismissed(): number | null {
  try {
    const v = localStorage.getItem(HINT_KEY);
    return v ? Number(v) : null;
  } catch {
    return null;
  }
}

/** A telepítés indítása: ahol a böngésző tud, a saját ablakával; különben az útmutató. */
export function useInstallAction(): { mode: InstallMode; start: () => void; sheet: JSX.Element | null } {
  const { mode } = usePwa();
  const [open, setOpen] = useState(false);
  const start = () => {
    if (mode === "prompt") promptInstall().catch(() => setOpen(true));
    else setOpen(true);
  };
  return { mode, start, sheet: open ? <InstallSheet mode={mode} onClose={() => setOpen(false)} /> : null };
}

/** Vékony sáv a fejléc alatt, csak telefonon, ha még nincs telepítve (30 napra elrejthető). */
export function InstallHint() {
  const { mode, start, sheet } = useInstallAction();
  const [dismissedAt, setDismissedAt] = useState(readDismissed);
  const show = shouldShowInstallHint(mode, { mobile: isMobileDevice(), dismissedAt, now: Date.now() });
  if (!show) return sheet;
  const dismiss = () => {
    const now = Date.now();
    try {
      localStorage.setItem(HINT_KEY, String(now));
    } catch {
      /* privát mód */
    }
    setDismissedAt(now);
  };
  return (
    <>
      <div className="install-hint" role="region" aria-label={t("Telepítés a telefonra")}>
        <span className="install-hint-icon" aria-hidden>📲</span>
        <span className="install-hint-text">{t("Tedd ki a kezdőképernyőre – appként, teljes képernyőn, offline is.")}</span>
        <button className="btn primary small" onClick={start}>
          {t("Telepítés")}
        </button>
        <button className="icon-btn" onClick={dismiss} aria-label={t("Most nem")}>
          ✕
        </button>
      </div>
      {sheet}
    </>
  );
}

/** „Új verzió érhető el” – a telepített app nem frissül magától a használat közben. */
export function UpdateBar() {
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div className="update-bar" role="status">
      <span>{t("Új verzió érhető el.")}</span>
      <button className="btn primary small" onClick={applyUpdate}>
        {t("Frissítés")}
      </button>
    </div>
  );
}

function InstallSheet({ mode, onClose }: { mode: InstallMode; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const url = installPageUrl(location.href, window.self !== window.top);
  useEffect(() => {
    if (mode !== "none") return;
    QRCode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(null));
  }, [mode, url]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet install-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("Telepítés a telefonra")}>
        <div className="sheet-head">
          <div>
            <h2>{t("Telepítés a telefonra")}</h2>
            <p className="muted small">{t("Ikon a kezdőképernyőn, teljes képernyős nézet, offline is indul. A böngészős változat ugyanígy megmarad.")}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Bezárás")}>
            ✕
          </button>
        </div>
        {mode === "installed" && <p className="check-note">{t("Az app már telepítve van ezen az eszközön.")}</p>}
        {mode === "ios" && (
          <ol className="install-steps">
            <li>{t("Koppints a Safari alsó sávjában a Megosztás gombra (négyzet felfelé mutató nyíllal).")}</li>
            <li>{t("Görgess le, és válaszd: „Főképernyőhöz adás”.")}</li>
            <li>{t("Koppints a „Hozzáadás” gombra – az ikon megjelenik a kezdőképernyőn.")}</li>
          </ol>
        )}
        {mode === "ios-other-browser" && (
          <ol className="install-steps">
            <li>{t("Ez egy alkalmazáson belüli böngésző – innen nem lehet kezdőképernyőre tenni.")}</li>
            <li>{t("Nyisd meg az oldalt Safariban (a ••• vagy a Megosztás menüben: „Megnyitás Safariban”).")}</li>
            <li>{t("Safariban: Megosztás → „Főképernyőhöz adás” → „Hozzáadás”.")}</li>
          </ol>
        )}
        {mode === "prompt" && (
          <div className="sheet-actions">
            <button className="btn primary" onClick={() => promptInstall().finally(onClose)}>
              {t("Telepítés")}
            </button>
          </div>
        )}
        {mode === "none" && (
          <div className="install-qr">
            {qr && <img src={qr} width={200} height={200} alt={t("QR-kód az oldal címével")} />}
            <div>
              <p>{t("Olvasd be a telefonod kamerájával, nyisd meg, és ott telepítsd:")}</p>
              <ul className="install-steps">
                <li>{t("Androidon (Chrome): ⋮ menü → „Alkalmazás telepítése”.")}</li>
                <li>{t("iPhone-on (Safari): Megosztás → „Főképernyőhöz adás”.")}</li>
              </ul>
              <p className="muted small">{url}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
