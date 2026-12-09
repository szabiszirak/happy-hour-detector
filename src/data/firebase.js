export const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
/** Ha nincs Firebase-kulcs, az app demó módban fut. */
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
let appPromise = null;
/** Lusta betöltés: demó módban a Firebase kód le sem fut. */
export function getFirebaseApp() {
    if (!appPromise) {
        appPromise = import("firebase/app").then(({ initializeApp }) => initializeApp(firebaseConfig));
    }
    return appPromise;
}
