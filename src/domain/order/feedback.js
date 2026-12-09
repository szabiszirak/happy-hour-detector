// Vásárlói véleményezés – a vendégek írják, nem mi. A rendszer semmilyen véleményt, címkét vagy értékelést
// nem tölt fel előre; csak az jelenik meg, amit igazoltan rendelt (kifizetett és kihozott) vendégek írtak.
import { tx } from "../text";
export const FEEDBACK_RULES = {
    /** A kihozataltól számítva ennyi ideig írható. */
    windowMs: 7 * 24 * 3600000,
    /** Beküldés után ennyi ideig módosítható. */
    editMs: 24 * 3600000,
    maxTags: 5,
    tagMin: 2,
    tagMax: 24,
    commentMax: 300,
    suggestionMax: 300,
    /** Egy címke ennyi különböző rendelés után lesz nyilvános. */
    publicTagMinOrders: 2,
    latestCount: 3,
};
export const FEEDBACK_BLOCK_TEXT = {
    not_served: "Véleményt a rendelésed kihozatala után írhatsz.",
    window_closed: "Ehhez a rendeléshez már nem írható vélemény (a kihozatal után 7 napig lehetett).",
    edit_closed: "A véleményed már nem módosítható (beküldés után 24 óráig lehetett).",
};
/** Kihozva = a pult kihozottnak jelölte (részleges visszatérítés után is). */
export const servedAt = (timeline) => timeline.find((t) => t.status === "served")?.at;
/** Írhat-e (vagy módosíthat-e) véleményt a vendég ehhez a rendeléshez. null = igen. */
export function feedbackBlock(order, now, existing) {
    const at = servedAt(order.timeline);
    if (order.status !== "served" || at === undefined)
        return "not_served";
    if (existing)
        return now - existing.createdAt > FEEDBACK_RULES.editMs ? "edit_closed" : null;
    return now - at > FEEDBACK_RULES.windowMs ? "window_closed" : null;
}
/** Címke normalizálása: kisbetű, # nélkül, egy szóköz, csak betű / szám / szóköz / kötőjel. Érvénytelen → "". */
export function normalizeTag(raw) {
    const t = raw
        .trim()
        .replace(/^#+/, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLocaleLowerCase("hu");
    if (!/^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(t))
        return "";
    if (t.length < FEEDBACK_RULES.tagMin || t.length > FEEDBACK_RULES.tagMax)
        return "";
    return t;
}
/** Elérhetőség / hirdetés kiszűrése: link, domain, e-mail, telefonszám. */
export function containsContact(text) {
    const t = text.toLowerCase();
    if (/https?:\/\/|www\./.test(t))
        return true;
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(t))
        return true;
    if (/\b[a-z0-9-]{2,}\.(hu|com|net|org|io|eu|info|shop|bar|pub)\b/.test(t))
        return true;
    // telefonszám: legalább 9 számjegy egy (szóközzel, kötőjellel, zárójellel tagolt) sorozatban – egy dátum (8 jegy) még nem az
    for (const m of t.matchAll(/\+?\d[\d\s().\/-]{6,}\d/g))
        if (m[0].replace(/\D/g, "").length >= 9)
            return true;
    return false;
}
export function validateFeedbackDraft(d) {
    const errors = [];
    if (!Number.isInteger(d.rating) || d.rating < 1 || d.rating > 5)
        errors.push("Adj 1–5 csillagot.");
    const raw = Array.isArray(d.tags) ? d.tags : [];
    const tags = [];
    for (const r of raw) {
        if (typeof r !== "string")
            continue;
        const t = normalizeTag(r);
        if (!t) {
            if (r.trim())
                errors.push(tx("„{p0}”: a címke 2–24 karakter, betű, szám, szóköz vagy kötőjel.", { p0: r.trim().slice(0, 30) }));
            continue;
        }
        if (!tags.includes(t))
            tags.push(t);
    }
    if (tags.length > FEEDBACK_RULES.maxTags)
        errors.push(tx("Legfeljebb {maxTags} címkét adhatsz.", { maxTags: FEEDBACK_RULES.maxTags }));
    const comment = (d.comment ?? "").replace(/\s+/g, " ").trim();
    const suggestion = (d.suggestion ?? "").replace(/[ \t]+/g, " ").trim();
    if (comment.length > FEEDBACK_RULES.commentMax)
        errors.push(tx("A vélemény legfeljebb {commentMax} karakter.", { commentMax: FEEDBACK_RULES.commentMax }));
    if (suggestion.length > FEEDBACK_RULES.suggestionMax)
        errors.push(`A javaslat legfeljebb ${FEEDBACK_RULES.suggestionMax} karakter.`);
    if ([comment, suggestion, ...tags].some(containsContact))
        errors.push(tx("Linket, e-mail-címet vagy telefonszámot nem írhatsz bele."));
    if (errors.length)
        return { ok: false, errors: [...new Set(errors)] };
    return { ok: true, rating: d.rating, tags, ...(comment ? { comment } : {}), ...(suggestion ? { suggestion } : {}) };
}
/** Címkék gyakorisága (rendelésenként egyszer számít). */
export function tagCounts(list) {
    const m = new Map();
    for (const f of list) {
        if (f.hidden)
            continue;
        for (const t of new Set(f.tags)) {
            if (!m.has(t))
                m.set(t, new Set());
            m.get(t).add(f.id);
        }
    }
    return [...m.entries()].map(([tag, ids]) => ({ tag, count: ids.size })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "hu"));
}
/** A nyilvános összesítő. Üres listára üres összesítő – semmit nem találunk ki. */
export function summarizeFeedback(list) {
    const visible = list.filter((f) => !f.hidden);
    const distribution = [0, 0, 0, 0, 0];
    for (const f of visible)
        distribution[f.rating - 1]++;
    const sum = visible.reduce((s, f) => s + f.rating, 0);
    return {
        count: visible.length,
        average: visible.length ? Math.round((sum / visible.length) * 10) / 10 : 0,
        distribution,
        tags: tagCounts(visible).filter((t) => t.count >= FEEDBACK_RULES.publicTagMinOrders),
        latest: visible
            .filter((f) => f.comment)
            .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
            .slice(0, FEEDBACK_RULES.latestCount)
            .map((f) => ({ id: f.id, rating: f.rating, comment: f.comment, createdAt: f.createdAt })),
    };
}
/**
 * Címke-ajánlás gépelés közben: CSAK olyan címkék, amelyeket ennél a helynél MÁS vendégek már leírtak
 * (a saját rendelés nem számít) – nincs előre adott lista.
 */
export function suggestTags(list, typed, ownOrderId, already = [], max = 6) {
    const q = typed.replace(/^#+/, "").trim().toLocaleLowerCase("hu");
    return tagCounts(list.filter((f) => f.orderId !== ownOrderId))
        .filter((t) => !already.includes(t.tag) && (!q || t.tag.includes(q)))
        .slice(0, max);
}
export const formatAverage = (avg) => avg.toFixed(1).replace(".", ",");
