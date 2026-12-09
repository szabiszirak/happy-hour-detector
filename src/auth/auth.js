import { getFirebaseApp, isFirebaseConfigured } from "../data/firebase";
const DEMO_KEY = "hhd.demo.user";
/** Demó belépés: nincs valódi Google-fiók, a felhasználó a böngészőben tárolódik. */
class DemoAuth {
    constructor() {
        this.mode = "demo";
        this.user = null;
        this.subs = new Set();
        try {
            const raw = localStorage.getItem(DEMO_KEY);
            this.user = raw ? JSON.parse(raw) : null;
        }
        catch {
            this.user = null;
        }
    }
    set(u) {
        this.user = u;
        try {
            if (u)
                localStorage.setItem(DEMO_KEY, JSON.stringify(u));
            else
                localStorage.removeItem(DEMO_KEY);
        }
        catch {
            /* nincs tároló */
        }
        this.subs.forEach((cb) => cb(u));
    }
    onChange(cb) {
        this.subs.add(cb);
        cb(this.user);
        return () => this.subs.delete(cb);
    }
    async signInWithGoogle(demoName) {
        const name = demoName?.trim() || "Demó Felhasználó";
        const slug = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-");
        this.set({ uid: `demo-${slug}`, displayName: name, email: `${slug}@demo.local` });
    }
    async signOut() {
        this.set(null);
    }
}
/** Éles belépés: Firebase Authentication, Google-fiókkal (egy gombnyomás). */
class FirebaseAuth {
    constructor() {
        this.mode = "firebase";
    }
    onChange(cb) {
        let unsub = () => { };
        let cancelled = false;
        (async () => {
            const app = await getFirebaseApp();
            const { getAuth, onAuthStateChanged } = await import("firebase/auth");
            if (cancelled)
                return;
            unsub = onAuthStateChanged(getAuth(app), async (fu) => {
                if (!fu)
                    return cb(null);
                // Az `admin` jog a Firebase Auth custom claimből jön (csak szerverről állítható be).
                const token = await fu.getIdTokenResult().catch(() => null);
                cb({
                    uid: fu.uid,
                    displayName: fu.displayName ?? "Névtelen",
                    email: fu.email ?? undefined,
                    photoURL: fu.photoURL ?? undefined,
                    isAdmin: token?.claims.admin === true,
                });
            });
        })();
        return () => {
            cancelled = true;
            unsub();
        };
    }
    async signInWithGoogle() {
        const app = await getFirebaseApp();
        const { getAuth, GoogleAuthProvider, signInWithPopup } = await import("firebase/auth");
        await signInWithPopup(getAuth(app), new GoogleAuthProvider());
    }
    async signOut() {
        const app = await getFirebaseApp();
        const { getAuth, signOut } = await import("firebase/auth");
        await signOut(getAuth(app));
    }
}
export const auth = isFirebaseConfigured ? new FirebaseAuth() : new DemoAuth();
