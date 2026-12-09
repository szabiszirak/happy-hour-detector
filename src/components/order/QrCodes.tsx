// Asztali QR-kódok nyomtatáshoz. Élesben a tokeneket a szerver generálja, és csak a lenyomatukat tárolja;
// újragenerálásnál a régi kódok azonnal érvénytelenek lesznek.
import { t as tr } from "../../i18n";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { TopBar } from "./TopBar";
import { DEMO_TABLES, DEMO_VENUE } from "../../data/order/demoSeed";
import { tableUrl } from "../../domain/order/tableToken";
import { backAction } from "../../domain/order/navigation";
import { usePerformBack } from "./nav";

export function QrCodes() {
  const [imgs, setImgs] = useState<Record<string, string>>({});
  const performBack = usePerformBack();
  const base = `${location.origin}${location.pathname}`;
  useEffect(() => {
    Promise.all(
      DEMO_TABLES.map(async (t) => [t.id, await QRCode.toDataURL(tableUrl(base, t.token), { margin: 1, width: 320, errorCorrectionLevel: "M" })] as const),
    ).then((pairs) => setImgs(Object.fromEntries(pairs)));
  }, [base]);
  return (
    <>
      <TopBar title={tr("QR-kódok")} sub={DEMO_VENUE.name} onBack={() => performBack(backAction({ name: "qr" }))} right={<button className="btn no-print" onClick={() => window.print()}>{tr("Nyomtatás")}</button>} />
      <main>
        <div className="qr-grid">
          {DEMO_TABLES.map((t) => (
            <div className="card qr" key={t.id}>
              {imgs[t.id] ? <img src={imgs[t.id]} alt={tr("QR-kód: {label}", { label: t.label })} /> : <div className="muted">…</div>}
              <div style={{ fontWeight: 700, marginTop: 6 }}>{t.label}</div>
              <div className="muted small">{tr("Olvasd be, rendelj és fizess a telefonodról")}</div>
              <a className="small no-print" href={`#/t/${t.token}`}>
                {tr("megnyitás")}
              </a>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
