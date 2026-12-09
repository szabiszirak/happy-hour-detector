// Fiókok és szerepkörök: vendég fiók / kocsmáros fiók.
// Egy személy (egy Google-fiók) mindkettőt használhatja, fiókváltással. A kocsmáros fiók önmagában
// semmilyen jogot nem ad a helyekhez: szerkeszteni és kiemelést kérni csak az admin által ellenőrzött
// igénylés után lehet (owners/{placeId}), és csak kocsmáros fiókban.
import { tx } from "./text";
import { validateEmail } from "./businessId";
export const ACCOUNT_MODE_LABELS = {
    guest: "Vendég fiók",
    owner: "Kocsmáros fiók",
};
export function validateOwnerAccountDraft(d) {
    const e = {};
    const email = validateEmail(d.contactEmail);
    if (!email.ok)
        e.contactEmail = email.error;
    if (!d.acceptTerms)
        e.acceptTerms = tx("A kocsmárosi feltételek elfogadása kötelező.");
    return e;
}
export function buildOwnerAccount(d, uid, now) {
    const errors = validateOwnerAccountDraft(d);
    if (Object.keys(errors).length)
        throw new Error(Object.values(errors)[0]);
    const email = validateEmail(d.contactEmail);
    return { uid, contactEmail: email.normalized, termsAcceptedAt: now, createdAt: now };
}
/** Érvényes, tárolt kocsmáros fiók-e (régi / hibás adatnál undefined). */
export function parseOwnerAccount(raw, uid) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const r = raw;
    if (typeof r.contactEmail !== "string" || typeof r.termsAcceptedAt !== "number")
        return undefined;
    return { uid, contactEmail: r.contactEmail, termsAcceptedAt: r.termsAcceptedAt, createdAt: r.createdAt ?? r.termsAcceptedAt };
}
/** Eltárolt aktív fiók beolvasása (ismeretlen érték → vendég). */
export function parseAccountMode(raw) {
    return raw === "owner" ? "owner" : "guest";
}
export function capabilities(mode, uid, account, owners) {
    const isOwnerMode = mode === "owner";
    const managed = isOwnerMode ? Object.values(owners).filter((o) => o.uid === uid).map((o) => o.placeId) : [];
    return {
        mode,
        hasOwnerAccount: !!account,
        canClaim: isOwnerMode && !!account,
        canOpenOwnerDashboard: isOwnerMode,
        managedPlaceIds: managed,
    };
}
/** Kezelheti-e a hely kocsmáros-adatait (nyitvatartás, HH, itallap, fotók): csak kocsmáros fiókban, csak ellenőrzés után. */
export function canManagePlace(mode, uid, placeId, owners) {
    return mode === "owner" && owners[placeId]?.uid === uid;
}
/**
 * Szerkesztés gomb: gazdátlan helyet bárki szerkeszthet (Waze-elv, bármelyik fiókból);
 * ellenőrzött helyet csak a kocsmárosa, kocsmáros fiókból.
 */
export function canEditPlaceAs(mode, uid, placeId, owners) {
    return !owners[placeId] || canManagePlace(mode, uid, placeId, owners);
}
/** Ital-kiemelést kérhet-e ehhez a helyhez. */
export function canRequestPromotionAs(mode, uid, placeId, owners) {
    return canManagePlace(mode, uid, placeId, owners);
}
export function claimButtonState(mode, uid, account, placeId, myClaims, owners) {
    if (mode !== "owner")
        return "hidden";
    const owner = owners[placeId];
    if (owner)
        return owner.uid === uid ? "mine" : "taken";
    if (!account)
        return "needs-account";
    const mine = myClaims.filter((c) => c.uid === uid && c.placeId === placeId).sort((a, b) => b.createdAt - a.createdAt);
    if (mine.some((c) => c.status === "pending"))
        return "pending";
    if (mine[0]?.status === "rejected")
        return "retry";
    return "claim";
}
export function ownerDashboardState(uid, account, myClaims, owners) {
    if (!account)
        return "no-account";
    if (Object.values(owners).some((o) => o.uid === uid))
        return "active";
    if (myClaims.some((c) => c.uid === uid && c.status === "pending"))
        return "pending";
    return "pick-place";
}
