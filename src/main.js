import { jsx as _jsx } from "react/jsx-runtime";
import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { OrderApp, OrderBackendProvider } from "./components/order/OrderApp";
import { isOrderHash } from "./domain/order/navigation";
import { getCurrency, getLang, onPrefsChange } from "./i18n";
import "./styles.css";
/**
 * Kocsmatúra – egy alkalmazás: a térkép (Happy Hour Detector) a kezdőnézet, az asztali QR-kódról nyíló
 * rendelés, a fizetés, az állapotoldal és a pult a hash-útvonalakon (#/t/…, #/rendeles, #/pult …) él.
 * A rendelés-háttér közös, így a vendégek véleménye a térképes adatlapon is megjelenik.
 */
function Root() {
    const [orderView, setOrderView] = useState(() => isOrderHash(location.hash));
    useEffect(() => {
        const on = () => setOrderView(isOrderHash(location.hash));
        window.addEventListener("hashchange", on);
        return () => window.removeEventListener("hashchange", on);
    }, []);
    // nyelv- / devizaváltáskor az egész felület újrarajzolódik az új beállítással
    const [prefs, setPrefs] = useState(() => `${getLang()}-${getCurrency()}`);
    useEffect(() => onPrefsChange(() => setPrefs(`${getLang()}-${getCurrency()}`)), []);
    return (_jsx(OrderBackendProvider, { children: orderView ? _jsx(OrderApp, {}, prefs) : _jsx(App, {}, prefs) }));
}
ReactDOM.createRoot(document.getElementById("root")).render(_jsx(React.StrictMode, { children: _jsx(Root, {}) }));
