# Árak a helyek saját honlapjáról

> Felvéve: 2026-12-05. Döntés: valódi helyhez a beépített adatokban **csak a hely saját, nyilvános honlapján közölt**
> ital-ár kerülhet be, forrással és dátummal. A Google Térkép menüfotóiból kiolvasott árakat (`data/drinks.json`,
> 2026-11-26) az app nem tölti be; a fájlt 2026-12-07-én töröltük (a git-előzményekben megvan).

## Folyamat

1. **Letöltés** – GitHub Actions: „Itallapok letöltése a helyek honlapjáról” (`.github/workflows/fetch-menus.yml`,
   `scripts/fetch-menus.mjs`). Kézzel indítható, és havonta magától is lefut.
   - csak a területeken belüli helyek honlapja (OSM `website` vagy `data/place-websites.json`);
   - robots.txt betartva, bemutatkozó User-Agent, honlaponként 1,5 mp szünet, legfeljebb 8 aloldal / PDF;
   - Facebook, Instagram, Google, rendelőplatformok nem;
   - a nyers szöveg csak ideiglenes letöltési csomag (14 nap), a repóba nem kerül.
2. **Átadás** – „Itallap-szövegek átadása feldolgozásra” (`dump-menus.yml`): az árat tartalmazó oldalakat tömörítve a
   futás naplójába írja. **A feldolgozás után a napló törlendő** (`DELETE /repos/{owner}/{repo}/actions/runs/{id}/logs`).
3. **Kiolvasás** – italonként: név, fajta, kiszerelés, ár (és ha a honlap közli, happy hour ár). Ételt nem.
   Csak olyan tétel kerül be, amelynél **a kiszerelés is szerepel a forrásban** (koktél / üdítő kiszerelés nélkül nem).
4. **Ellenőrzés** – minden tételnél automatikusan: az ár szó szerint a forrás adott sorában van, a név egy jellemző
   szava legfeljebb 16 sorral feljebb, a kiszerelés legfeljebb 40 sorral feljebb (szakaszcím). Ami nem felel meg, kimarad.
5. **Eredmény** – `data/website-prices.json`: helyenként `{ id, name, style, subtype?, volumeL, price, hhPrice?, source }`,
   `source = { kind: "website", url, fetchedAt }`.

## Szabályok az appban (`src/domain/priceSource.ts`)

- Felirat: „A hely honlapjáról · 2026. dec. ↗” (link a forrásoldalra).
- 120 nap után „lehet, hogy elavult”; 365 nap után az ár kikerül a rangsorból és a keresésből.
- Ésszerűségi szűrő: 200–20 000 Ft, 0,01–1,5 l, a HH-ár nem drágább a normál árnál.
- A honlapos HH-ár csak **valódi** happy hour sávban él (becsült idősáv 2026-12-08 óta nincs).
- A böngészőben mentett demó-listában a honlapos árakat mindig a friss beépített lista adja; a felhasználó / kocsmáros
  saját italai megmaradnak.

## Első futás – 2026-12-05

- 136 honlap (336 helyből 143-nak van honlapja; egy lánc több helye közös honlapon).
- 48 honlapon volt szöveges ár, 42-n nem volt ár a szövegben, 20-on az itallap csak képként, 26 nem volt elérhető.
- **Eredmény: 24 hely, 106 ital** (az ellenőrzésen mind átment).
- Kimaradt: webshopok (MONYO, First, Beerselection, Csakajósör – bolti, nem pultos árak), csak koktél / étel, kiszerelés
  nélküli árak, több teremre bontott itallap (Turbina), olvashatatlan PDF-betűkészlet (Stifler).
- Adathiba: a Fat Mo's OSM-ben megadott honlapja (fatmo.hu) egy webügynökségé – a hely valószínűleg megszűnt.

## Frissítés

1. Actions → „Itallapok letöltése a helyek honlapjáról” → Run (vagy megvárni a havi futást).
2. Actions → „Itallap-szövegek átadása feldolgozásra” → `run_id` = az előző futás azonosítója.
3. Kiolvasás + ellenőrzés (jelenleg Claude végzi; Anthropic API-kulccsal az Actionsben automatizálható).
4. A 2. lépés futásának naplóját törölni.

## Happy hour a honlapokról – 2026-12-07

- A letöltő a „happy hour” oldalakat és említéseket is gyűjti. 136 honlapból 5 említi a happy hourt, időponttal 3:
  A Grund (minden nap 17–19, Soproni fél áron), Passion (minden nap 16–20, koktélok 1890 Ft),
  Pointer Pub Kecskeméti utca (minden nap 14–17, főételhez ajándék csapolt sör).
- Kimaradt: Why Not (hetente változó 1 = 2 akció), Zuzmó (HH-ár időpont nélkül – a HH-ár csak valódi sávban él).
- `data/website-happy-hours.json`: ahol van valódi sáv, felülírja a becsültet („A hely honlapjáról ↗” címke).
- Döntés (2026-12-07): ha legalább 10 valódi HH lesz a területeken, minden becsült HH törlődik, és újat sem generálunk.
  Jelenleg 3 van, ezért a becsült sávok (jelölve) maradnak. → 2026-12-08: a felhasználó kérésére („A fiktív happy
  houroket vegyük ki mostmár”) a becsült sávok törölve, lásd lent.

## „Lehet, hogy bezárt” jelzés

A havi `fetch-menus` futás végén a `scripts/site-health.mjs` frissíti a `data/site-health.json`-t (honlaponként: utolsó ellenőrzés, egymás utáni sikertelen elérések száma), és commitolja. Egy hely akkor gyanús, ha
- eltűnt az OpenStreetMapből (`osm.missingSince`), vagy
- a honlapja legalább 2 egymás utáni havi ellenőrzéskor nem volt elérhető.

A gyanús hely **nem tűnik el automatikusan**: a hely adatlapján figyelmeztetés jelenik meg, az ellenőrző (admin) pedig az „Ellenőrző” panel „Lehet, hogy bezárt” listájában dönt. „Bezárt” → a hely kikerül az appból (`closures/{placeId}`, csak admin írhatja). „Nyitva van” → a jelzés eltűnik, amíg egy későbbi ellenőrzés újra hibát nem talál.

## Kocsmáros-központú árak

- **Elsőbbség** (domain/ownerPricing.ts): QR-rendelés étlapja > ellenőrzött kocsmáros ára > honlap > vendég. Ugyanarra az italra (név ékezet nélkül + kiszerelés) csak a legerősebb forrás ára látszik; a kocsmáros árai „✓ Kocsmáros” jelzést kapnak.
- **Szerkesztés**: ellenőrzött helynél az itallapot csak a kocsmáros (vagy admin) írhatja (firestore.rules), a vendég bejelentéssel jelez. A módosított honlapos ital a mentőé lesz (a forrás lekerül); a törölt honlapos ital a `hiddenDrinkIds` listába kerül, hogy a beépített adat ne hozza vissza.
- **QR-étlap → itallap**: a helyhez (admin által, `hhdPlaceId`) kötött, aktív, nem demó rendelési hely elérhető, kiszereléses italai automatikusan megjelennek a térképen (nem tárolódnak a helyen). A demó hely kitalált árai soha nem kerülnek valódi helyhez. Éles módban a kliensnek a `venues` (status = active) + `menu` olvasását kell bekötni – ez a go-live (6.) része.
- **Értesítések** (domain/ownerInbox.ts, csak appon belül): vendég-bejelentés a helynél, 120 napnál régebbi árak, hiányzó itallap. Ide érkeznek majd a vendégek ár-változás jelzései (D) és a havi frissítés javaslatai (C).

## Vendégek ár-változás jelzései

Az adatlapon minden ital mellett „Más az ár?” – a vendég megadja az új árat (opcionális megjegyzéssel). Szabályok (domain/priceProposals.ts):

- fiókonként egy szavazat (👍/👎, módosítható); a bejelentő automatikusan 👍; a hely kocsmárosa nem szavaz;
- ellenőrzött kocsmárosú helyen **7 napig a kocsmáros dönt** (Elfogadom / Elutasítom – az adatlapon, az értesítésekből nyitható). Ha nem reagál, a vendégek látják, hogy „7 napja nem reagált – most a szavazatok döntenek”, a kocsmáros pedig emlékeztetőt kap;
- szavazás: **legalább 10 👍 és legalább 80%** → az ár cserélődik; ugyanez 👎-ra → elutasítva; **14 nap** után a nyitott jelzés lejár;
- ugyanarra az italra egyszerre csak egy nyitott jelzés lehet (a második bejelentő a meglévőre szavaz);
- elfogadáskor az ár forrása a döntő lesz („Kocsmáros” / „Vendégek (N 👍)”), a régi megerősítések nullázódnak, a drágább HH-ár törlődik; minden csere bekerül az ártörténetbe (`priceHistory`).

Szerveroldal: `priceProposalFn` (beküldés / szavazás / döntés, tranzakcióban) és `sweepPriceProposalsFn` (óránként: lejárat, 7 napos határidő, emlékeztető). A `priceProposals` és `priceHistory` gyűjteményt kliens nem írhatja (firestore.rules). A demó ugyanezt a logikát futtatja a böngészőben.

## Havi automatikus ár-frissítés

A `fetch-menus` munkafolyamat (minden hónap 1-jén) a letöltés után lefuttatja a `scripts/extract-prices.mjs`-t:

1. a letöltött, árat tartalmazó oldalak szövegét sorszámozva elküldi az Anthropic API-nak (`ANTHROPIC_API_KEY` titok; ha nincs, a lépés kimarad – tartalékként a `HH_sync` nevű titkot is megpróbálja), a modell JSON-ban visszaadja az italokat;
2. **minden tételt a forrásszövegen ellenőriz** (`scripts/price-extract-lib.mjs`, ugyanaz a szabály, mint a kézi kiolvasásnál): az ár a megadott sorban áll, a név a közelben, a kiszerelés kiírva. Ami nem igazolható, kimarad – a modell így nem tud árat kitalálni;
3. összefésüli a `data/website-prices.json`-nel: ahol új ellenőrzött itallap van, az lép érvénybe; ahol most nem sikerült (elérhetetlen honlap), a régi marad a régi dátummal (idővel „lehet, hogy elavult”). A változott helyek előző itallapja a `_previous` alá kerül;
4. commitol, és a demó újra közzétételre kerül.

**Gazdátlan hely:** az új ár azonnal érvényes. **Kocsmárosú hely:** az app a korábbi árat mutatja, a kocsmáros értesítést kap („A honlapod szerint N ár változott”), és az adatlapon dönt: *Átveszem az új árakat* vagy *Megtartom a mostanit* (ekkor a régi ár a saját áraként marad, elsőbbséggel). A döntés napja a hely `websiteReviewedAt` mezőjébe kerül (csak a kocsmáros / admin írhatja).

Érvénytelen kulcsnál (401/403) a futás megáll, és semmi nem változik. A modell a `PRICE_MODEL` környezeti változóval cserélhető.

## Bővítés a Belváros és Lipótváros felé (2026-12-08)

Új területek: `belvaros-eszak` (32 hely) és `lipotvaros` (46 hely). A 2026-12-07-i letöltésből (184 honlap, 70 helynél szöveges ár) az új területeken 9 helynél 58 ital került be, mind a forrásszövegen ellenőrizve: Gyűrű Pub & Pódium, Rizmajer Downtown, Ono Poké Bowl & Bar, Prime Steak & Wine, Felisa Tapas Bar, HerBar, Old Mama, Mama's & Papa's, Terv Presszó.

Kimaradt: Eiffel Bistro (az itallap oldal láthatóan régi – 2016-os tartalom, irreálisan alacsony árak), Blue Fox, Boatanic, St. Andrea, High Note (csak koktél kiszerelés nélkül), Dojo Club (csak üveges ár), Bazilika (csak étel), Drop Shop (borkereskedés), I55 (ebédmenü).

Valódi happy hour (összesen 6 hely, még mindig 10 alatt – a becsült sávok maradnak): Pointer Pub Váci utca (naponta 14–17, Hunter's csapolt sör akciós áron), The Pointer Pub Szent István körút (naponta 14–17, ajándék sör a megjelölt főételekhez), Morrison's 2 (hétfőnként 21–23, korsó sör 299 Ft).

## Bővítés: Terézváros, Külső-Erzsébetváros, Újlipótváros (2026-12-08)

Új területek: `terezvaros` (82 hely), `kulso-erzsebetvaros` (18), `ujlipotvaros` (21). A 2026-12-08-i letöltésből 5 helynél 29 ital került be (mind a forrásszövegen ellenőrizve): Noiret Biliárd & Darts, Az Öszvér, Madhouse Budapest, Fleischer Restobar, Parabolic Lazarus Brewpub (a sörlista ott nem szöveges, csak üdítő és bor).

Kimaradt: Alaplé Bár (csak „alaplevek”), Andrássy Food and Wine (webshop), Ape Regina, California Poké, Kiskakukk (étel), Az Öszvér tömények (a kiszerelés túl messze áll a tételtől), Peaches and Cream; képként közölt itallap: 360 Bar, Cactus Juice, Vault 51, Atlantis; elérhetetlen honlap: Balmore, Game Up, Jenő Bár, Meltdown, Retox, Wunder Sörművek és mások.

Valódi happy hour: + Pointer Pub Bajcsy-Zsilinszky út (naponta 14–17, Hunter's csapolt sör akciós áron) – összesen 7 hely, a becsült sávok maradnak.

## A pesti gyűrűig (2026-12-08): Róbert Károly – Hungária – Könyves Kálmán körút

Hét új terület, a Margitsziget nélkül: `angyalfold` (8), `kulso-terezvaros` (27), `zuglo-belso` (10), `erzsebetvaros-fasor` (15), `nepszinhaz` (4), `kulso-jozsefvaros` (5), `kulso-ferencvaros` (2) – a körúton kívül az OpenStreetMapben kevés kocsma szerepel. A területek között nincs átfedés és nincs rés (rácspontos ellenőrzés).

Helyszűrés (scripts/osm-filter.mjs): az ételbár, salátabár, kollagénbár, cukrászda nem kocsma; 10 ilyen hely kikerült.

Árak: Anonymus Bar & More (Városliget, 8 ital) és Ferdinánd Monarchia Sörház (3 prémium sör; a 0,3 / 0,5 l-es csapolt söröknél egy ár áll két kiszereléssel, ezért kimaradtak). Összesen 40 hely, 204 ital. Kimaradt: Nyereg, Pántlika, Zsiráf (csak étel), Pizziozo (csak üdítő), Gólya, Guri, Káosz (nincs szöveges ár), Sparty, Pavilon, Laza Tető, Oriental Bar, Keleti Waiting Room (elérhetetlen / foglalási oldal), The Studios (robots.txt tiltja).

## Feldolgozatlan szövegek átnézése – 2026-12-08 délután

A 2026-12-08-i letöltésből (242 honlap; 81-en volt szöveges ár) mind a 45 olyan honlapot átnéztem, amelynek helyéhez
még nem volt ár. Új árak: **Pivo and Bar** (15 ital: csapolt sörök 0,3 / 0,5 l, a ház borai 1 dl, gin 4 cl) és
**Mazel Tov** (14 ital: sörök két kiszerelésben, vodka 4 cl, üdítő). Összesen 42 hely, 233 ital.
- Az ellenőrző mostantól az angol ezres-elválasztót is elfogadja („Ft 1,490” = 1490 Ft); a tizedes alakot („1,49”) nem.
- Kimaradt: Füge Udvar (havonta változó italakció), Place Bár („-tól” árak, kiszerelés nélkül), Saddle & Sky, The Duchess,
  Spago, Kandalló, Solid (csak koktél), Seven (webshop és kitöltő szöveg), Davy Byrne's, Harat's, Cafe Brunch, Spíler,
  Tuning Burger, Pintxo, Púder, Remix (csak étel / nincs italár), Morrison's 2 (csak akciók és korlátlan italfogyasztás).

## Mélyebb bejárás és nyitvatartás – 2026-12-08 délután

- A letöltő mostantól a kapcsolat- / rólunk-oldalakat is letölti (legfeljebb 2), több itallap-kulcsszót ismer
  (kínálat, borok, food…), és itallap-link nélküli honlapon kipróbálja a /itallap, /menu, /drinks, /arlap címeket
  (a nyitóoldalt visszaadó „soft 404” válaszokat eldobja).
- Eredmény: 81 → 97 honlapon van szöveges ár. Új árak: **Cactus Juice** (16 ital: csapolt és üveges sörök, borok 1 dl,
  Red Bull) és **Stifler Beerhouse** (9 csapolt sör 0,2 / 0,4 l, az Untappd-csaplapjukról). Összesen 44 hely, 258 ital.
- Kimaradt: Bontxo (a honlap egy másik hely, a Sabore itallapjára mutat), Iguana (csak bor, széttördelt PDF-betűk),
  St. Andrea (csak koktél), Unity Brewing (webshop), Nyereg, Gólya, Vörös Neon, Remix (nincs italár).

## Nyitvatartás a honlapokról – 2026-12-08

- `src/domain/websiteHours.ts`: szigorú, modell nélküli értelmező. Csak a „Nyitvatartás” / „Opening hours” cím alatti,
  a hét mind a 7 napját egyértelműen megadó blokkot fogadja el; kimarad a konyha-, ünnepi és szezonális nyitvatartás,
  az egymásnak ellentmondó blokk (pl. külön biliárdszalon és koktélbár), a lánc-honlap és a „minden nap zárva”.
- `data/website-opening-hours.json`: 65 hely (forrás-URL, dátum, a forrásszöveg). Az app ott használja, ahol az
  OpenStreetMapben nincs nyitvatartás („A hely honlapjáról · 2026. dec. ↗”); eltérésnél az OSM marad, és az eltérés
  az Ellenőrző panelre kerül („Nyitvatartás: a honlapon más áll”).
- Frissítés: a havi „Itallapok letöltése…” futás automatikusan; értelmező-javítás után a „Nyitvatartás újraolvasása”
  munkafolyamat egy korábbi letöltésből (run_id).

## Buda, első terület: Bartók negyed – 2026-12-08 este

- Terület: Gellért tér – Kelenhegyi út – Mányoki út – Ménesi út – Himfy utca – Móricz Zsigmond körtér – Karinthy Frigyes út
  – Irinyi József utca – Petőfi híd – Duna (a Bartók Béla út mindkét oldala bent van). A térképkivágás nyugat felé bővült (19.015).
- OSM-import: 37 hely. Honlap: 13 helynél; ebből 4-en volt szöveges ár.
- Új árak: **EX Klub** (folyóbor 1 dl; a csapolt és üveges sörök kiszerelés nélkül, kimaradtak), **Fekete Delfin**
  (Dreher Gold üveges 0,33 / 0,5 l, borok 1 dl), **ONO poké bowl bar** (a lánc közös étlapja, mint a Lipótvárosban).
  Összesen 47 hely, 269 ital.
- Kimaradt: Bajor Burger & Beer (itallap képként), KEG (csak napi menü), Béla., Borpatika, Édes Érzés, Guri, Palack
  (nincs ár a szövegben), BarCraft, Rizmajer, Szatyor (a honlap nem volt elérhető).

## Buda: Lágymányos, Feneketlen-tó, Víziváros – 2026-12-08 este

- Új területek: lagymanyos (13 hely), feneketlen-to (9), vizivaros (56); a Bartók negyed 38 hely.
- Új árak (ellenőrizve a forrásszövegen): **A38 Hajó** (sörök, cider), **Belgian Brasserie Henri** (bor 1 dl, üdítő; a
  sörlapjuk nem töltődött le), **Bem Étterem – Söröző** (csapolt Krušovice és Soproni 0,3 / 0,5 l, házibor), **Pingvin
  Söröző** (8 csapolt + üveges sör), **Corvin Gastropub**, **Polo** (csapolt sörök 0,3 / 0,5 l, bor), **Tölgyfa Hordó
  Pub**, **Lock**, **Leo Rooftop**, **ONO** (Víziváros, a lánc közös étlapja). Összesen 57 hely, 335 ital.
- Kimaradt: CoolTourBar (több egység itallapja, nem tudni, melyik a Lövőház utcai), Jégkert („715 Ft-tól”, sörönként
  nincs ár), Huso és Zsiráf Buda (itallap képként), Kassa, Kolbászda, Oscar, Vigadó (nincs ár a szövegben), Marxim,
  Osterbrau, Regnum, Bohém 16 (a honlap nem volt elérhető), Edelweiss a Bem sörözőben (a kiszerelés túl messze áll).
- Nyitvatartás-értelmező: két egymást átfedő idősáv ugyanarra a napra („11:00–23:00 11:00–01:00”) már nem egyértelmű.

## Buda: Krisztinaváros és a Vár – 2026-12-08 este

- Új területek: krisztinavaros (17 hely: Déli pályaudvar, Naphegy, Tabán), var (8 hely: Várkert, Palota út, Országház utca).
- Új árak: **Sunhill Bistro & Skybar** (üveges sörök, Coca-Cola) és **FELIX Kitchen & Bar** (Hübris Hüs csapolt 0,2 / 0,4 l;
  a számlához 15% szervizdíj jön). Összesen 59 hely, 342 ital.
- Kimaradt: Vagon Étterem (az itallap láthatóan nagyon régi: csapolt sör 390 Ft), Cheap-Cheap Csóka, Galéria 12, Jaromír
  (nincs ár a szövegben), Bed and Beers, Clock Pub, Maros, Serpince (a honlap nem volt elérhető).

## A becsült happy hourök kivétele – 2026-12-08 este

- A felhasználó kérése: „A fiktív happy houroket vegyük ki mostmár”.
- A becsült (normál eloszlással generált, „Becsült (nem valós adat)” címkéjű) idősávok törölve a data/happy-hours.json-ból;
  a generáló szkript (scripts/generate-happy-hours.ts, src/domain/syntheticHappyHour.ts) és az OSM-import lépése megszűnt.
- Maradt 9 hely valódi happy hourral: a honlapról kiolvasott 7 (A Grund, Passion, Morrison's 2, Pointer ×4) és két korábban
  kézzel, forrással rögzített sáv (BlastBeat Bar – blastbeatbar.hu, GoSip Bar – gosipbar.hu).
- A böngészőben korábban elmentett becsült sávokat az app sem mutatja (happyHourStatus és az összefésülés kiszűri);
  kocsmáros vagy felhasználó által felvitt happy hour továbbra is megjelenik.

## Utcakeresés és saroknevek – 2026-12-08 este

- Utcakeresés (a felhasználó kérése: „Ha rákeresnek egy utcára…, ahhoz dobja fel a legközelebbi kocsmát, vagy írja ki hogy
  nincs ilyen utca a térképen”): data/streets.json – 2399 utcanév a térkép csempéiből (scripts/build-streets.mjs,
  `npm run streets:build`; a térképfrissítő munkafolyamat automatikusan újragenerálja). Logika: src/domain/streetSearch.ts.
  - Rövidítések (u., krt., rkp.), házszám, irányítószám, kerület (IX.) nem számít; „Ráday” = Ráday utca; rossz jelleg
    („Bartók Béla utca”) is megtalálja.
  - Az utcán lévő kocsmák: a vonaltól 25 m-en belül, vagy a cím szerint (150 m-en belül) – a keresési körtől függetlenül.
  - Ha az utcán nincs kocsma: a 3 legközelebbi, az utcától mért távolsággal. Ha nincs ilyen utca: ezt írja ki.
  - „Mutasd a térképen”: az utca kiemelve (fénycsík), a térkép ráközelít.
- Saroknevek (a felhasználó kérése: „kizoomolva is csak a pontok jelenjenek meg, az egeret rátéve vagy rákattintva a pontra
  jelenjen meg a név”): a sarokpontok maradnak, a név csak rámutatásra / koppintásra jelenik meg.

## Nyitvatartás: a honlap az elsődleges – 2026-12-09

- A felhasználó döntése: „igen a honlap az elsődleges”. Ha a hely honlapjáról van nyitvatartás (és a letöltés fél évnél
  nem régebbi), az app azt mutatja „A hely honlapjáról” felirattal – akkor is, ha az OpenStreetMapben más áll.
  Fél évnél régebbi honlapos adat helyett az OSM él (ha ott van). Kézzel átírt nyitvatartáshoz nem nyúlunk.
- Jelenleg 73 helyen honlapos a nyitvatartás; ebből 43-nál az OSM-ben más áll – ezek az Ellenőrző panel
  „Nyitvatartás: az OpenStreetMapben más áll” részébe kerülnek (OSM-javításhoz).
- A böngészőben korábban elmentett helylistában is frissül (src/domain/websiteHours.ts: mergeHoursInfo).

## Képként közölt itallapok – szövegfelismerés (1c), 2026-12-09

- Jóváhagyás: „igen” (2026-12-09). Munkafolyamat: „Itallap-képek szövegfelismerése” (ocr-menus.yml, run_id = egy
  „Itallapok letöltése…” futás). A képeket / beszkennelt PDF-eket újra letölti (robots.txt, 1,5 mp szünet), tesseracttal
  (magyar + angol) kiolvassa, és a szöveget + kicsinyített képet a naplóba adja át; a naplót feldolgozás után töröljük.
- Ellenőrzés: minden tétel ára és neve a kiolvasott szövegben (verifyEntry), ÉS kézzel a képen is (név, ár, kiszerelés);
  ha a szövegfelismerés a kiszerelést elrontotta („0,5 l” → „0,5 |”), azt a képről ellenőriztük. Ahol a kiolvasás és a kép
  eltért (pl. Peroni a Vault 51-ben, Heineken az Illegalban), a tétel kimaradt.
- Első kör (42 honlap): 6 helyen 53 ital – Megálló Café & Bar, Ötker Snooker Club, Vault 51, Illegal mini, Staropramen
  Söröző, Zsiráf Buda (üdítő, házi bor). Összesen 65 hely, 395 ital.
- Kimaradt: 360 Bar (a honlap télen az Igloo Garden itallapját mutatja, sör nélkül), 12 honlapon nem volt itallap-kép,
  24-en a képen nem volt olvasható ár (étlap-fotók, dekor-képek), Levante (csak koktél / bor kiszerelés nélkül).

## Buda: Újlak, Óbuda, Gellérthegy–Kelenföld, Albertfalva, Városmajor – 2026-12-09

- Öt új terület (57 új hely; 836 hely, 829 a területeken belül). A térképkivágás északra 47.552-ig (Óbuda), nyugatra
  19.005-ig (Városmajor, Pasarét) és délre 47.452-ig (Albertfalva) bővült; az utcanév-index ezzel együtt frissült.
- Új árak (honlap, szöveges itallap): Passport Pub (Pasaréti út), Kobuci Kert, Glob Royal Biliárd Club, Glob Royal Club,
  Óbudai Kézműves Söröző – 24 ital. Összesen 70 hely, 419 ital.
- Kimaradt: Aranyhíd (házhozszállítós étlap, hibás karakterkódolás), Budapest Garden / Beer Company (az itallap külön PDF-ben,
  árak a szövegben nincsenek), A Majomhoz (a PDF-ben csak a pizzák szövegesek), Dürer Kert (csak bérleti díjak),
  Veranda (csak bor / koktél kiszerelés nélkül); a honlap nem volt elérhető: Aligátor, Miniatűr, Spirit, Tik-Tak.
- Képes itallap az új területeken nincs; a szövegfelismerés újrafutása a régi helyeknél nem talált új árat.
- Nyitvatartás a honlapról: Glob Royal Biliárd Club, Pas/sport Pub, Dürer Kert (heti program szerint), Budapest Garden.
  Javítás: lánc-honlapról (több hely egy gazdagépen, pl. pointerpub.hu) nem veszünk nyitvatartást – a „The Pointer Pub”
  két bejegyzése törölve (scripts/extract-hours.ts: placesPerHost).

## Margitsziget – 2026-12-09

- Saját terület („margitsziget”): a Margit hídtól az Árpád híd feletti csúcsig, a két Duna-ág közepéig; mindkét oldal a
  szomszédos területekkel közös él (átfedés: 0). Irányítószám: 1007 (az OSM-ben néha 1138).
- Bővítési felmérés: „Bővítési felmérés (OpenStreetMap)” munkafolyamat (scripts/survey-osm.mjs) – Budapest kocsmái
  kerületenként, és hol van sok a mostani területeken kívül. Csak naplóba ír.
- Javítás: a lánc-felismerés csak a gyökér vagy egyszintű címre vonatkozik (pointerpub.hu, pointerpub.hu/pubok/); a
  legalább kétszintű aloldal (elesztohaz.hu/reszeink/masikszoba/), vagy amelynek utolsó része a hely nevében szerepel
  (bestgoulashbudapest.com/bonnie/), a hely saját oldala, onnan a nyitvatartás átvehető.
- Nyitvatartás a honlapról a szigeten: Champs Sziget, Hippie Island, Paulaner Sörkert.
- Árak a szigeten: Champs Sziget (képes itallap, szövegfelismerés + kézi ellenőrzés a képen; 22 ital; a helyen +13%
  szervizdíj, az app a kiírt árat mutatja). Kimaradt: Paulaner Sörkert (a honlapon a 2025-ös étlap – régi), Hippie Island
  (a képeken nincs olvasható ár). Összesen 71 hely, 441 ital.

## Római part és Aquincum – 2026-12-09

- Saját terület („romai”): a Bogdáni úttól északra, nyugaton a Szentendrei út, északon a Czetz János köz – Czetz János
  utca – Pozsonyi utca, a Duna felől a Hajógyári-öböl és a főág közepe (a Hajógyári-sziget és a túlpart – Népsziget,
  Újpest – kimarad). A térképkivágás ehhez északra 47.595-ig bővült. Irányítószám: 1031, 1033, 1039 (Kossuth Lajos üdülőpart).
- 18 hely (Római tér, Római part, Nánási út, Kossuth Lajos üdülőpart). Árak: Bonyai Étterem (étlap PDF, 10 ital).
  Kimaradt: American Burger & Steak House (online rendelési oldal), Frankie's és Sörminta (nincs ár a honlapon),
  Fellini (a honlap nem volt elérhető). Képes itallap a területen nincs. Összesen 72 hely, 451 ital.

## Szezonális nyitvatartás – 2026-12-22

- Az OSM-es nyitvatartásban a hónap- / dátumtartományos szabályokat is értelmezzük („Oct-Mar off”,
  „Apr-Oct Mo-Su 16:00-00:00”, „May 27-Sep 28 …”, „Oct-Apr: …”). Korábban ezek hibásan jelentek meg: a csak nyáron nyitó
  helyek (pl. Pontoon, Kupak és Dugó, Kócsag) télen nyitva, a „télen zárva” jelölésű helyek (pl. Evezős Sörkert,
  Kobuci Kert, Fellini) egész évben zárva látszottak. 19 hely érintett.
- Szezonon kívül a jelzés: „Szezonon kívül zárva”; az adatlapon a hónapok magyarul (pl. „okt.–márc. zárva”).
- A honlapról vett nyitvatartás továbbra is elsődleges (pl. a Zsiráf Pest honlapja szerint télen is nyitva).
