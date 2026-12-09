import { describe, expect, it } from "vitest";
import { parseRoute } from "./route";
describe("útválasztó", () => {
    it("felismeri az oldalakat, a hibás bemenetet elutasítja", () => {
        expect(parseRoute("#/scan")).toEqual({ name: "home" });
        expect(parseRoute("")).toEqual({ name: "notfound" }); // a „#/” a térképé
        expect(parseRoute("#/t/DemoAsztal1xxxxxxxxxxA")).toEqual({ name: "table", token: "DemoAsztal1xxxxxxxxxxA" });
        expect(parseRoute("#/t/rossz")).toEqual({ name: "notfound" });
        expect(parseRoute("#/barion-szimulator/c2283b509e424b729cabca6437079d6e")).toEqual({ name: "sim", paymentId: "c2283b509e424b729cabca6437079d6e" });
        expect(parseRoute("#/rendeles?order=o_abc_123")).toEqual({ name: "status", orderId: "o_abc_123" });
        expect(parseRoute("#/rendeles?order=<script>")).toEqual({ name: "notfound" });
        expect(parseRoute("#/pult")).toEqual({ name: "bar" });
        expect(parseRoute("#/qr")).toEqual({ name: "qr" });
        expect(parseRoute("#/t/DemoAsztal1xxxxxxxxxxA?kosar")).toEqual({ name: "table", token: "DemoAsztal1xxxxxxxxxxA", openCart: true });
        expect(parseRoute("#/pult/kinalat")).toEqual({ name: "editor", tab: "menu" });
        expect(parseRoute("#/pult/kinalat/akciok")).toEqual({ name: "editor", tab: "posts" });
        expect(parseRoute("#/pult/kinalat/kodok")).toEqual({ name: "editor", tab: "codes" });
        expect(parseRoute("#/pult/kinalat/valasztok")).toEqual({ name: "editor", tab: "chips" });
        expect(parseRoute("#/pult/kinalat/hack")).toEqual({ name: "notfound" });
        expect(parseRoute("#/pult/visszajelzesek")).toEqual({ name: "feedback" });
        expect(parseRoute("#/pult/statisztika")).toEqual({ name: "stats" });
    });
});
