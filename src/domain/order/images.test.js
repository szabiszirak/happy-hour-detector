import { describe, expect, it } from "vitest";
import { checkImageDimensions, checkImageFile, dataUrlBytes, describeUsage, imageUsage, isSafeImageSrc, planResize, resolveImage, validateImageMeta } from "./images";
const PNG = "data:image/png;base64,iVBORw0KGgo=";
describe("képfeltöltés", () => {
    it("formátum és méret", () => {
        expect(checkImageFile({ type: "image/jpeg", size: 1000 })).toBeNull();
        expect(checkImageFile({ type: "image/gif", size: 1000 })).toBe("bad_type");
        expect(checkImageFile({ type: "image/svg+xml", size: 10 })).toBe("bad_type");
        expect(checkImageFile({ type: "image/webp", size: 9 * 1024 * 1024 })).toBe("too_large");
        expect(checkImageDimensions(1200, 800)).toBeNull();
        expect(checkImageDimensions(299, 800)).toBe("too_small");
        expect(checkImageDimensions(0, 0)).toBe("unreadable");
    });
    it("arányos kicsinyítés, nagyítás nincs", () => {
        expect(planResize(4000, 3000, 1200)).toEqual({ width: 1200, height: 900 });
        expect(planResize(1080, 1920, 800)).toEqual({ width: 450, height: 800 });
        expect(planResize(600, 400, 1200)).toEqual({ width: 600, height: 400 });
    });
    it("csak saját képforrás – külső link soha", () => {
        expect(isSafeImageSrc(PNG)).toBe(true);
        expect(isSafeImageSrc("blob:https://x/123")).toBe(true);
        expect(isSafeImageSrc("https://firebasestorage.googleapis.com/v0/b/p/o/venues%2Fv%2Fimages%2Fa.webp?alt=media")).toBe(true);
        expect(isSafeImageSrc("https://kulso-oldal.hu/kep.jpg")).toBe(false);
        expect(isSafeImageSrc("javascript:alert(1)")).toBe(false);
        expect(isSafeImageSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
        expect(dataUrlBytes("data:image/png;base64,QUJD")).toBe(3);
    });
    it("tartalék csempe: nincs kép, ismeretlen, hibás forrás vagy betöltési hiba", () => {
        const imgs = [{ id: "a", src: PNG, alt: "Csapolt sör" }, { id: "b", src: "https://kulso.hu/x.jpg", alt: "" }];
        const fb = { name: "élesztős sör", category: "beer" };
        expect(resolveImage("a", imgs, [], fb)).toEqual({ kind: "image", src: PNG, alt: "Csapolt sör" });
        expect(resolveImage("a", imgs, [PNG], fb)).toMatchObject({ kind: "fallback", letter: "É" });
        expect(resolveImage("b", imgs, [], fb)).toMatchObject({ kind: "fallback" });
        expect(resolveImage(undefined, imgs, [], fb)).toMatchObject({ kind: "fallback", tint: "#FFC53D" });
        expect(resolveImage("x", imgs, [], { name: "", category: "soft" })).toMatchObject({ letter: "?" });
    });
    it("tárolt kép metaadatai", () => {
        const ok = { src: PNG, mime: "image/webp", width: 800, height: 600, bytes: 50000, alt: "Fröccs" };
        expect(validateImageMeta(ok)).toEqual([]);
        expect(validateImageMeta({ ...ok, width: 4000 })).toHaveLength(1);
        expect(validateImageMeta({ ...ok, bytes: 2000000 })).toHaveLength(1);
        expect(validateImageMeta({ ...ok, src: "https://x.hu/a.jpg" })).toHaveLength(1);
    });
});
describe("képhasználat (törlés előtti megerősítés)", () => {
    it("hol használjuk", () => {
        const u = imageUsage("a", [{ name: "Sör", imageId: "a" }, { name: "Bor", imageId: "b" }, { name: "IPA", imageId: "a" }], [{ title: "Happy hour", imageId: "a" }, { title: "Kép nélkül" }]);
        expect(u).toEqual({ items: ["Sör", "IPA"], posts: ["Happy hour"] });
        expect(describeUsage(u)).toBe("Használatban: 2 italnál és 1 akciónál.");
        expect(describeUsage({ items: [], posts: [] })).toBe("Nincs használatban.");
    });
});
