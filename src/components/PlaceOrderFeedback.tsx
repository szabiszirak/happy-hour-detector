// A térképes adatlapon: a helyhez kötött QR-rendelési hely vásárlói véleményei (csak igazoltan rendelt vendégektől).
// Ha a hely nem használja a QR-rendelést, semmi nem jelenik meg – nem találunk ki véleményt.
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { FeedbackSummaryView } from "./order/FeedbackSummary";
import { getPlaceFeedback, type PlaceFeedback } from "../domain/order/service";

export function PlaceOrderFeedback({ placeId }: { placeId: string }) {
  const order = useOrderBackend();
  const [list, setList] = useState<PlaceFeedback[]>([]);
  useEffect(() => {
    if (!order) return;
    let alive = true;
    getPlaceFeedback(order.backend.deps, placeId).then((x) => alive && setList(x));
    return () => {
      alive = false;
    };
  }, [order, placeId]);
  if (!list.length) return null;
  return (
    <section className="order-feedback">
      <h3 className="sec">{t("Vendégek véleménye rendelés után")}</h3>
      {list.map((v) => (
        <div key={v.venueId}>
          {list.length > 1 && <div className="muted small">{v.venueName}</div>}
          <FeedbackSummaryView summary={v.summary} emptyText={t("Itt már lehet QR-kóddal rendelni – még nincs vélemény.")} />
        </div>
      ))}
    </section>
  );
}
