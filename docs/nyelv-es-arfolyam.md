# Nyelv (HU / EN) és átszámított árak – 2026-12-09

A felhasználó kérése: „kérek egy angol változatot az egészből és egy felső legördülő gombbal lehessen állítani a nyelvet”,
valamint „figyelje a napi középárfolyamot és kisbetűvel az árakat a forint alá írja ki” (deviza: választható, mindkét nyelven).

## Nyelv
- Fejléc (térkép és rendelési / pult nézet): két kis legördülő – **HU / EN** és **€ EUR / $ USD**. A választás a böngészőben
  megmarad; első induláskor a böngésző nyelve dönt (magyar → magyar, más → angol).
- Megvalósítás: `src/i18n/` – a magyar szöveg maga a kulcs (`t("Kocsmák")`), az angol a `src/i18n/en.ts` szótárból jön
  (~1350 tétel, többes szám: `"{n} place|{n} places"`). A domain-függvények megjelenő szövegei a `tx()`-en mennek át
  (`src/domain/text.ts`; alapból magyar, így a tesztek és a szerveroldali logika nyelvfüggetlen).
- Teszt: minden `t("…")` / `tx("…")` feliratnak van angol párja, és a `{paraméterek}` egyeznek (`src/i18n/i18n.test.ts`).
- Nem fordítjuk: helynevek, címek, márkanevek, a kocsmárosok által felvitt szövegek. Italneveknél a magyar jelzők angolul
  (csapolt → draught, üveges → bottled, a ház bora → house wine).

## Átszámított árak
- Forrás: az MNB hivatalos középárfolyama (https://www.mnb.hu/arfolyamok), a „Napi árfolyam (MNB)” munkafolyamat hétköznap
  12:17-kor (budapesti idő) lekéri a webszolgáltatásból, és ha változott, commitolja (`data/exchange-rates.json`) és újra
  közzéteszi az oldalt.
- Megjelenés: a forintár alatt kisbetűvel „≈ 2,69 €” / „≈ €2.69” – a Piák & árak listában, a helyek itallapján, a legolcsóbb
  sörnél, a QR-rendelés étlapján, kosarában, állapotoldalán és a fizetésnél; alatta forrásmegjelölés („MNB középárfolyam,
  2026.12.08.: 1 € = 368,57 Ft”). A térképes árcímkéken csak forint van (hely).
- Hét napnál régebbi árfolyammal nem számolunk át. A fizetés mindig forintban történik – az átszámítás csak tájékoztató.
