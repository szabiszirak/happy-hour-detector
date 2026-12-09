// Kedvencek tárolása a böngészőben, felhasználónként. (Éles módban később a felhasználó Firestore-profiljába kerülhet.)
import { useCallback, useEffect, useState } from "react";
import { parseFavorites, toggleFavorite } from "../domain/favorites";
import { track } from "./telemetry";
const key = (uid) => `hhd.favorites.${uid}`;
function load(uid) {
    try {
        return parseFavorites(localStorage.getItem(key(uid)));
    }
    catch {
        return [];
    }
}
export function useFavorites(uid) {
    const [list, setList] = useState(() => load(uid));
    useEffect(() => setList(load(uid)), [uid]);
    const toggle = useCallback((placeId) => setList((cur) => {
        const next = toggleFavorite(cur, placeId);
        try {
            localStorage.setItem(key(uid), JSON.stringify(next));
        }
        catch {
            /* privát mód: memóriában marad */
        }
        track(next.includes(placeId) ? "favorite_add" : "favorite_remove", { placeId });
        return next;
    }), [uid]);
    return [list, toggle];
}
/** Egyszerű, böngészőben tárolt beállítás (téma, nézet, értesítés). */
export function useStoredPref(storageKey, parse) {
    const [v, setV] = useState(() => {
        try {
            return parse(localStorage.getItem(storageKey));
        }
        catch {
            return parse(null);
        }
    });
    const set = useCallback((x) => {
        setV(x);
        try {
            localStorage.setItem(storageKey, x);
        }
        catch {
            /* ignore */
        }
    }, [storageKey]);
    return [v, set];
}
