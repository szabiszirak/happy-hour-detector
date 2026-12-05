# Scan & Sip – QR-kódos asztali rendelés és fizetés (ötlet és koncepció)

*Állapot: ötlet + működő demó-váz (2026-11-27). Különálló projekt; a Happy Hour Detector (HHD) stílusát és alapelveit viszi tovább, de annak kódját és tesztjeit nem érinti.*

## 1. Összefoglaló

A vendég beolvassa az asztalon (pulton, teraszon) lévő QR-kódot, a telefonja böngészőjében megnyílik a hely étlapja – app és regisztráció nélkül. Összeállítja a rendelést, Barionnal kifizeti, a pénz **közvetlenül a kocsma Barion-fiókjába** érkezik, a pultnál pedig megjelenik a **kifizetett** rendelés egy rövid átvételi kóddal. Ha valami elfogyott, a pult elutasítja (egészben vagy tételenként), és a rendszer **automatikusan visszatéríti** az árát.

Kinek jó?

- **Vendég:** nem kell sorban állni a pultnál vagy a pincérre várni; látja az árakat; egy érintéssel fizet; ha valami nincs, automatikusan visszakapja a pénzét.
- **Pultos:** egy képernyőn látja a kifizetett rendeléseket asztal + kód szerint; nincs „ki fizetett már?”, nincs elszökő vendég.
- **Tulajdonos:** gyorsabb kiszolgálás, több rendelés csúcsidőben, átlátható napi elszámolás.

## 2. A londoni minta – mit veszünk át és mit nem

Londonban a QR-os „scan, order, pay” mára alapszolgáltatás a kocsmákban (pl. Storekit, QikServe, Dines, Orderpay, Wi5 megoldásai).

Átvesszük:

- **App és fiók nélkül** – a QR a böngészőben nyit; a pubban ez a legfontosabb, különben marad a sor a pultnál.
- **Az asztal automatikusan kiválasztódik** a QR-kódból.
- **A pult csak kifizetett rendelést kap** – így nincs nyitott számla és „elfelejtett” fizetés.
- **Szüneteltetés csúcsidőben** – a pult egy kapcsolóval leállíthatja a QR-rendelést.
- **Borravaló** a felületen, opcionálisan.

Nem vesszük át:

- **Rejtett vendégdíj.** Volt rá példa, hogy egy londoni étterem plusz díjat számolt fel az appos fizetésért, ami komoly felháborodást váltott ki. Nálunk a vendég pontosan az étlapárat (+ opcionális borravalót) fizeti; a platform díját a hely viseli, átlátható módon.

## 3. Felhasználói út

**Vendég**

1. QR beolvasása → hely neve, asztal, étlap (kategóriák, árak, „elfogyott” jelölés).
2. Tételek, darabszám, megjegyzés („jéggel”, „citrommal”).
3. Kosár: borravaló (nincs / 5 / 10 / 15 %), **18+ megerősítés**, tájékoztató a visszatérítésről.
4. „Fizetés Barionnal” → Barion fizetőoldal (bankkártya, Apple Pay / Google Pay, Barion-tárca – a Barion kínálata szerint).
5. Visszairányítás → **állapotoldal**: átvételi kód (pl. `D6P`), „Fizetés ellenőrzése… → Kifizetve → Készül → Kész → Kihozva”.
6. Ha a pult elutasít valamit: „Visszatérítve: 980 Ft”.

**Pult**

1. Élő tábla: **Új / Készül / Kész – vinni** oszlopok; kártyán asztal, kód, tételek, megjegyzés.
2. Elfogad → Kész → Kihozva.
3. Elutasít: teljes rendelés vagy csak a bejelölt tételek + ok (Elfogyott / Záróra / …) → automatikus visszatérítés.
4. „Figyelmet igényel” sáv: eltérő fizetési adat, elakadt visszatérítés (újrapróbálás gombbal).
5. Étlap: tétel elfogyott / van; rendelés szüneteltetése; napi összesítő (rendelésszám, bevétel visszatérítés után, jutalék, visszatérítések).
6. QR-kódok nyomtatása asztalonként; kód cseréje (a régi azonnal érvénytelen).

**Admin (platform)**

Hely felvétele, a kocsma Barion-fiókjának (kedvezményezett) ellenőrzése a cégadatokkal, díjmodell beállítása, pultos-jogosultságok kiosztása.

## 4. A pénz útja – azonnali fizetés + visszatérítés

**Döntés (2026-11-27):** *azonnali* (Immediate) Barion-fizetés, elutasításkor *visszatérítéssel* – így a vendégnek a leggördülékenyebb (nincs „zárolt, de még nem terhelt” állapot). A foglalásos (Reservation) változat tartalékként dokumentálva marad (lásd 4.4).

```mermaid
sequenceDiagram
  participant V as Vendég (böngésző)
  participant S as Szerver (Cloud Functions)
  participant B as Barion
  participant P as Pult
  V->>S: createOrder(QR-token, kosár: tétel + db, borravaló, 18+)
  Note over S: token → hely + asztal<br/>árak az ÉTLAPBÓL (a kliens árat nem küld)<br/>order = pending_payment
  S->>B: POST /v2/Payment/Start (Payee = KOCSMA, jutalék = payee transaction)
  B-->>S: PaymentId + GatewayUrl
  S-->>V: átirányítás a Barion fizetőoldalára
  V->>B: fizetés
  B->>S: callback (csak PaymentId)
  S->>B: GET /v4/payment/{id}/paymentstate
  Note over S: összeg, pénznem, rendelés-azonosító,<br/>kedvezményezett egyezik? → paid (idempotens)
  S-->>P: új, KIFIZETETT rendelés (#D6P, 1-es asztal)
  B-->>V: visszairányítás → állapotoldal (csak megjelenítés)
  P->>S: Elfogad → Kész → Kihozva
  P->>S: (ha kell) Elutasít [tételek] + ok
  S->>B: POST /v2/Payment/Refund (teljes vagy részleges)
```

### 4.1 Közvetlen kifizetés a kocsmának

- A Barion `Payment/Start` kérésben a tranzakció **kedvezményezettje (Payee) a kocsma saját Barion-fiókja** – a vendég pénze oda érkezik, a platform nem „tartja” a pénzt.
- A platform jutaléka a kocsma tranzakciójához kapcsolt **payee transaction** (a Barion piactér-mintája szerint: a jóváírás után a jutalékrész a piactérhez kerül). Havidíjas modellnél ilyen tranzakció nincs.
- Feltétel: a kocsmának **regisztrált, aktív Barion-fiók** kell (a Barion dokumentációja szerint a payee transaction címzettje csak ilyen lehet), és a platformnak Barion-szerződés (bolt + POSKey, a facilitált / piactéri működés jóváhagyása).
- A kocsma a Barion-egyenlegéből a saját bankszámlájára utal (kivét) – a pontos menetét, időzítését és díját a Barionnal kell egyeztetni.

### 4.2 Biztonságos, szerveroldali igazolás

- **A kliens soha nem igazol fizetést.** A Barion visszairányítása után a vendég oldala csak megjelenít; a rendelés állapota nem változik tőle.
- A **callback** (Barion → szerver) csak a `PaymentId`-t adja; a szerver ezzel lekérdezi a **Payment/State**-et, és csak akkor teszi `paid`-re a rendelést, ha **minden** egyezik: fizetés- és rendelés-azonosító, pénznem (HUF), végösszeg, a kocsma tranzakciójának kedvezményezettje és összege. Eltérésnél `attention` (kézi ellenőrzés), a pult nem kapja meg kihozatalra.
- **Idempotencia:** ugyanaz a callback többször is jöhet; a második már nem változtat (állapotgép + tranzakció).
- **Késő callback:** ha a vendég előbb ér vissza, az állapotoldal lekérdezése is a szerveren át kérdez rá a Barionra.
- **Takarítás:** ütemezett feladat 10 percenként lezárja a fizetési ablakon (15 perc) túl függő rendeléseket.
- **Titkok:** a POSKey Secret Managerben; a domain-kód és a kliens sosem látja.

### 4.3 Visszatérítés

- **Teljes elutasítás:** `rejected → refund_pending → refunded` (a teljes összeg, borravalóval).
- **Részleges elutasítás** (pl. elfogyott a fröccs): a rendelés megy tovább; a kiesett tételek ára + a borravaló arányos része jár vissza; a ráeső platform-jutalék a kocsmának jóváíródik (elszámolás).
- Soha nem térítünk vissza többet, mint ami befizetett és még nem visszatérített.
- Ha a Barion visszautasítja: `refund_failed`, a pultnál „Visszatérítés újra” gomb + ütemezett újrapróbálás; a vendég „szólj a pultnál” üzenetet lát.
- Egyeztetendő a Barionnal: a payee transaction-nel elvitt jutalék visszatérítéskor hogyan kezelődik, és ki viseli a visszatérítés költségét.

### 4.4 Tartalék: foglalásos fizetés

A Barion támogatja a foglalást (Reservation): a vendég fizetésekor az összeg zárolódik, és csak a `FinishReservation` híváskor terhelődik. Előnye, hogy elfogyott italnál nincs visszatérítés; hátránya a „zárolt, de még nincs terhelve” állapot, ami a vendégnek zavaró lehet. Most nem ezt választottuk; a domain-modell (állapotgép, Barion-leképezés) a későbbi átállást lehetővé teszi.

## 5. Díjmodell – három változat (a döntés később születik)

A kódban mindhárom paraméterként szerepel (`FeeModel`), és helyenként beállítható. **A vendégre egyik változatban sem terhelünk külön díjat.** A Barion saját tranzakciós díja a szerződéstől függ – ezt a modell nem tartalmazza, és kitalált számot sem írunk be.

| Változat | Mit fizet a kocsma | Előny | Hátrány |
|---|---|---|---|
| **A) Havidíj** | fix havi összeg helyenként, rendelésenként 0 | kiszámítható, „no commission” üzenet (Londonban is népszerű) | kis forgalmú helynek drága lehet; a platform bevétele nem nő a forgalommal |
| **B) Tranzakciós jutalék** | a rendelés tételösszegének X%-a (opcionális min./max. tétellel), borravalóból nem | belépési küszöb nélkül, a hely csak a használatért fizet | nagy forgalomnál drága; „jutalékos platform” megítélés |
| **C) Vegyes** | kisebb havidíj + kisebb jutalék | kiegyensúlyozott | bonyolultabb elmagyarázni |

Nyitott kérdések: az árszintek; az első hónapok kedvezménye (pilot); a jutalék alapja (tételösszeg borravaló nélkül – javasolt); a Barion-díj ki viseli; számlázás a kocsma felé (havi összesítő).

## 5/A. Akciók, képek és promóciós kódok (2026-11-27)

**Döntés:** az „akció” a kocsmáros saját képe + rövid szöveg, ami a vendég étlapjának tetején azonnal megjelenik, amikor rendelni akar. Árat nem az akció módosít: **az árakat a kocsmáros maga állítja be** az étlapon (mentés után a vendégnél rögtön az új ár látszik). Ezen felül **promóciós kódok**: a kocsmáros dönti el, mire (kiválasztott italokra vagy mindenre) és mennyi (százalék vagy fix forint) kedvezmény jár.

- **Képek:** JPG / PNG / WebP, max. 8 MB, min. 300×300 px; a böngésző kicsinyíti (élesben 1200 px + 400 px-es bélyegkép) és újrakódolja (a fotó rejtett adatai – pl. GPS-hely – elvesznek). Előnézet mentés előtt. Hiányzó vagy hibás képnél kategóriaszínű, kezdőbetűs csempe. Csak saját feltöltés – letöltött / kitalált kép nem.
- **Akció-poszt:** kép (kötelező), cím, leírás, max. 6 hozzákötött ital (a vendég egy érintéssel kosárba teheti), látható / rejtett, opcionális lejárat.
- **Promóciós kód:** 3–16 karakter (kis/nagybetű, ékezet, szóköz nem számít: „nyár 10” = „NYAR10”); százalék (1–90%) vagy fix összeg; minden italra vagy kiválasztottakra; opcionális lejárat, felhasználási korlát, minimum jogosult összeg. **Egy rendeléshez egy kód**, nem halmozódik. A kedvezményt a szerver számolja, soronként egész forintra osztva (pontos részleges visszatérítéshez). A felhasználás csak **kifizetéskor** számít. A kódok titkosak: a vendég nem listázhatja őket (csak beírni tudja).
- **Ár-eltérés:** a kosár a szerver árajánlatát mutatja; ha fizetés előtt változott az ár vagy a kód érvényessége, a szerver nem indítja el a fizetést, hanem az új végösszeget adja vissza, és a vendég újra jóváhagyja.
- **Jutalék:** a ténylegesen fizetett (kedvezményes) tételösszegből.

## 5/A2. Kényelmi funkciók (2026-11-28)

- **Képek kezelése:** a kiválasztott kép „Kép eltávolítása” gombbal levehető az italról / akcióról (a képtárban marad; meglévő tételnél azonnal mentődik), vagy „Törlés a képtárból” – végleges, előtte megmutatja, hány italnál / akciónál használod. Akcióról levett kép → az akció rejtett lesz; kép nélkül nem kapcsolható be.
- **Gyorsválasztók a megjegyzéshez** (pl. „Jéggel”, „Citrommal”): a kocsmáros kategóriánként szerkeszti (max. 8, egyenként max. 24 karakter), a vendég egy érintéssel be/ki kapcsolja; a kézzel írt megjegyzés megmarad.
- **Kosár:** − / + / Eltávolít soronként, 5 mp-es Visszavonás, Kosár ürítése megerősítéssel, összesítő („4 tétel · 3 féle”).
- **Előző rendelés ismétlése** ugyanannál az asztalnál, ugyanabban a böngészőfülben: a mostani árakon, az elfogyott / megszűnt tételek kihagyásával (értesítéssel). Csak kifizetett rendelés ismételhető.
- **Élő állapot:** lépések időponttal (Fizetve → Készül → Kész → Kihozva), „frissítve X mp-e”, elutasításnál a pult indoklása és a visszatérített összeg; az étlapon „Aktív rendelés” sáv vezet vissza.
- **Pult:** Elfogyott / Elérhető kapcsoló tételenként, akciók Látható / Rejtve kapcsolója – azonnal a vendégnél.

## 5/A3. Vásárlói vélemények (2026-11-28)

- **Ki írhat:** csak az a vendég, akinek a rendelése ki van fizetve és **kihozva**, a saját vendégkulcsával; rendelésenként egy vélemény, a kihozatal után 7 napig, beküldés után 24 óráig szerkeszthető.
- **Mezők:** 1–5 csillag; max. 5 hangulatcímke a vendég saját szavaival (2–24 karakter, nincs előre megadott lista – javaslatként csak a többi vendég ugyanitt írt címkéi jelennek meg); nyilvános vélemény (max. 300); **javaslat a helynek** (max. 300) – csak a személyzet látja. Link, e-mail-cím és telefonszám nem írható.
- **Nyilvános címke:** csak ha legalább 2 különböző rendelés használja (a pult minden címkét lát, darabszámmal).
- **Hol látszik:** az étlap tetején tömör összesítő, alul „Vendégek véleménye” blokk; az állapotoldalon „Milyen volt?” kártya; a pulton „Visszajelzések” oldal (olvasatlan javaslatok); a Kocsmatúra térképes adatlapján, ha a hely `hhdPlaceId`-vel be van kötve.
- **Moderálás:** a kocsmáros nem törölhet, nem rejthet el és nem írhat véleményt; elrejteni csak admin tud. Semmit nem töltünk fel előre – a demó is üresen indul.

## 5/A4. Átfutási idő és statisztika (2026-12-05)

- **Mérés:** a fizetés szerveroldali igazolásától (ekkor jelenik meg a rendelés a pulton) a **„Kész”** gombig. A szerver rögzíti az állapotváltással együtt (`Order.fulfillment`: startedAt, acceptedAt, readyAt, servedAt, endedAt, outcome, durationMs). Újratöltés után is a mentett kezdésből számol; negatív idő nem lehet (óraeltérésnél 0 + jelzés); lezárás után fix; ismételt lépés nem írja felül. A „Kihozva” külön adat.
- **Pult:** a kártyán élő számláló (⏱ 4:12), lezárás után a rögzített idő; az **ⓘ** gomb részletei: megjelenés a pulton, elfogadás, Kész, kihozatal, teljes idő. „Ma lezárt rendelések” lista.
- **Vendég:** az időadat a vendég nézetébe nem kerül (a szerver kiválogatott formát ad, teszt figyeli).
- **Statisztika (Pult → Statisztika):** alap = a mai nap, ingyenes (rendelések, bevétel, kosár, borravaló, átlagos/medián átfutás, leglassabb, folyamatban/legrégebben vár, top 3 tétel, elutasítások, visszatérítések). Haladó = csak előfizetéssel: korábbi időszakok és összevetés, csúcsidő-hőtérkép, részidők, P90, célidő-teljesülés, lassulás forgalomban, legjobban/legkevésbé fogyó tételek, kódok hatása, asztalok, vélemények és gyorsaság, visszatérő vendégek száma (csak a darabszám jelenik meg; álnevesítve: `guestRef` = a böngésző véletlen azonosítója + hely, lenyomatolva), CSV-export. A hozzáférést a szerver dönti el (`Venue.plan`), a Firestore-szabályok szerint előfizetés nélkül a pult csak a 36 órán belüli rendeléseket olvashatja. **Minden adatot megőrzünk** – előfizetéskor visszamenőleg is látszik.
- **Demó:** a statisztika oldalon Alap / Előfizetett váltó (csak a kitalált demó helyen), és „minta-rendelések” gomb (30 nap, „minta-” azonosító, egy gombbal törölhető; valódi helyhez soha).

## 5/A5. Egygombos „Kész”, módosítás fizetés előtt, összeghatár (2026-12-05)

- **Pult:** a kártya jobb oldalán egy nagy **„✓ Kész”** gomb. Egy kattintás = elkészült és kihozva; a szerver ugyanazzal az időbélyeggel írja a readyAt/servedAt/endedAt mezőket, így az átfutás a Kész-ig tart. Az „Elfogad” és a köztes lépések megszűntek (régi rendeléseknél a részidők megmaradnak). Az ⓘ részletek és a görgethető „Ma lezárt rendelések” lista maradt. Elfogyott tételre kis „Elfogyott…” gomb → a meglévő, automatikus visszatérítéses út.
- **Visszavonás:** nincs időlimit – a „Kész” az adott **pultos napon** (hajnali 6:00-ig, Europe/Budapest) bármikor visszavonható (snackbar + a lezárt lista „↶ Visszavonás” gombja). Visszavonás után a számláló az eredeti kezdéstől fut tovább (`fulfillment.reopened` számolja). Másik napra a szerver `undo_window` hibát ad.
- **Módosítás fizetés előtt:** a kosárban nagyobb +/– gombok; egyértelmű szöveg, hogy fizetés után nincs módosítás, csak az elfogyott tétel automatikus visszatérítése.
- **Összeghatár-figyelmeztetés:** alapból 10 000 Ft; ha a végösszeg ≥ határ, a kosárban borostyán LED-sávos tájékoztató doboz látszik (fő tételekkel, pipa nélkül), és a **„Fizetés” gomb megnyomása után felugró ablak** kér megerősítést: **„Mégsem”** (vissza a kosárba) vagy **„Átnéztem, fizetek”** (indul a fizetés). A határt a vendég a kosárban átállíthatja (5 000 / 10 000 / 20 000 vagy egyedi, 1 000–300 000 Ft, 100 Ft-ra kerekítve; a böngészőben marad: `sas.amountWarnHuf`). Logika: `payClickAction()` (`src/domain/order/amountWarning.ts`).
- **Borravaló:** a gombokon csak a százalék látszik (Nem kérek / 5% / 10% / 15%); az összeg a végösszegben jelenik meg.

## 5/B. Navigáció – Vissza gomb a bal felső sarokban

Minden lépésben (étlap, kosár, fizetés, állapotoldal, pult, kínálat-szerkesztő, QR) ugyanott van a Vissza gomb, és a fejléc a megnyitott ablakok fölött is elérhető. A célt nem a böngésző előzményei döntik el (QR-ról érkezve nincs ilyen), hanem rögzített szülő-képernyők: nyitott ablak → bezárás; nem mentett módosítás → megerősítés; étlap teli kosárral → „Kilépsz? A kosarad megmarad”; fizetési oldal → a fizetés megszakítása (a szerver előbb ellenőrzi a Barionnál), vissza a kosárhoz; állapotoldal → ugyanannak az asztalnak az étlapja. Ha egy megszakított rendelésre utólag mégis befut a pénz, a rendelés „Figyelmet igényel” állapotba kerül, és a pult visszatérítheti – pénz nem vész el.

## 6. Adatmodell (Firestore)

| Gyűjtemény | Fő mezők | Ki írja |
|---|---|---|
| `venues/{id}` | név, `demo`, `hhdPlaceId?`, `barionPayee`, `payeeVerified`, `fee` (díjmodell), `status`, `orderingPaused` | admin; a szüneteltetést a hely személyzete |
| `venues/{id}/tables/{tid}` | címke, `tokenHash` (SHA-256), `active` | admin / szerver (token-csere) |
| `venues/{id}/menu/{iid}` | név, kategória, `priceHuf` (egész), kiszerelés, `available`, `imageId?` | a hely személyzete a szerveren át – **valódi helyhez kitalált ár soha** |
| `venues/{id}/images/{img}` | `src` (saját Storage), méret, formátum, bájt, alt | a hely személyzete (Storage-feltöltés + szerveres regisztráció) |
| `venues/{id}/posts/{pid}` | kép, cím, leírás, italok, látható, lejárat | a hely személyzete a szerveren át |
| `promoCodes/{venueId}/codes/{cid}` | kód, százalék / összeg, hatókör, aktív, lejárat, korlát, `usedCount` | a szerver (kliens nem olvashatja) |
| `staff/{uid}` | `venueIds[]` | admin |
| `orders/{oid}` | hely, asztal, tétel-pillanatkép, részösszeg, borravaló, végösszeg, díj-bontás, állapot, átvételi kód, `guestKeyHash`, `ageConfirmed`, `payment`, `refunds[]`, idővonal | **csak a szerver** |
| `venues/{id}/feedback/{orderId}` | csillag, címkék, nyilvános vélemény, időpontok, `hidden?` | **csak a szerver** (bárki olvashatja) |
| `feedbackPrivate/{venueId}/items/{orderId}` | javaslat a helynek, `readAt?` | **csak a szerver**; olvasni a hely személyzete |
| `paymentEvents/{id}` | PaymentId, rendelés, időpont, eredmény (audit) | **csak a szerver** |

**Állapotgép:** `pending_payment → paid → accepted → ready → served`; mellékágak: `payment_failed`, `expired`, `attention`, `rejected → refund_pending → refunded / refund_failed`. Fizetéshez kötött átmenetet csak a szerver, pultos átmenetet csak a hely személyzete hajthat végre; a vendég egyiket sem.

## 7. Képernyők (a demóban mind megvan)

- **Vendég:** étlap kategória-chipekkel → kosár (megjegyzés, borravaló, 18+) → Barion (a demóban szimulátor) → állapotoldal nagy átvételi kóddal és LED-folyamatjelzővel.
- **Pult:** élő tábla, elutasítás tételenként, „Figyelmet igényel” sáv, elfogyott-kapcsolók, szüneteltetés, napi összesítő.
- **QR-nyomtatás:** asztalonként egy kártya, nyomtatóbarát.
- **Stílus:** a HHD „Carbon Mint” palettája (karbon alap, menta LED-kiemelés, vékony fénycsíkok), mobil-első, jó kontraszt, `prefers-reduced-motion` tisztelete.

## 8. Biztonság és visszaélések

| Kockázat | Védelem |
|---|---|
| Hamis „sikeres fizetés” a kliensről | Csak a szerver állíthat `paid`-et, a Barion Payment/State alapján; Firestore-szabály: rendelést kliens nem írhat |
| Ármanipuláció | A kliens csak tételazonosítót és darabszámot küld; az árat a szerver az étlapból számolja |
| Eltérő összeg / kedvezményezett a fizetésben | Teljes egyezés-ellenőrzés → `attention`, kézi ellenőrzés |
| Dupla / késő callback | Idempotens állapotgép, tranzakciós írás, állapotoldali újralekérdezés, ütemezett takarítás |
| Lemásolt / lefotózott QR, „távoli tréfa-rendelés” | Csak előre fizetett rendelés jut a pultra (nincs kár); token-csere; szüneteltetés; később: nyitvatartás-ellenőrzés |
| Más vendég rendelésének lekérdezése | Titkos vendégkulcs (csak a lenyomata tárolt) |
| Pultos más hely rendeléseihez nyúl | `staff/{uid}.venueIds` ellenőrzés szerveren és szabályban |
| Túlzott visszatérítés | Felső korlát: befizetett − már visszatérített |

## 9. Jog és megfelelés – egyeztetendő (könyvelő, jogász, Barion)

- **Nyugta / számla:** a vendéglátóhelynek a QR-rendelésről is bizonylatot kell adnia; tisztázandó, hogy ez a hely pénztárgépéből / számlázójából vagy integráción át történik.
- **NTAK-adatszolgáltatás** (vendéglátás): a hely meglévő rendszere (RMS) hogyan kapja meg a QR-rendeléseket.
- **Alkohol 18+:** a vendég megerősíti; a pultos kihozatalkor ellenőrizheti; kiskorúnak nem szolgálunk ki.
- **GDPR:** a vendégtől nem kérünk nevet / e-mailt; a fizetési adatokat a Barion kezeli; adatkezelési tájékoztató és ÁSZF kell.
- **Barion-szerződés:** facilitált / piactéri működés, KYC a kocsmák felé, díjak.

## 10. Kapcsolat a Happy Hour Detectorral

- **2026-11-28 óta egy alkalmazás:** a térkép (`#/`) és a QR-rendelés (`#/scan`, `#/t/…`, `#/pult`) ugyanabban a webappban fut, közös adat-háttérrel; a Vissza gomb a rendelés kezdőoldaláról a térképre visz.
- Közös helyazonosító (`hhdPlaceId`): a bekötött hely térképes adatlapján megjelennek a rendelés utáni vélemények; később „Rendelj QR-ral” gomb is.
- A kitalált „Demó Kocsma” nem kerül a térképre – a Kocsmák lista tetején egy egyértelműen „DEMÓ · kitalált hely” jelölésű kártya vezet a kipróbáláshoz.
- Az étlapot a kocsmáros viszi fel – a HHD szabálya itt is érvényes: **valódi helyhez soha nem rendelünk kitalált árat, készletet, rendelést vagy pénzügyi / szponzorációs adatot.**
- A HHD „Szponzorált” ital-kiemelése később megjelenhet a Scan & Sip étlapján is, egyértelmű jelöléssel – az organikus sorrend itt sem megvehető.

## 11. Ütemterv

1. **Demó (kész):** kattintható vendég- és pult-felület, Barion-szimulátor, Vissza gomb mindenhol, kínálat-szerkesztő (árak, képek, akciók, promóciós kódok, gyorsválasztók), kényelmi funkciók, vásárlói vélemények, a térképes alkalmazással összevonva.
2. **Barion tesztkörnyezet:** Firebase-projekt, Cloud Functions élesítése, `api.test.barion.com`, teszt-POSKey Secret Managerben; a mezőnevek ellenőrzése (Payment/State tranzakció-mezők, Refund `AmountToRefund`), e2e próbafizetések.
3. **Pilot egy partnerkocsmával:** saját Barion-fiók, valódi étlap a kocsmárostól, 3–5 asztal, nyomtatott QR-ok; visszajelzések.
4. **Bővítés:** nyitvatartás-ellenőrzés, hangjelzés / értesítés a pultnál, napi elszámolás-export, nyugta- / NTAK-integráció, HHD-összekötés.

## 12. Nyitott kérdések

- Díjmodell és árszintek (5. pont).
- Barion: facilitált működés feltételei, díjak, jutalék kezelése visszatérítéskor, kivét a kocsma bankszámlájára.
- Nyugta / NTAK megoldása.
- Melyik Firebase-projekt (külön, vagy a közös `happyhour-a52e9`)?
- Szükséges-e pultos-bejelentkezés helyett eszközhöz kötött „pult-mód” (tablet a pulton)?

## 13. Jövőbeli ötletek

**M4. Kör-összesítő (jövőbeli ötlet – nincs beépítve)**

**Röviden:** egy asztalnál ülő társaság rendeléseit „körökre” bontva összesíti az este során: ki mit rendelt, mennyit fizetett, ki következik a következő körrel, és mennyi jut egy főre.

- **Lehetséges formák:** **(a) asztal-összesítő:** az asztal QR-kódjáról leadott rendelések listája az este folyamán, csak az önkéntesen csatlakozott társaságnak látható (közös asztal-kóddal); **(b) kör-kalkulátor:** „ez a kör 4 fő × 1 csapolt = X Ft”, és ki következik; **(c) elszámolás:** ki mennyit fizetett, és ki kinek mennyivel tartozik – csak kijelzés, pénzmozgás nélkül.
- **Miért jó:** a célközönség, a baráti társaságok természetes működését követi; kevesebb vita a számla körül; a kocsmának átláthatóbb egy nagy asztal.
- **Nyitott kérdések és kockázatok:** adatvédelem: más rendelését csak önkéntes csatlakozás után lehet látni; felelős alkoholfogyasztás: ne versenyeztessen, és ne buzdítson újabb körre; ha valaha osztott fizetéssel járna, a Barion támogatását és a jogi feltételeket külön meg kell vizsgálni; kapcsolódik a J7 Kocsmatúra-útvonal ötlethez.
- **Állapot:** ötlet (2026-11-28). A kódban nincs megvalósítva; a döntés később születik.
