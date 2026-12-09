import { describe, expect, it } from "vitest";
import { backAction, isOrderHash, ROUTE_TITLE } from "./navigation";
const T = "DemoAsztal1xxxxxxxxxxA";
describe("Vissza gomb", () => {
    it("nyitott ablaknál először azt zárja be – minden képernyőn", () => {
        const routes = [{ name: "table", token: T }, { name: "bar" }, { name: "editor" }, { name: "sim", paymentId: "x" }];
        for (const r of routes)
            expect(backAction(r, { overlayOpen: true, cartCount: 3 })).toEqual({ kind: "close-overlay" });
        // nem mentett szerkesztő-ablak: előbb megerősítés, aztán bezárás (nem lép ki a képernyőről)
        expect(backAction({ name: "editor" }, { overlayOpen: true, dirty: true })).toEqual({ kind: "confirm", reason: "discard_changes", then: { kind: "close-overlay" } });
    });
    it("első lépés (étlap): kezdőnézet; teli kosárnál rákérdez", () => {
        expect(backAction({ name: "table", token: T })).toEqual({ kind: "go", hash: "#/" });
        expect(backAction({ name: "table", token: T }, { cartCount: 2 })).toEqual({ kind: "confirm", reason: "leave_with_cart", then: { kind: "go", hash: "#/" } });
    });
    it("fizetésből: megszakítás megerősítéssel, vissza a kosárhoz", () => {
        expect(backAction({ name: "sim", paymentId: "x" }, { lastTableToken: T })).toEqual({
            kind: "confirm",
            reason: "cancel_payment",
            then: { kind: "cancel-payment", hash: `#/t/${T}?kosar` },
        });
        expect(backAction({ name: "sim", paymentId: "x" })).toMatchObject({ then: { hash: "#/scan" } });
    });
    it("állapotoldalról vissza az asztal étlapjára; ismeretlen asztalnál kezdőnézet", () => {
        expect(backAction({ name: "status", orderId: "o" }, { lastTableToken: T })).toEqual({ kind: "go", hash: `#/t/${T}` });
        expect(backAction({ name: "status", orderId: "o" }, { lastTableToken: null })).toEqual({ kind: "go", hash: "#/scan" });
    });
    it("kocsmáros oldal: szerkesztőből a pultra, nem mentett változásnál rákérdez", () => {
        expect(backAction({ name: "editor" })).toEqual({ kind: "go", hash: "#/pult" });
        expect(backAction({ name: "editor" }, { dirty: true })).toMatchObject({ kind: "confirm", reason: "discard_changes" });
        expect(backAction({ name: "qr" })).toEqual({ kind: "go", hash: "#/pult" });
        expect(backAction({ name: "feedback" })).toEqual({ kind: "go", hash: "#/pult" });
        expect(backAction({ name: "stats" })).toEqual({ kind: "go", hash: "#/pult" });
        expect(backAction({ name: "bar" })).toEqual({ kind: "go", hash: "#/scan" });
    });
    it("az összevont alkalmazásban: QR-rendelés útvonalai vs. térkép", () => {
        for (const h of ["#/scan", `#/t/${T}`, "#/rendeles?order=o_1", "#/pult", "#/pult/kinalat/akciok", "#/qr", "#/barion-szimulator/abc"])
            expect(isOrderHash(h)).toBe(true);
        for (const h of ["", "#", "#/", "#/terkep", "#/scanner", "#/pultos"])
            expect(isOrderHash(h)).toBe(false);
    });
    it("kezdőnézet és ismeretlen oldal: biztonságosan a térkép (az alkalmazás kezdőnézete)", () => {
        expect(backAction({ name: "home" })).toEqual({ kind: "go", hash: "#/" });
        expect(backAction({ name: "notfound" })).toEqual({ kind: "go", hash: "#/" });
        expect(Object.keys(ROUTE_TITLE)).toHaveLength(10);
    });
});
