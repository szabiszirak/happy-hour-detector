// A térképes adatlapon: a helyhez kötött (valódi, nem demó) rendelési hely nyilvános kuponjai.
// Ha a hely nem hirdet kupont, semmi nem jelenik meg – valódi helyhez nem találunk ki kupont.
import { t } from "../i18n";
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { guestDeviceId } from "../data/order/guestDevice";
import { listPlaceCoupons, type VenueCoupons } from "../domain/order/couponService";
import { CouponCards } from "./CouponList";

export function PlaceCoupons({ placeId }: { placeId: string }) {
  const order = useOrderBackend();
  const [list, setList] = useState<VenueCoupons[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!order) return;
    let alive = true;
    listPlaceCoupons(order.backend.deps, placeId, guestDeviceId()).then((x) => alive && setList(x));
    return () => {
      alive = false;
    };
  }, [order, placeId, tick]);
  if (!order || !list.length) return null;
  return (
    <section className="place-coupons">
      <h3 className="sec">{t("🎟️ Kuponok")}</h3>
      {list.map((v) => (
        <CouponCards key={v.venueId} cards={v.coupons} venueId={v.venueId} backend={order.backend} version={order.version} onChanged={() => setTick((x) => x + 1)} />
      ))}
    </section>
  );
}
