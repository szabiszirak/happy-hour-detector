# Ötlettár – marketing és merch

> Állapot: ötlet, még nincs döntés. Felvéve: 2026-11-26.
> A teljes ötlettár a Google Docsban él (*Happy Hour Detector – Ötlettár*); ez a fájl a repóhoz kötődő ötleteket rögzíti.

## M1. Digitális képkeret a kocsmákban – QR-kód és cross-promo

**Lényeg:** a partner kocsmákban, bárokban és bulihelyeken digitális képkeret (kisebb kijelző) fut. Ez a Happy Hour Detectort, a hely saját akcióit és a környék más esti programjait mutatja.

**Hogyan működne**
- Kijelző a pultnál, a bejáratnál vagy az asztalokon. Összeköthető egy külön digitális képkeretes reklámkoncepcióval is.
- **QR-kód a képkereten:** közvetlenül az appra visz – az adott hely adatlapjára, a happy hour fülre vagy a Piák & árak listára.
- **Cross-promo:** egy hely kijelzője nem csak magát vagy az appot reklámozza, hanem a környék más kocsmáit, esti programjait, bulihelyeit is ajánlhatja (pl. „Ma este a közelben: …”).
- Tartalmak forgatása: saját akció → happy hour most → közeli program → app-ajánló.

**Kapcsolódás az apphoz**
- Helyenként saját QR-link (pl. `?src=frame&place=<id>`). Így mérhető, melyik kihelyezés hoz letöltést vagy megnyitást, személyes adat gyűjtése nélkül.
- A kijelzőn látható akció ugyanaz, ami az appban is szerepel – egy forrásból (a kocsmáros felületről) frissül.

**Bevételi kapcsolódás**
- Része lehet a Kocsmáros Dashboard csomagnak (2. csatorna), vagy sörgyári / FMCG kampányok felülete (1. csatorna).
- A cross-promo kölcsönös is lehet (helyek ajánlják egymást), vagy fizetett.

**Szabályok, korlátok**
- Valódi helyet csak a hozzájárulásával és valós adataival mutatunk – kitalált akció, ár vagy happy hour nem kerülhet ki.
- Fizetett megjelenés a kijelzőn is „Szponzorált” jelöléssel; az app organikus sorrendjét nem befolyásolja.
- Alkoholreklám: a vonatkozó magyar szabályokat (pl. kiskorúak védelme, felelős fogyasztás) jogilag ellenőrizni kell.

**Nyitott kérdések**
- Eszköz: saját képkeret, tablet vagy a hely meglévő TV-je? Áram, wifi, rögzítés, lopásvédelem.
- Ki tölti fel a tartalmat (mi / a kocsmáros / automatikusan az appból)?
- Költség helyenként és megtérülés.

**Első lépés (pilot):** 1–2 partner hely az MVP-területen, QR-kódos méréssel, 4 hét.

## M2. Merch és fizikai promóciós tárgyak – a saját pulcsis vállalkozáson keresztül

**Lényeg:** fizikai, márkázott tárgyak a kocsmákban – elsőként **nyomtatott poháralátét**, később más merch és kiegészítők. Gyártás és kihelyezés a saját pulcsis vállalkozás hátterével.

**Hogyan működne**
- Első termék: poháralátét a Happy Hour Detector arculatával (Electric Indigo & Cocktail Coral), QR-kóddal és rövid márkaüzenettel.
- Később: matrica, pólók/pulcsik a csapatnak és a partner helyek személyzetének, nyereményjáték-ajándékok.
- A pulcsis vállalkozás meglévő nyomtatási, beszerzési és logisztikai kapcsolatait használjuk: kis szériás mintázás olcsón, gyors kihelyezés.

**Kapcsolódás az apphoz**
- QR-kód a poháralátéten (helyenként saját link, mint az M1-ben), ami a hely adatlapjára vagy az appba visz.
- Márkaüzenet a bulis/kocsmás identitáshoz, pl. „Hol van most happy hour? Szkenneld!”.
- Később kocsmánként személyre szabott alátét (a hely neve + app).

**Bevételi kapcsolódás**
- Partnercsomag része lehet (Kocsmáros Dashboard), vagy sörgyári co-branding (1. csatorna) – csak a partner engedélyével.
- Merch-eladás közvetlenül is (pulcsis vállalkozás webshopja).

**Szabályok, korlátok**
- Márkalogó (sörgyár) csak a jogtulajdonos engedélyével kerülhet rá; enélkül csak saját arculat.
- Az alkoholreklám-szabályok itt is érvényesek; felelős fogyasztásra utaló üzenet ajánlott.

**Nyitott kérdések**
- Anyag és darabszám a pilothoz, egységár (a pulcsis vállalkozás ajánlata alapján).
- Ki viszi ki és ki pótolja a helyeken?
- Melyik a legjobb első helyszín?

**Első lépés (pilot):** egy minta-alátétterv (QR + szlogen), kis széria 2–3 partner helyre, a QR-szkennelések mérése.

## M3. Scan & Sip – QR-kódos asztali rendelés és fizetés (2026-11-28 óta a Kocsmatúra része)

**Röviden:** a vendég beolvassa az asztali QR-kódot, app nélkül rendel, Barionnal fizet; a pénz közvetlenül a kocsma Barion-fiókjába megy, a pult csak a szerver által igazoltan kifizetett rendelést látja. Elfogyott tételnél automatikus visszatérítés. A londoni „scan-to-order” kocsmamodell mintájára, a HHD „Carbon Mint” stílusában.

- Részletes koncepció (pénzáramlás, díjmodellek, adatmodell, kockázatok, jog): [`qr-order-barion-idea.md`](qr-order-barion-idea.md)
- Kód és demó: 2026-11-28 óta **egy alkalmazás** a térképpel (`happy-hour-detector/`): a QR-rendelés a `#/scan`, `#/t/<asztal>` és `#/pult` címeken nyílik, a kód a `src/domain/order/`, `src/components/order/` és `functions/` mappákban van.
- **Vásárlói vélemények (2026-11-28):** csak kihozott, kifizetett rendelés után, rendelésenként egy; 1–5 csillag, a vendég saját szavaival írt hangulatcímkék (nyilvánosan csak ha legalább 2 különböző rendelés használja), nyilvános vélemény és csak a személyzetnek szóló javaslat. A kocsmáros nem törölhet, nem rejthet el és nem írhat véleményt. Megjelenik az étlapon, az állapotoldalon, a pult „Visszajelzések” oldalán és a térképes adatlapon (ha a hely be van kötve).
- Döntések (2026-11-27): azonnali fizetés + visszatérítés (a vendégnek gördülékenyebb); díjmodell: havidíj / jutalék / vegyes – később döntünk.
- Kapcsolat a HHD-vel: közös helyazonosító (`hhdPlaceId`); a bekötött hely adatlapján a rendelés utáni vélemények; a Kocsmák lista tetején egyértelműen jelölt demókártya (a kitalált „Demó Kocsma” nem kerül a térképre).

## M4. Kör-összesítő (jövőbeli ötlet – nincs beépítve)

**Röviden:** egy asztalnál ülő társaság rendeléseit „körökre” bontva összesíti az este során: ki mit rendelt, mennyit fizetett, ki következik a következő körrel, és mennyi jut egy főre.

- **Lehetséges formák:** **(a) asztal-összesítő:** az asztal QR-kódjáról leadott rendelések listája az este folyamán, csak az önkéntesen csatlakozott társaságnak látható (közös asztal-kóddal); **(b) kör-kalkulátor:** „ez a kör 4 fő × 1 csapolt = X Ft”, és ki következik; **(c) elszámolás:** ki mennyit fizetett, és ki kinek mennyivel tartozik – csak kijelzés, pénzmozgás nélkül.
- **Miért jó:** a célközönség, a baráti társaságok természetes működését követi; kevesebb vita a számla körül; a kocsmának átláthatóbb egy nagy asztal.
- **Nyitott kérdések és kockázatok:** adatvédelem: más rendelését csak önkéntes csatlakozás után lehet látni; felelős alkoholfogyasztás: ne versenyeztessen, és ne buzdítson újabb körre; ha valaha osztott fizetéssel járna, a Barion támogatását és a jogi feltételeket külön meg kell vizsgálni; kapcsolódik a J7 Kocsmatúra-útvonal ötlethez.
- **Állapot:** ötlet (2026-11-28). A kódban nincs megvalósítva; a döntés később születik.


## M5. Party Mode – meglepetés közeli kocsma (2026-12-02 óta beépítve)

**Röviden:** a felhasználó megnyomja a „Party Mode” (meglepetés) gombot, a rendszer kisorsol egy közeli kocsmát vagy bárt, és odavezeti a társaságot. A térképen kiemeli a helyet, és irányt meg távolságot mutat a jelenlegi helyzettől (vagy a beállított referenciaponttól). A lényeg a meglepetés: senki sem tudja előre, hova lyukadnak ki.

- **Hogyan sorsol (a felhasználó által bekapcsolható szűrők):**
  - csak a beállított keresési körön belüli helyek közül;
  - „csak nyitva lévő” helyek – a nyitvatartás az OSM-adatból jön, ismeretlen nyitvatartású hely csak külön engedéllyel kerülhet bele;
  - ízlésprofil szerint, csak ha a felhasználó engedélyezi.

  Ha egy hely sem felel meg, ezt kiírja, nem sorsol helyette mást.
- **Megjelenítés:**
  - egyértelmű jelzés: „🎲 Meglepetés-választás – véletlenszerű, nem ajánlás”;
  - kiemelt jelölő a térképen, irány-nyíl és légvonalbeli távolság;
  - opcionálisan egy „Útvonal a térképalkalmazásban” gomb, ami csak a hely koordinátáját adja át, adatot nem vesz át onnan.
  - Választható „rejtett” változat: a hely neve csak érkezéskor (pl. 50 m-en belül) vagy egy „Felfedem” gombra derül ki.
- **„Újra sorsolás”:** ha elsőre nem jön be a hely; az este során már kisorsolt helyeket nem hozza újra (a lista a böngészőben marad).
- **Tisztesség és adatok:**
  - a sorsolás egyenletes véletlen, a szponzorált vagy kiemelt helyek nem kapnak nagyobb esélyt;
  - nem írja felül a Kocsmák lista organikus sorrendjét, csak egy külön választás;
  - valódi helyhez nem társít kitalált adatot (árat, happy hourt, véleményt, „titkos akciót”), csak azt mutatja, ami már az adatlapon van;
  - becsült (nem valós) happy hour-idősáv nem lehet sorsolási szempont.
- **Felelősség:** ne buzdítson több ivásra vagy „kocsmaláncra” (pl. ne számolja, hány helyet „teljesített” a társaság); éjszakai használatnál a gyalogos útvonal és a távolság legyen jól látható.
- **Kapcsolódás:** J7 Kocsmatúra-útvonal (a Party Mode egy-egy állomást sorsolna), M4 Kör-összesítő.
- **Nyitott kérdések:**
  - Csak a demóban, vagy élesben is mérjük, hány sorsolás után indulnak el a felhasználók?
  - Legyen-e „csapat-sorsolás” (több telefon ugyanazt a helyet kapja egy közös kóddal)?
  - A „rejtett” változatnál mi történik, ha a hely közben bezár?
- **Állapot:** ötlet (2026-11-29) → **megvalósítva 2026-12-02** (🎲 gomb a térképen): kör + „csak nyitva” (+ ismeretlen nyitvatartás külön) + ízlésprofil (bekapcsolható), rejtett mód (50 m-en belül vagy „Felfedem”), irány-nyíl + távolság, gyalogos útvonal az OpenStreetMapen, újrasorsolás az este már kisorsolt helyek nélkül, egyenletes véletlen. Kód: `src/domain/partyMode.ts` (+ tesztek), `src/components/PartyMode.tsx`. Nyitott: csapat-sorsolás közös kóddal, mérés (a mérési pontok be vannak jelölve, de semmit nem gyűjtünk, amíg az adatgyűjtésről nincs döntés).

## M6. Kocsmai játékok (2026-12-24, megvalósítva)

**Röviden:** a társaság kiválasztja, melyik kocsmában ül, beírja, kik játszanak (2–10 fő), és egy telefont körbeadva játszanak. A végén rangsor és tét: a többiek meghívják a győztest, vagy az utolsó hívja meg az elsőt egy italra.

- **Belépés:** 🎮 gomb a térképen, a profilmenüben, és „Játsszunk itt” a hely adatlapján (ekkor a hely már ki van töltve).
- **Minijátékok:** Csapolj a vonalig, Reflex, Belső óra, Kapd el!, Pultos memória. A csapolásnál a vonalak és a sebesség, a Belső óránál a célidő mindenkinek ugyanaz; a kezdő játékos sorrendje véletlen.
- **Tét (választható):** a többiek hívják meg a győztest · az utolsó hívja meg az elsőt · az utolsó kap egy kihívást · csak a dicsőségért. Holtversenynél az élen új kör dönt.
- **Felelsz vagy mersz:** a pörgetés kisorsolja, ki ad és ki kap feladatot; ajánlott kártya, másik kártya vagy saját feladat. A kocsmás / ivós kihívások kikapcsolhatók.
- **Felelősség:** passzolni büntetés nélkül lehet; az ivós feladat legfeljebb egy korty, alkoholmentessel is ér; a kártyák nem vonnak be idegeneket vagy a személyzetet.
- **Adatok:** a nevek és az esti állás csak a telefonon maradnak (hajnali 6-kor új este kezdődik); a helyhez semmi nem kerül ki.
- **Kód:** `src/domain/games.ts`, `src/domain/gameCards.ts` (+ tesztek), `src/components/games/`.
- **Nyitott:** mindenki a saját telefonján (közös kóddal, ehhez szerver kell); toplista kocsmánként; a meghívott ital összekötése a QR-rendeléssel vagy kuponnal.
