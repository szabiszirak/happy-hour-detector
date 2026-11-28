// A vendég böngészőfülének állapota (sessionStorage): utolsó asztal, asztalonkénti kosár, folyamatban lévő fizetés.
// Minden hozzáférés hibatűrő: privát módban / tiltott tárnál a demó memóriában működik tovább.
const mem = new Map<string, string>();

function get(k: string): string | null {
  try {
    return sessionStorage.getItem(k) ?? mem.get(k) ?? null;
  } catch {
    return mem.get(k) ?? null;
  }
}
function set(k: string, v: string | null) {
  if (v === null) mem.delete(k);
  else mem.set(k, v);
  try {
    if (v === null) sessionStorage.removeItem(k);
    else sessionStorage.setItem(k, v);
  } catch {
    /* marad a memóriában */
  }
}

export const guestSession = {
  lastTable: () => get("sas.lastTable"),
  setLastTable: (token: string) => set("sas.lastTable", token),
  cartRaw: (token: string) => get(`sas.cart.${token}`),
  setCartRaw: (token: string, raw: string | null) => set(`sas.cart.${token}`, raw),
  /** A vendég rendelései ennél az asztalnál, ebben a böngészőfülben (legújabb elöl, max. 10). */
  orders: (token: string): string[] => {
    try {
      const x = JSON.parse(get(`sas.orders.${token}`) ?? "[]") as unknown;
      return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string").slice(0, 10) : [];
    } catch {
      return [];
    }
  },
  addOrder: (token: string, orderId: string) => {
    const list = guestSession.orders(token).filter((x) => x !== orderId);
    set(`sas.orders.${token}`, JSON.stringify([orderId, ...list].slice(0, 10)));
  },
  /** Egyszeri üzenetek az étlapnak (pl. az állapotoldali ismétlés kihagyott tételei). */
  takeNotices: (token: string): string[] => {
    const raw = get(`sas.notice.${token}`);
    set(`sas.notice.${token}`, null);
    try {
      const x = JSON.parse(raw ?? "[]") as unknown;
      return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : [];
    } catch {
      return [];
    }
  },
  putNotices: (token: string, list: string[]) => set(`sas.notice.${token}`, list.length ? JSON.stringify(list) : null),
  /** A fizetés alatt álló rendelés (a fizetési oldalról visszalépéshez). */
  pendingOrder: () => get("sas.pendingOrder"),
  setPendingOrder: (orderId: string | null) => set("sas.pendingOrder", orderId),
};
