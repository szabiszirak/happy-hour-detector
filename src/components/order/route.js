// Egyszerű hash-útválasztó (GitHub Pages / Firebase Hosting alkönyvtárban is működik).
import { useEffect, useState } from "react";
import { parseTableToken } from "../../domain/order/tableToken";
const EDITOR_TABS = { "": "menu", etlap: "menu", akciok: "posts", kodok: "codes", valasztok: "chips" };
export function parseRoute(hash) {
    const h = hash || "";
    if (h === "#/scan")
        return { name: "home" };
    const token = parseTableToken(h);
    if (token)
        return /\?kosar$/.test(h) ? { name: "table", token, openCart: true } : { name: "table", token };
    if (h.startsWith("#/t/"))
        return { name: "notfound" };
    const sim = h.match(/^#\/barion-szimulator\/([0-9a-f]{32})$/);
    if (sim)
        return { name: "sim", paymentId: sim[1] };
    const st = h.match(/^#\/rendeles\?(.*)$/);
    if (st) {
        const orderId = new URLSearchParams(st[1]).get("order");
        if (orderId && /^[A-Za-z0-9_]{3,80}$/.test(orderId))
            return { name: "status", orderId };
    }
    if (h === "#/pult")
        return { name: "bar" };
    if (h === "#/pult/visszajelzesek")
        return { name: "feedback" };
    if (h === "#/pult/statisztika")
        return { name: "stats" };
    const ed = h.match(/^#\/pult\/kinalat(?:\/([a-z]*))?$/);
    if (ed && (ed[1] ?? "") in EDITOR_TABS)
        return { name: "editor", tab: EDITOR_TABS[ed[1] ?? ""] };
    if (h === "#/qr")
        return { name: "qr" };
    return { name: "notfound" };
}
export function useRoute() {
    const [route, setRoute] = useState(() => parseRoute(location.hash));
    useEffect(() => {
        const on = () => {
            setRoute(parseRoute(location.hash));
            document.querySelector(".sas")?.scrollTo(0, 0);
        };
        window.addEventListener("hashchange", on);
        return () => window.removeEventListener("hashchange", on);
    }, []);
    return route;
}
export const go = (hash) => {
    location.hash = hash;
};
