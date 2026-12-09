import { describe, expect, it } from "vitest";
import { containsContact, feedbackBlock, normalizeTag, suggestTags, summarizeFeedback, tagCounts, validateFeedbackDraft } from "./feedback";
const H = 3600000;
const served = (at) => ({ status: "served", timeline: [{ status: "paid", at: at - 10 }, { status: "served", at }] });
const fb = (id, rating, tags = [], extra = {}) => ({ id, venueId: "v", orderId: id, rating, tags, createdAt: 1, ...extra });
describe("ki írhat véleményt", () => {
    it("csak kihozott rendeléshez, 7 napig; módosítás 24 óráig", () => {
        expect(feedbackBlock({ status: "accepted", timeline: [] }, 0)).toBe("not_served");
        expect(feedbackBlock({ status: "refunded", timeline: [{ status: "rejected", at: 1 }] }, 2)).toBe("not_served");
        expect(feedbackBlock(served(0), 7 * 24 * H)).toBeNull();
        expect(feedbackBlock(served(0), 7 * 24 * H + 1)).toBe("window_closed");
        expect(feedbackBlock(served(0), 30 * H, { createdAt: 10 * H })).toBeNull();
        expect(feedbackBlock(served(0), 35 * H, { createdAt: 10 * H })).toBe("edit_closed");
    });
});
describe("címkék – a vendég írja", () => {
    it("normalizálás: kisbetű, # nélkül, egy szóköz; érvénytelen → üres", () => {
        expect(normalizeTag("  #Élő   Zene ")).toBe("élő zene");
        expect(normalizeTag("jó-terasz")).toBe("jó-terasz");
        expect(normalizeTag("x")).toBe("");
        expect(normalizeTag("x".repeat(25))).toBe("");
        expect(normalizeTag("<script>")).toBe("");
        expect(normalizeTag("🍺 sör")).toBe("");
    });
    it("gyakoriság rendelésenként egyszer; nyilvánosan csak ≥2 különböző rendelés után", () => {
        const list = [fb("a", 5, ["élő zene", "csendes"]), fb("b", 4, ["élő zene"]), fb("c", 3, ["drága"]), fb("d", 4, ["élő zene"], { hidden: true })];
        expect(tagCounts(list)).toEqual([
            { tag: "élő zene", count: 2 },
            { tag: "csendes", count: 1 },
            { tag: "drága", count: 1 },
        ]);
        expect(summarizeFeedback(list).tags).toEqual([{ tag: "élő zene", count: 2 }]);
    });
    it("ajánlás csak MÁS vendégek már leírt címkéiből (nincs előre adott lista)", () => {
        const list = [fb("a", 5, ["élő zene", "csendes"]), fb("b", 4, ["élő zene", "jó terasz"]), fb("en", 3, ["saját címkém"])];
        expect(suggestTags([], "", "en")).toEqual([]);
        expect(suggestTags(list, "", "en").map((t) => t.tag)).toEqual(["élő zene", "csendes", "jó terasz"]);
        expect(suggestTags(list, "#Ze", "en")).toEqual([{ tag: "élő zene", count: 2 }]);
        expect(suggestTags(list, "", "a", ["élő zene"]).map((t) => t.tag)).toEqual(["jó terasz", "saját címkém"]);
    });
});
describe("tartalmi ellenőrzés", () => {
    it("csillag, címke-darabszám, hossz, ismétlés", () => {
        expect(validateFeedbackDraft({ rating: 5, tags: ["Élő zene", "élő  zene", "#csendes"] })).toEqual({ ok: true, rating: 5, tags: ["élő zene", "csendes"] });
        expect(validateFeedbackDraft({ rating: 0, tags: [] }).ok).toBe(false);
        expect(validateFeedbackDraft({ rating: 4.5, tags: [] }).ok).toBe(false);
        expect(validateFeedbackDraft({ rating: 4, tags: ["a1", "b2", "c3", "d4", "e5", "f6"] })).toMatchObject({ ok: false });
        expect(validateFeedbackDraft({ rating: 4, tags: ["x"] })).toMatchObject({ ok: false });
        expect(validateFeedbackDraft({ rating: 4, tags: [], comment: "x".repeat(301) })).toMatchObject({ ok: false });
        expect(validateFeedbackDraft({ rating: 4, tags: [], suggestion: "x".repeat(301) })).toMatchObject({ ok: false });
        expect(validateFeedbackDraft({ rating: 4, tags: [], comment: "  jó  hely ", suggestion: " legyen alkoholmentes sör " })).toEqual({ ok: true, rating: 4, tags: [], comment: "jó hely", suggestion: "legyen alkoholmentes sör" });
    });
    it("link, domain, e-mail, telefonszám tiltva; dátum és ár nem", () => {
        for (const t of ["nézd: https://x.hu", "www.akcio.hu", "pelda.hu", "irj: a@b.hu", "+36 30 123 4567", "06-30/123-4567"])
            expect(containsContact(t)).toBe(true);
        for (const t of ["2026.11.28-án jártunk itt", "990 Ft a sör", "3 dl fröccs 0,5 l sör", "Ráday u. 17."])
            expect(containsContact(t)).toBe(false);
        expect(validateFeedbackDraft({ rating: 5, tags: [], comment: "hívj: +36 30 123 4567" })).toMatchObject({ ok: false });
    });
});
describe("összesítő", () => {
    it("üres → üres (nem találunk ki semmit)", () => {
        expect(summarizeFeedback([])).toEqual({ count: 0, average: 0, distribution: [0, 0, 0, 0, 0], tags: [], latest: [] });
    });
    it("átlag, eloszlás, legutóbbi 3 szöveges vélemény; elrejtett nem számít", () => {
        const list = [
            fb("a", 5, [], { comment: "Szuper", createdAt: 1 }),
            fb("b", 4, [], { comment: "Jó", createdAt: 3 }),
            fb("c", 3, [], { createdAt: 4 }),
            fb("d", 2, [], { comment: "Lassú volt", createdAt: 2, updatedAt: 9 }),
            fb("e", 4, [], { comment: "Remek", createdAt: 5 }),
            fb("f", 1, [], { comment: "Elrejtve", hidden: true, createdAt: 10 }),
        ];
        const s = summarizeFeedback(list);
        expect(s.count).toBe(5);
        expect(s.average).toBe(3.6);
        expect(s.distribution).toEqual([0, 1, 1, 2, 1]);
        expect(s.latest.map((x) => x.comment)).toEqual(["Lassú volt", "Remek", "Jó"]);
    });
});
