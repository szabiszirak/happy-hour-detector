import { describe, expect, it } from "vitest";
import { cartSummary, changeQty, chipsFor, DEFAULT_NOTE_CHIPS, hasChip, normalizeChipList, removeLine, restoreLine, setNote, toggleNoteChip, validateNoteChips } from "./cartOps";
const cart = [
    { itemId: "a", qty: 2 },
    { itemId: "b", qty: 1, note: "Jéggel" },
    { itemId: "c", qty: 3 },
];
describe("kosárműveletek", () => {
    it("hozzáadás, növelés, csökkentés – 0-nál kikerül, max. 20, sorrend marad", () => {
        expect(changeQty([], "x", 1)).toEqual([{ itemId: "x", qty: 1 }]);
        expect(changeQty(cart, "a", 1)[0]).toEqual({ itemId: "a", qty: 3 });
        expect(changeQty(cart, "b", -1).map((l) => l.itemId)).toEqual(["a", "c"]);
        expect(changeQty(cart, "c", 50)[2].qty).toBe(20);
        expect(changeQty(cart, "nincs", -1)).toEqual(cart);
        expect(cart[0].qty).toBe(2); // nem módosítja a bemenetet
    });
    it("eltávolítás és visszavonás az eredeti helyre", () => {
        const r = removeLine(cart, "b");
        expect(r.cart.map((l) => l.itemId)).toEqual(["a", "c"]);
        expect(r.removed).toEqual({ line: { itemId: "b", qty: 1, note: "Jéggel" }, index: 1 });
        expect(restoreLine(r.cart, r.removed)).toEqual(cart);
        expect(removeLine(cart, "nincs").removed).toBeNull();
    });
    it("visszavonás, ha közben újra kosárba került: összevonás, a megjegyzés megmarad", () => {
        const r = removeLine(cart, "b");
        const again = changeQty(r.cart, "b", 2);
        expect(restoreLine(again, r.removed).find((l) => l.itemId === "b")).toEqual({ itemId: "b", qty: 3, note: "Jéggel" });
    });
    it("megjegyzés és összesítő", () => {
        expect(setNote(cart, "a", "x".repeat(200))[0].note).toHaveLength(140);
        expect(cartSummary(cart)).toEqual({ count: 6, kinds: 3 });
        expect(cartSummary([])).toEqual({ count: 0, kinds: 0 });
    });
});
describe("gyorsválasztók", () => {
    it("be/ki kapcsolás; a kézzel írt szöveg megmarad; kis/nagybetű nem számít", () => {
        expect(toggleNoteChip(undefined, "Jéggel")).toEqual({ note: "Jéggel", ok: true });
        expect(toggleNoteChip("Jéggel", "Citrommal").note).toBe("Jéggel, Citrommal");
        expect(toggleNoteChip("Jéggel, Citrommal", "jéggel").note).toBe("Citrommal");
        expect(toggleNoteChip("bal oldali asztalhoz", "Jéggel").note).toBe("bal oldali asztalhoz, Jéggel");
        expect(hasChip("jéggel, citrommal", "Citrommal")).toBe(true);
        expect(hasChip("Kevés jéggel", "Jéggel")).toBe(false);
    });
    it("a 140 karakteres korlátot nem lépi túl", () => {
        const long = "x".repeat(135);
        expect(toggleNoteChip(long, "Citrommal")).toEqual({ note: long, ok: false });
    });
    it("a hely saját listája felülírja az alapértelmezést (üres lista is érvényes)", () => {
        expect(chipsFor("cocktail", undefined)).toEqual(DEFAULT_NOTE_CHIPS.cocktail);
        expect(chipsFor("cocktail", { cocktail: ["Extra menta"] })).toEqual(["Extra menta"]);
        expect(chipsFor("beer", { beer: [] })).toEqual([]);
        expect(chipsFor("wine", { beer: [] })).toEqual(DEFAULT_NOTE_CHIPS.wine);
    });
    it("a kocsmáros listájának ellenőrzése", () => {
        expect(validateNoteChips({ beer: ["Hideg pohárba", "Kevés habbal"] })).toEqual([]);
        expect(validateNoteChips({ beer: ["Jéggel", "jéggel"] })).toEqual(["Ugyanaz a gyorsválasztó kétszer szerepel."]);
        expect(validateNoteChips({ beer: ["x".repeat(25)] })[0]).toMatch(/túl hosszú/);
        expect(validateNoteChips({ beer: ["Jég, citrom"] })[0]).toMatch(/vessző/);
        expect(validateNoteChips({ beer: [" "] })[0]).toMatch(/Üres/);
        expect(validateNoteChips({ beer: Array.from({ length: 9 }, (_, i) => `O${i}`) })[0]).toMatch(/legfeljebb 8/);
        expect(validateNoteChips({ wodka: ["x"] })[0]).toMatch(/Ismeretlen kategória/);
        expect(normalizeChipList(["  Jéggel ", "jéggel", "", "Citrom  mal"])).toEqual(["Jéggel", "Citrom mal"]);
    });
});
