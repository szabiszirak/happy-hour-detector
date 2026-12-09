import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { detectCurrency, detectLang, drinkName, translate } from "./core";
import { EN } from "./en";
describe("fordítás – alapok", () => {
    it("kezdő nyelv: mentett, különben a böngészőé (magyar → hu, más → en)", () => {
        expect(detectLang("en", ["hu-HU"])).toBe("en");
        expect(detectLang(null, ["hu-HU", "en"])).toBe("hu");
        expect(detectLang(null, ["de-DE", "en"])).toBe("en");
        expect(detectLang("xx", [])).toBe("hu");
        expect(detectCurrency("USD")).toBe("USD");
        expect(detectCurrency(null)).toBe("EUR");
    });
    it("magyarul a kulcs maga; angolul a szótárból, hiányzónál a magyar", () => {
        const d = { "Kocsmák": "Pubs", "{n} hely": "{n} place|{n} places" };
        expect(translate(null, "Kocsmák")).toBe("Kocsmák");
        expect(translate(d, "Kocsmák")).toBe("Pubs");
        expect(translate(d, "Ismeretlen")).toBe("Ismeretlen");
    });
    it("paraméterek és angol többes szám", () => {
        const d = { "{n} hely": "{n} place|{n} places", "Szia, {név}!": "Hi, {név}!" };
        expect(translate(d, "{n} hely", { n: 1 })).toBe("1 place");
        expect(translate(d, "{n} hely", { n: 3 })).toBe("3 places");
        expect(translate(null, "{n} hely", { n: 3 })).toBe("3 hely");
        expect(translate(d, "Szia, {név}!", { név: "Kati" })).toBe("Hi, Kati!");
    });
});
/** Minden forrásfájl (tesztek nélkül) t("…") / t('…') hívásainak szó szerinti kulcsai. */
function literalKeys(dir) {
    const out = new Map();
    for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) {
            for (const [k, v] of literalKeys(p))
                out.set(k, v);
            continue;
        }
        if (!/\.(ts|tsx)$/.test(f) || /\.test\./.test(f))
            continue;
        const src = readFileSync(p, "utf8");
        const re = /\b(?:t|tr|tx|ttx)\(\s*("(?:[^"\\]|\\.)*")/g;
        let m;
        while ((m = re.exec(src)))
            out.set(JSON.parse(m[1]), p);
    }
    return out;
}
describe("italnevek angolul", () => {
    it("a márka marad, a jelzők fordulnak", () => {
        expect(drinkName("Dreher Gold (csapolt)", "en")).toBe("Dreher Gold (draught)");
        expect(drinkName("Soproni Démon (üveges)", "en")).toBe("Soproni Démon (bottled)");
        expect(drinkName("Feind Irsai Olivér (a ház bora)", "en")).toBe("Feind Irsai Olivér (house wine)");
        expect(drinkName("HB Hofbräu búzasör (csapolt)", "en")).toBe("HB Hofbräu wheat beer (draught)");
        expect(drinkName("Dreher Gold (csapolt)", "hu")).toBe("Dreher Gold (csapolt)");
    });
});
describe("fordítás – teljesség", () => {
    it("minden t(\"…\") feliratnak van angol párja", () => {
        const missing = [...literalKeys("src")].filter(([k]) => !(k in EN)).map(([k, f]) => `${f}: ${k}`);
        expect(missing).toEqual([]);
    });
    it("az angol szótárban nincs üres fordítás, és a {paraméterek} egyeznek", () => {
        for (const [hu, en] of Object.entries(EN)) {
            expect(en.trim(), hu).not.toBe("");
            const ps = (s) => [...new Set(s.match(/\{[\p{L}\w]+\}/gu) ?? [])].sort().join(",");
            for (const form of en.split("|"))
                expect(ps(form), `${hu} → ${en}`).toBe(ps(hu));
        }
    });
});
