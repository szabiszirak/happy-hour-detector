# Happy Hour Detector – MVP

Térképes webapp, amely megmutatja, hol van most happy hour, és hol a legolcsóbb egy adott ital.
Területek: **Budapest, Fővám tér – Kálvin tér – Corvin negyed – Boráros tér négyszöge** (Belső-Ferencváros),
2026-11-28 óta **Astoria – Kálvin tér – Fővám tér – Március 15. tér** (Belváros-dél), 2026-12-05 óta a Blaha Lujza térig:
**Astoria – Blaha – Corvin – Kálvin** (Palotanegyed) és **Deák – Király utca / Erzsébet körút – Blaha – Astoria**
(Belső-Erzsébetváros), majd a Nagyvárad térig: **Corvin – Nagyvárad tér – Haller utca – Boráros** (Középső-Ferencváros)
és **Népszínház utca – Orczy tér – Nagyvárad tér – Corvin** (Középső-Józsefváros). A területek definíciója: `scripts/areas.mjs` → `data/areas.json`; a körutak mentén a határ az
utca középvonalát követi (töréspontok a térkép utcavonalaiból), a hely besorolásánál az irányítószámot is nézzük.

Ötlettár és döntések: Google Docs – *Happy Hour Detector – Ötlettár*; a repóban: [docs/otlettar.md](docs/otlettar.md) (marketing és merch).

## Mit tud az MVP

| Funkció | Hol a kódban |
|---|---|
| Google-fiókos belépés + 2 kérdéses ízlésprofil | `src/auth/auth.ts`, `src/components/Onboarding.tsx` |
| Térkép a kocsmákkal: happy hour most / nyitva / zárva szerint színezve | `src/components/MapView.tsx` |
| Egész Budapest saját hosztolású vektoros térképe (Protomaps PMTiles, OSM), kocsmanevek nagy nagyításon | `src/components/baseLayer.ts`, `scripts/download-map.sh` |
| **Kocsmák** fül: a területek valódi helyei távolság szerint, kereséssel, „most nyitva” szűrővel | `src/components/Lists.tsx` |
| Nyitvatartás az OSM `opening_hours` mezőből (éjfélen átnyúló sávokkal) | `src/domain/openingHours.ts` |
| **Happy Hour** fül: most zajlik / hamarosan indul / heti menetrend, visszaszámlálóval | `src/components/Lists.tsx` |
| **Piák & árak** fül: szűrő italstílusra, márkára, max. árra, távolságra, „csak HH”-ra; rendezés Ft/liter, ár, távolság, ízlés szerint | `src/domain/search.ts` |
| Ízlés MatchScore (%) minden helynél | `src/domain/match.ts` |
| Waze-féle bejelentések: 12 óra után lejárnak, megerősíthetők/cáfolhatók | `src/domain/reports.ts`, `PlaceSheet.tsx` |
| „Stimmel” gomb az árakhoz (1 kattintásos ár-megerősítés) | `PlaceSheet.tsx` |
| Bárki szerkesztheti a hely adatait (HH sávok, itallap, árak), új helyet is be lehet küldeni | `PlaceEditor.tsx` |
| Szponzorált helyek külön blokkban, címkével – a rangsort nem befolyásolják | `activeSponsored()` + teszt |
| Idő-szimuláció a demóhoz („mi van pénteken 17:30-kor?”) | `App.tsx` |

## Kedvencek, megosztás, Party Mode, értesítés, téma (2026-12-02)

- **Kedvencek:** ♡ az adatlapon, „♡ Kedvenceim” szűrő a Kocsmák listában (a böngészőben tárolva, felhasználónként).
- **Megosztás:** 🔗 az adatlapon – a link (`…/#/hely/<id>`) megnyitja a hely adatlapját; a megosztott szövegben csak a név és a cím van.
- **Party Mode (🎲 a térképen):** véletlenszerű közeli kocsma, meglepetésként – „Meglepetés-választás – véletlenszerű, nem ajánlás”. Lásd az ötlettár M5 pontját.
- **„Most happy hour van” értesítés** a kedvencekre (menü): csak az induláskor szól, becsült idősávnál ezt jelzi; amíg az app nyitva van (telefonos push csak éles módban lesz).
- **Mobilnézet:** alul Térkép / Térkép + lista / Lista váltó. **Világos téma** a menüből (a QR-rendelés képernyői sötétek maradnak).
- **Mérési pontok:** `src/data/telemetry.ts` – egyelőre semmit nem küld és nem tárol; az adatgyűjtésről később döntünk (hozzájárulás, GDPR).

## QR-rendelés (Scan & Sip) – ugyanebben az alkalmazásban

2026-11-28 óta a korábban külön `scan-and-sip/` projekt **ennek az appnak a része** (egy build, egy deploy):

| Cím | Képernyő |
|---|---|
| `#/` | térkép (alapértelmezett) |
| `#/scan` | QR-rendelés kezdőlap (demó asztalok, pult, kínálat) – Vissza → térkép |
| `#/t/<asztal-token>` | vendég-étlap, kosár, Barion (a demóban szimulátor) |
| `#/rendeles?order=…` | rendelés állapota + „Milyen volt?” vélemény |
| `#/pult`, `#/pult/kinalat`, `#/pult/visszajelzesek`, `#/pult/statisztika`, `#/qr` | pult (egygombos „Kész”, aznapi visszavonás, átfutási idő ⏱ + ⓘ), kínálat-szerkesztő, vendég-visszajelzések, statisztika (alap: ma; haladó: előfizetéssel), QR-nyomtatás |

- **Kód:** `src/domain/order/` (üzleti logika + tesztek), `src/data/order/` (demó-tároló), `src/components/order/` (felület), `functions/` (Cloud Functions: Barion, rendelés, kínálat, vélemények). A rendelés stílusai `.sas` alá vannak zárva (`postcss.config.js`), így nem ütköznek a térkép stílusaival.
- **Vásárlói vélemények:** csak kifizetett és kihozott rendelés után, rendelésenként egy (7 napig írható, 24 óráig szerkeszthető); csillag, saját szavas hangulatcímkék (nyilvánosan csak ha ≥ 2 rendelés használja), nyilvános vélemény, és csak a személyzetnek szóló javaslat. A kocsmáros nem törölhet / rejthet el / írhat véleményt. A térképes adatlapon a `hhdPlaceId`-vel bekötött helyeknél jelenik meg; a kitalált „Demó Kocsma” csak a Kocsmák lista tetején, „DEMÓ · kitalált hely” jelöléssel.
- **Firebase:** `firebase.json` + `firestore.rules` + `storage.rules` + `firestore.indexes.json` ebben a mappában (összevont szabályok; rendelést, fizetést, véleményt kliens nem ír). Részletek: [docs/qr-order-barion-idea.md](docs/qr-order-barion-idea.md).

## Két üzemmód

- **Demó mód** (alapértelmezett, nincs szükség semmilyen fiókra): kitalált helyek és árak, az adatok a böngészőben tárolódnak, a belépés szimulált.
- **Éles mód**: ha a `.env.local`-ban megvannak a Firebase-kulcsok, valódi Google-belépés és közös Firestore-adatbázis – mindenki ugyanazt látja.

## Élő demó

**https://szabiszirak.github.io/happy-hour-detector/** – minden `main`-re feltöltött változás után automatikusan frissül
(`.github/workflows/deploy-pages.yml`: tesztek → build → közzététel).

A térképen és a **Kocsmák** listában a területek **valódi helyei** látszanak (OpenStreetMap + webes kiegészítés,
`data/places.osm.json`), nyitvatartással. Árak: 2026-12-05 óta a helyek saját honlapjáról, forrással és dátummal (`data/website-prices.json`, `docs/arak-honlaprol.md`); a többi helynél az appban lehet felvinni. Happy hour: ahol nincs valós adat, becsült idősáv „Becsült (nem valós adat)” jelöléssel.
Demó módban fut: amit felviszel, az csak a saját böngésződben tárolódik (közös adatbázishoz Firebase kell).

## Futtatás

```bash
npm install
npm run dev          # fejlesztői szerver: http://localhost:5173
npm test             # üzleti logika tesztjei (happy hour idősávok, árak, kereső, bejelentések)
npm run build        # éles build a dist/ mappába
npm run build:single # egyetlen HTML fájl (dist-single/index.html) – bemutatóhoz
```

## Éles mód beállítása (Firebase)

1. <https://console.firebase.google.com> → új projekt.
2. **Authentication → Sign-in method → Google** bekapcsolása.
3. **Firestore Database** létrehozása (régió: `europe-central2`, Varsó).
4. **Project settings → Your apps → Web app** → a konfigurációs értékeket másold a `.env.local`-ba (minta: `.env.example`).
5. A `firestore.rules` tartalmát töltsd fel a Firestore → Rules fülre, a `storage.rules`-t a Storage → Rules fülre
   (a Storage-hoz Blaze csomag kell – a kocsmáros-igazolások és helyfotók miatt).
6. Kezdő helyek feltöltése: `node scripts/import-osm.mjs > places.osm.json`, majd importálás a `places` gyűjteménybe.
7. Térkép: egész Budapest vektoros térképe (Protomaps, OpenStreetMap-adatok) – `bash scripts/download-map.sh public/map budapest` letölti a `public/map/budapest.pmtiles` fájlba (a GitHub Pages deploy ezt automatikusan, hetente frissítve teszi meg).
8. Hosting: `npm run build`, majd Firebase Hosting / Netlify / Vercel.

## Adatforrások – fontos

- **Helyek**: OpenStreetMap-import (`scripts/import-osm.mjs`), ezek szabadon tárolhatók (ODbL, hivatkozással).
- **Google**: a Google Places adataiból tartósan csak a `place_id` tárolható (`googlePlaceId` mező) – az útvonal gomb ezzel nyitja meg a helyet a Google Térképen.
- **Árak és happy hour időpontok**: saját begyűjtés (a módszer az ötlettárban nyitott kérdés). Az appban szerkeszthetők.

## Italkatalógus és logók

- A budapesti italkatalógus (kb. 215 márka csoportokban, 35 koktél/long drink/fröccs, szőlőfajták, borvidékek) forrása
  `src/domain/catalogData.ts`; ebből generálódik a `data/drink-catalog.json` (`npm run catalog:export`, egy teszt ellenőrzi,
  hogy naprakész). Csak nevek és besorolás – ár, happy hour, szponzoráció nincs benne.
- **Logók:** márkalogót nem töltünk le, nem tárolunk és nem linkelünk (védjegy + szerzői jog). A felület kategória-ikont,
  márkanevet és saját monogram-jelvényt mutat. Valódi logó csak partner által, írásos engedéllyel átadott fájlból kerülhet a
  `logo` mezőbe (jogosult, hatály, lejárat); a `logoAllowed` dönti el, megjelenhet-e. Forrás-keresési sorrend partnerség előtt:
  hivatalos márkaoldal → sajtó-/médiaoldal → márkahasználati útmutató → írásos engedélykérés.

## Stílus: „Carbon Mint”

- Karbon alap (`#0A0C0D` / kártya `#14181A`), menta LED-kiemelés (`#2EF2B3`, rajta sötét szöveg), happy hour: neon pink
  (`#FF5C8A`), szponzorált/ellenőrizendő: borostyán. A CSS-változók a `src/styles.css` :root-jában, a térkép- és
  jelölőszínek a `src/theme.ts`-ben.
- LED-csíkok: fejléc alatti vonal, aktív fül alatti csík, kiválasztott szűrők belső vonala, listasorok bal széle
  (HH: pink fénnyel, nyitva: menta), világító állapotpöttyök, HH-jelölők pulzáló gyűrűje. Mozgáscsökkentésnél nincs animáció.

## Értékelések

- Saját, appbeli értékelés: 1–5 csillag + legfeljebb 500 karakter (link nélkül), helyenként felhasználónként egy,
  szerkeszthető / törölhető; a név rövidítve jelenik meg („Szabolcs S.”). A hely ellenőrzött kocsmárosa a sajátját nem
  értékelheti (`src/domain/reviews.ts`, firestore.rules `reviews/{placeId}__{uid}`).
- Google-értékeléseket nem veszünk át; az adatlapon „Google-értékelések megnyitása” link vezet a Google Térképre
  (`src/domain/links.ts`, place_id-vel vagy név + cím alapján). Az étlap-árak megerősítése: `docs/menu-megerosites.md`.

## Profilkép

- Sorrend: saját feltöltés → Google-fiók képe → kezdőbetű (`src/domain/avatar.ts`). Betöltési hibánál automatikusan a
  következő. Feltöltés: JPG/PNG/WebP, max. 5 MB, a böngésző 256×256-ra vágja és kicsinyíti; demóban a böngészőben,
  élesben Firebase Storage `avatars/{uid}.jpg` (storage.rules). Külső kép-URL nem adható meg.

## Hely-ikonok

- A csempén: a kocsmáros saját ikonja → a hely honlapjának ikonja → a hely nevének kezdőbetűje
  (`src/components/PlaceIcon.tsx`, `src/domain/siteIcon.ts` – `placeInitial`). Ha egy kép nem töltődik be, a kezdőbetű jelenik meg.
- Honlap-ikonok: `npm run icons:fetch` (internet kell; `-- --only <hely-id>`, `-- --force`, `-- --dry-run`) vagy a
  „Honlap-ikonok frissítése” GitHub Actions munkafolyamat (kézzel / havonta). A képek a `public/icons/places/` mappába,
  az eredmény a `data/place-favicons.json`-ba kerül; a felhasználók böngészője nem kér semmit a kocsmák oldaláról.
  Egy hely ikonja kikapcsolható: `"<hely-id>": { "status": "disabled" }`.
- A típus (söröző, koktélbár …) szövegként marad: `src/domain/placeIcon.ts`; az „ellenőrizendő” helyek csempéje
  szaggatott sárga keretet és „?”-et kap.

## Felépítés

```
src/
  domain/      üzleti logika, UI nélkül, tesztelve (types, geo, happyHour, pricing, search, match, reports)
  data/        adatréteg: Repo interfész, LocalRepo (demó), FirebaseRepo (éles), demó adatok
  auth/        belépés: demó vagy Firebase Google
  components/  felület: térkép, fülek, adatlap, szerkesztő, onboarding
  domain/order/, data/order/, components/order/   QR-rendelés (Scan & Sip) és vásárlói vélemények
functions/       Cloud Functions a QR-rendeléshez (Barion, pult, kínálat, vélemények)
firestore.rules  jogosultságok: kocsmáros-hitelesítést (owners) és ital-kiemelést (promotions → active) csak admin állíthat
storage.rules    igazolások (privát: feltöltő + admin), helyfotók (csak az ellenőrzött kocsmáros tölthet fel)
scripts/         OSM-import
```

## Következő lépések (javaslat)

1. Firebase projekt létrehozása → éles mód, első zárt teszt Kristófékkal.
2. Valós helyek importja az MVP-négyszögből + árak begyűjtése (döntés kell a módszerről).
3. Kocsmáros „Ez az én helyem” igénylés és admin felület a szponzorációhoz.
4. Jelvények (Árvadász, Kocsmamester) a már gyűjtött megerősítésekből.
5. Jogi kör: ÁSZF, adatvédelem (ízlésprofil = személyes adat), 18+ korhatár, alkoholreklám-szabályok.

## Kocsmáros profil és ital-kiemelés (éles mód)

- **Fiókok:** egy Google-fiók vendég és kocsmáros fiókként is használható (fiókváltás a menüben, eszközönként megjegyezve).
  A kocsmáros fiók (`users/{uid}.ownerAccount`: kapcsolattartó e-mail + feltételek elfogadása) önkiszolgáló, és önmagában
  semmilyen jogot nem ad: „Ez az én helyem” csak kocsmáros fiókban látszik, igényelni csak kocsmáros fiókkal lehet
  (firestore.rules), szerkeszteni / kiemelést kérni csak kocsmáros fiókban és csak az admin által ellenőrzött helyen.

- **Admin jog:** Firebase Auth custom claim (`admin: true`), csak szerverről állítható, pl. Admin SDK-val:
  `admin.auth().setCustomUserClaims(uid, { admin: true })`. Az app a menüben ekkor mutatja az „Admin – ellenőrzés” felületet.
- **Igénylés:** `claims/{id}` mindig `pending` állapotban jön létre; jóváhagyáskor az admin írja az `owners/{placeId}` dokumentumot.
  Kliensről senki nem tudja magát hitelesíteni (firestore.rules).
- **Kiemelés:** a kocsmáros `requested` kérést küld; `active`-ra csak admin állíthatja a díj rendezése után.
  Később: fizetési webhook (Barion / Stripe) → Cloud Function aktiválja.
- **Adatvédelem – TODO:** ütemezett Cloud Function, ami a döntés után 30 nappal törli a `claims/{uid}/{claimId}/` igazolásokat
  (`documentsExpired` a domain/ownership.ts-ben). Demó módban ezt a LocalRepo betöltéskor elvégzi.
