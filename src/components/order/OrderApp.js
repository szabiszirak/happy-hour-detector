import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from "../../i18n";
import { createContext, useContext, useEffect, useState } from "react";
import "./order.css";
import { createDemoBackend } from "../../data/order/demoBackend";
import { useRoute } from "./route";
import { Home } from "./Home";
import { GuestMenu } from "./GuestMenu";
import { BarionSim } from "./BarionSim";
import { OrderStatusScreen } from "./OrderStatus";
import { BarBoard } from "./BarBoard";
import { QrCodes } from "./QrCodes";
import { TopBar } from "./TopBar";
import { Editor } from "./Editor";
import { FeedbackInbox } from "./FeedbackInbox";
import { StatsPage } from "./StatsPage";
import { NavProvider } from "./nav";
import { go } from "./route";
const Ctx = createContext(null);
/** A demó-háttér és egy „verzió” számláló: minden adatváltozáskor (más fülön is) újrarajzol. */
export function useBackend() {
    const c = useContext(Ctx);
    if (!c)
        throw new Error("no backend");
    return c;
}
/** Hozzáférés a rendelés-háttérhez a térképes alkalmazásból is (pl. vendégvélemények az adatlapon). Betöltés előtt null. */
export function useOrderBackend() {
    return useContext(Ctx);
}
/** A QR-rendelés háttere az egész alkalmazásnak (térkép + rendelés + pult) – egyszer jön létre. */
export function OrderBackendProvider({ children }) {
    const [backend, setBackend] = useState(null);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        let off = () => { };
        createDemoBackend().then((b) => {
            setBackend(b);
            off = b.subscribe(() => setVersion((v) => v + 1));
        });
        return () => off();
    }, []);
    return _jsx(Ctx.Provider, { value: backend ? { backend, version } : null, children: children });
}
/** A QR-rendelés képernyői (vendég, fizetés, állapot, pult, kínálat, QR). Saját görgető konténerben, saját stílussal. */
export function OrderApp() {
    const ctx = useContext(Ctx);
    const route = useRoute();
    if (!ctx)
        return (_jsx("div", { className: "sas", children: _jsx(TopBar, { title: t("Happy Hour Detector"), sub: t("Betöltés…") }) }));
    return (_jsx("div", { className: "sas", children: _jsxs(NavProvider, { children: [route.name === "home" && _jsx(Home, {}), route.name === "table" && _jsx(GuestMenu, { token: route.token, openCart: route.openCart }), route.name === "editor" && _jsx(Editor, { tab: route.tab }), route.name === "sim" && _jsx(BarionSim, { paymentId: route.paymentId }), route.name === "status" && _jsx(OrderStatusScreen, { orderId: route.orderId }), route.name === "bar" && _jsx(BarBoard, {}), route.name === "qr" && _jsx(QrCodes, {}), route.name === "feedback" && _jsx(FeedbackInbox, {}), route.name === "stats" && _jsx(StatsPage, {}), route.name === "notfound" && (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: t("Happy Hour Detector"), onBack: () => go("#/") }), _jsx("main", { children: _jsxs("div", { className: "card led-left warn", children: [_jsx("b", { children: t("Ez a QR-kód vagy cím nem érvényes.") }), _jsx("p", { className: "muted", children: t("Kérj új kódot a személyzettől, vagy olvasd be újra az asztalon lévőt.") }), _jsx("a", { href: "#/", children: t("Vissza a térképre") })] }) })] }))] }) }));
}
