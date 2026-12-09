// Az app területei: négyszögek, amelyek sarkait az OSM-ből pontosítjuk (scripts/osm-corners.mjs → data/areas.json).
// Hálózat nélkül is használható (a sarkok alap-koordinátái itt vannak, közelítőleg).
// A határoló körutak / utcák túloldala más irányítószámú, ezért a sokszög mellett az irányítószámot is nézzük.

/** Sarkok: OSM-keresés + közelítő alap-koordináta, ha az Overpass nem érhető el. */
export const CORNERS = {
  "Fővám tér": { lat: 47.486455, lng: 19.057664, query: `nwr["name"="Fővám tér"]["highway"]`, match: (t) => t.name === "Fővám tér" && t.highway },
  "Kálvin tér": { lat: 47.489432, lng: 19.061488, query: `nwr["name"="Kálvin tér"]["highway"]`, match: (t) => t.name === "Kálvin tér" && t.highway },
  // Corvin negyed: az Üllői út és a József / Ferenc körút kereszteződése (2026-12-05 óta rögzített, a térkép utcavonalaiból)
  "Corvin negyed": { lat: 47.485796, lng: 19.0698, pinned: true },
  // Boráros tér: 2026-12-05 óta rögzített (a Ferenc körút és a Soroksári út közös határpontja)
  "Boráros tér": { lat: 47.480488, lng: 19.067308, pinned: true },
  // Astoria: a Rákóczi út / Kossuth Lajos utca és a Károly / Múzeum körút kereszteződése (2026-12-05 óta rögzített,
  // a térkép utcavonalaiból számolva – korábban az M2 megálló közepe, ami ~140 m-rel keletebbre esett)
  Astoria: { lat: 47.494381, lng: 19.059952, pinned: true },
  // Március 15. tér: maga a tér (az Erzsébet híd pesti hídfője mellett)
  "Március 15. tér": { lat: 47.4923, lng: 19.0518, query: `nwr["name"="Március 15. tér"]["highway"]`, match: (t) => t.name === "Március 15. tér" && t.highway },
  // 2026-12-05: a bővítés sarkai a valódi utcakereszteződések (a térkép utcavonalaiból számolva, rögzítve).
  // A megállók / terek közepe 40–140 m-rel is eltért a kereszteződéstől, ami a körút túloldalát hozta be.
  "Blaha Lujza tér": { lat: 47.497175, lng: 19.070623, pinned: true }, // Rákóczi út × Erzsébet / József körút
  "Deák Ferenc tér": { lat: 47.4976, lng: 19.0552, pinned: true }, // a Károly körút vége, a Király utca eleje
  "Király utca / Erzsébet körút": { lat: 47.503328, lng: 19.065624, pinned: true },
  // 2026-12-05 (bővítés a Nagyvárad térig): utcakereszteződések a térkép utcavonalaiból, rögzítve
  "Nagyvárad tér": { lat: 47.479111, lng: 19.089319, pinned: true }, // Üllői út × Haller utca / Orczy út
  "Haller utca / Soroksári út": { lat: 47.474756, lng: 19.070306, pinned: true },
  "Orczy tér": { lat: 47.48916, lng: 19.0913, pinned: true }, // a Fiumei út vége, az Orczy út eleje
  // 2026-12-08 (bővítés a Belváros és Lipótváros felé): utcakereszteződések a térkép utcavonalaiból, rögzítve
  "József Attila utca / Bajcsy-Zsilinszky út": { lat: 47.49951, lng: 19.05484, pinned: true },
  "Széchenyi István tér": { lat: 47.4987, lng: 19.04859, pinned: true }, // a József Attila utca vége
  "Nyugati tér": { lat: 47.5103, lng: 19.0553, pinned: true }, // Bajcsy-Zsilinszky út × Szent István / Teréz körút
  "Jászai Mari tér": { lat: 47.51317, lng: 19.04786, pinned: true }, // a Szent István körút vége, a Margit híd pesti hídfője
  // 2026-12-08 (Terézváros, Külső-Erzsébetváros, Újlipótváros)
  "Király utca / Rottenbiller utca": { lat: 47.50714, lng: 19.07198, pinned: true }, // Lövölde tér
  "Rákóczi út / Rottenbiller utca": { lat: 47.49949, lng: 19.07916, pinned: true },
  "Váci út / Dráva utca": { lat: 47.52454, lng: 19.06327, pinned: true },
  "Dráva utca (rakpart)": { lat: 47.52648, lng: 19.05501, pinned: true },
  // 2026-12-08: a pesti gyűrűig (Róbert Károly – Hungária – Könyves Kálmán krt.); kereszteződések a térkép utcavonalaiból
  "Hősök tere": { lat: 47.514434, lng: 19.077104, pinned: true }, // Dózsa György út × Andrássy út
  "Kacsóh Pongrác út / Hermina út": { lat: 47.518552, lng: 19.08561, pinned: true }, // az Állatkerti körút vége
  "Kacsóh Pongrác út / Hungária körút": { lat: 47.51966, lng: 19.086977, pinned: true },
  "Róbert Károly körút / Hungária körút": { lat: 47.522238, lng: 19.082906, pinned: true },
  "Árpád híd": { lat: 47.536462, lng: 19.058707, pinned: true }, // a Róbert Károly körút vége
  "Dózsa György út / Városligeti fasor": { lat: 47.511164, lng: 19.080674, pinned: true },
  "Dózsa György út / Thököly út": { lat: 47.503964, lng: 19.088895, pinned: true },
  "Baross tér": { lat: 47.5007, lng: 19.082, pinned: true }, // a Thököly út eleje
  "Thököly út / Hungária körút": { lat: 47.511453, lng: 19.098782, pinned: true },
  "Dózsa György út / Kerepesi út": { lat: 47.499686, lng: 19.102768, pinned: true }, // a Dózsa György út déli vége
  "Kerepesi út / Hungária körút": { lat: 47.500219, lng: 19.10836, pinned: true },
  "Hungária körút / Kőbányai út": { lat: 47.488749, lng: 19.108644, pinned: true }, // innen Könyves Kálmán körút
  "Könyves Kálmán körút / Üllői út": { lat: 47.475535, lng: 19.098763, pinned: true },
  "Könyves Kálmán körút / Soroksári út": { lat: 47.468781, lng: 19.075936, pinned: true },
  // Buda – Bartók negyed (2026-12-08): utcakereszteződések a térképcsempékből (scripts/download-map.sh)
  "Szent Gellért tér (budai hídfő)": { lat: 47.484787, lng: 19.053176, pinned: true },
  "Kelenhegyi út / Mányoki út": { lat: 47.482978, lng: 19.049928, pinned: true },
  "Mányoki út / Ménesi út": { lat: 47.479516, lng: 19.048751, pinned: true },
  "Ménesi út / Himfy utca": { lat: 47.479675, lng: 19.046795, pinned: true },
  "Himfy utca / Villányi út": { lat: 47.477949, lng: 19.046414, pinned: true },
  "Móricz Zsigmond körtér / Karinthy Frigyes út": { lat: 47.47763, lng: 19.048241, pinned: true },
  "Karinthy Frigyes út / Irinyi József utca": { lat: 47.475332, lng: 19.055682, pinned: true },
  "Petőfi híd (budai hídfő)": { lat: 47.477541, lng: 19.060915, pinned: true },
  // Buda – Lágymányos és a Feneketlen-tó környéke (2026-12-08 este)
  "Fehérvári út / Móricz Zsigmond körtér": { lat: 47.476287, lng: 19.047042, pinned: true },
  "Fehérvári út / Hamzsabégi út": { lat: 47.471503, lng: 19.045387, pinned: true },
  "Fehérvári út / Dombóvári út": { lat: 47.47083, lng: 19.04532, pinned: true },
  "Rákóczi híd (budai hídfő)": { lat: 47.468639, lng: 19.064602, pinned: true },
  "Villányi út / Tas vezér utca": { lat: 47.478932, lng: 19.040439, pinned: true },
  "Tas vezér utca / Bartók Béla út": { lat: 47.474734, lng: 19.037958, pinned: true },
  "Bukarest utca / Bartók Béla út": { lat: 47.474929, lng: 19.039947, pinned: true },
  "Bukarest utca / Hamzsabégi út": { lat: 47.472565, lng: 19.039792, pinned: true },
  // Buda – Víziváros és a Széll Kálmán tér környéke (2026-12-08 este)
  "Margit híd (budai hídfő)": { lat: 47.514523, lng: 19.038553, pinned: true },
  "Margit körút / Keleti Károly utca": { lat: 47.511183, lng: 19.032521, pinned: true },
  "Keleti Károly utca / Marczibányi tér": { lat: 47.512826, lng: 19.023761, pinned: true },
  "Marczibányi tér / Garas utca": { lat: 47.513241, lng: 19.020408, pinned: true },
  "Garas utca / Szilágyi Erzsébet fasor": { lat: 47.509161, lng: 19.017329, pinned: true },
  "Szilágyi Erzsébet fasor / Széll Kálmán tér": { lat: 47.508233, lng: 19.021395, pinned: true },
  "Széll Kálmán tér / Krisztina körút": { lat: 47.507496, lng: 19.022157, pinned: true },
  "Várfok utca / Batthyány utca": { lat: 47.505946, lng: 19.025453, pinned: true },
  "Batthyány utca / Donáti utca": { lat: 47.506665, lng: 19.034906, pinned: true },
  "Donáti utca / Hunyadi János út": { lat: 47.501088, lng: 19.036232, pinned: true },
  "Clark Ádám tér (budai hídfő)": { lat: 47.498559, lng: 19.040554, pinned: true },
  // Buda – Krisztinaváros, Déli pályaudvar, Tabán és a Vár (2026-12-08 este)
  "Attila út / Krisztina körút (észak)": { lat: 47.504888, lng: 19.024431, pinned: true },
  "Krisztina tér": { lat: 47.495698, lng: 19.035798, pinned: true },
  "Attila út / Döbrentei tér": { lat: 47.490824, lng: 19.045039, pinned: true },
  "Hegyalja út / Döbrentei tér": { lat: 47.490181, lng: 19.045725, pinned: true },
  "Erzsébet híd (budai hídfő)": { lat: 47.490099, lng: 19.046943, pinned: true },
  "Hegyalja út / Jagelló út": { lat: 47.487029, lng: 19.023854, pinned: true },
  "Jagelló út / Böszörményi út": { lat: 47.490639, lng: 19.016014, pinned: true },
  "Böszörményi út (Déli pályaudvar)": { lat: 47.4982, lng: 19.0215, pinned: true },
  "Városmajor utca / Krisztina körút": { lat: 47.501673, lng: 19.023622, pinned: true },
  "Városmajor utca / Csaba utca": { lat: 47.504502, lng: 19.01965, pinned: true },
  "Krisztina körút / Csaba utca": { lat: 47.50638, lng: 19.022977, pinned: true },
  // felirat nélküli határpontok
  "Népszínház utca / Fiumei út": { lat: 47.493155, lng: 19.087104, fixed: true },
  "Népszínház utca / József körút": { lat: 47.496232, lng: 19.070903, fixed: true },
  // Rögzített segédpontok a Dunában (nem OSM-ből, nincs felirat): a Belgrád rakpart házsora is a területbe esik.
  // A folyón nincs hely, ezért a víz bevonása nem hoz be helyet; a budai part ~150–250 m-re nyugatabbra van.
  "Duna (Szabadság híd)": { lat: 47.486, lng: 19.0552, fixed: true },
  "Duna (Erzsébet híd)": { lat: 47.4915, lng: 19.0495, fixed: true },
  "Duna (Lánchíd)": { lat: 47.4985, lng: 19.044, fixed: true },
  "Duna (Margit híd)": { lat: 47.5125, lng: 19.0445, fixed: true },
  "Duna (Dráva utca)": { lat: 47.527, lng: 19.0525, fixed: true },
  // a Margitsziget és Pest közötti ágban (a térkép vízfelületéből) – a sziget kimarad
  "Duna (Népfürdő)": { lat: 47.53, lng: 19.0544, fixed: true },
  "Duna (Vizafogó)": { lat: 47.533, lng: 19.0553, fixed: true },
  "Duna (Árpád híd)": { lat: 47.5362, lng: 19.056, fixed: true },
  "Duna (Petőfi híd)": { lat: 47.4795, lng: 19.063, fixed: true },
  "Duna (Millenniumi)": { lat: 47.474, lng: 19.0665, fixed: true },
  "Duna (Rákóczi híd)": { lat: 47.4675, lng: 19.0675, fixed: true },
  // 2026-12-09: Buda tovább – Újlak és Rózsadomb alja, Óbuda, Gellérthegy–Kelenföld, Albertfalva, Városmajor
  // (a sarkok a térkép utcavonalaiból számolt valódi kereszteződések, rögzítve)
  "Szemlőhegy utca / Vérhalom utca": { lat: 47.520135, lng: 19.028814, pinned: true },
  "Vérhalom utca / Kavics utca": { lat: 47.520291, lng: 19.030166, pinned: true },
  "Kavics utca / Frankel Leó út": { lat: 47.521321, lng: 19.036986, pinned: true },
  "Frankel Leó út / Zsigmond tér": { lat: 47.522446, lng: 19.036895, pinned: true },
  "Zsigmond tér / Bécsi út": { lat: 47.524473, lng: 19.036882, pinned: true },
  "Bécsi út / Szépvölgyi út (Kolosy tér)": { lat: 47.52759, lng: 19.037518, pinned: true },
  "Bécsi út / Nagyszombat utca": { lat: 47.532216, lng: 19.036818, pinned: true },
  "Nagyszombat utca / Árpád fejedelem útja": { lat: 47.531832, lng: 19.042348, pinned: true },
  "Bécsi út / Vörösvári út": { lat: 47.5477, lng: 19.0289, pinned: true },
  "Hévízi út / Vörösvári út": { lat: 47.547704, lng: 19.031335, pinned: true },
  "Hévízi út / Bogdáni út": { lat: 47.55032, lng: 19.037311, pinned: true },
  "Bogdáni út / Szentendrei út": { lat: 47.549757, lng: 19.043526, pinned: true },
  "Bartók Béla út (Etele tér)": { lat: 47.4681, lng: 19.0225, pinned: true },
  "Galvani utca / Budafoki út": { lat: 47.454695, lng: 19.051779, pinned: true },
  "Galvani utca / Fehérvári út": { lat: 47.455961, lng: 19.039993, pinned: true },
  "Andor utca / Egér út": { lat: 47.457277, lng: 19.027052, pinned: true },
  "Jagelló út / Németvölgyi út": { lat: 47.489962, lng: 19.010245, pinned: true },
  "Kútvölgyi út / Szilágyi Erzsébet fasor": { lat: 47.509963, lng: 19.008593, pinned: true },
  "Pasaréti út / Radna utca": { lat: 47.513712, lng: 19.007745, pinned: true },
  // Duna-közép a budai ágban (a Margitsziget és a Hajógyári-sziget kimarad) és délen, a térkép vízfelületéből
  "Duna (Lukács fürdő)": { lat: 47.519, lng: 19.0407, fixed: true },
  "Duna (Zsigmond tér)": { lat: 47.525, lng: 19.0415, fixed: true },
  "Duna (Nagyszombat utca)": { lat: 47.5312, lng: 19.0454, fixed: true },
  "Duna (Árpád híd, budai ág)": { lat: 47.537, lng: 19.05, fixed: true },
  "Duna (Hajógyári-sziget dél)": { lat: 47.54, lng: 19.0478, fixed: true },
  "Duna (Hajógyári-sziget)": { lat: 47.543, lng: 19.0475, fixed: true },
  "Duna (Hajógyári-öböl)": { lat: 47.546, lng: 19.0478, fixed: true },
  "Duna (Bogdáni út)": { lat: 47.5497, lng: 19.0486, fixed: true },
  // 2026-12-09: Római part és Aquincum
  "Szentendrei út / Czetz János köz": { lat: 47.57872, lng: 19.049, pinned: true },
  "Czetz János köz / Czetz János utca": { lat: 47.57862, lng: 19.05233, pinned: true },
  "Czetz János utca / Pozsonyi utca": { lat: 47.58179, lng: 19.05469, pinned: true },
  "Pozsonyi utca / Királyok útja": { lat: 47.57876, lng: 19.06373, pinned: true },
  // a Duna közepe a Római part előtt, délen a Hajógyári-öbölben (a Hajógyári-sziget kimarad) – a térkép vízfelületéből
  "Duna (Pozsonyi utca)": { lat: 47.5793, lng: 19.07, fixed: true },
  "Duna (Kossuth Lajos üdülőpart)": { lat: 47.576, lng: 19.0691, fixed: true },
  "Duna (Római part)": { lat: 47.572, lng: 19.0686, fixed: true },
  "Duna (Rómaifürdő)": { lat: 47.5655, lng: 19.0675, fixed: true },
  "Duna (Hajógyári-sziget északi csúcsa előtt)": { lat: 47.5612, lng: 19.0588, fixed: true },
  "Duna (Hajógyári-öböl, észak)": { lat: 47.56, lng: 19.057, fixed: true },
  "Duna (Hajógyári-öböl, Graphisoft park)": { lat: 47.558, lng: 19.0547, fixed: true },
  "Duna (Hajógyári-öböl, közép)": { lat: 47.556, lng: 19.0525, fixed: true },
  "Duna (Hajógyári-öböl, Mozaik utca)": { lat: 47.554, lng: 19.0503, fixed: true },
  "Duna (Hajógyári-öböl, dél)": { lat: 47.552, lng: 19.0488, fixed: true },
  // a Margitsziget északi csúcsa előtt (az Árpád híd felett, a két ág összefolyásánál)
  "Duna (Margitsziget északi csúcs)": { lat: 47.5392, lng: 19.0545, fixed: true },
  "Duna (Kopaszi-gát)": { lat: 47.464, lng: 19.0655, fixed: true },
  "Duna (Galvani híd)": { lat: 47.4545, lng: 19.0575, fixed: true },
  // nyugati segédpont Albertfalvánál (a Budaörsi út és a Somogyi út közötti tömbben, felirat nélkül)
  "Albertfalva (nyugat)": { lat: 47.464, lng: 19.018, fixed: true },
};

/**
 * Ívelt határutcák töréspontjai (2026-12-05): két sarok között a határ az utca középvonalát követi
 * (a Nagykörút íve 50–60 m-rel is eltér az egyenestől). A pontok a térkép (Protomaps / OpenStreetMap)
 * utcavonalaiból készültek, legfeljebb ~5 m eltéréssel; felirat nélküliek. Mindkét irányban használjuk,
 * így a szomszédos területek közös határa pontosan egybeesik.
 */
export const ROUTES = {
  "Szentendrei út (Aquincum)": { from: "Szentendrei út / Czetz János köz", to: "Bogdáni út / Szentendrei út", via: [{"lat": 47.57808, "lng": 19.049074}, {"lat": 47.576282, "lng": 19.048919}, {"lat": 47.575029, "lng": 19.04874}, {"lat": 47.574863, "lng": 19.048573}, {"lat": 47.571291, "lng": 19.047989}, {"lat": 47.57111, "lng": 19.047988}, {"lat": 47.570914, "lng": 19.048157}, {"lat": 47.568337, "lng": 19.048633}, {"lat": 47.560853, "lng": 19.047213}, {"lat": 47.559803, "lng": 19.04678}, {"lat": 47.559616, "lng": 19.046846}, {"lat": 47.557509, "lng": 19.046085}, {"lat": 47.556989, "lng": 19.045812}, {"lat": 47.556655, "lng": 19.045481}, {"lat": 47.556478, "lng": 19.045435}, {"lat": 47.556102, "lng": 19.045593}, {"lat": 47.555397, "lng": 19.045367}, {"lat": 47.555222, "lng": 19.045296}, {"lat": 47.555059, "lng": 19.045082}, {"lat": 47.554172, "lng": 19.044872}, {"lat": 47.553657, "lng": 19.044548}, {"lat": 47.552772, "lng": 19.044306}, {"lat": 47.552607, "lng": 19.044116}, {"lat": 47.552415, "lng": 19.044239}, {"lat": 47.552236, "lng": 19.044224}, {"lat": 47.550105, "lng": 19.043723}] },
  "Czetz János utca": { from: "Czetz János köz / Czetz János utca", to: "Czetz János utca / Pozsonyi utca", via: [{"lat": 47.579388, "lng": 19.052733}, {"lat": 47.58044, "lng": 19.05378}] },
  "Pozsonyi utca (Római part)": { from: "Czetz János utca / Pozsonyi utca", to: "Pozsonyi utca / Királyok útja", via: [{"lat": 47.581165, "lng": 19.05616}] },
  "Attila út (észak)": { from: "Attila út / Krisztina körút (észak)", to: "Krisztina tér", via: [{"lat": 47.502198, "lng": 19.026924}] },
  "Attila út (Tabán)": { from: "Krisztina tér", to: "Attila út / Döbrentei tér", via: [{"lat": 47.493595, "lng": 19.039272}, {"lat": 47.492206, "lng": 19.043064}, {"lat": 47.492182, "lng": 19.043712}, {"lat": 47.491829, "lng": 19.04364}, {"lat": 47.491138, "lng": 19.044866}] },
  "Hegyalja út": { from: "Hegyalja út / Jagelló út", to: "Hegyalja út / Döbrentei tér", via: [{"lat": 47.487486, "lng": 19.02439}, {"lat": 47.488174, "lng": 19.026347}, {"lat": 47.488311, "lng": 19.030382}, {"lat": 47.488791, "lng": 19.033494}, {"lat": 47.489979, "lng": 19.036925}, {"lat": 47.490559, "lng": 19.04082}, {"lat": 47.490174, "lng": 19.044205}] },
  "Jagelló út": { from: "Jagelló út / Böszörményi út", to: "Hegyalja út / Jagelló út", via: [{"lat": 47.490463, "lng": 19.016641}, {"lat": 47.487301, "lng": 19.022462}] },
  "Böszörményi út": { from: "Böszörményi út (Déli pályaudvar)", to: "Jagelló út / Böszörményi út", via: [{"lat": 47.497843, "lng": 19.021069}, {"lat": 47.495333, "lng": 19.019586}, {"lat": 47.492872, "lng": 19.016746}] },
  "Városmajor utca": { from: "Városmajor utca / Krisztina körút", to: "Városmajor utca / Csaba utca", via: [{"lat": 47.50183, "lng": 19.022901}, {"lat": 47.502422, "lng": 19.021893}, {"lat": 47.503874, "lng": 19.020681}] },
  "Margit körút (budai)": { from: "Margit híd (budai hídfő)", to: "Margit körút / Keleti Károly utca", via: [{"lat": 47.514576, "lng": 19.036941}, {"lat": 47.514373, "lng": 19.035813}, {"lat": 47.511864, "lng": 19.034386}] },
  "Keleti Károly utca": { from: "Margit körút / Keleti Károly utca", to: "Keleti Károly utca / Marczibányi tér", via: [{"lat": 47.511888, "lng": 19.030189}, {"lat": 47.511824, "lng": 19.029887}, {"lat": 47.512666, "lng": 19.025817}] },
  "Garas utca": { from: "Marczibányi tér / Garas utca", to: "Garas utca / Szilágyi Erzsébet fasor", via: [{"lat": 47.511453, "lng": 19.019453}] },
  "Szilágyi Erzsébet fasor": { from: "Garas utca / Szilágyi Erzsébet fasor", to: "Szilágyi Erzsébet fasor / Széll Kálmán tér", via: [{"lat": 47.508855, "lng": 19.017878}] },
  "Várfok utca": { from: "Széll Kálmán tér / Krisztina körút", to: "Várfok utca / Batthyány utca", via: [{"lat": 47.507249, "lng": 19.023037}, {"lat": 47.50611, "lng": 19.024779}] },
  "Batthyány utca": { from: "Várfok utca / Batthyány utca", to: "Batthyány utca / Donáti utca", via: [{"lat": 47.507188, "lng": 19.029929}, {"lat": 47.507135, "lng": 19.032346}] },
  "Donáti utca": { from: "Batthyány utca / Donáti utca", to: "Donáti utca / Hunyadi János út", via: [{"lat": 47.506226, "lng": 19.035054}, {"lat": 47.505069, "lng": 19.03613}, {"lat": 47.50365, "lng": 19.036467}, {"lat": 47.502996, "lng": 19.037147}, {"lat": 47.50241, "lng": 19.036781}, {"lat": 47.501495, "lng": 19.03673}] },
  "Hunyadi János út": { from: "Donáti utca / Hunyadi János út", to: "Clark Ádám tér (budai hídfő)", via: [{"lat": 47.498217, "lng": 19.039725}] },
  "Dombóvári út": { from: "Rákóczi híd (budai hídfő)", to: "Fehérvári út / Dombóvári út", via: [{"lat": 47.468167, "lng": 19.06381}, {"lat": 47.468525, "lng": 19.057428}, {"lat": 47.469201, "lng": 19.053552}, {"lat": 47.469898, "lng": 19.050759}] },
  "Villányi út": { from: "Himfy utca / Villányi út", to: "Villányi út / Tas vezér utca", via: [{"lat": 47.478384, "lng": 19.042329}] },
  "Tas vezér utca": { from: "Villányi út / Tas vezér utca", to: "Tas vezér utca / Bartók Béla út", via: [{"lat": 47.475733, "lng": 19.038312}] },
  "Bukarest utca": { from: "Bukarest utca / Bartók Béla út", to: "Bukarest utca / Hamzsabégi út", via: [{"lat": 47.474296, "lng": 19.040058}, {"lat": 47.472889, "lng": 19.039018}] },
  "Kelenhegyi út": { from: "Szent Gellért tér (budai hídfő)", to: "Kelenhegyi út / Mányoki út", via: [{"lat": 47.48453, "lng": 19.052628}, {"lat": 47.484011, "lng": 19.050505}, {"lat": 47.483746, "lng": 19.050139}] },
  "Mányoki út": { from: "Kelenhegyi út / Mányoki út", to: "Mányoki út / Ménesi út", via: [{"lat": 47.482011, "lng": 19.049625}, {"lat": 47.481458, "lng": 19.049624}, {"lat": 47.481066, "lng": 19.049773}, {"lat": 47.480178, "lng": 19.049562}, {"lat": 47.479846, "lng": 19.049319}] },
  "Ménesi út": { from: "Mányoki út / Ménesi út", to: "Ménesi út / Himfy utca", via: [{"lat": 47.479726, "lng": 19.047851}] },
  "Karinthy Frigyes út": { from: "Móricz Zsigmond körtér / Karinthy Frigyes út", to: "Karinthy Frigyes út / Irinyi József utca", via: [{"lat": 47.477313, "lng": 19.04905}, {"lat": 47.475557, "lng": 19.055171}] },
  "Irinyi József utca": { from: "Karinthy Frigyes út / Irinyi József utca", to: "Petőfi híd (budai hídfő)", via: [{"lat": 47.475434, "lng": 19.056371}, {"lat": 47.477413, "lng": 19.060499}] },
  "József körút": { from: "Blaha Lujza tér", to: "Népszínház utca / József körút", via: [{"lat": 47.496541, "lng": 19.070677}] },
  "József körút (déli)": { from: "Népszínház utca / József körút", to: "Corvin negyed", via: [{"lat": 47.495785, "lng": 19.070842}, {"lat": 47.492889, "lng": 19.071125}, {"lat": 47.490384, "lng": 19.070775}, {"lat": 47.490213, "lng": 19.070584}, {"lat": 47.489489, "lng": 19.070656}, {"lat": 47.486629, "lng": 19.070204}, {"lat": 47.486272, "lng": 19.070134}] },
  "Ferenc körút": { from: "Corvin negyed", to: "Boráros tér", via: [{"lat": 47.485323, "lng": 19.069806}, {"lat": 47.482202, "lng": 19.068539}, {"lat": 47.481193, "lng": 19.067971}] },
  "Üllői út (külső)": { from: "Corvin negyed", to: "Nagyvárad tér", via: [{"lat": 47.485662, "lng": 19.070445}, {"lat": 47.482193, "lng": 19.080364}, {"lat": 47.482119, "lng": 19.080904}, {"lat": 47.482186, "lng": 19.081252}, {"lat": 47.482141, "lng": 19.082709}, {"lat": 47.481435, "lng": 19.082478}, {"lat": 47.47985, "lng": 19.086953}] },
  "Haller utca": { from: "Nagyvárad tér", to: "Haller utca / Soroksári út", via: [{"lat": 47.477233, "lng": 19.084786}, {"lat": 47.476193, "lng": 19.077446}, {"lat": 47.476246, "lng": 19.077139}, {"lat": 47.476088, "lng": 19.076657}, {"lat": 47.475236, "lng": 19.070907}, {"lat": 47.475151, "lng": 19.070669}] },
  "Soroksári út": { from: "Haller utca / Soroksári út", to: "Boráros tér", via: [{"lat": 47.475971, "lng": 19.069408}, {"lat": 47.478769, "lng": 19.068358}, {"lat": 47.478965, "lng": 19.068381}, {"lat": 47.479121, "lng": 19.068235}, {"lat": 47.479317, "lng": 19.06826}, {"lat": 47.479656, "lng": 19.068085}, {"lat": 47.480205, "lng": 19.067988}] },
  "Orczy út": { from: "Nagyvárad tér", to: "Orczy tér", via: [{"lat": 47.479644, "lng": 19.090445}, {"lat": 47.480385, "lng": 19.092276}, {"lat": 47.480841, "lng": 19.093253}, {"lat": 47.481185, "lng": 19.093463}, {"lat": 47.488161, "lng": 19.09248}, {"lat": 47.488537, "lng": 19.092334}, {"lat": 47.488831, "lng": 19.091073}] },
  "Fiumei út": { from: "Orczy tér", to: "Népszínház utca / Fiumei út", via: [{"lat": 47.489611, "lng": 19.091091}] },
  "Népszínház utca": { from: "Népszínház utca / Fiumei út", to: "Népszínház utca / József körút", via: [{"lat": 47.493334, "lng": 19.085936}, {"lat": 47.493608, "lng": 19.082183}, {"lat": 47.495553, "lng": 19.0736}] },
  "Rákóczi út": { from: "Astoria", to: "Blaha Lujza tér", via: [{"lat": 47.494471, "lng": 19.060613}, {"lat": 47.495406, "lng": 19.064354}] },
  "Üllői út": { from: "Corvin negyed", to: "Kálvin tér", via: [{"lat": 47.48949, "lng": 19.062094}] },
  "Múzeum körút": { from: "Kálvin tér", to: "Astoria", via: [{"lat": 47.490112, "lng": 19.06175}, {"lat": 47.491364, "lng": 19.061522}] },
  "Király utca": { from: "Deák Ferenc tér", to: "Király utca / Erzsébet körút", via: [{"lat": 47.497822, "lng": 19.055789}, {"lat": 47.500056, "lng": 19.059956}, {"lat": 47.501887, "lng": 19.06255}] },
  "Erzsébet körút": { from: "Király utca / Erzsébet körút", to: "Blaha Lujza tér", via: [{"lat": 47.502988, "lng": 19.066089}, {"lat": 47.500494, "lng": 19.068759}, {"lat": 47.498554, "lng": 19.070159}] },
  // 2026-12-08: Belváros-észak és Lipótváros határai
  "Kossuth Lajos utca – Szabad sajtó út": { from: "Március 15. tér", to: "Astoria", via: [{"lat": 47.492377, "lng": 19.05332}, {"lat": 47.493223, "lng": 19.05569}, {"lat": 47.494184, "lng": 19.059416}] },
  "Bajcsy-Zsilinszky út (Deák tér)": { from: "Deák Ferenc tér", to: "József Attila utca / Bajcsy-Zsilinszky út", via: [{"lat": 47.49842, "lng": 19.05479}] },
  "József Attila utca": { from: "József Attila utca / Bajcsy-Zsilinszky út", to: "Széchenyi István tér", via: [{"lat": 47.499213, "lng": 19.054248}, {"lat": 47.499161, "lng": 19.053991}] },
  "Bajcsy-Zsilinszky út": { from: "József Attila utca / Bajcsy-Zsilinszky út", to: "Nyugati tér", via: [{"lat": 47.509122, "lng": 19.055066}] },
  "Szent István körút": { from: "Nyugati tér", to: "Jászai Mari tér", via: [{"lat": 47.510743, "lng": 19.054909}] },
  // 2026-12-08: Terézváros, Külső-Erzsébetváros, Újlipótváros határai
  "Teréz körút": { from: "Nyugati tér", to: "Király utca / Erzsébet körút", via: [{"lat": 47.509794, "lng": 19.056995}, {"lat": 47.508846, "lng": 19.058224}, {"lat": 47.504977, "lng": 19.06378}] },
  "Király utca (külső)": { from: "Király utca / Erzsébet körút", to: "Király utca / Rottenbiller utca", via: [] },
  "Rottenbiller utca": { from: "Király utca / Rottenbiller utca", to: "Rákóczi út / Rottenbiller utca", via: [{"lat": 47.505469, "lng": 19.074287}, {"lat": 47.505169, "lng": 19.07458}, {"lat": 47.49995, "lng": 19.07928}] },
  "Rákóczi út (külső)": { from: "Blaha Lujza tér", to: "Rákóczi út / Rottenbiller utca", via: [] },
  "Váci út": { from: "Nyugati tér", to: "Váci út / Dráva utca", via: [{"lat": 47.510812, "lng": 19.055926}, {"lat": 47.512555, "lng": 19.057376}, {"lat": 47.515478, "lng": 19.059468}, {"lat": 47.517754, "lng": 19.06033}] },
  "Dráva utca": { from: "Váci út / Dráva utca", to: "Dráva utca (rakpart)", via: [{"lat": 47.5256, "lng": 19.0589}, {"lat": 47.5262, "lng": 19.0572}] },
  // 2026-12-08: a pesti gyűrű határai (töréspontok ≤12 m eltéréssel a középvonaltól)
  "Dózsa György út (Váci út – Hősök tere)": { from: "Váci út / Dráva utca", to: "Hősök tere", via: [{"lat": 47.519558, "lng": 19.071159}] },
  "Állatkerti körút": { from: "Hősök tere", to: "Kacsóh Pongrác út / Hermina út", via: [{"lat": 47.515847, "lng": 19.077731}] },
  "Kacsóh Pongrác út": { from: "Kacsóh Pongrác út / Hermina út", to: "Kacsóh Pongrác út / Hungária körút", via: [{"lat": 47.519003, "lng": 19.086678}, {"lat": 47.518856, "lng": 19.087354}, {"lat": 47.519427, "lng": 19.086756}] },
  "Hungária körút (Kacsóh – Róbert Károly)": { from: "Kacsóh Pongrác út / Hungária körút", to: "Róbert Károly körút / Hungária körút", via: [] },
  "Róbert Károly körút": { from: "Róbert Károly körút / Hungária körút", to: "Árpád híd", via: [{"lat": 47.528297, "lng": 19.073613}, {"lat": 47.529624, "lng": 19.071445}, {"lat": 47.529652, "lng": 19.07113}, {"lat": 47.530203, "lng": 19.07078}, {"lat": 47.530231, "lng": 19.070465}, {"lat": 47.530812, "lng": 19.069803}, {"lat": 47.531123, "lng": 19.068794}, {"lat": 47.531425, "lng": 19.06883}, {"lat": 47.531709, "lng": 19.068138}, {"lat": 47.532051, "lng": 19.067874}, {"lat": 47.531973, "lng": 19.06742}, {"lat": 47.532098, "lng": 19.067229}, {"lat": 47.532702, "lng": 19.06695}, {"lat": 47.532813, "lng": 19.066388}, {"lat": 47.533195, "lng": 19.066175}, {"lat": 47.533063, "lng": 19.065652}, {"lat": 47.533833, "lng": 19.065234}, {"lat": 47.533905, "lng": 19.064622}, {"lat": 47.534515, "lng": 19.063998}, {"lat": 47.535313, "lng": 19.062558}] },
  "Dózsa György út (Hősök tere – Városligeti fasor)": { from: "Hősök tere", to: "Dózsa György út / Városligeti fasor", via: [] },
  "Városligeti fasor": { from: "Dózsa György út / Városligeti fasor", to: "Király utca / Rottenbiller utca", via: [] },
  "Dózsa György út (Városligeti fasor – Thököly út)": { from: "Dózsa György út / Városligeti fasor", to: "Dózsa György út / Thököly út", via: [] },
  "Thököly út (Baross tér – Dózsa György út)": { from: "Baross tér", to: "Dózsa György út / Thököly út", via: [] },
  "Thököly út (Dózsa György út – Hungária körút)": { from: "Dózsa György út / Thököly út", to: "Thököly út / Hungária körút", via: [] },
  "Hungária körút (Kacsóh – Thököly)": { from: "Kacsóh Pongrác út / Hungária körút", to: "Thököly út / Hungária körút", via: [{"lat": 47.519046, "lng": 19.088141}, {"lat": 47.518708, "lng": 19.088388}, {"lat": 47.518659, "lng": 19.088695}, {"lat": 47.513033, "lng": 19.096916}] },
  "Hungária körút (Thököly – Kerepesi út)": { from: "Thököly út / Hungária körút", to: "Kerepesi út / Hungária körút", via: [{"lat": 47.511158, "lng": 19.099355}, {"lat": 47.507744, "lng": 19.10337}, {"lat": 47.505796, "lng": 19.105289}, {"lat": 47.502745, "lng": 19.107572}] },
  "Hungária körút (Kerepesi út – Kőbányai út)": { from: "Kerepesi út / Hungária körút", to: "Hungária körút / Kőbányai út", via: [{"lat": 47.496544, "lng": 19.109115}, {"lat": 47.493129, "lng": 19.109027}, {"lat": 47.491511, "lng": 19.108965}, {"lat": 47.49043, "lng": 19.108736}] },
  "Dózsa György út (Thököly út – Kerepesi út)": { from: "Dózsa György út / Thököly út", to: "Dózsa György út / Kerepesi út", via: [{"lat": 47.502136, "lng": 19.091022}, {"lat": 47.501727, "lng": 19.092499}, {"lat": 47.500413, "lng": 19.102427}] },
  "Kerepesi út": { from: "Dózsa György út / Kerepesi út", to: "Kerepesi út / Hungária körút", via: [{"lat": 47.499616, "lng": 19.103454}] },
  "Könyves Kálmán körút (Kőbányai út – Üllői út)": { from: "Hungária körút / Kőbányai út", to: "Könyves Kálmán körút / Üllői út", via: [{"lat": 47.487515, "lng": 19.108425}, {"lat": 47.487457, "lng": 19.108007}, {"lat": 47.487061, "lng": 19.107986}, {"lat": 47.486949, "lng": 19.107725}, {"lat": 47.486506, "lng": 19.107845}, {"lat": 47.476576, "lng": 19.099194}, {"lat": 47.476202, "lng": 19.099112}, {"lat": 47.475946, "lng": 19.098682}] },
  "Üllői út (Nagyvárad tér – Könyves Kálmán körút)": { from: "Nagyvárad tér", to: "Könyves Kálmán körút / Üllői út", via: [{"lat": 47.476827, "lng": 19.095198}, {"lat": 47.476628, "lng": 19.095337}, {"lat": 47.476761, "lng": 19.095752}, {"lat": 47.476561, "lng": 19.095891}] },
  "Könyves Kálmán körút (Üllői út – Soroksári út)": { from: "Könyves Kálmán körút / Üllői út", to: "Könyves Kálmán körút / Soroksári út", via: [{"lat": 47.475188, "lng": 19.098262}, {"lat": 47.474844, "lng": 19.098195}, {"lat": 47.47496, "lng": 19.097829}, {"lat": 47.47463, "lng": 19.097753}, {"lat": 47.473829, "lng": 19.09682}, {"lat": 47.468983, "lng": 19.080512}, {"lat": 47.468604, "lng": 19.077855}] },
  "Fiumei út (északi)": { from: "Népszínház utca / Fiumei út", to: "Rákóczi út / Rottenbiller utca", via: [{"lat": 47.494956, "lng": 19.085108}, {"lat": 47.49507, "lng": 19.084484}, {"lat": 47.495818, "lng": 19.084145}, {"lat": 47.496232, "lng": 19.083224}, {"lat": 47.496536, "lng": 19.083344}, {"lat": 47.497171, "lng": 19.082396}, {"lat": 47.499316, "lng": 19.080384}] },
  "Károly körút": { from: "Astoria", to: "Deák Ferenc tér", via: [{"lat": 47.495487, "lng": 19.059145}, {"lat": 47.495773, "lng": 19.058818}, {"lat": 47.497331, "lng": 19.055481}] },
  // 2026-12-09: Buda tovább
  "Bécsi út (Kolosy tér – Nagyszombat utca)": { from: "Bécsi út / Nagyszombat utca", to: "Bécsi út / Szépvölgyi út (Kolosy tér)", via: [{"lat": 47.531791, "lng": 19.037201}, {"lat": 47.530032, "lng": 19.037887}, {"lat": 47.529494, "lng": 19.037937}] },
  "Frankel Leó út (Kavics utca – Zsigmond tér)": { from: "Frankel Leó út / Zsigmond tér", to: "Kavics utca / Frankel Leó út", via: [{"lat": 47.522, "lng": 19.037}] },
  "Kavics utca": { from: "Vérhalom utca / Kavics utca", to: "Kavics utca / Frankel Leó út", via: [{"lat": 47.520594, "lng": 19.030747}, {"lat": 47.520851, "lng": 19.031752}, {"lat": 47.521271, "lng": 19.035155}] },
  "Vérhalom utca": { from: "Szemlőhegy utca / Vérhalom utca", to: "Vérhalom utca / Kavics utca", via: [{"lat": 47.520166, "lng": 19.029481}] },
  "Nagyszombat utca": { from: "Nagyszombat utca / Árpád fejedelem útja", to: "Bécsi út / Nagyszombat utca", via: [{"lat": 47.532257, "lng": 19.040408}, {"lat": 47.532249, "lng": 19.040139}, {"lat": 47.531917, "lng": 19.039554}, {"lat": 47.532115, "lng": 19.038248}] },
  "Bécsi út (Óbuda)": { from: "Bécsi út / Nagyszombat utca", to: "Bécsi út / Vörösvári út", via: [{"lat": 47.533351, "lng": 19.035573}, {"lat": 47.533539, "lng": 19.035564}, {"lat": 47.533666, "lng": 19.035293}, {"lat": 47.533826, "lng": 19.035163}, {"lat": 47.536397, "lng": 19.033152}, {"lat": 47.538063, "lng": 19.032143}, {"lat": 47.541489, "lng": 19.030535}] },
  "Hévízi út": { from: "Hévízi út / Vörösvári út", to: "Hévízi út / Bogdáni út", via: [{"lat": 47.548097, "lng": 19.032701}, {"lat": 47.548342, "lng": 19.033099}, {"lat": 47.548829, "lng": 19.034534}, {"lat": 47.550073, "lng": 19.036509}] },
  "Bogdáni út": { from: "Hévízi út / Bogdáni út", to: "Bogdáni út / Szentendrei út", via: [{"lat": 47.550184, "lng": 19.039028}, {"lat": 47.550264, "lng": 19.039312}, {"lat": 47.550116, "lng": 19.039819}] },
  "Bartók Béla út (Kelenföld)": { from: "Tas vezér utca / Bartók Béla út", to: "Bartók Béla út (Etele tér)", via: [{"lat": 47.474314, "lng": 19.037565}, {"lat": 47.473126, "lng": 19.034272}, {"lat": 47.468959, "lng": 19.024643}, {"lat": 47.468598, "lng": 19.024038}, {"lat": 47.468559, "lng": 19.02376}] },
  "Galvani utca": { from: "Galvani utca / Budafoki út", to: "Galvani utca / Fehérvári út", via: [{"lat": 47.455832, "lng": 19.040604}] },
  "Andor utca": { from: "Galvani utca / Fehérvári út", to: "Andor utca / Egér út", via: [{"lat": 47.456327, "lng": 19.036175}, {"lat": 47.456297, "lng": 19.0359}, {"lat": 47.456485, "lng": 19.034059}, {"lat": 47.456604, "lng": 19.033548}, {"lat": 47.45673, "lng": 19.031694}] },
  "Jagelló út (Németvölgy)": { from: "Jagelló út / Böszörményi út", to: "Jagelló út / Németvölgyi út", via: [{"lat": 47.490662, "lng": 19.014254}, {"lat": 47.490288, "lng": 19.011921}, {"lat": 47.490414, "lng": 19.011619}, {"lat": 47.49053, "lng": 19.011049}, {"lat": 47.490287, "lng": 19.010572}] },
};

/** Területek – a sarkok körbejárási sorrendben (a töréspontokat a buildAreas szúrja be). */
export const AREAS = [
  {
    id: "ferencvaros",
    name: "Fővám – Kálvin – Corvin – Boráros",
    // 2026-12-08: a Duna felőli oldal a folyóban fut (a Boráros és a Fővám tér között nincs rés a szomszédokkal)
    corners: ["Fővám tér", "Kálvin tér", "Corvin negyed", "Boráros tér", "Duna (Petőfi híd)", "Duna (Szabadság híd)"],
    postcodes: ["1091", "1092", "1093", "1095"], // Belső-Ferencváros
  },
  {
    id: "belvaros-del",
    name: "Astoria – Kálvin – Fővám – Március 15.",
    // a nyugati határ a Duna (2026-12-02): így a Belgrád rakpart házsora is bent van
    corners: ["Március 15. tér", "Astoria", "Kálvin tér", "Fővám tér", "Duna (Szabadság híd)", "Duna (Erzsébet híd)"],
    postcodes: ["1053", "1056"], // Belváros, a Kossuth Lajos utca – Szabad sajtó út vonalától délre
  },
  {
    // 2026-12-05: bővítés a Blaha Lujza térig (Józsefváros, Palotanegyed)
    id: "palotanegyed",
    name: "Astoria – Blaha – Corvin – Kálvin",
    corners: ["Astoria", "Blaha Lujza tér", "Népszínház utca / József körút", "Corvin negyed", "Kálvin tér"],
    postcodes: ["1082", "1085", "1088"], // Belső-Józsefváros (a József körút belső oldala)
    // A határ itt az utcák középvonalán fut (ROUTES), a belső házsor így a sokszögön belül van; a József körút
    // túloldalán is előfordul 1085-ös cím, ezért a tűrés kicsi.
    edgeToleranceM: 10,
  },
  {
    // 2026-12-05: bővítés a Blaha Lujza térig (Erzsébetváros, a Nagykörúton belül)
    id: "belso-erzsebetvaros",
    name: "Deák – Király utca – Blaha – Astoria",
    corners: ["Deák Ferenc tér", "Király utca / Erzsébet körút", "Blaha Lujza tér", "Astoria"],
    postcodes: ["1072", "1073", "1074", "1075", "1077"], // Belső-Erzsébetváros
    // Az Erzsébet körút két oldalán részben ugyanazok az irányítószámok (1073, 1074, 1077), ezért itt
    // a határ-tűrés kicsi (a határ az utcák középvonalán fut): a körút túloldali házsora ne kerüljön be.
    edgeToleranceM: 10,
  },
  {
    // 2026-12-05: bővítés a Nagyvárad térig (Középső-Ferencváros, a Nagykörúton kívül)
    id: "kozepso-ferencvaros",
    name: "Corvin – Nagyvárad tér – Haller utca – Boráros",
    corners: ["Corvin negyed", "Nagyvárad tér", "Haller utca / Soroksári út", "Boráros tér"],
    postcodes: ["1091", "1094", "1095", "1096"], // az Üllői út IX. oldalán 1091-es címek is vannak
    edgeToleranceM: 10,
  },
  {
    // 2026-12-05: bővítés a Nagyvárad térig (Középső-Józsefváros, a Nagykörúton kívül)
    id: "kozepso-jozsefvaros",
    name: "Blaha – Népszínház utca – Orczy tér – Nagyvárad tér – Corvin",
    corners: ["Népszínház utca / József körút", "Népszínház utca / Fiumei út", "Orczy tér", "Nagyvárad tér", "Corvin negyed"],
    // a József körút külső oldalán 1085-ös címek is vannak (pl. József körút 14, 22–24)
    postcodes: ["1081", "1082", "1083", "1084", "1085", "1086"],
    edgeToleranceM: 10,
  },
  {
    // 2026-12-08: bővítés a Belváros felé (a Kossuth Lajos utca – Szabad sajtó út vonalától északra)
    id: "belvaros-eszak",
    name: "Március 15. – Astoria – Deák – Széchenyi tér",
    corners: ["Március 15. tér", "Astoria", "Deák Ferenc tér", "József Attila utca / Bajcsy-Zsilinszky út", "Széchenyi István tér", "Duna (Lánchíd)", "Duna (Erzsébet híd)"],
    // a Kossuth Lajos utca északi oldalán is van 1053-as cím; a határ az utca középvonala
    postcodes: ["1051", "1052", "1053"],
    edgeToleranceM: 10,
  },
  {
    // 2026-12-08: bővítés Lipótváros felé (a Szent István körútig; a Bajcsy-Zsilinszky út túloldala már VI. kerület)
    id: "lipotvaros",
    name: "Széchenyi tér – Deák – Nyugati tér – Jászai Mari tér",
    corners: ["Széchenyi István tér", "József Attila utca / Bajcsy-Zsilinszky út", "Nyugati tér", "Jászai Mari tér", "Duna (Margit híd)", "Duna (Lánchíd)"],
    postcodes: ["1051", "1052", "1054", "1055"],
    edgeToleranceM: 10,
  },
  {
    // 2026-12-08: Terézváros belső része (a Bajcsy-Zsilinszky út és a Király utca között, a Teréz körútig)
    id: "terezvaros",
    name: "Deák – Nyugati tér – Oktogon – Király utca",
    corners: ["Deák Ferenc tér", "József Attila utca / Bajcsy-Zsilinszky út", "Nyugati tér", "Király utca / Erzsébet körút"],
    postcodes: ["1061", "1065", "1066", "1068"],
    edgeToleranceM: 10,
  },
  {
    // 2026-12-08: Erzsébetváros a körúton túl (Király utca – Rottenbiller utca – Rákóczi út)
    id: "kulso-erzsebetvaros",
    name: "Erzsébet körút – Lövölde tér – Rottenbiller utca – Rákóczi út",
    corners: ["Király utca / Erzsébet körút", "Király utca / Rottenbiller utca", "Rákóczi út / Rottenbiller utca", "Blaha Lujza tér"],
    postcodes: ["1071", "1073", "1074", "1076", "1077", "1078"],
    edgeToleranceM: 10,
  },
  {
    // 2026-12-08: Újlipótváros (a Szent István körúttól a Dráva utcáig, a Váci úttól a Dunáig)
    id: "ujlipotvaros",
    name: "Jászai Mari tér – Nyugati tér – Váci út – Dráva utca",
    corners: ["Jászai Mari tér", "Nyugati tér", "Váci út / Dráva utca", "Dráva utca (rakpart)", "Duna (Dráva utca)", "Duna (Margit híd)"],
    postcodes: ["1132", "1133", "1136", "1137"],
    edgeToleranceM: 10,
  },
  // ---- 2026-12-08: a pesti oldal a Róbert Károly – Hungária – Könyves Kálmán körútig (Margitsziget nélkül) ----
  {
    id: "angyalfold",
    name: "Dráva utca – Dózsa György út – Hungária körút – Róbert Károly körút – Duna",
    corners: ["Váci út / Dráva utca", "Hősök tere", "Kacsóh Pongrác út / Hermina út", "Kacsóh Pongrác út / Hungária körút", "Róbert Károly körút / Hungária körút", "Árpád híd", "Duna (Árpád híd)", "Duna (Vizafogó)", "Duna (Népfürdő)", "Duna (Dráva utca)", "Dráva utca (rakpart)"],
    postcodes: ["1131", "1132", "1133", "1134", "1135", "1138", "1139", "1143", "1146"],
    edgeToleranceM: 10,
  },
  {
    id: "kulso-terezvaros",
    name: "Nyugati tér – Lehel tér – Hősök tere – Városligeti fasor – Teréz körút",
    corners: ["Nyugati tér", "Váci út / Dráva utca", "Hősök tere", "Dózsa György út / Városligeti fasor", "Király utca / Rottenbiller utca", "Király utca / Erzsébet körút"],
    postcodes: ["1061", "1062", "1063", "1064", "1065", "1066", "1067", "1068", "1132", "1134"],
    edgeToleranceM: 10,
  },
  {
    id: "zuglo-belso",
    name: "Városliget – Hungária körút – Kerepesi út – Dózsa György út",
    // a Thököly út és a Kerepesi út közötti ék (Puskás Aréna, Stefánia út déli vége) is Zugló
    corners: ["Hősök tere", "Kacsóh Pongrác út / Hermina út", "Kacsóh Pongrác út / Hungária körút", "Thököly út / Hungária körút", "Kerepesi út / Hungária körút", "Dózsa György út / Kerepesi út", "Dózsa György út / Thököly út", "Dózsa György út / Városligeti fasor"],
    postcodes: ["1141", "1142", "1143", "1144", "1145", "1146", "1147", "1148", "1149"],
    edgeToleranceM: 10,
  },
  {
    id: "erzsebetvaros-fasor",
    name: "Lövölde tér – Városligeti fasor – Dózsa György út – Baross tér – Rottenbiller utca",
    corners: ["Király utca / Rottenbiller utca", "Dózsa György út / Városligeti fasor", "Dózsa György út / Thököly út", "Baross tér", "Rákóczi út / Rottenbiller utca"],
    postcodes: ["1071", "1074", "1076", "1077", "1078"],
    edgeToleranceM: 10,
  },
  {
    id: "nepszinhaz",
    name: "Blaha Lujza tér – Rákóczi út – Fiumei út – Népszínház utca",
    corners: ["Blaha Lujza tér", "Rákóczi út / Rottenbiller utca", "Népszínház utca / Fiumei út", "Népszínház utca / József körút"],
    postcodes: ["1081", "1083", "1084", "1086", "1087", "1088"],
    edgeToleranceM: 10,
  },
  {
    id: "kulso-jozsefvaros",
    name: "Keleti – Kerepesi út – Hungária körút – Könyves Kálmán körút – Üllői út – Orczy tér",
    corners: ["Rákóczi út / Rottenbiller utca", "Baross tér", "Dózsa György út / Thököly út", "Dózsa György út / Kerepesi út", "Kerepesi út / Hungária körút", "Hungária körút / Kőbányai út", "Könyves Kálmán körút / Üllői út", "Nagyvárad tér", "Orczy tér", "Népszínház utca / Fiumei út"],
    postcodes: ["1076", "1084", "1086", "1087", "1089", "1101"],
    edgeToleranceM: 10,
  },
  {
    id: "kulso-ferencvaros",
    name: "Boráros tér – Haller utca – Nagyvárad tér – Könyves Kálmán körút – Duna",
    corners: ["Boráros tér", "Haller utca / Soroksári út", "Nagyvárad tér", "Könyves Kálmán körút / Üllői út", "Könyves Kálmán körút / Soroksári út", "Duna (Rákóczi híd)", "Duna (Millenniumi)", "Duna (Petőfi híd)"],
    postcodes: ["1091", "1092", "1093", "1094", "1095", "1096", "1097", "1098"],
    edgeToleranceM: 10,
  },
  // —— Buda ——
  {
    id: "bartok-negyed",
    name: "Bartók negyed: Gellért tér – Móricz Zsigmond körtér – Karinthy Frigyes út – Petőfi híd – Duna",
    // 2026-12-08: az első budai terület. A Bartók Béla út mindkét oldala bent van (a nyugati határ egy utcával
    // feljebb: Kelenhegyi út – Mányoki út – Ménesi út – Himfy utca); a Duna felőli oldal a pesti Ferencvárossal közös.
    corners: [
      "Duna (Szabadság híd)",
      "Szent Gellért tér (budai hídfő)",
      "Kelenhegyi út / Mányoki út",
      "Mányoki út / Ménesi út",
      "Ménesi út / Himfy utca",
      "Himfy utca / Villányi út",
      "Fehérvári út / Móricz Zsigmond körtér", // a Móricz körtér közepe: a három budai terület itt találkozik
      "Móricz Zsigmond körtér / Karinthy Frigyes út",
      "Karinthy Frigyes út / Irinyi József utca",
      "Petőfi híd (budai hídfő)",
      "Duna (Petőfi híd)",
    ],
    postcodes: ["1111", "1114", "1118"], // Lágymányos északi része, Szentimreváros keleti széle, a Gellért-hegy lába (Ménesi út eleje)
    edgeToleranceM: 10,
  },
  {
    id: "lagymanyos",
    name: "Lágymányos: Móricz Zsigmond körtér – Karinthy Frigyes út – Petőfi híd – Duna – Rákóczi híd – Dombóvári út – Fehérvári út",
    // 2026-12-08 este. A Fehérvári út keleti oldala (Fehérvári úti vásárcsarnok, presszók) és az egyetemi negyed (A38, Kamra, Szertár).
    corners: [
      "Fehérvári út / Móricz Zsigmond körtér",
      "Móricz Zsigmond körtér / Karinthy Frigyes út",
      "Karinthy Frigyes út / Irinyi József utca",
      "Petőfi híd (budai hídfő)",
      "Duna (Petőfi híd)",
      "Duna (Millenniumi)", // ugyanaz a Duna-közép, mint a pesti Külső-Ferencvárosnál
      "Duna (Rákóczi híd)",
      "Rákóczi híd (budai hídfő)",
      "Fehérvári út / Dombóvári út",
      "Fehérvári út / Hamzsabégi út",
    ],
    postcodes: ["1111", "1114", "1117"],
    edgeToleranceM: 10,
  },
  {
    id: "feneketlen-to",
    name: "Feneketlen-tó: Móricz Zsigmond körtér – Villányi út – Tas vezér utca – Bartók Béla út – Bukarest utca – Hamzsabégi út – Fehérvári út",
    // 2026-12-08 este. A Móricz nyugati oldala: Bartók Béla út nyugati szakasza, Fadrusz utca, Kosztolányi Dezső tér, Feneketlen-tó.
    corners: [
      "Himfy utca / Villányi út",
      "Villányi út / Tas vezér utca",
      "Tas vezér utca / Bartók Béla út",
      "Bukarest utca / Bartók Béla út",
      "Bukarest utca / Hamzsabégi út",
      "Fehérvári út / Hamzsabégi út",
      "Fehérvári út / Móricz Zsigmond körtér",
    ],
    postcodes: ["1113", "1114", "1117", "1118"],
    edgeToleranceM: 10,
  },
  {
    id: "vizivaros",
    name: "Víziváros: Lánchíd – Duna – Margit híd – Margit körút – Keleti Károly utca – Széll Kálmán tér – Batthyány utca – Donáti utca – Clark Ádám tér",
    // 2026-12-08 este. A Fő utca, a Batthyány tér, a Margit körút déli oldala és a Széll Kálmán tér – Lövőház utca – Mammut
    // környéke; a Vár (Várfok utca – Batthyány utca – Donáti utca – Hunyadi János út felett) kimarad.
    corners: [
      "Duna (Lánchíd)",
      "Clark Ádám tér (budai hídfő)",
      "Donáti utca / Hunyadi János út",
      "Batthyány utca / Donáti utca",
      "Várfok utca / Batthyány utca",
      "Széll Kálmán tér / Krisztina körút",
      "Szilágyi Erzsébet fasor / Széll Kálmán tér",
      "Garas utca / Szilágyi Erzsébet fasor",
      "Marczibányi tér / Garas utca",
      "Keleti Károly utca / Marczibányi tér",
      "Margit körút / Keleti Károly utca",
      "Margit híd (budai hídfő)",
      "Duna (Margit híd)",
    ],
    postcodes: ["1011", "1012", "1013", "1015", "1024", "1027"],
    edgeToleranceM: 35, // a Margit körút északi oldalának házai (pl. Bem mozi) a középvonaltól ~30 m-re vannak
  },
  {
    id: "krisztinavaros",
    name: "Krisztinaváros és Déli pályaudvar: Krisztina körút – Attila út – Döbrentei tér – Hegyalja út – Jagelló út – Böszörményi út – Városmajor utca – Csaba utca",
    // 2026-12-08 este. A Vár nyugati lába (Attila út) és a Déli pályaudvar környéke a Böszörményi útig, a Naphegy és a Tabán.
    corners: [
      "Attila út / Krisztina körút (észak)",
      "Krisztina tér",
      "Attila út / Döbrentei tér",
      "Hegyalja út / Döbrentei tér",
      "Hegyalja út / Jagelló út",
      "Jagelló út / Böszörményi út",
      "Böszörményi út (Déli pályaudvar)",
      "Városmajor utca / Krisztina körút",
      "Városmajor utca / Csaba utca",
      "Krisztina körút / Csaba utca",
    ],
    postcodes: ["1012", "1013", "1016", "1122", "1123", "1124", "1126"],
    edgeToleranceM: 10,
  },
  {
    id: "var",
    name: "A Vár és a Várkert: Várfok utca – Batthyány utca – Donáti utca – Clark Ádám tér – Duna – Erzsébet híd – Attila út – Krisztina körút",
    // 2026-12-08 este. A Várhegy, a Várkert Bazár és a Palota út; a Víziváros és Krisztinaváros közé illeszkedik.
    corners: [
      "Várfok utca / Batthyány utca",
      "Batthyány utca / Donáti utca",
      "Donáti utca / Hunyadi János út",
      "Clark Ádám tér (budai hídfő)",
      "Duna (Lánchíd)",
      "Duna (Erzsébet híd)",
      "Erzsébet híd (budai hídfő)",
      "Hegyalja út / Döbrentei tér",
      "Attila út / Döbrentei tér",
      "Krisztina tér",
      "Attila út / Krisztina körút (észak)",
      "Krisztina körút / Csaba utca",
      "Széll Kálmán tér / Krisztina körút",
    ],
    postcodes: ["1011", "1012", "1013", "1014", "1015", "1016"], // 1015: a Vár északi lába (Fiáth János utca)
    edgeToleranceM: 10,
  },
  {
    id: "ujlak",
    name: "Újlak és Rózsadomb alja: Margit híd – Margit körút – Keleti Károly utca – Vérhalom utca – Frankel Leó út – Bécsi út – Nagyszombat utca – Duna",
    // 2026-12-09. A Margit körút északi oldala, a Bimbó út eleje, a Frankel Leó út, a Zsigmond tér és a Kolosy tér környéke;
    // a Duna felől a budai ág közepe (a Margitsziget kimarad).
    corners: [
      "Margit híd (budai hídfő)",
      "Margit körút / Keleti Károly utca",
      "Keleti Károly utca / Marczibányi tér",
      "Szemlőhegy utca / Vérhalom utca",
      "Vérhalom utca / Kavics utca",
      "Kavics utca / Frankel Leó út",
      "Frankel Leó út / Zsigmond tér",
      "Zsigmond tér / Bécsi út",
      "Bécsi út / Szépvölgyi út (Kolosy tér)",
      "Bécsi út / Nagyszombat utca",
      "Nagyszombat utca / Árpád fejedelem útja",
      "Duna (Nagyszombat utca)",
      "Duna (Zsigmond tér)",
      "Duna (Lukács fürdő)",
      "Duna (Margit híd)",
    ],
    postcodes: ["1022", "1023", "1024", "1025", "1027", "1034", "1035", "1036"],
    edgeToleranceM: 25,
  },
  {
    id: "obuda",
    name: "Óbuda: Nagyszombat utca – Bécsi út – Vörösvári út – Hévízi út – Bogdáni út – Duna",
    // 2026-12-09. Flórián tér, Fő tér, Szentlélek tér, Kiscelli utca, Lajos utca és az Árpád híd budai hídfője;
    // a Hajógyári-sziget kimarad. A térképkivágás ehhez északra 47.552-ig bővült.
    corners: [
      "Nagyszombat utca / Árpád fejedelem útja",
      "Bécsi út / Nagyszombat utca",
      "Bécsi út / Vörösvári út",
      "Hévízi út / Vörösvári út",
      "Hévízi út / Bogdáni út",
      "Bogdáni út / Szentendrei út",
      "Duna (Bogdáni út)",
      "Duna (Hajógyári-öböl)",
      "Duna (Hajógyári-sziget)",
      "Duna (Hajógyári-sziget dél)",
      "Duna (Árpád híd, budai ág)",
      "Duna (Nagyszombat utca)",
    ],
    postcodes: ["1031", "1032", "1033", "1034", "1035", "1036", "1037"],
    edgeToleranceM: 25,
  },
  {
    id: "kelenfold",
    name: "Gellérthegy és Kelenföld: Erzsébet híd – Duna – Gellért tér – Kelenhegyi út – Villányi út – Tas vezér utca – Bartók Béla út – Etele tér – Hegyalja út",
    // 2026-12-09. A Gellért-hegy (Rudas fürdő, Citadella) és a Bartók Béla út – Hegyalja út közötti Kelenföld (Budaörsi út,
    // Karolina út, Alsóhegy utca).
    corners: [
      "Hegyalja út / Döbrentei tér",
      "Erzsébet híd (budai hídfő)",
      "Duna (Erzsébet híd)",
      "Duna (Szabadság híd)",
      "Szent Gellért tér (budai hídfő)",
      "Kelenhegyi út / Mányoki út",
      "Mányoki út / Ménesi út",
      "Ménesi út / Himfy utca",
      "Himfy utca / Villányi út",
      "Villányi út / Tas vezér utca",
      "Tas vezér utca / Bartók Béla út",
      "Bartók Béla út (Etele tér)",
      "Hegyalja út / Jagelló út",
    ],
    postcodes: ["1013", "1016", "1112", "1113", "1114", "1115", "1118", "1123", "1124"], // 1013: Döbrentei tér (Romkert)
    edgeToleranceM: 25,
  },
  {
    id: "albertfalva",
    name: "Lágymányos dél és Albertfalva: Bartók Béla út – Hamzsabégi út – Dombóvári út – Duna – Galvani utca – Andor utca",
    // 2026-12-09. Kopaszi-gát, Infopark, Hengermalom út, Etele út, Fehérvári út déli szakasza (Albertfalva keleti része).
    corners: [
      "Fehérvári út / Dombóvári út",
      "Rákóczi híd (budai hídfő)",
      "Duna (Rákóczi híd)",
      "Duna (Kopaszi-gát)",
      "Duna (Galvani híd)",
      "Galvani utca / Budafoki út",
      "Galvani utca / Fehérvári út",
      "Andor utca / Egér út",
      "Albertfalva (nyugat)",
      "Bartók Béla út (Etele tér)",
      "Tas vezér utca / Bartók Béla út",
      "Bukarest utca / Bartók Béla út",
      "Bukarest utca / Hamzsabégi út",
      "Fehérvári út / Hamzsabégi út",
    ],
    postcodes: ["1113", "1114", "1115", "1116", "1117", "1119"],
    edgeToleranceM: 25,
  },
  {
    id: "varosmajor",
    name: "Városmajor és Németvölgy: Széll Kálmán tér – Krisztina körút – Városmajor utca – Böszörményi út – Jagelló út – Pasarét",
    // 2026-12-09. Városmajor, Maros utca, Alkotás utca nyugati oldala, Németvölgyi út eleje, Pasaréti út eleje.
    corners: [
      "Szilágyi Erzsébet fasor / Széll Kálmán tér",
      "Széll Kálmán tér / Krisztina körút",
      "Krisztina körút / Csaba utca",
      "Városmajor utca / Csaba utca",
      "Városmajor utca / Krisztina körút",
      "Böszörményi út (Déli pályaudvar)",
      "Jagelló út / Böszörményi út",
      "Jagelló út / Németvölgyi út",
      "Kútvölgyi út / Szilágyi Erzsébet fasor",
      "Pasaréti út / Radna utca",
      "Garas utca / Szilágyi Erzsébet fasor",
    ],
    postcodes: ["1012", "1013", "1016", "1021", "1022", "1025", "1026", "1122", "1123", "1124", "1125", "1126"],
    edgeToleranceM: 40, // a Krisztina körút XII. kerületi házsora (pl. Bux Index) a középvonaltól ~30 m-re

  },
  {
    id: "romai",
    name: "Római part és Aquincum: Bogdáni út – Szentendrei út – Czetz János utca – Pozsonyi utca – Duna",
    // 2026-12-09. A Római part (a Pozsonyi utcáig), a Római tér, a Rómaifürdő és az Aquincumi romváros környéke;
    // nyugaton a Szentendrei út, a Duna felől a Hajógyári-öböl és a főág közepe (a Hajógyári-sziget kimarad).
    corners: [
      "Bogdáni út / Szentendrei út",
      "Szentendrei út / Czetz János köz",
      "Czetz János köz / Czetz János utca",
      "Czetz János utca / Pozsonyi utca",
      "Pozsonyi utca / Királyok útja",
      "Duna (Pozsonyi utca)",
      "Duna (Kossuth Lajos üdülőpart)",
      "Duna (Római part)",
      "Duna (Rómaifürdő)",
      "Duna (Hajógyári-sziget északi csúcsa előtt)",
      "Duna (Hajógyári-öböl, észak)",
      "Duna (Hajógyári-öböl, Graphisoft park)",
      "Duna (Hajógyári-öböl, közép)",
      "Duna (Hajógyári-öböl, Mozaik utca)",
      "Duna (Hajógyári-öböl, dél)",
      "Duna (Bogdáni út)",
    ],
    postcodes: ["1031", "1033", "1039"], // a Kossuth Lajos üdülőpart (Fellini, Nap bácsi) 1039
  },
  {
    id: "margitsziget",
    name: "Margitsziget: Margit híd – a budai Duna-ág – Árpád híd – a pesti Duna-ág",
    // 2026-12-09. A sziget két oldalán a Duna-ágak közepe – mindkét oldal a szomszédos (újlaki, óbudai,
    // angyalföldi, újlipótvárosi) területekkel közös él, így átfedés nincs.
    corners: [
      "Duna (Margit híd)",
      "Duna (Lukács fürdő)",
      "Duna (Zsigmond tér)",
      "Duna (Nagyszombat utca)",
      "Duna (Árpád híd, budai ág)",
      "Duna (Margitsziget északi csúcs)",
      "Duna (Árpád híd)",
      "Duna (Vizafogó)",
      "Duna (Népfürdő)",
      "Duna (Dráva utca)",
    ],
    postcodes: ["1007", "1138"], // a sziget hivatalosan 1007; az OSM-ben néha 1138
  },
];

/** Területek a megadott (vagy alap) sarok-koordinátákkal: [{id, name, postcodes, corners:[{name,lat,lng}]}]. */
export function buildAreas(coords = {}) {
  const pt = (n) => {
    const c = CORNERS[n];
    const own = c.fixed || c.pinned;
    return {
      name: n,
      lat: own ? c.lat : (coords[n]?.lat ?? c.lat),
      lng: own ? c.lng : (coords[n]?.lng ?? c.lng),
      ...(c.fixed ? { hidden: true } : {}),
    };
  };
  const via = (a, b) => {
    for (const [street, r] of Object.entries(ROUTES)) {
      const named = r.via.map((p, i) => ({ name: `${street} ${i + 1}`, lat: p.lat, lng: p.lng, hidden: true }));
      if (r.from === a && r.to === b) return named;
      if (r.from === b && r.to === a) return named.reverse();
    }
    return [];
  };
  return AREAS.map((a) => ({
    id: a.id,
    name: a.name,
    postcodes: a.postcodes,
    ...(a.edgeToleranceM !== undefined ? { edgeToleranceM: a.edgeToleranceM } : {}),
    corners: a.corners.flatMap((n, i) => [pt(n), ...via(n, a.corners[(i + 1) % a.corners.length])]),
  }));
}

export function inside(p, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) ins = !ins;
  }
  return ins;
}

export const M_PER_LAT = 111_320;
export const mPerLng = (lat) => 111_320 * Math.cos((lat * Math.PI) / 180);

/** Konvex sokszög kitolása a középpontjából kb. `m` méterrel (a lekérdezéshez). */
export function buffer(poly, m) {
  const c = poly.reduce((a, p) => ({ lat: a.lat + p.lat / poly.length, lng: a.lng + p.lng / poly.length }), { lat: 0, lng: 0 });
  const mx = mPerLng(c.lat);
  return poly.map((p) => {
    const dy = (p.lat - c.lat) * M_PER_LAT;
    const dx = (p.lng - c.lng) * mx;
    const k = (Math.hypot(dx, dy) + m) / Math.hypot(dx, dy);
    return { lat: c.lat + (dy * k) / M_PER_LAT, lng: c.lng + (dx * k) / mx };
  });
}

/**
 * Határ-tűrés: a sarkok a terek közepén vannak, így a határutca belső oldalán álló ház néha
 * pár méterrel a vonalon kívülre esik. Ha a hely irányítószáma a területé, ennyi méter belefér.
 */
export const EDGE_TOLERANCE_M = 50;

/**
 * Melyik területen van a hely? Sokszög + (ha van) irányítószám alapján; ha egyiken sem: null.
 * Ha van irányítószám, csak az a terület jöhet szóba, amelyikhez az irányítószám tartozik
 * (a szomszédos területek határán így nem kerül egy hely a rossz oldalra).
 * Az irányítószám nélküli hely csak a pontos határon belül számít.
 */
export function areaOf(place, areas) {
  const pc = (place.address?.match(/\b(1\d{3})\b/) ?? [])[1];
  const inPoly = areas.filter((a) => inside(place.location, a.corners));
  if (!pc) return inPoly[0]?.id ?? null;
  const own = areas.filter((a) => a.postcodes.includes(pc));
  if (own.length === 0) return null;
  const hit = inPoly.find((a) => own.includes(a));
  if (hit) return hit.id;
  const near = own.find((a) => distanceToPolygonM(place.location, a.corners) <= (a.edgeToleranceM ?? EDGE_TOLERANCE_M));
  return near ? near.id : null;
}

/** Egy pont távolsága (méter) a sokszög határától – kis területen síkbeli közelítéssel. */
export function distanceToPolygonM(p, poly) {
  const mx = mPerLng(p.lat);
  const xy = (q) => ({ x: (q.lng - p.lng) * mx, y: (q.lat - p.lat) * M_PER_LAT });
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = xy(poly[j]), b = xy(poly[i]);
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return best;
}

/** data/areas.json beolvasása, ha van; különben az alap-koordináták. */
export async function loadAreas(dir) {
  const { existsSync, readFileSync } = await import("node:fs");
  const f = `${dir}/areas.json`;
  if (!existsSync(f)) return buildAreas();
  const saved = JSON.parse(readFileSync(f, "utf8"));
  const coords = Object.fromEntries(saved.flatMap((a) => a.corners).map((c) => [c.name, c]));
  return buildAreas(coords);
}

/** Ennyi napig tartjuk meg az előző importban még szereplő, most hiányzó OSM-helyet. */
export const MISSING_GRACE_DAYS = 30;

/**
 * Az Overpass tükörszerverek adatai néha eltérnek (késés, túlterhelés): egy hely nem tűnhet el
 * egyetlen hiányos import miatt. Az előző listában szereplő, most hiányzó OSM-helyet megtartjuk
 * „missingSince” jelöléssel, és csak MISSING_GRACE_DAYS nap folyamatos hiány után dobjuk el.
 * Ami újra megjelenik, annak a jelölése törlődik.
 */
export function mergeWithPrevious(fresh, previous, today) {
  const ids = new Set(fresh.map((p) => p.id));
  const out = fresh.map((p) => {
    if (!p.osm?.missingSince) return p;
    const { missingSince, ...osm } = p.osm;
    return { ...p, osm };
  });
  for (const p of previous) {
    if (ids.has(p.id) || !String(p.id).startsWith("osm-")) continue;
    const since = p.osm?.missingSince ?? today;
    const days = (Date.parse(today) - Date.parse(since)) / 86_400_000;
    if (days > MISSING_GRACE_DAYS) continue;
    out.push({ ...p, osm: { ...p.osm, missingSince: since } });
  }
  return out;
}
