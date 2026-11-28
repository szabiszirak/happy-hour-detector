import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { OrderApp, OrderBackendProvider } from "./components/order/OrderApp";
import { isOrderHash } from "./domain/order/navigation";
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
  return <OrderBackendProvider>{orderView ? <OrderApp /> : <App />}</OrderBackendProvider>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
