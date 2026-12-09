// Navigáció és a bal felső „Vissza” gomb logikája. Nem a böngésző előzményeire épít (QR-ról / megosztott linkről
// érkezve nincs előző oldal), hanem minden képernyőnek rögzített szülője van.
export const CONFIRM_TEXT = {
    discard_changes: { title: "Elveted a nem mentett módosításokat?", ok: "Elvetem" },
    leave_with_cart: { title: "Kilépsz az étlapból? A kosarad megmarad, ha visszajössz.", ok: "Kilépek" },
    cancel_payment: { title: "Megszakítod a fizetést? Semmit nem terhelünk, a kosarad megmarad.", ok: "Megszakítom" },
};
const tableHash = (token, openCart = false) => `#/t/${token}${openCart ? "?kosar" : ""}`;
/** Az összevont alkalmazás kezdőnézete: a térkép (Happy Hour Detector). */
export const MAP_HASH = "#/";
/** A QR-rendelés bemutató kezdőlapja (asztal választása, pult-linkek). */
export const ORDER_HOME_HASH = "#/scan";
/** A QR-rendelés útvonalai – minden más a térképes alkalmazásé. */
export const isOrderHash = (hash) => /^#\/(scan$|t\/|barion-szimulator\/|rendeles\?|pult($|\/)|qr$)/.test(hash);
/** Mit tegyen a Vissza gomb az adott képernyőn. Mindig van biztonságos cél – legrosszabb esetben a kezdőnézet. */
export function backAction(route, ctx = {}) {
    // nyitott ablak: először azt zárjuk; ha benne nem mentett módosítás van, előbb rákérdezünk
    if (ctx.overlayOpen)
        return ctx.dirty ? { kind: "confirm", reason: "discard_changes", then: { kind: "close-overlay" } } : { kind: "close-overlay" };
    switch (route.name) {
        case "home":
        case "notfound":
            return { kind: "go", hash: MAP_HASH };
        case "table": {
            const go = { kind: "go", hash: MAP_HASH };
            return (ctx.cartCount ?? 0) > 0 ? { kind: "confirm", reason: "leave_with_cart", then: go } : go;
        }
        case "sim": {
            const hash = ctx.lastTableToken ? tableHash(ctx.lastTableToken, true) : ORDER_HOME_HASH;
            return { kind: "confirm", reason: "cancel_payment", then: { kind: "cancel-payment", hash } };
        }
        case "status":
            return { kind: "go", hash: ctx.lastTableToken ? tableHash(ctx.lastTableToken) : ORDER_HOME_HASH };
        case "bar":
            return { kind: "go", hash: ORDER_HOME_HASH };
        case "editor": {
            const go = { kind: "go", hash: "#/pult" };
            return ctx.dirty ? { kind: "confirm", reason: "discard_changes", then: go } : go;
        }
        case "qr":
        case "feedback":
        case "stats":
            return { kind: "go", hash: "#/pult" };
    }
}
export const ROUTE_TITLE = {
    home: "QR-rendelés",
    table: "Étlap",
    sim: "Fizetés",
    status: "Rendelésed",
    bar: "Pult",
    editor: "Kínálat",
    qr: "QR-kódok",
    feedback: "Visszajelzések",
    stats: "Statisztika",
    notfound: "Nem található",
};
