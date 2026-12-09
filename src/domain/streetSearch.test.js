import { describe, expect, it } from "vitest";
import streetsJson from "../../data/streets.json";
import { seedPlaces } from "../data/seed";
import { distanceToLinesM, findStreets, linesBounds, onStreetPhrase, normalizeText, parseStreetQuery, streetCardKind, streetSearch, } from "./streetSearch";
const place = (id, lat, lng, address = "") => ({
    id, name: id, address, location: { lat, lng }, vibes: [], drinks: [], happyHours: [],
});
// kis kitalált térkép: egy észak–déli és egy kelet–nyugati utca
const INDEX = [
    { n: "Ráday utca", l: [[47.488, 19.062, 47.484, 19.064]] },
    { n: "Kossuth Lajos utca", l: [[47.493, 19.055, 47.493, 19.06]] },
    { n: "Kossuth Lajos tér", l: [[47.507, 19.046, 47.507, 19.047]] },
    { n: "Bartók Béla út", l: [[47.48, 19.05, 47.476, 19.04]] },
    { n: "Csendes utca", l: [[47.5, 19.07, 47.5, 19.072]] },
];
describe("utcanév-keresés: a szöveg értelmezése", () => {
    it("ékezet, kisbetű, írásjelek", () => {
        expect(normalizeText("  Ráday   U. ")).toBe("raday u");
    });
    it("rövidítés, házszám, irányítószám, kerület és „Budapest” nem számít", () => {
        expect(parseStreetQuery("Ráday u. 20")).toEqual({ text: "raday utca", base: "raday", type: "utca" });
        expect(parseStreetQuery("1092 Budapest, IX. Ráday utca 3/b")?.text).toBe("raday utca");
        expect(parseStreetQuery("Teréz krt. 46")?.text).toBe("terez korut");
        expect(parseStreetQuery("raday")).toEqual({ text: "raday", base: "raday" });
    });
    it("túl rövid szöveg nem utcanév", () => {
        expect(parseStreetQuery("ra")).toBeNull();
        expect(parseStreetQuery("12")).toBeNull();
    });
});
describe("utcanév-keresés: egyezés", () => {
    it("pontos név, jelleg nélkül, rövidítéssel is", () => {
        expect(findStreets(INDEX, "Ráday utca")).toEqual(["Ráday utca"]);
        expect(findStreets(INDEX, "raday")).toEqual(["Ráday utca"]);
        expect(findStreets(INDEX, "Ráday u. 12")).toEqual(["Ráday utca"]);
    });
    it("névkezdetre több találat is jöhet", () => {
        expect(findStreets(INDEX, "Kossuth")).toEqual(["Kossuth Lajos tér", "Kossuth Lajos utca"]);
    });
    it("rossz közterület-jellegnél is megtalálja (Bartók Béla utca → út)", () => {
        expect(findStreets(INDEX, "Bartók Béla utca")).toEqual(["Bartók Béla út"]);
    });
    it("nem létező utcára nincs találat", () => {
        expect(findStreets(INDEX, "Nemlétező utca")).toEqual([]);
    });
});
describe("utcanév-keresés: kocsmák az utcán", () => {
    const onRaday = place("Paris Budapest", 47.486, 19.0632);
    const byAddress = place("Címes", 47.4862, 19.0645, "1092 Budapest, Ráday utca 9"); // ~90 m, de a cím szerint ott van
    const farSameName = place("Messzi", 47.47, 19.1, "1171 Budapest, Ráday utca 1"); // azonos név, más kerület
    const near = place("Sarki", 47.4995, 19.0725); // ~55 m a Csendes utcától
    const far = place("Távoli", 47.51, 19.08);
    const places = [onRaday, byAddress, farSameName, near, far];
    it("távolság a vonaltól: a végpontnál és oldalt", () => {
        expect(distanceToLinesM({ lat: 47.488, lng: 19.062 }, INDEX[0].l)).toBeLessThan(1);
        const side = distanceToLinesM({ lat: 47.5, lng: 19.0713 }, [[47.5005, 19.07, 47.5005, 19.072]]);
        expect(side).toBeGreaterThan(50);
        expect(side).toBeLessThan(60);
    });
    it("az utcán lévők: a vonal mellett vagy a címük szerint (közel)", () => {
        const r = streetSearch(INDEX, places, "Ráday utca");
        expect(r?.kind).toBe("street");
        if (r?.kind !== "street")
            return;
        expect(r.onStreet.map((h) => h.place.name)).toEqual(["Címes", "Paris Budapest"]);
        expect(r.nearest).toEqual([]);
    });
    it("ha az utcán nincs kocsma, a legközelebbieket adja, távolság szerint", () => {
        const r = streetSearch(INDEX, places, "Csendes utca", { nearestCount: 2 });
        if (r?.kind !== "street")
            throw new Error("utca kell");
        expect(r.onStreet).toEqual([]);
        expect(r.nearest.map((h) => h.place.name)).toEqual(["Sarki", "Távoli"]);
        expect(r.nearest[0].distanceM).toBeGreaterThan(40);
        expect(r.nearest[0].distanceM).toBeLessThan(70);
    });
    it("nincs ilyen utca → „no-street”; túl rövid szöveg → null; a többi illeszkedő név megmarad", () => {
        expect(streetSearch(INDEX, places, "Nincsilyen köz")).toEqual({ kind: "no-street" });
        expect(streetSearch(INDEX, places, "ab")).toBeNull();
        const r = streetSearch(INDEX, places, "kossuth");
        expect(r?.kind === "street" && r.street).toBe("Kossuth Lajos tér"); // döntetlen: ábécé szerint
        expect(r?.kind === "street" && r.others).toEqual(["Kossuth Lajos utca"]);
        const withPub = streetSearch(INDEX, [...places, place("Kossuth kocsma", 47.4931, 19.057)], "kossuth");
        expect(withPub?.kind === "street" && withPub.street).toBe("Kossuth Lajos utca"); // ahol kocsma is van
        expect(withPub?.kind === "street" && withPub.others).toEqual(["Kossuth Lajos tér"]);
    });
    it("kártya: utca-találat mindig; „nincs ilyen” csak, ha helynév sem egyezik", () => {
        expect(streetCardKind(streetSearch(INDEX, places, "Ráday"), 5)).toBe("street");
        expect(streetCardKind({ kind: "no-street" }, 0)).toBe("no-match");
        expect(streetCardKind({ kind: "no-street" }, 2)).toBeNull();
        expect(streetCardKind(null, 0)).toBeNull();
    });
    it("„ezen az utcán / a téren / a körúton / az úton”", () => {
        expect(onStreetPhrase("Ráday utca")).toBe("ezen az utcán");
        expect(onStreetPhrase("Kálvin tér")).toBe("ezen a téren");
        expect(onStreetPhrase("Móricz Zsigmond körtér")).toBe("ezen a téren");
        expect(onStreetPhrase("Teréz körút")).toBe("ezen a körúton");
        expect(onStreetPhrase("Bartók Béla út")).toBe("ezen az úton");
    });
    it("befoglaló téglalap", () => {
        expect(linesBounds(INDEX[0].l)).toEqual([{ lat: 47.484, lng: 19.062 }, { lat: 47.488, lng: 19.064 }]);
        expect(linesBounds([])).toBeNull();
    });
});
describe("utcakeresés a valódi térképen és helylistán", () => {
    const index = streetsJson.streets;
    const places = seedPlaces();
    it("Ráday utca: több kocsma is van rajta", () => {
        const r = streetSearch(index, places, "ráday u.");
        if (r?.kind !== "street")
            throw new Error("utca kell");
        expect(r.street).toBe("Ráday utca");
        expect(r.onStreet.length).toBeGreaterThanOrEqual(5);
    });
    it("kocsma nélküli utca: a legközelebbi kocsma néhány száz méteren belül", () => {
        const r = streetSearch(index, places, "Lónyay utca");
        if (r?.kind !== "street")
            throw new Error("utca kell");
        const hits = r.onStreet.length ? r.onStreet : r.nearest;
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0].distanceM).toBeLessThan(600);
    });
    it("a térképen nem szereplő utca", () => {
        expect(streetSearch(index, places, "Kitalált Lajos utca")).toEqual({ kind: "no-street" });
    });
});
