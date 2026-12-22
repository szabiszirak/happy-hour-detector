import { APP_NAME } from "../../brand";
import { t } from "../../i18n";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import "./order.css";
import { createDemoBackend, type DemoBackend } from "../../data/order/demoBackend";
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

const Ctx = createContext<{ backend: DemoBackend; version: number } | null>(null);

/** A demó-háttér és egy „verzió” számláló: minden adatváltozáskor (más fülön is) újrarajzol. */
export function useBackend() {
  const c = useContext(Ctx);
  if (!c) throw new Error("no backend");
  return c;
}

/** Hozzáférés a rendelés-háttérhez a térképes alkalmazásból is (pl. vendégvélemények az adatlapon). Betöltés előtt null. */
export function useOrderBackend() {
  return useContext(Ctx);
}

/** A QR-rendelés háttere az egész alkalmazásnak (térkép + rendelés + pult) – egyszer jön létre. */
export function OrderBackendProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<DemoBackend | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let off = () => {};
    createDemoBackend().then((b) => {
      setBackend(b);
      off = b.subscribe(() => setVersion((v) => v + 1));
    });
    return () => off();
  }, []);
  return <Ctx.Provider value={backend ? { backend, version } : null}>{children}</Ctx.Provider>;
}

/** A QR-rendelés képernyői (vendég, fizetés, állapot, pult, kínálat, QR). Saját görgető konténerben, saját stílussal. */
export function OrderApp() {
  const ctx = useContext(Ctx);
  const route = useRoute();
  if (!ctx)
    return (
      <div className="sas">
        <TopBar title={APP_NAME} sub={t("Betöltés…")} />
      </div>
    );
  return (
    <div className="sas">
      <NavProvider>
      {route.name === "home" && <Home />}
      {route.name === "table" && <GuestMenu token={route.token} openCart={route.openCart} />}
      {route.name === "editor" && <Editor tab={route.tab} />}
      {route.name === "sim" && <BarionSim paymentId={route.paymentId} />}
      {route.name === "status" && <OrderStatusScreen orderId={route.orderId} />}
      {route.name === "bar" && <BarBoard />}
      {route.name === "qr" && <QrCodes />}
      {route.name === "feedback" && <FeedbackInbox />}
      {route.name === "stats" && <StatsPage />}
      {route.name === "notfound" && (
        <>
          <TopBar title={APP_NAME} onBack={() => go("#/")} />
          <main>
            <div className="card led-left warn">
              <b>{t("Ez a QR-kód vagy cím nem érvényes.")}</b>
              <p className="muted">{t("Kérj új kódot a személyzettől, vagy olvasd be újra az asztalon lévőt.")}</p>
              <a href="#/">{t("Vissza a térképre")}</a>
            </div>
          </main>
        </>
      )}
      </NavProvider>
    </div>
  );
}
