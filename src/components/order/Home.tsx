import { APP_NAME } from "../../brand";
import { t as tr } from "../../i18n";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { DEMO_TABLES } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { usePerformBack } from "./nav";

export function Home() {
  const { backend } = useBackend();
  const performBack = usePerformBack();
  return (
    <>
      <TopBar title={tr("QR-rendelés")} sub={`${APP_NAME} · ${tr("Scan & Sip – rendelés és fizetés az asztaltól")}`} onBack={() => performBack(backAction({ name: "home" }))} backLabel={tr("Vissza a térképre")} />
      <main>
        <div className="card led-left">
          <b>{tr("Hogyan működik?")}</b>
          <ol className="muted" style={{ margin: "8px 0 0", paddingLeft: 20 }}>
            <li>{tr("A vendég beolvassa az asztalon lévő QR-kódot – app és regisztráció nélkül.")}</li>
            <li>{tr("Összerakja a rendelést, és Barionnal fizet; a pénz a kocsma Barion-fiókjába megy.")}</li>
            <li>{tr("A szerver a Barionnál ellenőrzi a fizetést, és csak utána jelenik meg a rendelés a pultnál.")}</li>
            <li>{tr("A pult kihozza – ha valami elfogyott, a rendszer automatikusan visszatéríti.")}</li>
          </ol>
        </div>
        <div className="card">
          <b>{tr("Vendégként (mintha beolvasnád a QR-kódot)")}</b>
          <div className="row wrap" style={{ marginTop: 10 }}>
            {DEMO_TABLES.map((t) => (
              <a key={t.id} className="btn" href={`#/t/${t.token}`}>
                {t.label}
              </a>
            ))}
          </div>
        </div>
        <div className="card">
          <b>{tr("Személyzetként")}</b>
          <p className="muted small" style={{ margin: "4px 0 10px" }}>
            {tr("Tipp: nyisd meg a pult-nézetet egy másik fülön vagy eszközön – a rendelések élőben megjelennek.")}
          </p>
          <div className="row wrap">
            <a className="btn primary" href="#/pult">
              {tr("Pult-nézet")}
            </a>
            <a className="btn" href="#/pult/kinalat">
              {tr("Kínálat: árak, képek, akciók, kódok")}
            </a>
            <a className="btn" href="#/qr">
              {tr("QR-kódok nyomtatása")}
            </a>
            <button className="btn ghost" onClick={() => backend.reset()}>
              {tr("Demó visszaállítása")}
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
