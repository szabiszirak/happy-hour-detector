# Telepíthető app (telefonra) – 2026-12-22

> 2026-12-22 este: az app neve **Drinkpoint** (egyelőre; src/brand.ts). A kezdőképernyőn, a böngészőfülön és a
> fejlécben ez látszik; az oldal címe és a repó neve (happy-hour-detector) változatlan.

Az app telepíthető a telefon kezdőképernyőjére (PWA), a böngészős változat pedig változatlanul megmarad:
ugyanaz az oldal, ugyanaz a cím (https://szabiszirak.github.io/happy-hour-detector/). App store nem kell hozzá.

## Mit kap a felhasználó
- Saját ikon a kezdőképernyőn (karbon háttér, menta LED-körvonalas korsó), teljes képernyős nézet böngészősáv nélkül.
- Offline indulás: az app fájljai telepítéskor letöltődnek; a már megnézett térképrészek, a helylista, az árak és
  a nyitvatartás net nélkül is látszanak.
- Frissítés: új verziónál „Új verzió érhető el – Frissítés” sáv (használat közben nem tölt újra magától).

## Hogyan telepíthető
- Android (Chrome / Edge / Samsung): a fejléc alatti „Telepítés” sáv vagy a menü „📲 Telepítés a telefonra” → a böngésző
  saját telepítési ablaka.
- iPhone / iPad (Safari): ugyanott útmutató – Megosztás → „Főképernyőhöz adás” → „Hozzáadás”. Alkalmazáson belüli
  böngészőből (Facebook, Instagram) előbb Safariban kell megnyitni – erre is figyelmeztet.
- Asztali gépen: a menüpont QR-kódot mutat, amit a telefonnal beolvasva ott telepíthető.
- A telepítést ajánló sáv csak telefonon jelenik meg, és 30 napra elrejthető; a menüpont mindig elérhető.

## Technika
- public/manifest.webmanifest, public/app-icons/ (192, 512, maskable, apple-touch-icon, favicon).
- src/sw.ts – service worker; a build (vite.config.ts, „hhd-sw” bővítmény) fordítja sw.js-sé, és beleírja az app
  fájljainak listáját meg a tartalomból számolt verziót.
- Gyorsítótár-szabályok: src/domain/pwaCache.ts (tesztelve) – app-fájlok előre; oldalbetöltés hálózat-először;
  térkép (pmtiles bájttartományok) hálózat-először, offline a mentett részekből (max. ~4000 tartomány);
  hely-ikonok első betöltéskor. Más gazdagéphez (Firebase, MNB, honlapok) nem nyúl.
- Telepítési mód és ajánló sáv: src/domain/install.ts (tesztelve); UI: src/components/InstallApp.tsx; regisztráció: src/pwa.ts.
- A service worker nem regisztrál fejlesztés közben, beágyazva (pl. a claude.ai-os demóban) és http-n (localhost kivétel).
- Ha később app store is kell: a PWA-ból Androidra (Play Áruház, TWA) és iOS-re (App Store, Capacitor) is csomagolható.
