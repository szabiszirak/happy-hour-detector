import { tx } from "./text";
/** Egy bejelentés ennyi ideig él („ma csak 700” holnapra már nem igaz). */
export const REPORT_TTL_MS = 12 * 60 * 60 * 1000;
export function reportStatus(r, now) {
    if (now >= r.expiresAt)
        return "expired";
    const net = r.confirms.length - r.denies.length;
    if (r.denies.length >= 2 && net < 0)
        return "disputed";
    if (r.confirms.length >= 2 && net > 0)
        return "confirmed";
    return "fresh";
}
export const REPORT_STATUS_LABELS = {
    fresh: "Friss",
    confirmed: "Megerősítve",
    disputed: "Vitatott",
    expired: "Lejárt",
};
/** Szavazás: egy felhasználó vagy megerősít, vagy cáfol – a kettő kizárja egymást. */
export function applyVote(r, uid, vote) {
    const confirms = r.confirms.filter((u) => u !== uid);
    const denies = r.denies.filter((u) => u !== uid);
    if (vote === "confirm")
        confirms.push(uid);
    else
        denies.push(uid);
    return { ...r, confirms, denies };
}
export function timeAgo(ts, now) {
    const min = Math.max(0, Math.round((now - ts) / 60000));
    if (min < 1)
        return tx("most");
    if (min < 60)
        return tx("{min} perce", { min });
    const h = Math.round(min / 60);
    if (h < 24)
        return tx("{h} órája", { h });
    return tx("{d} napja", { d: Math.round(h / 24) });
}
/** Ár kiszedése a szövegből: „ma csak 700 forint az arany ászok” → 700. */
export function extractPrice(text) {
    const m = text.match(/(\d{3,5})\s*(ft|forint|huf)?/i);
    if (!m)
        return undefined;
    const n = Number(m[1]);
    return n >= 100 && n <= 20000 ? n : undefined;
}
