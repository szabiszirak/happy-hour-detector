import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A bal felső „Vissza” gomb végrehajtása: a döntést a domain/navigation.backAction hozza, itt csak lefuttatjuk
// (megerősítő ablak a lapon belül – a böngésző saját confirm()-ja a megosztott nézetben tiltott).
import { t as tr } from "../../i18n";
import { createContext, useCallback, useContext, useState } from "react";
import { CONFIRM_TEXT } from "../../domain/order/navigation";
import { go } from "./route";
const Ctx = createContext(() => { });
export function NavProvider({ children }) {
    const [ask, setAsk] = useState(null);
    const perform = useCallback((a, h = {}) => {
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
    return (_jsxs(Ctx.Provider, { value: perform, children: [children, ask && (_jsx("div", { className: "sheet-bg center", onClick: (e) => e.target === e.currentTarget && setAsk(null), children: _jsxs("div", { className: "dialog", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "confirm-title", children: [_jsx("p", { id: "confirm-title", children: tr(ask.title) }), _jsxs("div", { className: "row", style: { justifyContent: "flex-end" }, children: [_jsx("button", { className: "btn ghost", autoFocus: true, onClick: () => setAsk(null), children: tr("Mégse") }), _jsx("button", { className: "btn primary", onClick: () => {
                                        const run = ask.run;
                                        setAsk(null);
                                        run();
                                    }, children: ask.ok })] })] }) }))] }));
}
export const usePerformBack = () => useContext(Ctx);
