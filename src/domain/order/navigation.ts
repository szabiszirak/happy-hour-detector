// Navigáció és a bal felső „Vissza” gomb logikája. Nem a böngésző előzményeire épít (QR-ról / megosztott linkről
// érkezve nincs előző oldal), hanem minden képernyőnek rögzített szülője van.

export type Route =
  | { name: "home" }
  | { name: "table"; token: string; openCart?: boolean }
  | { name: "sim"; paymentId: string }
  | { name: "status"; orderId: string }
  | { name: "bar" }
  | { name: "editor"; tab?: EditorTab }
  | { name: "qr" }
  | { name: "feedback" }
  | { name: "stats" }
  | { name: "notfound" };

export type EditorTab = "menu" | "posts" | "codes" | "chips";

export interface BackContext {
  /** Nyitva van-e ablak (kosár, elutasítás, kép-előnézet…) – először azt zárjuk. */
  overlayOpen?: boolean;
  /** Van-e nem mentett módosítás (szerkesztő) – rákérdezünk. */
  dirty?: boolean;
  /** Tételek száma a kosárban (első lépésről kilépéskor rákérdezünk; a kosár megmarad). */
  cartCount?: number;
  /** A vendég utoljára használt asztala (fizetésből / állapotoldalról ide térünk vissza). */
  lastTableToken?: string | null;
}

export type BackAction =
  | { kind: "close-overlay" }
  | { kind: "go"; hash: string }
  | { kind: "cancel-payment"; hash: string }
  | { kind: "confirm"; reason: "discard_changes" | "leave_with_cart" | "cancel_payment"; then: Exclude<BackAction, { kind: "confirm" }> };

export const CONFIRM_TEXT: Record<Extract<BackAction, { kind: "confirm" }>["reason"], { title: string; ok: string }> = {
  discard_changes: { title: "Elveted a nem mentett módosításokat?", ok: "Elvetem" },
  leave_with_cart: { title: "Kilépsz az étlapból? A kosarad megmarad, ha visszajössz.", ok: "Kilépek" },
  cancel_payment: { title: "Megszakítod a fizetést? Semmit nem terhelünk, a kosarad megmarad.", ok: "Megszakítom" },
};

const tableHash = (token: string, openCart = false) => `#/t/${token}${openCart ? "?kosar" : ""}`;

/** Az összevont alkalmazás kezdőnézete: a térkép (Happy Hour Detector). */
export const MAP_HASH = "#/";
/** A QR-rendelés bemutató kezdőlapja (asztal választása, pult-linkek). */
export const ORDER_HOME_HASH = "#/scan";

/** A QR-rendelés útvonalai – minden más a térképes alkalmazásé. */
export const isOrderHash = (hash: string) => /^#\/(scan$|t\/|barion-szimulator\/|rendeles\?|pult($|\/)|qr$)/.test(hash);

/** Mit tegyen a Vissza gomb az adott képernyőn. Mindig van biztonságos cél – legrosszabb esetben a kezdőnézet. */
export function backAction(route: Route, ctx: BackContext = {}): BackAction {
  // nyitott ablak: először azt zárjuk; ha benne nem mentett módosítás van, előbb rákérdezünk
  if (ctx.overlayOpen) return ctx.dirty ? { kind: "confirm", reason: "discard_changes", then: { kind: "close-overlay" } } : { kind: "close-overlay" };
  switch (route.name) {
    case "home":
    case "notfound":
      return { kind: "go", hash: MAP_HASH };
    case "table": {
      const go = { kind: "go" as const, hash: MAP_HASH };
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
      const go = { kind: "go" as const, hash: "#/pult" };
      return ctx.dirty ? { kind: "confirm", reason: "discard_changes", then: go } : go;
    }
    case "qr":
    case "feedback":
    case "stats":
      return { kind: "go", hash: "#/pult" };
  }
}

export const ROUTE_TITLE: Record<Route["name"], string> = {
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
