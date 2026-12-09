// A bal felső „Vissza” gomb végrehajtása: a döntést a domain/navigation.backAction hozza, itt csak lefuttatjuk
// (megerősítő ablak a lapon belül – a böngésző saját confirm()-ja a megosztott nézetben tiltott).
import { t as tr } from "../../i18n";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CONFIRM_TEXT, type BackAction } from "../../domain/order/navigation";
import { go } from "./route";

export interface BackHandlers {
  closeOverlay?: () => void;
  cancelPayment?: () => Promise<void>;
}

type Ask = { title: string; ok: string; run: () => void } | null;
const Ctx = createContext<(a: BackAction, h?: BackHandlers) => void>(() => {});

export function NavProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask>(null);
  const perform = useCallback((a: BackAction, h: BackHandlers = {}) => {
    switch (a.kind) {
      case "close-overlay":
        h.closeOverlay?.();
        return;
      case "go":
        go(a.hash);
        return;
      case "cancel-payment":
        void (h.cancelPayment?.() ?? Promise.resolve()).finally(() => go(a.hash));
        return;
      case "confirm": {
        const t = CONFIRM_TEXT[a.reason];
        setAsk({ title: t.title, ok: t.ok, run: () => perform(a.then, h) });
        return;
      }
    }
  }, []);
  return (
    <Ctx.Provider value={perform}>
      {children}
      {ask && (
        <div className="sheet-bg center" onClick={(e) => e.target === e.currentTarget && setAsk(null)}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
            <p id="confirm-title">{tr(ask.title)}</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn ghost" autoFocus onClick={() => setAsk(null)}>
                {tr("Mégse")}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  const run = ask.run;
                  setAsk(null);
                  run();
                }}
              >
                {ask.ok}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export const usePerformBack = () => useContext(Ctx);
