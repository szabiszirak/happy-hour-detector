// Kedvencek tárolása a böngészőben, felhasználónként. (Éles módban később a felhasználó Firestore-profiljába kerülhet.)
import { useCallback, useEffect, useState } from "react";
import { parseFavorites, toggleFavorite } from "../domain/favorites";
import { track } from "./telemetry";

const key = (uid: string) => `hhd.favorites.${uid}`;

function load(uid: string): string[] {
  try {
    return parseFavorites(localStorage.getItem(key(uid)));
  } catch {
    return [];
  }
}

export function useFavorites(uid: string): [string[], (placeId: string) => void] {
  const [list, setList] = useState<string[]>(() => load(uid));
  useEffect(() => setList(load(uid)), [uid]);
  const toggle = useCallback(
    (placeId: string) =>
      setList((cur) => {
        const next = toggleFavorite(cur, placeId);
        try {
          localStorage.setItem(key(uid), JSON.stringify(next));
        } catch {
          /* privát mód: memóriában marad */
        }
        track(next.includes(placeId) ? "favorite_add" : "favorite_remove", { placeId });
        return next;
      }),
    [uid],
  );
  return [list, toggle];
}

/** Egyszerű, böngészőben tárolt beállítás (téma, nézet, értesítés). */
export function useStoredPref<T extends string>(storageKey: string, parse: (raw: string | null) => T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return parse(localStorage.getItem(storageKey));
    } catch {
      return parse(null);
    }
  });
  const set = useCallback(
    (x: T) => {
      setV(x);
      try {
        localStorage.setItem(storageKey, x);
      } catch {
        /* ignore */
      }
    },
    [storageKey],
  );
  return [v, set];
}
