import { tx as ttx } from "../domain/text";
import { addDoc, deleteDoc, writeBatch, arrayRemove, arrayUnion, collection, doc, getDoc, getFirestore, increment, onSnapshot, query, runTransaction, setDoc, updateDoc, where, } from "firebase/firestore";
import { getFirebaseApp } from "./firebase";
import { migrateProfile } from "../domain/tasteProfile";
import { checkPlaceEdit, reviewClaim, validateUpload, withdrawClaim, } from "../domain/ownership";
import { decidePromotion } from "../domain/pricing";
import { parseOwnerAccount } from "../domain/account";
import { canReview, reviewId } from "../domain/reviews";
import { AVATAR_LIMITS, parseAvatarSettings, validateAvatarFile } from "../domain/avatar";
import { dataUrlToBlob, squareAvatar } from "./imagePreview";
/** A Firestore nem fogad el `undefined` mezőt – kiszűrjük mentés előtt. */
const clean = (o) => JSON.parse(JSON.stringify(o));
/**
 * Éles adatréteg Firestore-ral.
 * Gyűjtemények: places/{placeId}, reports/{reportId}, users/{uid},
 *   claims/{claimId}, owners/{placeId} (csak admin írja), promotions/{promoId}
 * Fájlok (Storage): claims/{uid}/{claimId}/… (privát igazolások), places/{placeId}/photos/… (nyilvános)
 * Jogosultságok: firestore.rules + storage.rules – a kliens itteni ellenőrzései csak a jó hibaüzenetért vannak.
 */
export class FirebaseRepo {
    constructor(db) {
        this.db = db;
        this.mode = "firebase";
        /** Az utolsó ismert kocsmáros-lista – csak a kliensoldali előellenőrzéshez. */
        this.owners = {};
        this.places = new Map();
    }
    static async create() {
        const app = await getFirebaseApp();
        return new FirebaseRepo(getFirestore(app));
    }
    subscribePlaces(cb) {
        return onSnapshot(collection(this.db, "places"), (snap) => {
            const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
            this.places = new Map(list.map((p) => [p.id, p]));
            cb(list);
        });
    }
    subscribeReports(cb) {
        // Csak az elmúlt 24 óra bejelentései – a régiek úgyis lejártak.
        const since = Date.now() - 24 * 3600 * 1000;
        const q = query(collection(this.db, "reports"), where("createdAt", ">=", since));
        return onSnapshot(q, (snap) => cb(snap.docs
            .map((d) => ({ ...d.data(), id: d.id }))
            .sort((a, b) => b.createdAt - a.createdAt)));
    }
    async savePlace(place, by) {
        const check = checkPlaceEdit(by.uid, this.places.get(place.id), place, this.owners);
        if (!check.ok)
            throw new Error(check.reason);
        const { id, ...rest } = place;
        await setDoc(doc(this.db, "places", id), clean({ ...rest, updatedAt: Date.now(), updatedBy: by.uid }));
    }
    async addReport(report) {
        await addDoc(collection(this.db, "reports"), clean(report));
    }
    async voteReport(reportId, uid, vote) {
        const ref = doc(this.db, "reports", reportId);
        await updateDoc(ref, vote === "confirm"
            ? { confirms: arrayUnion(uid), denies: arrayRemove(uid) }
            : { denies: arrayUnion(uid), confirms: arrayRemove(uid) });
    }
    async confirmDrinkPrice(placeId, drinkId, uid) {
        // A megerősítés külön mezőbe megy (confirmations.<drinkId>), így ellenőrzött helynél sem írja az itallapot.
        const ref = doc(this.db, "places", placeId);
        await runTransaction(this.db, async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists())
                return;
            const place = { ...snap.data(), id: placeId };
            const drink = place.drinks.find((d) => d.id === drinkId);
            if (!drink)
                return;
            const prev = place.confirmations?.[drinkId];
            const stale = prev && drink.updatedAt !== undefined && drink.updatedAt > prev.lastAt;
            tx.update(ref, { [`confirmations.${drinkId}`]: { count: (stale || !prev ? 0 : prev.count) + 1, lastAt: Date.now() } });
        });
        // Statisztika a felhasználónak (jelvényekhez: „Árvadász”).
        await setDoc(doc(this.db, "users", uid), { priceConfirmations: increment(1) }, { merge: true });
    }
    async getProfile(uid) {
        const snap = await getDoc(doc(this.db, "users", uid));
        return snap.exists() ? migrateProfile(snap.data().profile) : undefined;
    }
    async saveProfile(uid, profile) {
        await setDoc(doc(this.db, "users", uid), { profile }, { merge: true });
    }
    // ---- kocsmáros profil ----
    subscribeReviews(cb) {
        return onSnapshot(collection(this.db, "reviews"), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))));
    }
    async saveReview(review, by) {
        if (review.uid !== by.uid || review.id !== reviewId(review.placeId, by.uid))
            throw new Error(ttx("Csak a saját értékelésedet mentheted."));
        const check = canReview(by.uid, review.placeId, this.owners);
        if (!check.ok)
            throw new Error(check.reason);
        const { id, ...rest } = review;
        await setDoc(doc(this.db, "reviews", id), clean(rest));
    }
    async deleteReview(id, _uid) {
        await deleteDoc(doc(this.db, "reviews", id));
    }
    subscribeAvatar(uid, cb) {
        return onSnapshot(doc(this.db, "users", uid), (snap) => cb(parseAvatarSettings(snap.data()?.avatar)));
    }
    async currentAvatar(uid) {
        return parseAvatarSettings((await getDoc(doc(this.db, "users", uid))).data()?.avatar);
    }
    async setAvatar(uid, file) {
        const err = validateAvatarFile({ mime: file.type, size: file.size });
        if (err)
            throw new Error(err);
        const dataUrl = await squareAvatar(file, AVATAR_LIMITS.sizePx, 0.82);
        if (!dataUrl)
            throw new Error(ttx("Nem sikerült beolvasni a képet."));
        const blob = dataUrlToBlob(dataUrl);
        if (blob.size > AVATAR_LIMITS.maxStoredBytes)
            throw new Error(ttx("A kép túl nagy."));
        const { st, storage } = await this.storage();
        const path = `avatars/${uid}.jpg`;
        const r = st.ref(storage, path);
        await st.uploadBytes(r, blob, { contentType: "image/jpeg" });
        const url = await st.getDownloadURL(r);
        await setDoc(doc(this.db, "users", uid), { avatar: { pref: "auto", custom: { url, storagePath: path, updatedAt: Date.now() } } }, { mergeFields: ["avatar"] });
    }
    async clearAvatar(uid) {
        const cur = await this.currentAvatar(uid);
        if (cur.custom?.storagePath) {
            const { st, storage } = await this.storage();
            await st.deleteObject(st.ref(storage, cur.custom.storagePath)).catch(() => { });
        }
        await setDoc(doc(this.db, "users", uid), { avatar: { pref: cur.pref } }, { mergeFields: ["avatar"] });
    }
    async setAvatarPref(uid, pref) {
        const cur = await this.currentAvatar(uid);
        await setDoc(doc(this.db, "users", uid), { avatar: { ...cur, pref } }, { mergeFields: ["avatar"] }); // a teljes avatar-mezőt cseréli
    }
    subscribeOwnerAccount(uid, cb) {
        return onSnapshot(doc(this.db, "users", uid), (snap) => cb(parseOwnerAccount(snap.data()?.ownerAccount, uid)));
    }
    async createOwnerAccount(account) {
        const { uid, ...rest } = account;
        await setDoc(doc(this.db, "users", uid), { ownerAccount: rest }, { merge: true });
    }
    newId(kind) {
        return doc(collection(this.db, kind)).id;
    }
    subscribeOwners(cb) {
        return onSnapshot(collection(this.db, "owners"), (snap) => {
            this.owners = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
            cb(this.owners);
        });
    }
    subscribeMyClaims(uid, cb) {
        const q = query(collection(this.db, "claims"), where("uid", "==", uid));
        return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.createdAt - a.createdAt)));
    }
    async storage() {
        const app = await getFirebaseApp();
        const st = await import("firebase/storage");
        return { st, storage: st.getStorage(app) };
    }
    async uploadClaimDocument(uid, claimId, file, kind) {
        const err = validateUpload({ name: file.name, mime: file.type, size: file.size }, 0);
        if (err)
            throw new Error(err);
        const { st, storage } = await this.storage();
        const id = doc(collection(this.db, "claims")).id;
        const path = `claims/${uid}/${claimId}/${id}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
        await st.uploadBytes(st.ref(storage, path), file, { contentType: file.type });
        // Letöltési URL-t NEM tárolunk: az igazolást csak a feltöltő és az admin érheti el (storage.rules).
        return { id, kind, name: file.name, mime: file.type, size: file.size, storagePath: path, uploadedAt: Date.now() };
    }
    async submitClaim(claim) {
        const { id, ...rest } = claim;
        await setDoc(doc(this.db, "claims", id), clean(rest));
    }
    async withdrawClaim(claimId, uid) {
        const ref = doc(this.db, "claims", claimId);
        const snap = await getDoc(ref);
        if (!snap.exists())
            return;
        const next = withdrawClaim({ ...snap.data(), id: claimId }, uid, Date.now());
        await updateDoc(ref, { status: next.status, reviewedAt: next.reviewedAt });
    }
    async uploadPlaceIcon(placeId, file, by) {
        if (this.owners[placeId]?.uid !== by.uid)
            throw new Error(ttx("Ikont csak a hely ellenőrzött kocsmárosa tölthet fel."));
        if (!/^image\/(jpeg|png|webp)$/.test(file.type))
            throw new Error(ttx("Csak JPG, PNG vagy WebP kép."));
        const dataUrl = await squareAvatar(file, 128, 0.85, "#FFFFFF");
        if (!dataUrl)
            throw new Error(ttx("Nem sikerült beolvasni a képet."));
        const { st, storage } = await this.storage();
        const r = st.ref(storage, `places/${placeId}/photos/icon.jpg`);
        await st.uploadBytes(r, dataUrlToBlob(dataUrl), { contentType: "image/jpeg" });
        return st.getDownloadURL(r);
    }
    async uploadPlacePhoto(placeId, file, by) {
        if (this.owners[placeId]?.uid !== by.uid)
            throw new Error(ttx("Fotót csak a hely ellenőrzött kocsmárosa tölthet fel."));
        const { st, storage } = await this.storage();
        const id = doc(collection(this.db, "places")).id;
        const path = `places/${placeId}/photos/${id}`;
        const r = st.ref(storage, path);
        await st.uploadBytes(r, file, { contentType: file.type });
        return { id, url: await st.getDownloadURL(r), storagePath: path, addedAt: Date.now() };
    }
    // ---- „lehet, hogy bezárt” döntések (closures/{placeId}; mindenki olvassa, csak admin írja) ----
    subscribeClosureDecisions(cb) {
        return onSnapshot(collection(this.db, "closures"), (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, { ...d.data(), placeId: d.id }]))));
    }
    // ---- ár-jelzések: olvasás közvetlenül, minden írás a priceProposalFn szerverfüggvényen át ----
    subscribePriceProposals(cb) {
        const since = Date.now() - 30 * 86400000;
        return onSnapshot(query(collection(this.db, "priceProposals"), where("createdAt", ">=", since)), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))));
    }
    async proposalCall(data) {
        const app = await getFirebaseApp();
        const { getFunctions, httpsCallable } = await import("firebase/functions");
        const fn = httpsCallable(getFunctions(app, "europe-west3"), "priceProposalFn");
        return (await fn(data)).data;
    }
    submitPriceProposal(input, _by) {
        return this.proposalCall({ op: "submit", input });
    }
    votePriceProposal(id, vote, _by) {
        return this.proposalCall({ op: "vote", id, vote });
    }
    decidePriceProposal(id, accept, _by) {
        return this.proposalCall({ op: "decide", id, accept });
    }
    // ---- kiemelések ----
    subscribePromotions(user, cb) {
        const col = collection(this.db, "promotions");
        const toList = (docs) => docs.map((d) => ({ ...d.data(), id: d.id }));
        if (user.isAdmin)
            return onSnapshot(col, (snap) => cb(toList(snap.docs)));
        // A szabályok miatt két lekérdezés: a mindenkinek látható aktívak + a saját kérések.
        let active = [];
        let mine = [];
        const emit = () => cb([...new Map([...active, ...mine].map((p) => [p.id, p])).values()]);
        const u1 = onSnapshot(query(col, where("status", "==", "active")), (s) => ((active = toList(s.docs)), emit()));
        const u2 = onSnapshot(query(col, where("requestedBy", "==", user.uid)), (s) => ((mine = toList(s.docs)), emit()));
        return () => {
            u1();
            u2();
        };
    }
    async requestPromotion(promo) {
        const { id, ...rest } = promo;
        await setDoc(doc(this.db, "promotions", id), clean(rest));
    }
    async cancelPromotionRequest(promoId, _uid) {
        await deleteDoc(doc(this.db, "promotions", promoId));
    }
    reviewer(user) {
        if (!user.isAdmin)
            return undefined;
        const me = { uid: user.uid, isAdmin: true };
        return {
            label: ttx("Admin – ellenőrzés"),
            subscribePendingClaims: (cb) => onSnapshot(query(collection(this.db, "claims"), where("status", "==", "pending")), (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id })))),
            documentUrl: async (d) => {
                if (!d.storagePath)
                    return d.previewUrl;
                const { st, storage } = await this.storage();
                return st.getDownloadURL(st.ref(storage, d.storagePath));
            },
            reviewClaim: async (claimId, decision) => {
                const ref = doc(this.db, "claims", claimId);
                const snap = await getDoc(ref);
                if (!snap.exists())
                    throw new Error(ttx("Nincs ilyen igénylés."));
                const r = reviewClaim({ ...snap.data(), id: claimId }, decision, me, this.owners, Date.now());
                const batch = writeBatch(this.db);
                batch.update(ref, clean({ status: r.claim.status, reviewedAt: r.claim.reviewedAt, reviewedBy: r.claim.reviewedBy, reviewNote: r.claim.reviewNote }));
                if (r.owner)
                    batch.set(doc(this.db, "owners", r.owner.placeId), r.owner);
                await batch.commit();
            },
            decideClosure: async (placeId, status, note) => {
                await setDoc(doc(this.db, "closures", placeId), clean({ placeId, status, note, decidedAt: Date.now(), decidedBy: me.uid }));
            },
            decidePromotion: async (promoId, decision, note) => {
                const ref = doc(this.db, "promotions", promoId);
                const snap = await getDoc(ref);
                if (!snap.exists())
                    throw new Error(ttx("Nincs ilyen kérés."));
                const next = decidePromotion({ ...snap.data(), id: promoId }, decision, me, Date.now(), note);
                await updateDoc(ref, clean({ status: next.status, activatedAt: next.activatedAt, activatedBy: next.activatedBy, reviewNote: next.reviewNote }));
            },
        };
    }
}
