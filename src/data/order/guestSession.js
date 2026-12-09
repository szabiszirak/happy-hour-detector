// A vendég böngészőfülének állapota (sessionStorage): utolsó asztal, asztalonkénti kosár, folyamatban lévő fizetés.
// Minden hozzáférés hibatűrő: privát módban / tiltott tárnál a demó memóriában működik tovább.
const mem = new Map();
function get(k) {
    try {
        return sessionStorage.getItem(k) ?? mem.get(k) ?? null;
    }
    catch {
        return mem.get(k) ?? null;
    }
}
function set(k, v) {
    if (v === null)
        mem.delete(k);
    else
        mem.set(k, v);
    try {
        if (v === null)
            sessionStorage.removeItem(k);
        else
            sessionStorage.setItem(k, v);
    }
    catch {
        /* marad a memóriában */
    }
}
export const guestSession = {
    lastTable: () => get("sas.lastTable"),
    setLastTable: (token) => set("sas.lastTable", token),
    cartRaw: (token) => get(`sas.cart.${token}`),
    setCartRaw: (token, raw) => set(`sas.cart.${token}`, raw),
    /** A vendég rendelései ennél az asztalnál, ebben a böngészőfülben (legújabb elöl, max. 10). */
    orders: (token) => {
        try {
            const x = JSON.parse(get(`sas.orders.${token}`) ?? "[]");
            return Array.isArray(x) ? x.filter((v) => typeof v === "string").slice(0, 10) : [];
        }
        catch {
            return [];
        }
    },
    addOrder: (token, orderId) => {
        const list = guestSession.orders(token).filter((x) => x !== orderId);
        set(`sas.orders.${token}`, JSON.stringify([orderId, ...list].slice(0, 10)));
    },
    /** Egyszeri üzenetek az étlapnak (pl. az állapotoldali ismétlés kihagyott tételei). */
    takeNotices: (token) => {
        const raw = get(`sas.notice.${token}`);
        set(`sas.notice.${token}`, null);
        try {
            const x = JSON.parse(raw ?? "[]");
            return Array.isArray(x) ? x.filter((v) => typeof v === "string") : [];
        }
        catch {
            return [];
        }
    },
    putNotices: (token, list) => set(`sas.notice.${token}`, list.length ? JSON.stringify(list) : null),
    /** A fizetés alatt álló rendelés (a fizetési oldalról visszalépéshez). */
    pendingOrder: () => get("sas.pendingOrder"),
    setPendingOrder: (orderId) => set("sas.pendingOrder", orderId),
};
