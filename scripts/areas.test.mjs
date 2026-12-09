import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { areaOf, buildAreas, mergeWithPrevious, MISSING_GRACE_DAYS, ROUTES } from "./areas.mjs";

const p = (id, extra = {}) => ({ id, name: id, address: "", location: { lat: 47.49, lng: 19.056 }, osm: { inMvp: true, ...extra } });

describe("OSM-import: előző helyek megtartása", () => {
  it("a most hiányzó OSM-hely marad, missingSince jelöléssel", () => {
    const out = mergeWithPrevious([p("osm-node-1")], [p("osm-node-1"), p("osm-node-2")], "2026-11-29");
    expect(out.map((x) => x.id)).toEqual(["osm-node-1", "osm-node-2"]);
    expect(out[1].osm.missingSince).toBe("2026-11-29");
    expect(out[0].osm.missingSince).toBeUndefined();
  });
  it(`${MISSING_GRACE_DAYS} nap folyamatos hiány után eltűnik`, () => {
    const prev = [p("osm-node-2", { missingSince: "2026-10-01" })];
    expect(mergeWithPrevious([], prev, "2026-11-29")).toEqual([]);
    expect(mergeWithPrevious([], prev, "2026-10-20")).toHaveLength(1);
  });
  it("ha újra megjelenik, a jelölés törlődik; webes (nem OSM) helyet nem tart meg", () => {
    const out = mergeWithPrevious([p("osm-node-2", { missingSince: "2026-11-01" })], [p("web-x")], "2026-11-29");
    expect(out).toHaveLength(1);
    expect(out[0].osm.missingSince).toBeUndefined();
  });
});

describe("területek", () => {
  // a valódi (OSM-ből pontosított) sarkokkal
  const saved = JSON.parse(readFileSync(new URL("../data/areas.json", import.meta.url), "utf8"));
  const areas = buildAreas(Object.fromEntries(saved.flatMap((a) => a.corners).map((c) => [c.name, c])));
  it("Belváros-dél: Egyetem tér környéke, 1053", () => {
    expect(areaOf({ address: "1053 Budapest, Királyi Pál utca 4", location: { lat: 47.4905, lng: 19.0590 } }, areas)).toBe("belvaros-del");
  });
  it("a Múzeum körút túloldala (1088) nem kerül a Belváros-délbe, akkor sem, ha a pont a határon túlra esik", () => {
    expect(areaOf({ address: "1088 Budapest, Múzeum körút 6", location: { lat: 47.4920, lng: 19.0605 } }, areas)).not.toBe("belvaros-del");
  });
  it("határ-tűrés csak a terület saját irányítószámával", () => {
    const duchess = { location: { lat: 47.49246, lng: 19.054166 } };
    expect(areaOf({ ...duchess, address: "1056 Budapest, Váci utca 36" }, areas)).toBe("belvaros-del");
    expect(areaOf({ ...duchess, address: "1052 Budapest, Váci utca 33" }, areas)).toBeNull();
    // 2026-12-08 óta a határ a Szabad sajtó út középvonala: a pont ~24 m-rel délre esik tőle
    expect(areaOf({ ...duchess, address: "" }, areas)).toBe("belvaros-del");
  });
  it("Belső-Ferencváros: Ráday utca, 1092", () => {
    expect(areaOf({ address: "1092 Budapest, Ráday utca 9", location: { lat: 47.4868, lng: 19.0628 } }, areas)).toBe("ferencvaros");
  });
});

describe("bővítés a Blaha Lujza térig (2026-12-05)", () => {
  const saved = JSON.parse(readFileSync(new URL("../data/areas.json", import.meta.url), "utf8"));
  const areas = buildAreas(Object.fromEntries(saved.flatMap((a) => a.corners).map((c) => [c.name, c])));
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Palotanegyed: Múzeum körút belső oldala (1088) és a Pál utca (1085)", () => {
    expect(at("1088 Budapest, Múzeum körút 7", 47.4920, 19.0630)).toBe("palotanegyed");
    expect(at("1085 Budapest, Pál utca 6", 47.4868, 19.0690)).toBe("palotanegyed");
  });
  it("Belső-Erzsébetváros: Kazinczy utca (1075)", () => {
    expect(at("1075 Budapest, Kazinczy utca 14", 47.4970, 19.0633)).toBe("belso-erzsebetvaros");
  });
  it("a Rákóczi út két oldala a saját irányítószáma szerinti területre kerül", () => {
    // déli oldal (VIII.)
    expect(at("1088 Budapest, Rákóczi út 27", 47.4952, 19.0660)).toBe("palotanegyed");
    // északi oldal (VII.), pár méterrel a vonal fölött
    expect(at("1074 Budapest, Rákóczi út 30", 47.4961, 19.0660)).toBe("belso-erzsebetvaros");
    // VII-es irányítószám, de a pont 30 m-rel a túloldalon: nem soroljuk be
    expect(at("1072 Budapest, Rákóczi út 2", 47.4952, 19.0660)).toBeNull();
  });
  it("az Erzsébet körút: a belső házsor bent, a túloldali (azonos irányítószámmal is) kint – valódi helyek", () => {
    expect(at("1073 Budapest, Erzsébet körút 40", 47.501304, 19.067547)).toBe("belso-erzsebetvaros"); // belső oldal, ~15 m
    expect(at("1073 Budapest, Erzsébet körút 53", 47.50319, 19.066178)).toBe("kulso-erzsebetvaros"); // túloldal (2026-12-08 óta saját terület)
  });
  it("a Károly körút belső oldala (1075) bent van", () => {
    expect(at("1075 Budapest, Károly körút 1", 47.494658, 19.060349)).toBe("belso-erzsebetvaros");
  });
  it("a József körút íve: a belső oldal a Palotanegyed, a külső nem (irányítószám nélkül is)", () => {
    expect(at("", 47.488595, 19.070262)).toBe("palotanegyed"); // ~12 m a középvonaltól befelé
    expect(at("", 47.488456, 19.070693)).toBe("kozepso-jozsefvaros"); // ~8 m kifelé: 2026-12-05 óta a Középső-Józsefváros
  });
  it("a József körút külső oldala 1085-ös címmel sem kerül a Palotanegyedbe (kis tűrés)", () => {
    expect(at("1085 Budapest, József körút 14", 47.495182, 19.071152)).toBe("kozepso-jozsefvaros"); // ~12 m a középvonalon túl: nem a Palotanegyed
    expect(at("1085 Budapest, József körút 47", 47.4936, 19.0706)).toBe("palotanegyed"); // belső oldal
  });
  it("az Üllői út Corvin-negyed felőli része (1082) nem a Palotanegyed", () => {
    expect(at("1082 Budapest, Üllői út 42", 47.4862, 19.0705)).toBe("kozepso-jozsefvaros");
  });
  it("a Király utca túloldala (VI., 1061) és a József körút külső oldala (1081) kimarad", () => {
    expect(at("1061 Budapest, Király utca 3", 47.4993, 19.0578)).toBe("terezvaros"); // 2026-12-08 óta Terézváros
    expect(at("", 47.499167, 19.05807)).toBe("terezvaros"); // a Király utca túloldala, ~8 m
    expect(at("1081 Budapest, Bérkocsis utca 2", 47.4940, 19.0740)).not.toBe("palotanegyed");
  });
  it("irányítószám nélkül csak a pontos határon belül", () => {
    expect(at("", 47.4970, 19.0633)).toBe("belso-erzsebetvaros");
    expect(at("", 47.50319, 19.066178)).toBe("kulso-erzsebetvaros"); // 2026-12-08 óta saját terület
  });
  it("az ívelt határutcák töréspontjai a szomszédos területekben fordított sorrendben, pontosan egyeznek", () => {
    const pts = (id) => areas.find((a) => a.id === id).corners.map((c) => `${c.lat},${c.lng}`);
    for (const [street, r] of Object.entries(ROUTES)) {
      const seq = [r.from, ...r.via.map((_, i) => `${street} ${i + 1}`), r.to];
      const users = areas.filter((a) => seq.every((n) => a.corners.some((c) => c.name === n)));
      expect(users.length, street).toBeGreaterThan(0);
      for (const a of users) expect(pts(a.id).length).toBe(a.corners.length);
    }
    // Múzeum körút: a Belváros-dél és a Palotanegyed közös határa
    const m1 = areas.find((a) => a.id === "belvaros-del").corners.filter((c) => c.name.startsWith("Múzeum körút"));
    const m2 = areas.find((a) => a.id === "palotanegyed").corners.filter((c) => c.name.startsWith("Múzeum körút"));
    expect(m1.map((c) => c.name)).toEqual([...m2.map((c) => c.name)].reverse());
  });
});

describe("bővítés a Nagyvárad térig (2026-12-05)", () => {
  const saved = JSON.parse(readFileSync(new URL("../data/areas.json", import.meta.url), "utf8"));
  const areas = buildAreas(Object.fromEntries(saved.flatMap((a) => a.corners).map((c) => [c.name, c])));
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Középső-Ferencváros: Tompa utca, Tűzoltó utca (1094)", () => {
    expect(at("1094 Budapest, Tompa utca 8", 47.48362, 19.07142)).toBe("kozepso-ferencvaros");
  });
  it("Középső-Józsefváros: Práter utca (1083), Rákóczi tér (1084)", () => {
    expect(at("1083 Budapest, Práter utca 3", 47.48675, 19.07275)).toBe("kozepso-jozsefvaros");
    expect(at("1084 Budapest, Rákóczi tér 11", 47.4912, 19.0752)).toBe("kozepso-jozsefvaros");
  });
  it("a régi Belső-Ferencváros a Ferenc körút túloldalán marad", () => {
    expect(at("1092 Budapest, Ferenc körút 24", 47.483419, 19.068749)).toBe("ferencvaros");
  });
  it("az Üllői út két oldala: IX. (páratlan) és VIII. (páros) – a saját irányítószám szerint", () => {
    expect(at("1082 Budapest, Üllői út 46", 47.4860, 19.0712)).toBe("kozepso-jozsefvaros");
    expect(at("1094 Budapest, Üllői út 61", 47.4838, 19.0745)).toBe("kozepso-ferencvaros");
    expect(at("1094 Budapest, Üllői út 61", 47.4845, 19.0745)).toBeNull(); // IX-es cím, de a pont az út VIII. oldalán
  });
  it("a Haller utcán, az Orczy úton és a Népszínház utcán túl kimarad", () => {
    // 2026-12-08 óta ezek is bent vannak, a saját (külső) területükön
    expect(at("1096 Budapest, Thaly Kálmán utca 40", 47.4745, 19.0830)).toBe("kulso-ferencvaros"); // a Haller utcán túl
    expect(at("1089 Budapest, Orczy út 30", 47.4850, 19.0960)).toBe("kulso-jozsefvaros"); // az Orczy úton túl (Orczy-kert)
    expect(at("1081 Budapest, Népszínház utca 20", 47.4955, 19.0790)).toBe("nepszinhaz"); // a Népszínház utca északi oldala
  });
  it("a Nagykörút belső oldala továbbra is a Palotanegyed", () => {
    expect(at("1085 Budapest, József körút 47", 47.4936, 19.0706)).toBe("palotanegyed");
  });
});

describe("bővítés a Belváros és Lipótváros felé (2026-12-08)", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Belváros-észak: a Kossuth Lajos utcától északra, a József Attila utcáig", () => {
    expect(at("1051 Budapest, Erzsébet tér 12", 47.498675, 19.054163)).toBe("belvaros-eszak"); // Akvárium
    expect(at("1052 Budapest, Városház utca 12", 47.496174, 19.053632)).toBe("belvaros-eszak"); // Longford
    expect(at("1053 Budapest, Kossuth Lajos utca 20", 47.49452, 19.05574)).toBe("belvaros-eszak");
  });
  it("Lipótváros: a József Attila utcától a Szent István körútig, a Bajcsy-Zsilinszky útig", () => {
    expect(at("1051 Budapest, Zrínyi utca 4", 47.50038, 19.048574)).toBe("lipotvaros"); // Ötkert
    expect(at("1054 Budapest, Bajcsy-Zsilinszky út 22", 47.50308, 19.053914)).toBe("lipotvaros");
    // a Bajcsy-Zsilinszky út túloldala VI. kerület → Terézváros (2026-12-08 óta)
    expect(at("1065 Budapest, Bajcsy-Zsilinszky út 25", 47.5031, 19.0556)).toBe("terezvaros");
    // a Szent István körúton túl XIII. kerület → Újlipótváros (2026-12-08 óta)
    expect(at("1137 Budapest, Szent István körút 13", 47.5122, 19.0515)).toBe("ujlipotvaros");
  });
  it("a közös határ (József Attila utca) mindkét területben ugyanaz", () => {
    const n = (id) => areas.find((a) => a.id === id).corners.map((c) => `${c.lat},${c.lng}`);
    const shared = n("belvaros-eszak").filter((c) => n("lipotvaros").includes(c));
    expect(shared.length).toBeGreaterThanOrEqual(4);
  });
});

describe("Terézváros, Külső-Erzsébetváros, Újlipótváros (2026-12-08)", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Terézváros: Bajcsy-Zsilinszky út – Teréz körút – Király utca", () => {
    expect(at("1061 Budapest, Király utca 42", 47.50164, 19.06142)).toBe("terezvaros"); // Király utca páros (északi) oldal
    expect(at("1065 Budapest, Nagymező utca 20", 47.50402, 19.05967)).toBe("terezvaros");
    expect(at("1072 Budapest, Király utca 41", 47.50148, 19.06225)).toBe("belso-erzsebetvaros"); // a túloldal
    expect(at("1067 Budapest, Teréz körút 30", 47.50694, 19.06248)).toBe("kulso-terezvaros"); // a körúton túl (2026-12-08 óta)
  });
  it("Külső-Erzsébetváros: Erzsébet körút – Király utca – Rottenbiller utca – Rákóczi út", () => {
    expect(at("1073 Budapest, Erzsébet körút 19", 47.49945, 19.07079)).toBe("kulso-erzsebetvaros");
    expect(at("1074 Budapest, Dohány utca 84", 47.50162, 19.07526)).toBe("kulso-erzsebetvaros");
    expect(at("1078 Budapest, István utca 10", 47.50245, 19.08155)).toBe("erzsebetvaros-fasor"); // a Rottenbiller utcán túl (2026-12-08 óta)
    expect(at("1081 Budapest, Rákóczi út 63", 47.49814, 19.07583)).toBe("nepszinhaz"); // a Rákóczi út déli oldala (2026-12-08 óta)
  });
  it("Újlipótváros: Szent István körút – Váci út – Dráva utca – Duna", () => {
    expect(at("1137 Budapest, Pozsonyi út 20", 47.51816, 19.05285)).toBe("ujlipotvaros");
    expect(at("1136 Budapest, Tátra utca 10", 47.51685, 19.05506)).toBe("ujlipotvaros");
    expect(at("1134 Budapest, Váci út 30", 47.51653, 19.06199)).toBe("kulso-terezvaros"); // a Váci út túloldala (Lehel tér, 2026-12-08 óta)
    expect(at("1138 Budapest, Margitsziget", 47.52, 19.0475)).toBe("margitsziget"); // 2026-12-09 óta saját terület
  });
});

describe("a pesti gyűrűig (2026-12-08): Angyalföld, Külső-Terézváros, Zugló, Józsefváros, Ferencváros", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Angyalföld: Dráva utca – Dózsa György út – Hungária – Róbert Károly körút – Duna; a Margitsziget külön terület", () => {
    expect(at("1134 Budapest, Lehel utca 30", 47.5270, 19.0700)).toBe("angyalfold");
    expect(at("1138 Budapest, Népfürdő utca 20", 47.5300, 19.0580)).toBe("angyalfold"); // Vizafogó
    expect(at("1138 Budapest, Margitsziget", 47.5300, 19.0500)).toBe("margitsziget"); // a sziget északi része
    expect(at("1139 Budapest, Váci út 99", 47.5380, 19.0700)).toBeNull(); // a Róbert Károly körúton túl
  });
  it("Zugló belső része: a Városliget és a Hungária körútig, a Thököly útig", () => {
    expect(at("1146 Budapest, Városliget, Vajdahunyad sétány", 47.5150, 19.0830)).toBe("zuglo-belso");
    expect(at("1143 Budapest, Stefánia út 20", 47.5085, 19.0960)).toBe("zuglo-belso");
    expect(at("1149 Budapest, Egressy út 20", 47.5130, 19.1100)).toBeNull(); // a Hungária körúton túl
  });
  it("Józsefváros: a Keleti, a Kerepesi temető, az Orczy-kert – a Hungária és Könyves Kálmán körútig", () => {
    expect(at("1087 Budapest, Kerepesi út 2", 47.4990, 19.0870)).toBe("kulso-jozsefvaros");
    expect(at("1089 Budapest, Diószeghy Sámuel utca 30", 47.4830, 19.0990)).toBe("kulso-jozsefvaros");
    expect(at("1101 Budapest, Hungária körút 40", 47.4950, 19.1150)).toBeNull(); // a körúton túl (Kőbánya)
  });
  it("Ferencváros külső része: a Haller utcától a Könyves Kálmán körútig és a Dunáig", () => {
    expect(at("1095 Budapest, Komor Marcell utca 1", 47.4690, 19.0705)).toBe("kulso-ferencvaros"); // MÜPA
    expect(at("1097 Budapest, Gubacsi út 10", 47.4660, 19.0830)).toBeNull(); // a Könyves Kálmán körúton túl
  });
});

describe("Buda, első terület (2026-12-08): Bartók negyed", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("a Bartók Béla út mindkét oldala, a Gellért tértől a Móricz Zsigmond körtérig", () => {
    expect(at("1111 Budapest, Bartók Béla út 9", 47.4817, 19.0531)).toBe("bartok-negyed"); // keleti oldal
    expect(at("1114 Budapest, Bartók Béla út 36", 47.4790, 19.0498)).toBe("bartok-negyed"); // nyugati oldal
    expect(at("1111 Budapest, Mészöly utca 4", 47.4788, 19.0503)).toBe("bartok-negyed");
    expect(at("1111 Budapest, Budafoki út 7", 47.4824, 19.0537)).toBe("bartok-negyed");
    expect(at("1118 Budapest, Ménesi út 1", 47.478896, 19.049501)).toBe("bartok-negyed"); // a Gellért-hegy lába, a Mányoki úton belül
  });
  it("határok: Gellért-hegy, Móricz nyugati oldala, Karinthy Frigyes út déli oldala nélkül", () => {
    expect(at("1118 Budapest, Kelenhegyi út 30", 47.4830, 19.0460)).toBe("kelenfold"); // Gellért-hegy, a Mányoki úton túl (2026-12-09 óta Gellérthegy–Kelenföld)
    expect(at("1114 Budapest, Bartók Béla út 76", 47.4780, 19.0442)).toBe("feneketlen-to"); // a Móricz Zsigmond körtéren túl (2026-12-08 este óta saját terület)
    expect(at("1117 Budapest, Irinyi József utca 30", 47.4738, 19.0550)).toBe("lagymanyos"); // Lágymányos (2026-12-08 este óta saját terület)
  });
  it("a Duna közepén a pesti Ferencvárossal érintkezik, átfedés nélkül", () => {
    expect(at("", 47.4825, 19.0585)).toBe("bartok-negyed"); // budai oldal (Műegyetem rakpart előtt)
    expect(at("1093 Budapest, Közraktár utca 10", 47.4840, 19.0630)).toBe("ferencvaros");
  });
});

describe("Buda (2026-12-08 este): Lágymányos és a Feneketlen-tó környéke", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Lágymányos: egyetemi negyed, A38, a Fehérvári út keleti oldala", () => {
    expect(at("1117 Budapest, Petőfi híd budai hídfő", 47.47653, 19.06294)).toBe("lagymanyos"); // A38
    expect(at("1111 Budapest, Irinyi József utca 2", 47.4743, 19.05527)).toBe("lagymanyos");
    expect(at("1117 Budapest, Fehérvári út 10", 47.47283, 19.04718)).toBe("lagymanyos");
    expect(at("1111 Budapest, Karinthy Frigyes út 15", 47.47697, 19.0495)).toBe("lagymanyos"); // a Karinthy déli oldala
  });
  it("Feneketlen-tó: a Móricz nyugati oldala", () => {
    expect(at("1114 Budapest, Bartók Béla út 51", 47.47796, 19.04416)).toBe("feneketlen-to");
    expect(at("1114 Budapest, Fadrusz utca 6", 47.47537, 19.04306)).toBe("feneketlen-to");
    expect(at("1114 Budapest, Kosztolányi Dezső tér", 47.47728, 19.04033)).toBe("feneketlen-to");
  });
  it("határok: a Dombóvári úttól délre és a Tas vezér utcán túl kívül; a Móriczon három terület érintkezik", () => {
    expect(at("1117 Budapest, Fehérvári út 50", 47.46846, 19.04741)).toBe("albertfalva"); // a Dombóvári úttól délre (2026-12-09 óta saját terület)
    expect(at("1113 Budapest, Villányi út 40", 47.4818, 19.0322)).toBe("kelenfold"); // a Tas vezér utcán túl (2026-12-09 óta saját terület)
    expect(at("", 47.4772, 19.0469)).not.toBeNull(); // Móricz Zsigmond körtér közepe
  });
});

describe("Buda (2026-12-08 este): Víziváros", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Fő utca, Batthyány tér, Széll Kálmán tér – Lövőház utca, a Margit körút déli oldala", () => {
    expect(at("1011 Budapest, Fő utca 4", 47.49896, 19.04009)).toBe("vizivaros"); // Clark Ádám tér
    expect(at("1011 Budapest, Fő utca 37", 47.5024, 19.03957)).toBe("vizivaros");
    expect(at("1024 Budapest, Lövőház utca 2", 47.51045, 19.02402)).toBe("vizivaros");
    expect(at("1027 Budapest, Margit körút 14", 47.51253, 19.03609)).toBe("vizivaros");
  });
  it("a Vár és a Krisztinaváros nem a Vízivároshoz tartozik (2026-12-08 este óta saját területek)", () => {
    expect(at("1014 Budapest, Úri utca 30", 47.5025, 19.0310)).toBe("var");
    expect(at("1013 Budapest, Krisztina körút 23", 47.4986, 19.0230)).toBe("krisztinavaros");
  });
});

describe("Buda (2026-12-08 este): Krisztinaváros és a Vár", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Krisztinaváros: Déli pályaudvar, Krisztina körút, Naphegy, Böszörményi út keleti oldala", () => {
    expect(at("1012 Budapest, Krisztina körút 23", 47.50398, 19.02249)).toBe("krisztinavaros");
    expect(at("1122 Budapest, Alkotás utca 1", 47.49857, 19.02306)).toBe("krisztinavaros");
    expect(at("1016 Budapest, Mészáros utca 1", 47.49782, 19.03154)).toBe("krisztinavaros");
    expect(at("1126 Budapest, Böszörményi út 9", 47.49493, 19.02104)).toBe("krisztinavaros");
  });
  it("a Vár: Várhegy, Várkert, Palota út", () => {
    expect(at("1014 Budapest, Úri utca 30", 47.5025, 19.031)).toBe("var");
    expect(at("1013 Budapest, Ybl Miklós tér 6", 47.49731, 19.03894)).toBe("var");
  });
  it("határok: a Böszörményi úton és a Hegyalja úton túl kívül", () => {
    expect(at("1126 Budapest, Kiss János altábornagy utca 40", 47.4935, 19.0140)).toBe("varosmajor"); // a Böszörményi úton túl (2026-12-09 óta saját terület)
    expect(at("1118 Budapest, Hegyalja út 50", 47.4855, 19.0300)).toBe("kelenfold"); // a Hegyalja úton túl (2026-12-09 óta saját terület)
  });
});

describe("Buda (2026-12-09): Újlak, Óbuda, Gellérthegy–Kelenföld, Albertfalva, Városmajor", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("Újlak és Rózsadomb alja: Kolosy tér, Frankel Leó út, Bimbó út eleje", () => {
    expect(at("1036 Budapest, Bécsi út 52", 47.5297, 19.0379)).toBe("ujlak"); // Kolosy tér
    expect(at("1023 Budapest, Frankel Leó út 48", 47.5207, 19.0367)).toBe("ujlak");
    expect(at("1024 Budapest, Rómer Flóris utca 4", 47.5133, 19.0314)).toBe("ujlak"); // Miniatűr
  });
  it("Óbuda: Flórián tér, Fő tér, Szentlélek tér", () => {
    expect(at("1033 Budapest, Flórián tér 1", 47.5410, 19.0410)).toBe("obuda");
    expect(at("1033 Budapest, Laktanya utca 4", 47.5407, 19.0462)).toBe("obuda"); // Kobuci Kert
    expect(at("1036 Budapest, Lajos utca 93", 47.5346, 19.0432)).toBe("obuda");
  });
  it("Gellérthegy–Kelenföld, Albertfalva, Városmajor", () => {
    expect(at("1118 Budapest, Karolina út 30", 47.4818, 19.0322)).toBe("kelenfold");
    expect(at("1117 Budapest, Hengermalom út 20", 47.4615, 19.0470)).toBe("albertfalva");
    expect(at("1122 Budapest, Maros utca 16", 47.5078, 19.0144)).toBe("varosmajor");
  });
  it("határok: a Hajógyári-sziget és a Bogdáni úton túl kívül; a Margitsziget saját terület", () => {
    expect(at("", 47.5210, 19.0470)).toBe("margitsziget");
    expect(at("", 47.5450, 19.0540)).toBeNull(); // Hajógyári-sziget
    expect(at("1031 Budapest, Szentendrei út 120", 47.5530, 19.0440)).toBe("romai"); // a Bogdáni úton túl 2026-12-09 óta a Római part és Aquincum
    expect(at("1039 Budapest, Királyok útja 100", 47.5900, 19.0700)).toBeNull(); // a Pozsonyi utcán túl
  });
});

describe("Margitsziget (2026-12-09)", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("a sziget a Margit hídtól az Árpád hídig, a két Duna-ág közepéig", () => {
    expect(at("1007 Budapest, Margitsziget", 47.5155, 19.0445)).toBe("margitsziget"); // déli csúcs
    expect(at("1007 Budapest, Margitsziget", 47.5268, 19.0485)).toBe("margitsziget"); // a sziget közepe
    expect(at("1138 Budapest, Margitsziget", 47.5375, 19.0538)).toBe("margitsziget"); // az Árpád híd felett
  });
  it("a partok a szomszédoké maradnak", () => {
    expect(at("1137 Budapest, Szent István park", 47.5205, 19.0530)).toBe("ujlipotvaros");
    expect(at("1023 Budapest, Frankel Leó út 25", 47.5195, 19.0385)).toBe("ujlak");
    expect(at("1138 Budapest, Népfürdő utca 20", 47.5300, 19.0580)).toBe("angyalfold");
    expect(at("", 47.5450, 19.0540)).toBeNull(); // Hajógyári-sziget
  });
});

describe("Római part és Aquincum (2026-12-09)", () => {
  const areas = buildAreas();
  const at = (address, lat, lng) => areaOf({ address, location: { lat, lng } }, areas);
  it("a Római part a Pozsonyi utcáig, a Római tér, Aquincum", () => {
    expect(at("1031 Budapest, Római part 40", 47.5708, 19.0622)).toBe("romai");
    expect(at("1031 Budapest, Kossuth Lajos üdülőpart 1", 47.5770, 19.0660)).toBe("romai"); // Fellini
    expect(at("1031 Budapest, Római tér 2", 47.5690, 19.0493)).toBe("romai");
    expect(at("1031 Budapest, Szentendrei út 139", 47.5640, 19.0490)).toBe("romai"); // Aquincumi Múzeum
  });
  it("határok: a Szentendrei úttól nyugatra, a Pozsonyi utcától északra, a Hajógyári-sziget és Újpest kívül", () => {
    expect(at("1039 Budapest, Mátyás király út 21", 47.5852, 19.0561)).toBeNull(); // Csillaghegy
    expect(at("1031 Budapest, Huszti út 30", 47.5580, 19.0410)).toBeNull(); // a Szentendrei úttól nyugatra
    expect(at("", 47.5550, 19.0570)).toBeNull(); // Hajógyári-sziget
    expect(at("1044 Budapest, Népsziget", 47.5618, 19.0729)).toBeNull(); // a Duna túlpartja
    expect(at("1033 Budapest, Fő tér 1", 47.5408, 19.0462)).toBe("obuda"); // a Bogdáni úttól délre marad Óbuda
  });
});
