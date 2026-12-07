// A helyekhez kötött QR-rendelési étlapok italai (helyazonosító → italok). Az étlap változásakor frissül,
// így a pulton átírt ár a térképen is azonnal látszik.
import { useEffect, useState } from "react";
import { useOrderBackend } from "./order/OrderApp";
import { getLinkedMenuDrinks } from "../domain/order/service";
import type { Drink } from "../domain/types";

const EMPTY: Record<string, Drink[]> = {};

export function useLinkedMenuDrinks(): Record<string, Drink[]> {
  const order = useOrderBackend();
  const [byPlace, setByPlace] = useState<Record<string, Drink[]>>(EMPTY);
  useEffect(() => {
    if (!order) return;
    let alive = true;
    getLinkedMenuDrinks(order.backend.deps)
      .then((x) => alive && setByPlace(Object.keys(x).length ? x : EMPTY))
      .catch(() => alive && setByPlace(EMPTY));
    return () => {
      alive = false;
    };
  }, [order, order?.version]);
  return byPlace;
}
