import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { OrderApp, OrderBackendProvider } from "./components/order/OrderApp";
import { isOrderHash } from "./domain/order/navigation";
import { getCurrency, getLang, onPrefsChange } from "./i18n";
import "./styles.css";
import { initPwa } from "./pwa";
import { UpdateBar } from "./components/InstallApp";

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
  return (
    <OrderBackendProvider>
      {orderView ? <OrderApp key={prefs} /> : <App key={prefs} />}
      <UpdateBar />
    </OrderBackendProvider>
  );
}

// telepíthető app: service worker, telepítési ablak, frissítés (a böngészős változat ugyanígy fut)
initPwa();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
