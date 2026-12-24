# Kuponok – 2026-12-23

A kocsmáros a pulton (Kínálat → Kuponok) hoz létre kupont; a vendég az appban látja, és a pultnál vagy a
QR-rendelésnél beváltja. Minden döntést (érvényes-e, beváltható-e) a szerveroldali logika hoz.

## A kocsmáros beállítja
- **Név** (ezt látja a vendég) és **kód** (generálható is, pl. „TELIIPA-7KQ3”).
- **Ki láthatja:** 🎟️ mindenki az appban (nyilvános kupon) vagy 🔒 titkos kód (szórólap, Instagram).
- **Kedvezmény:** százalék (−%), forint (−Ft), akciós ár (pl. 990 Ft-ért), 1+1 (két italból az olcsóbbik ingyenes).
- **Melyik italra:** kiválasztott italok vagy minden ital.
- **Egy vendég milyen gyakran:** egyszer, naponta 1×, hetente 1×, havonta 1×, korlátlan. A kocsmai nap hajnali 5-kor
  fordul (budapesti idő), a hét hétfőn.
- **Mettől / meddig:** dátum; az utolsó nap éjszakája is belefér (másnap hajnali 5-ig).
- **Összesen hány darab** (nem kötelező), minimum rendelés a QR-rendelésnél (nem kötelező), be/ki kapcsolás.
- A listában: beváltások száma (pultnál / rendelésben, hány különböző vendég).

## A vendég beváltja
- **A pultnál:** a hely adatlapján (térkép) vagy a demókártyán „Kupon használata” → 4 karakteres kód (félreolvasható
  jelek nélkül, pl. „PCKT”), 10 percig érvényes. A pultos a Pult → „🎟️ Kupon beváltása” ablakban beírja; azonnal
  látja, mit adjon („Kézműves IPA: 1690 Ft helyett 1352 Ft”). A vendég képernyőjén „Beváltva ✓” jelenik meg.
  Titkos kód szava is beírható a pultnál (vendégenkénti korlát nélkül, csak az összesített számít).
- **A QR-rendelésnél:** a kuponok az étlap tetején, italonként „− db +” gombokkal (a kosár nem nyílik ki; 1+1-nél
  az első „+” a párt teszi be); a kedvezményt a szerver számolja. Titkos kód továbbra is a kosár kódmezőjébe írható.
- **Egy rendelésben egy adag:** vendégenként korlátozott kupon (egyszer / naponta / hetente / havonta) egy rendelésben
  egyszer jár – 1 ital, 1+1-nél a pár; a „+” utána nem nyomható, további italt az étlapról lehet betenni teljes áron.
  A szerver is így számol: a korlátozott százalékos kupon csak a legdrágább jogosult italra jár (mint a pultnál),
  a korlátlan (pl. szórólapos) kupon továbbra is az összes jogosult italra.
- Ha ma / ezen a héten már felhasználta: a kártyán „Ma már felhasználtad – holnap (hajnali 5 után) újra jár.”

## Szabályok
- Vendég-azonosító: a böngésző véletlen azonosítója a hellyel együtt lenyomatolva (nem személyes adat, helyek között
  nem követhető). Élesben (Firebase) a fiókhoz köthető. Tárhely (süti) nélkül korlátozott kupon nem használható.
- A pultnál a kód egyszer váltható be (atomi), lejárat után új kell; a beváltáskor minden feltételt újra ellenőrzünk.
- Valódi helyhez nem teszünk kitalált kupont: a térképes adatlapon csak a helyhez kötött, valódi (nem demó) rendelési
  hely kuponjai jelennek meg; a demóban 4 bemutató kupon van a kitalált Demó Kocsmánál.
- Technika: src/domain/order/coupons.ts (tiszta logika), couponService.ts (szerveroldali műveletek), tesztek:
  coupons.test.ts; Cloud Functions: couponFn (vendég), staffCouponFn (pult); Firestore: couponRedemptions/,
  couponClaims/ – kliensről nem olvasható (firestore.rules).
