import { describe, expect, it } from "vitest";
import { encodeToken, isValidToken, parseTableToken, tableUrl } from "./tableToken";
import { generatePickupCode, isPickupCode, PICKUP_ALPHABET } from "./pickupCode";
describe("QR-token", () => {
    it("16 bájtból 22 karakteres base64url", () => {
        const t = encodeToken(new Uint8Array(16).fill(255));
        expect(t).toBe("_____________________w");
        expect(encodeToken(new Uint8Array(16))).toBe("AAAAAAAAAAAAAAAAAAAAAA");
        expect(isValidToken(t)).toBe(true);
        expect(() => encodeToken(new Uint8Array(8))).toThrow();
    });
    it("cím ↔ token", () => {
        const t = "DemoAsztal1xxxxxxxxxxA";
        const url = tableUrl("https://pelda.hu/scan/", t);
        expect(url).toBe("https://pelda.hu/scan/#/t/DemoAsztal1xxxxxxxxxxA");
        expect(tableUrl("https://pelda.hu/scan#/regi", t)).toBe(url);
        expect(parseTableToken(url)).toBe(t);
        expect(parseTableToken("#/t/DemoAsztal1xxxxxxxxxxA/")).toBe(t);
        expect(parseTableToken("#/t/rovid")).toBeNull();
        expect(parseTableToken("#/t/<script>alert(1)</script>")).toBeNull();
    });
});
describe("átvételi kód", () => {
    it("félreolvasható jelek nélkül, nem ütközik az aktív kódokkal", () => {
        for (const bad of "0O1IL2Z5S8B")
            expect(PICKUP_ALPHABET).not.toContain(bad);
        let i = 0;
        const seq = [0, 0, 0, 0.99, 0.99, 0.99];
        const rand = () => seq[i++ % seq.length];
        expect(generatePickupCode(new Set(["AAA"]), rand)).toBe("999");
        expect(isPickupCode("A7K")).toBe(true);
        expect(isPickupCode("A0K")).toBe(false);
        expect(() => generatePickupCode(new Set(["AAA"]), () => 0, 5)).toThrow();
    });
});
