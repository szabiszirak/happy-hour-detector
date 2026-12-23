// A Kocsmák lista tetején (csak a bemutatóban): a kitalált „Demó Kocsma”, ahol a QR-rendelés és a vásárlói
// vélemények kipróbálhatók. Nem valódi hely, és nem kerül a térképre.
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { FeedbackSummaryView } from "./order/FeedbackSummary";
import { DEMO_TABLES } from "../data/order/demoSeed";
import { getVenueFeedback } from "../domain/order/service";
import { listVenueCoupons } from "../domain/order/couponService";
import type { CouponCard } from "../domain/order/coupons";
import { guestDeviceId } from "../data/order/guestDevice";
import { CouponCards } from "./CouponList";
import type { FeedbackSummary } from "../domain/order/feedback";

export function DemoOrderCard() {
  const order = useOrderBackend();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [coupons, setCoupons] = useState<CouponCard[]>([]);
  const [tick, setTick] = useState(0);
  const venue = order?.backend.store.data.venues.find((v) => v.demo && !v.hhdPlaceId);
  useEffect(() => {
    if (!order || !venue) return;
    let alive = true;
    getVenueFeedback(order.backend.deps, venue.id).then((s) => alive && setSummary(s));
    return () => {
      alive = false;
    };
  }, [order, venue?.id]);
  useEffect(() => {
    if (!order || !venue) return;
    let alive = true;
    listVenueCoupons(order.backend.deps, venue.id, guestDeviceId()).then((c) => alive && setCoupons(c));
    return () => {
      alive = false;
    };
  }, [order, venue?.id, order?.version, tick]);
  if (!order || !venue) return null;
  return (
    <div className="demo-order-card">
      <div className="demo-order-head">
        <span className="demo-order-badge">{t("DEMÓ · kitalált hely")}</span>
        <b>{venue.name}</b>
        <span className="muted small">{t("QR-rendelés az asztaltól + vásárlói vélemények")}</span>
      </div>
      {summary && <FeedbackSummaryView summary={summary} emptyText={t("Még nincs vélemény – rendelj egyet a demóban, és írd meg te az elsőt.")} compact={!open} />}
      {coupons.length > 0 && (
        <div className="demo-coupons">
          <div className="muted small">{t("Kuponok – a pultnál beváltva (a pultot a „Pult és kínálat” gombbal nyithatod meg):")}</div>
          <CouponCards cards={coupons} venueId={venue.id} backend={order.backend} version={order.version} onChanged={() => setTick((x) => x + 1)} />
        </div>
      )}
      <div className="demo-order-actions">
        <a className="btn primary" href={`#/t/${DEMO_TABLES[0].token}`}>
          {t("Rendelés (1-es asztal)")}
        </a>
        <a className="btn" href="#/scan">
          {t("Pult és kínálat")}
        </a>
        {summary && summary.count > 0 && (
          <button className="btn ghost" onClick={() => setOpen(!open)}>
            {open ? "Kevesebb" : t("Minden vélemény")}
          </button>
        )}
      </div>
    </div>
  );
}
