// A Felelsz vagy mersz kártyái. Szabályok: senkit nem hoz megalázó vagy veszélyes helyzetbe, nem von be idegeneket vagy a
// személyzetet; a kocsmás kihívásban legfeljebb egy korty van, és alkoholmentes itallal is játszható. Mindegyiknek kell
// angol párja a src/i18n/en.ts-ben (a teszt ellenőrzi).
export const TRUTH_CARDS: readonly string[] = [
  "Mi volt a legkínosabb pillanatod egy kocsmában?",
  "Mikor hazudtál utoljára, és miről?",
  "Kit hívnál fel az asztaltól, ha most bajba kerülnél?",
  "Mi az a dal, amit titokban imádsz, de sosem vallanád be?",
  "Mi volt a legrosszabb randid?",
  "Mi az, amit az asztalnál még senki sem tud rólad?",
  "Kinek a telefonját néznéd meg legszívesebben az asztaltól?",
  "Mi volt a legbutább dolog, amire pénzt költöttél?",
  "Ha egy napra helyet cserélhetnél valakivel az asztaltól, ki lenne az?",
  "Mi a legfurcsább szokásod?",
  "Mi volt az első benyomásod arról, aki a feladatot adja?",
  "Melyik üzenetedet törölnéd ki, ha még lehetne?",
  "Miért kaptál utoljára ki valakitől?",
  "Mi az, amiben szerinted jobb vagy mindenkinél az asztalnál?",
  "Mi volt a legrosszabb munkád vagy iskolai élményed?",
  "Melyik híres emberrel innál meg egy italt, és mit kérdeznél tőle?",
  "Mit csináltál volna másképp az elmúlt évben?",
  "Mi a legcikibb dolog a telefonod keresési előzményeiben?",
  "Ki a legviccesebb az asztalnál, és miért?",
  "Léptél már le buliból köszönés nélkül? Meséld el!",
];

export const DARE_CARDS: readonly string[] = [
  "Mondj egy pohárköszöntőt a melletted ülőre.",
  "Beszélj a következő körig úgy, mint egy sportkommentátor.",
  "Utánozz valakit az asztaltól, a többiek találják ki, ki az.",
  "Dicsérd meg őszintén az asztalnál ülők mindegyikét egy-egy mondatban.",
  "Mesélj el egy viccet. Ha senki sem nevet, mesélj még egyet.",
  "Mutasd meg a legutóbbi vállalható képet a galériádból, és meséld el a történetét.",
  "Add elő a kedvenc dalod refrénjét dúdolva, a többiek találják ki.",
  "Mutogass el egy filmcímet szavak nélkül.",
  "A következő körig csak kérdésekben beszélhetsz.",
  "Adj el nekünk egy söralátétet 30 másodpercben, mint egy reklámban.",
  "Mondd vissza az ábécét visszafelé, ameddig bírod.",
  "Találj ki új becenevet a feladatadónak. A következő körig így hívjuk.",
  "Rajzold le szalvétára a melletted ülőt 30 másodperc alatt.",
  "Állj fél lábon, amíg a többiek hangosan 20-ig számolnak.",
  "Mesélj el egy átlagos napodat úgy, mintha horrorfilm lenne.",
  "Egyensúlyozz egy söralátétet a fejeden a következő körig.",
  "Írj egy kedves üzenetet valakinek, akivel rég beszéltél.",
  "Mondj el egy nyelvtörőt háromszor hibátlanul.",
];

export const PUB_CARDS: readonly string[] = [
  "Koccints mindenkivel, és mindenki szemébe nézz közben. Aki elkapja a tekintetét, iszik egy kortyot.",
  "Válassz ivócimborát: a következő körig együtt kortyoltok.",
  "Találj ki egy szabályt a következő körig. Aki megszegi, iszik egy kortyot.",
  "Csukott szemmel, egy kortyból találd ki, mi van a szomszédod poharában (ha megengedi).",
  "Sorolj fel 5 magyar sörmárkát 10 másodperc alatt. Ha nem megy, igyál egy kortyot.",
  "A következő körig a másik kezeddel kell innod. Ha elfelejted, plusz egy korty víz.",
  "Tippeld meg, mennyibe kerül a legdrágább ital az itallapon. Ha 500 Ft-nál többet tévedsz, igyál egy kortyot.",
  "Én még soha: mondj egyet, és aki már csinálta, iszik egy kortyot.",
  "Találj ki saját koktélt az asztalnál ülők neveiből: mi van benne, és mi a neve?",
  "Hozz egy kör vizet az asztalnak.",
  "Építs tornyot 5 söralátétből. Ha ledől, igyál egy kortyot.",
  "Szavazás háromra: ki rendelte ma este a legjobb italt? A győztes oszt ki egy kortyot.",
];

/** A mersz-pakli: kocsmás kihívásokkal vagy nélkülük. */
export const dareDeck = (withPub: boolean): readonly string[] => (withPub ? [...DARE_CARDS, ...PUB_CARDS] : DARE_CARDS);
