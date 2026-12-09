// Kocsmáros profil: hely-igénylés („Ez az én helyem”), hitelesítés, jogosultságok.
// A szabályok itt tiszta függvények; ugyanezt a firestore.rules / storage.rules a szerveren is kikényszeríti,
// így kliensoldalról senki nem tudja magát hitelesíteni.
import { tx } from "./text";
import { validateCompanyReg, validatePhone, validateTaxNumber } from "./businessId";
export const CLAIM_STATUS_LABELS = {
    pending: "Függőben",
    verified: "Ellenőrzött",
    rejected: "Elutasítva",
    withdrawn: "Visszavonva",
};
export const CLAIM_ROLE_LABELS = { owner: "Tulajdonos", manager: "Üzletvezető" };
export const DOC_KIND_LABELS = {
    storefront: "Helyszíni fotó (bejárat / cégtábla)",
    receipt: "Blokk vagy számla a hely nevével",
    registry: "Cégkivonat / vállalkozói igazolás",
    other: "Egyéb",
};
// ---------- feltöltések ----------
export const UPLOAD_LIMITS = {
    maxFiles: 5,
    maxBytes: 5 * 1024 * 1024,
    mimes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
};
/** Az igazolások a döntés után ennyi nappal törlődnek. */
export const DOC_RETENTION_DAYS = 30;
export function validateUpload(file, existingCount) {
    if (existingCount >= UPLOAD_LIMITS.maxFiles)
        return tx("Legfeljebb {maxFiles} fájl tölthető fel.", { maxFiles: UPLOAD_LIMITS.maxFiles });
    if (!UPLOAD_LIMITS.mimes.includes(file.mime))
        return tx("Csak JPG, PNG, WebP kép vagy PDF tölthető fel.");
    if (file.size > UPLOAD_LIMITS.maxBytes)
        return tx("A fájl legfeljebb 5 MB lehet.");
    if (file.size === 0)
        return tx("Üres fájl.");
    return null;
}
export const EMPTY_DRAFT = {
    role: "",
    businessName: "",
    taxNumber: "",
    companyReg: "",
    contactName: "",
    phone: "",
    documents: [],
    consent: false,
};
/** Az igazolások minimuma: legalább 1 helyszíni fotó, és legalább 1 blokk/számla vagy cégkivonat. */
export function documentsError(docs) {
    const has = (k) => docs.some((d) => d.kind === k);
    if (!has("storefront"))
        return tx("Tölts fel legalább egy helyszíni fotót (bejárat vagy cégtábla).");
    if (!has("receipt") && !has("registry"))
        return tx("Kell egy blokk/számla a hely nevével vagy egy cégkivonat is.");
    return null;
}
export function validateClaimDraft(d) {
    const e = {};
    if (!d.role)
        e.role = tx("Válaszd ki, milyen minőségben igényled.");
    if (d.businessName.trim().length < 2)
        e.businessName = tx("Add meg a vállalkozás nevét.");
    const tax = validateTaxNumber(d.taxNumber);
    if (!tax.ok)
        e.taxNumber = tax.error;
    if (d.companyReg.trim()) {
        const reg = validateCompanyReg(d.companyReg);
        if (!reg.ok)
            e.companyReg = reg.error;
    }
    if (d.contactName.trim().length < 3)
        e.contactName = tx("Add meg a kapcsolattartó nevét.");
    const phone = validatePhone(d.phone);
    if (!phone.ok)
        e.phone = phone.error;
    const docErr = documentsError(d.documents);
    if (docErr)
        e.documents = docErr;
    if (!d.consent)
        e.consent = tx("A nyilatkozat elfogadása kötelező.");
    return e;
}
/** Igényelheti-e a felhasználó ezt a helyet most. */
export function canSubmitClaim(uid, placeId, claims, owners) {
    const owner = owners[placeId];
    if (owner?.uid === uid)
        return { ok: false, reason: tx("Ez már a te ellenőrzött helyed.") };
    if (owner)
        return { ok: false, reason: tx("Ennek a helynek már van ellenőrzött kocsmárosa. Ha vitatod, írj nekünk.") };
    if (claims.some((c) => c.uid === uid && c.placeId === placeId && c.status === "pending"))
        return { ok: false, reason: tx("Erre a helyre már van függőben lévő igénylésed.") };
    return { ok: true };
}
/** Beküldhető igénylés a piszkozatból – mindig `pending` állapotban, ellenőrzési mezők nélkül. */
export function buildClaim(draft, user, place, id, now) {
    const errors = validateClaimDraft(draft);
    if (Object.keys(errors).length)
        throw new Error(Object.values(errors)[0]);
    const tax = validateTaxNumber(draft.taxNumber);
    const phone = validatePhone(draft.phone);
    const reg = draft.companyReg.trim() ? validateCompanyReg(draft.companyReg).normalized : undefined;
    const claim = {
        id,
        placeId: place.id,
        placeName: place.name,
        uid: user.uid,
        userName: user.displayName,
        role: draft.role,
        businessName: draft.businessName.trim(),
        taxNumber: tax.normalized,
        contactName: draft.contactName.trim(),
        phone: phone.normalized,
        documents: draft.documents,
        status: "pending",
        createdAt: now,
    };
    if (place.googlePlaceId)
        claim.googlePlaceId = place.googlePlaceId;
    if (reg)
        claim.companyReg = reg;
    return claim;
}
/** A felhasználó visszavonhatja a saját, még függő igénylését. */
export function withdrawClaim(claim, uid, now) {
    if (claim.uid !== uid)
        throw new Error(tx("Csak a saját igénylésed vonhatod vissza."));
    if (claim.status !== "pending")
        throw new Error(tx("Csak függő igénylés vonható vissza."));
    return { ...claim, status: "withdrawn", reviewedAt: now };
}
/**
 * Admin döntés egy igénylésről. Csak admin, csak függő igénylésnél.
 * Jóváhagyáskor létrejön a PlaceOwner bejegyzés (owners/{placeId}).
 */
export function reviewClaim(claim, decision, reviewer, owners, now) {
    if (!reviewer.isAdmin)
        throw new Error(tx("Igénylést csak admin bírálhat el."));
    if (reviewer.uid === claim.uid)
        throw new Error(tx("A saját igénylésedet nem bírálhatod el."));
    if (claim.status !== "pending")
        throw new Error(tx("Ez az igénylés már el van bírálva."));
    const base = { ...claim, reviewedAt: now, reviewedBy: reviewer.uid };
    if (decision.action === "reject") {
        if (!decision.note.trim())
            throw new Error(tx("Elutasításnál add meg az okát."));
        return { claim: { ...base, status: "rejected", reviewNote: decision.note.trim() } };
    }
    const existing = owners[claim.placeId];
    if (existing && existing.uid !== claim.uid)
        throw new Error(tx("Ennek a helynek már van ellenőrzött kocsmárosa."));
    return {
        claim: { ...base, status: "verified" },
        owner: { placeId: claim.placeId, uid: claim.uid, claimId: claim.id, businessName: claim.businessName, verifiedAt: now },
    };
}
/** Az igazolások törölhetők-e már (a döntés után DOC_RETENTION_DAYS nappal). */
export function documentsExpired(claim, now) {
    return claim.status !== "pending" && claim.reviewedAt !== undefined && now - claim.reviewedAt > DOC_RETENTION_DAYS * 86400000;
}
// ---------- jogosultság a hely adataihoz ----------
export function isVerifiedOwner(uid, placeId, owners) {
    return owners[placeId]?.uid === uid;
}
/** Ellenőrzött helynél ezeket csak a kocsmáros módosíthatja (a közösség bejelentéssel jelezhet). */
export const OWNER_ONLY_FIELDS = ["name", "address", "info", "drinks", "hiddenDrinkIds", "websiteReviewedAt", "happyHours", "photos", "description"];
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Mely kocsmáros-mezőket érinti a módosítás. */
export function ownerOnlyChanges(before, after) {
    return OWNER_ONLY_FIELDS.filter((f) => !same(before[f], after[f]));
}
/** Szerkesztheti-e a felhasználó a hely kocsmáros-mezőit. Gazdátlan helynél mindenki (Waze-elv). */
export function canEditPlaceDetails(uid, placeId, owners) {
    const owner = owners[placeId];
    return !owner || owner.uid === uid;
}
/** Elmenthető-e a módosítás ennek a felhasználónak (a LocalRepo és a firestore.rules ugyanezt nézi). */
export function checkPlaceEdit(uid, before, after, owners) {
    if (!before || canEditPlaceDetails(uid, after.id, owners)) {
        if (before && !same(before.sponsored, after.sponsored))
            return { ok: false, reason: tx("A kiemelést csak admin állíthatja.") };
        return { ok: true };
    }
    const touched = ownerOnlyChanges(before, after);
    if (touched.length)
        return { ok: false, reason: tx("Ezt a helyet ellenőrzött kocsmáros kezeli – jelezz bejelentéssel.") };
    return { ok: true };
}
// ---------- közösségi ármegerősítés (a kocsmáros adatait nem írja) ----------
/** „Még mindig ennyi?” – a megerősítés külön mezőbe kerül; régi, italba írt értékekkel összevonva. */
export function drinkConfirmation(place, drink) {
    const raw = place.confirmations?.[drink.id];
    // az ár módosítása óta adott megerősítések számítanak csak
    const c = raw && !(drink.updatedAt !== undefined && drink.updatedAt > raw.lastAt) ? raw : undefined;
    const legacyAt = drink.lastConfirmedAt;
    const lastAt = Math.max(c?.lastAt ?? 0, legacyAt ?? 0) || undefined;
    return { count: (c?.count ?? 0) + (drink.confirmCount ?? 0), lastAt };
}
/** Megerősítés hozzáadása. Ha az ár azóta változott (updatedAt újabb), a régi megerősítések nem számítanak. */
export function addConfirmation(place, drinkId, now) {
    const drink = place.drinks.find((d) => d.id === drinkId);
    if (!drink)
        return place;
    const prev = place.confirmations?.[drinkId];
    const stale = prev && drink.updatedAt !== undefined && drink.updatedAt > prev.lastAt;
    const count = (stale || !prev ? 0 : prev.count) + 1;
    return { ...place, confirmations: { ...(place.confirmations ?? {}), [drinkId]: { count, lastAt: now } } };
}
