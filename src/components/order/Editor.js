import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Kocsmáros: Kínálat-szerkesztő – étlap (saját árak, képek), akciók (kép + szöveg), promóciós kódok.
// Minden mentés a szerveroldali ellenőrzésen megy át (staffSave…), és a vendég étlapján azonnal megjelenik.
import { t, huf, loc } from "../../i18n";
import { useState } from "react";
import { useBackend } from "./OrderApp";
import { ImageField } from "./ImageField";
import { Toggle } from "./Toggle";
import { CHIP_LIMITS, chipsFor, DEFAULT_NOTE_CHIPS } from "../../domain/order/cartOps";
import { describeUsage, imageUsage } from "../../domain/order/images";
import { ItemImage } from "./ItemImage";
import { TopBar } from "./TopBar";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { CATEGORY_LABEL, CATEGORY_ORDER } from "../../domain/order/menu";
import { backAction } from "../../domain/order/navigation";
import { describeCode, normalizeCode } from "../../domain/order/promo";
import { staffDeleteImage, staffDeletePromoCode, staffDeletePromoPost, staffSaveImage, staffSaveMenuItem, staffSavePromoCode, staffSavePromoPost, staffSetItemAvailable, staffSetItemImage, staffSetNoteChips, staffSetPostActive, staffSetPostImage, } from "../../domain/order/service";
import { usePerformBack } from "./nav";
const V = DEMO_VENUE.id;
const STAFF = DEMO_STAFF;
const toInt = (s) => (s.trim() === "" ? undefined : Number(s.replace(/\s/g, "")));
const toLocalInput = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const fromLocalInput = (s) => (s ? new Date(s).getTime() : undefined);
export function Editor({ tab = "menu" }) {
    const { backend } = useBackend();
    const performBack = usePerformBack();
    const data = backend.store.data;
    const menu = data.menu.filter((m) => m.venueId === V);
    const images = data.images.filter((i) => i.venueId === V);
    const posts = data.posts.filter((p) => p.venueId === V).sort((a, b) => b.createdAt - a.createdAt);
    const codes = data.codes.filter((c) => c.venueId === V).sort((a, b) => b.createdAt - a.createdAt);
    const [sheet, setSheet] = useState(null);
    const [initial, setInitial] = useState("");
    const [errors, setErrors] = useState([]);
    const [flash, setFlash] = useState(null);
    const venue = data.venues.find((v) => v.id === V);
    const savedChips = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, chipsFor(c, venue.noteChips)]));
    const [chipDraft, setChipDraft] = useState(null);
    const chipsDirty = tab === "chips" && !!chipDraft && JSON.stringify(chipDraft) !== JSON.stringify(savedChips);
    const dirty = (!!sheet && JSON.stringify(sheet.draft) !== initial) || chipsDirty;
    const usage = (id) => imageUsage(id, menu, posts);
    const open = (s) => {
        setSheet(s);
        setInitial(JSON.stringify(s.draft));
        setErrors([]);
    };
    const close = () => {
        setSheet(null);
        setErrors([]);
    };
    const done = (text) => {
        close();
        setFlash(text);
        setTimeout(() => setFlash(null), 2500);
    };
    const onBack = () => performBack(backAction({ name: "editor", tab }, { overlayOpen: !!sheet, dirty }), { closeOverlay: close });
    const show = (text) => {
        setFlash(text);
        setTimeout(() => setFlash(null), 3000);
    };
    const deleteFromLibrary = async (id) => {
        await staffDeleteImage(backend.deps, STAFF, V, id);
        show(t("Kép törölve a képtárból – mindenhonnan lekerült."));
    };
    /** Kép eltávolítása / cseréje a szerkesztő ablakban. Meglévő tételnél / akciónál azonnal mentjük is. */
    const setSheetImage = async (imageId) => {
        if (!sheet || sheet.kind === "code")
            return;
        const draft = { ...sheet.draft, imageId };
        if (sheet.kind === "item") {
            setSheet({ kind: "item", draft: draft });
            if (sheet.draft.id) {
                const r = await staffSetItemImage(backend.deps, STAFF, V, sheet.draft.id, imageId ?? null);
                if (r.ok)
                    setInitial((prev) => JSON.stringify({ ...JSON.parse(prev), imageId }));
            }
        }
        else {
            const postDraftNext = { ...draft, ...(imageId ? {} : { active: false }) };
            setSheet({ kind: "post", draft: postDraftNext });
            if (sheet.draft.id) {
                const r = await staffSetPostImage(backend.deps, STAFF, V, sheet.draft.id, imageId ?? null);
                if (r.ok)
                    setInitial((prev) => JSON.stringify({ ...JSON.parse(prev), imageId, ...(imageId ? {} : { active: false }) }));
            }
        }
        if (!imageId)
            show(sheet.draft.id ? t("Kép eltávolítva – mentve.") : t("Kép eltávolítva."));
    };
    const uploadImage = async (img, alt, use) => {
        const r = await staffSaveImage(backend.deps, STAFF, { ...img, venueId: V, alt });
        if (!r.ok)
            return r.messages;
        use(r.value.id);
        return backend.storageFull ? [t("A kép elkészült, de a böngésző tárhelye megtelt – a demó újratöltéskor nem őrzi meg. Törölj régi képeket.")] : null;
    };
    // ---------- mentések ----------
    async function saveItem(d) {
        const price = toInt(d.price);
        const r = await staffSaveMenuItem(backend.deps, STAFF, {
            ...(d.id ? { id: d.id } : {}),
            venueId: V,
            name: d.name,
            category: d.category,
            priceHuf: price ?? NaN,
            volume: d.volume,
            available: d.available,
            ...(d.imageId ? { imageId: d.imageId } : {}),
        });
        if (r.ok)
            done(t("Mentve: {name} – a vendégek már az új adatot látják.", { name: r.value.name }));
        else
            setErrors(r.messages);
    }
    async function savePost(d) {
        const r = await staffSavePromoPost(backend.deps, STAFF, {
            ...(d.id ? { id: d.id, createdAt: d.createdAt } : {}),
            venueId: V,
            imageId: d.imageId ?? "",
            title: d.title,
            caption: d.caption,
            itemIds: d.itemIds,
            active: d.active,
            ...(fromLocalInput(d.endsAt) ? { endsAt: fromLocalInput(d.endsAt) } : {}),
        });
        if (r.ok)
            done(r.value.active ? t("Az akció kint van a vendégek étlapján.") : t("Akció mentve (rejtve)."));
        else
            setErrors(r.messages);
    }
    async function saveCode(d) {
        const value = toInt(d.value);
        const r = await staffSavePromoCode(backend.deps, STAFF, {
            ...(d.id ? { id: d.id } : {}),
            venueId: V,
            code: d.code,
            kind: d.kind,
            value: value ?? NaN,
            scope: d.all ? { all: true } : { all: false, itemIds: d.itemIds },
            active: d.active,
            ...(fromLocalInput(d.endsAt) ? { endsAt: fromLocalInput(d.endsAt) } : {}),
            ...(toInt(d.maxUses) !== undefined ? { maxUses: toInt(d.maxUses) } : {}),
            ...(toInt(d.minEligible) !== undefined ? { minEligibleHuf: toInt(d.minEligible) } : {}),
        });
        if (r.ok)
            done(t("Kód mentve: {code}", { code: r.value.code }));
        else
            setErrors(r.messages);
    }
    const itemDraft = (m) => m
        ? { id: m.id, name: m.name, category: m.category, price: String(m.priceHuf), volume: m.volume ?? "", available: m.available, imageId: m.imageId }
        : { name: "", category: "beer", price: "", volume: "", available: true };
    const postDraft = (p) => p
        ? { id: p.id, createdAt: p.createdAt, imageId: p.imageId, title: p.title, caption: p.caption ?? "", itemIds: p.itemIds, active: p.active, endsAt: toLocalInput(p.endsAt) }
        : { title: "", caption: "", itemIds: [], active: true, endsAt: "" };
    const codeDraft = (c) => c
        ? {
            id: c.id,
            code: c.code,
            kind: c.kind,
            value: String(c.value),
            all: c.scope.all,
            itemIds: c.scope.all ? [] : c.scope.itemIds,
            active: c.active,
            endsAt: toLocalInput(c.endsAt),
            maxUses: c.maxUses !== undefined ? String(c.maxUses) : "",
            minEligible: c.minEligibleHuf !== undefined ? String(c.minEligibleHuf) : "",
        }
        : { code: "", kind: "percent", value: "10", all: true, itemIds: [], active: true, endsAt: "", maxUses: "", minEligible: "" };
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: t("Kínálat"), sub: DEMO_VENUE.name, onBack: onBack }), _jsxs("main", { className: "wide editor", children: [_jsxs("nav", { className: "tabs", "aria-label": t("Kínálat részei"), children: [_jsx("a", { className: tab === "menu" ? "on" : "", href: "#/pult/kinalat/etlap", children: t("Étlap és árak") }), _jsx("a", { className: tab === "posts" ? "on" : "", href: "#/pult/kinalat/akciok", children: t("Akciók (képek)") }), _jsx("a", { className: tab === "codes" ? "on" : "", href: "#/pult/kinalat/kodok", children: t("Promóciós kódok") }), _jsx("a", { className: tab === "chips" ? "on" : "", href: "#/pult/kinalat/valasztok", children: t("Gyorsválasztók") })] }), flash && (_jsx("div", { className: "card led-left ok-msg", role: "status", children: flash })), tab === "menu" && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "row spread", children: [_jsx("p", { className: "muted small", children: t("Az árakat te állítod be – mentés után a vendégek telefonján azonnal az új ár és kép látszik.") }), _jsx("button", { className: "btn primary", onClick: () => open({ kind: "item", draft: itemDraft() }), children: t("+ Új tétel") })] }), _jsx("div", { className: "card list", children: menu.map((m) => (_jsxs("div", { className: "item", children: [_jsx(ItemImage, { imageId: m.imageId, images: images, name: m.name, category: m.category }), _jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsx("div", { className: "name", children: m.name }), _jsxs("div", { className: "muted small", children: [t(CATEGORY_LABEL[m.category]), " ", m.volume ? `· ${m.volume} ` : "", "\u00B7 ", _jsx("span", { className: "num", children: huf(m.priceHuf) }), !m.available && " · elfogyott"] })] }), _jsx(Toggle, { checked: m.available, on: t("Elérhető"), off: "Elfogyott", label: t("{name}: elérhető", { name: m.name }), onChange: (v) => staffSetItemAvailable(backend.deps, STAFF, V, m.id, v) }), _jsx("button", { className: "btn", onClick: () => open({ kind: "item", draft: itemDraft(m) }), "aria-label": t("{name} szerkesztése", { name: m.name }), children: t("Szerkeszt") })] }, m.id))) })] })), tab === "posts" && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "row spread", children: [_jsx("p", { className: "muted small", children: t("Tölts fel egy képet az akciódról – a vendégek az étlap tetején, rendelés közben látják.") }), _jsx("button", { className: "btn primary", onClick: () => open({ kind: "post", draft: postDraft() }), children: t("+ Új akció") })] }), !posts.length && _jsx("div", { className: "card muted", children: t("Még nincs akció. Kezdd egy fotóval!") }), _jsx("div", { className: "posts grid", children: posts.map((p) => (_jsxs("article", { className: `post ${p.active ? "" : "off"}`, children: [_jsx(ItemImage, { imageId: p.imageId, images: images, name: p.title, category: "cocktail", wide: true }), _jsxs("div", { className: "post-body", children: [_jsx("b", { children: p.title }), p.caption && _jsx("div", { className: "muted small", children: p.caption }), _jsx("div", { className: "muted small", children: !p.imageId ? t("Nincs kép – rejtve") : p.active ? (p.endsAt && p.endsAt < Date.now() ? t("Lejárt") : t("Látható a vendégeknek")) : "Rejtve" }), _jsxs("div", { className: "row wrap", children: [_jsx(Toggle, { checked: p.active, on: t("Látható"), off: "Rejtve", label: t("{title}: látható", { title: p.title }), onChange: async (v) => {
                                                                const r = await staffSetPostActive(backend.deps, STAFF, V, p.id, v);
                                                                if (!r.ok)
                                                                    show(r.messages.join(" "));
                                                            } }), _jsx("button", { className: "btn", onClick: () => open({ kind: "post", draft: postDraft(p) }), children: t("Szerkeszt") }), p.imageId && (_jsx("button", { className: "btn ghost", onClick: () => staffSetPostImage(backend.deps, STAFF, V, p.id, null).then(() => show(t("Kép eltávolítva – az akció rejtett lett."))), children: t("✕ Kép") })), _jsx(DeleteButton, { onConfirm: () => staffDeletePromoPost(backend.deps, STAFF, V, p.id) })] })] })] }, p.id))) }), _jsx("h2", { className: "cat", children: t("Képtár") }), _jsx(ImageLibrary, { images: images, usage: usage, onDelete: deleteFromLibrary })] })), tab === "chips" && (_jsx(ChipsEditor, { saved: savedChips, draft: chipDraft ?? savedChips, setDraft: setChipDraft, onSave: async (chips) => {
                            const r = await staffSetNoteChips(backend.deps, STAFF, V, chips);
                            if (r.ok) {
                                setChipDraft(null);
                                show(t("Gyorsválasztók mentve – a vendégek kosarában már ezek látszanak."));
                            }
                            else
                                setErrors(r.messages);
                        }, errors: tab === "chips" && !sheet ? errors : [] })), tab === "codes" && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "row spread", children: [_jsx("p", { className: "muted small", children: t("Te döntöd el: melyik italra (vagy mindegyikre), hány százalék vagy mekkora összeg. Egy rendeléshez egy kód használható.") }), _jsx("button", { className: "btn primary", onClick: () => open({ kind: "code", draft: codeDraft() }), children: t("+ Új kód") })] }), !codes.length && _jsx("div", { className: "card muted", children: t("Még nincs promóciós kód.") }), _jsx("div", { className: "card list", children: codes.map((c) => (_jsxs("div", { className: "item", children: [_jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsx("div", { className: "name code-name", children: c.code }), _jsxs("div", { className: "muted small", children: [describeCode(c, menu), " ", t("· felhasználva:"), " ", c.usedCount, c.maxUses !== undefined ? `/${c.maxUses}` : "", c.endsAt ? t(" · lejár: {p0}", { p0: new Date(c.endsAt).toLocaleDateString(loc()) }) : "", !c.active && " · kikapcsolva"] })] }), _jsx("label", { className: "switch small", children: _jsx("input", { type: "checkbox", checked: c.active, onChange: (e) => staffSavePromoCode(backend.deps, STAFF, { ...c, active: e.target.checked }), "aria-label": t("{code} aktív", { code: c.code }) }) }), _jsx("button", { className: "btn", onClick: () => open({ kind: "code", draft: codeDraft(c) }), children: t("Szerkeszt") }), _jsx(DeleteButton, { onConfirm: () => staffDeletePromoCode(backend.deps, STAFF, V, c.id) })] }, c.id))) })] }))] }), sheet && (_jsx("div", { className: "sheet-bg", onClick: (e) => e.target === e.currentTarget && onBack(), children: _jsxs("div", { className: "sheet", role: "dialog", "aria-modal": "true", "aria-label": t("Szerkesztés"), children: [sheet.kind === "item" && (_jsx(ItemForm, { d: sheet.draft, set: (draft) => setSheet({ kind: "item", draft }), imageField: _jsx(ImageField, { images: images, value: sheet.draft.imageId, onChange: setSheetImage, onDeleteFromLibrary: deleteFromLibrary, usage: usage, upload: (img, alt) => uploadImage(img, alt, (id) => void setSheetImage(id)) }) })), sheet.kind === "post" && (_jsx(PostForm, { d: sheet.draft, set: (draft) => setSheet({ kind: "post", draft }), images: images, menu: menu, imageField: _jsx(ImageField, { images: images, value: sheet.draft.imageId, onChange: setSheetImage, onDeleteFromLibrary: deleteFromLibrary, usage: usage, upload: (img, alt) => uploadImage(img, alt, (id) => void setSheetImage(id)), required: true }) })), sheet.kind === "code" && _jsx(CodeForm, { d: sheet.draft, set: (draft) => setSheet({ kind: "code", draft }), menu: menu }), errors.length > 0 && (_jsx("div", { className: "error", role: "alert", children: errors.map((e) => (_jsx("div", { children: e }, e))) })), _jsxs("div", { className: "row", style: { justifyContent: "flex-end", marginTop: 12 }, children: [_jsx("button", { className: "btn ghost", onClick: onBack, children: t("Mégse") }), _jsx("button", { className: "btn primary", onClick: () => (sheet.kind === "item" ? saveItem(sheet.draft) : sheet.kind === "post" ? savePost(sheet.draft) : saveCode(sheet.draft)), children: t("Mentés") })] })] }) }))] }));
}
function Field({ label, children, hint }) {
    return (_jsxs("label", { className: "fieldset", children: [_jsx("span", { children: label }), children, hint && _jsx("small", { className: "muted", children: hint })] }));
}
function DeleteButton({ onConfirm }) {
    const [sure, setSure] = useState(false);
    return sure ? (_jsx("button", { className: "btn danger", onClick: onConfirm, onBlur: () => setSure(false), autoFocus: true, children: t("Biztosan törlöd?") })) : (_jsx("button", { className: "btn ghost", onClick: () => setSure(true), children: t("Törlés") }));
}
function ImageLibrary({ images, onDelete, usage }) {
    if (!images.length)
        return _jsx("div", { className: "card muted small", children: t("Még nincs feltöltött kép. Képet egy tételnél vagy egy új akciónál tölthetsz fel.") });
    return (_jsx("div", { className: "library", children: images.map((i) => (_jsxs("figure", { className: "card", children: [_jsx("img", { src: i.src, alt: i.alt || t("Feltöltött kép") }), _jsxs("figcaption", { className: "muted small", children: [i.alt || t("leírás nélkül"), " \u00B7 ", i.width, "\u00D7", i.height, _jsx("br", {}), describeUsage(usage(i.id))] }), _jsx(DeleteButton, { onConfirm: () => onDelete(i.id) })] }, i.id))) }));
}
function ItemForm({ d, set, imageField }) {
    return (_jsxs(_Fragment, { children: [_jsx("h2", { children: d.id ? t("Tétel szerkesztése") : t("Új tétel") }), _jsx(Field, { label: t("Név"), children: _jsx("input", { className: "field", value: d.name, maxLength: 60, onChange: (e) => set({ ...d, name: e.target.value }) }) }), _jsxs("div", { className: "two", children: [_jsx(Field, { label: t("Ár (Ft)"), hint: t("Egész forint – ezt látja és fizeti a vendég."), children: _jsx("input", { className: "field", inputMode: "numeric", value: d.price, onChange: (e) => set({ ...d, price: e.target.value.replace(/[^\d\s]/g, "") }) }) }), _jsx(Field, { label: t("Kiszerelés"), children: _jsx("input", { className: "field", placeholder: t("0,5 l · 4 cl"), value: d.volume, maxLength: 20, onChange: (e) => set({ ...d, volume: e.target.value }) }) })] }), _jsx(Field, { label: t("Kategória"), children: _jsx("select", { className: "field", value: d.category, onChange: (e) => set({ ...d, category: e.target.value }), children: CATEGORY_ORDER.map((c) => (_jsx("option", { value: c, children: t(CATEGORY_LABEL[c]) }, c))) }) }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: d.available, onChange: (e) => set({ ...d, available: e.target.checked }) }), _jsx("span", { children: t("Rendelhető (ha kifogyott, vedd ki a pipát)") })] }), _jsxs("div", { className: "fieldset", children: [_jsx("span", { children: t("Kép") }), imageField] })] }));
}
function PostForm({ d, set, images, menu, imageField }) {
    return (_jsxs(_Fragment, { children: [_jsx("h2", { children: d.id ? t("Akció szerkesztése") : t("Új akció") }), _jsxs("div", { className: "fieldset", children: [_jsx("span", { children: t("Kép (a megjelenéshez kötelező)") }), imageField] }), _jsx(Field, { label: t("Cím"), children: _jsx("input", { className: "field", placeholder: t("pl. Happy hour 17–19"), value: d.title, maxLength: 40, onChange: (e) => set({ ...d, title: e.target.value }) }) }), _jsx(Field, { label: t("Rövid leírás (nem kötelező)"), children: _jsx("input", { className: "field", placeholder: t("pl. Minden csapolt sörre"), value: d.caption, maxLength: 140, onChange: (e) => set({ ...d, caption: e.target.value }) }) }), _jsxs("div", { className: "fieldset", children: [_jsx("span", { children: t("Italok, amiket a vendég innen egy érintéssel kosárba tehet (max. 6)") }), _jsx("div", { className: "checks", children: menu.map((m) => (_jsxs("label", { className: "check small", children: [_jsx("input", { type: "checkbox", checked: d.itemIds.includes(m.id), onChange: (e) => set({ ...d, itemIds: e.target.checked ? [...d.itemIds, m.id] : d.itemIds.filter((x) => x !== m.id) }) }), _jsxs("span", { children: [m.name, " \u00B7 ", huf(m.priceHuf)] })] }, m.id))) })] }), _jsxs("div", { className: "two", children: [_jsx(Field, { label: t("Meddig látszódjon (nem kötelező)"), children: _jsx("input", { className: "field", type: "datetime-local", value: d.endsAt, onChange: (e) => set({ ...d, endsAt: e.target.value }) }) }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: d.active, disabled: !d.imageId, onChange: (e) => set({ ...d, active: e.target.checked }) }), _jsxs("span", { children: [t("Látható a vendégeknek"), !d.imageId ? t(" (előbb adj hozzá képet)") : ""] })] })] }), _jsx("div", { className: "muted small", children: t("Előnézet – így látja a vendég:") }), _jsxs("article", { className: "post preview", children: [_jsx(ItemImage, { imageId: d.imageId, images: images, name: d.title || t("Akció"), category: "cocktail", wide: true }), _jsxs("div", { className: "post-body", children: [_jsx("b", { children: d.title || t("Akció címe") }), d.caption && _jsx("div", { className: "muted small", children: d.caption })] })] })] }));
}
function CodeForm({ d, set, menu }) {
    const value = toInt(d.value) ?? 0;
    const preview = d.all || d.itemIds.length ? describeCode({ kind: d.kind, value, scope: d.all ? { all: true } : { all: false, itemIds: d.itemIds } }, menu) : "";
    return (_jsxs(_Fragment, { children: [_jsx("h2", { children: d.id ? t("Kód szerkesztése") : t("Új promóciós kód") }), _jsx(Field, { label: t("Kód"), hint: d.code ? t("Így kell beírni: {p0} (kis/nagybetű, ékezet nem számít)", { p0: normalizeCode(d.code) || "–" }) : t("3–16 karakter: betű, szám, kötőjel"), children: _jsx("input", { className: "field code-input", placeholder: t("pl. NYAR10"), value: d.code, maxLength: 20, onChange: (e) => set({ ...d, code: e.target.value }) }) }), _jsxs("div", { className: "fieldset", children: [_jsx("span", { children: t("Kedvezmény") }), _jsxs("div", { className: "seg", role: "radiogroup", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": d.kind === "percent", className: d.kind === "percent" ? "on" : "", onClick: () => set({ ...d, kind: "percent" }), children: t("Százalék") }), _jsx("button", { type: "button", role: "radio", "aria-checked": d.kind === "amount", className: d.kind === "amount" ? "on" : "", onClick: () => set({ ...d, kind: "amount" }), children: t("Fix összeg (Ft)") })] }), _jsx("input", { className: "field", inputMode: "numeric", "aria-label": d.kind === "percent" ? t("Százalék") : t("Összeg forintban"), value: d.value, onChange: (e) => set({ ...d, value: e.target.value.replace(/[^\d\s]/g, "") }) })] }), _jsxs("div", { className: "fieldset", children: [_jsx("span", { children: t("Mire érvényes?") }), _jsxs("div", { className: "seg", role: "radiogroup", children: [_jsx("button", { type: "button", role: "radio", "aria-checked": d.all, className: d.all ? "on" : "", onClick: () => set({ ...d, all: true }), children: t("Minden italra") }), _jsx("button", { type: "button", role: "radio", "aria-checked": !d.all, className: !d.all ? "on" : "", onClick: () => set({ ...d, all: false }), children: t("Kiválasztott italokra") })] }), !d.all && (_jsx("div", { className: "checks", children: menu.map((m) => (_jsxs("label", { className: "check small", children: [_jsx("input", { type: "checkbox", checked: d.itemIds.includes(m.id), onChange: (e) => set({ ...d, itemIds: e.target.checked ? [...d.itemIds, m.id] : d.itemIds.filter((x) => x !== m.id) }) }), _jsxs("span", { children: [m.name, " \u00B7 ", huf(m.priceHuf)] })] }, m.id))) }))] }), _jsxs("div", { className: "two", children: [_jsx(Field, { label: t("Lejárat (nem kötelező)"), children: _jsx("input", { className: "field", type: "datetime-local", value: d.endsAt, onChange: (e) => set({ ...d, endsAt: e.target.value }) }) }), _jsx(Field, { label: t("Hányszor használható (nem kötelező)"), children: _jsx("input", { className: "field", inputMode: "numeric", placeholder: t("korlátlan"), value: d.maxUses, onChange: (e) => set({ ...d, maxUses: e.target.value.replace(/\D/g, "") }) }) })] }), _jsx(Field, { label: t("Minimum rendelés a jogosult italokból (Ft, nem kötelező)"), children: _jsx("input", { className: "field", inputMode: "numeric", placeholder: t("nincs"), value: d.minEligible, onChange: (e) => set({ ...d, minEligible: e.target.value.replace(/\D/g, "") }) }) }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: d.active, onChange: (e) => set({ ...d, active: e.target.checked }) }), _jsx("span", { children: t("Aktív (beváltható)") })] }), preview && _jsxs("div", { className: "notice", children: [t("Előnézet:"), " ", preview] })] }));
}
/** Gyorsválasztók szerkesztése kategóriánként: hozzáadás, törlés, sorrend, alapértelmezés visszaállítása. */
function ChipsEditor({ saved, draft, setDraft, onSave, errors, }) {
    const [inputs, setInputs] = useState({});
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    const update = (c, list) => setDraft({ ...draft, [c]: list });
    const add = (c) => {
        const v = (inputs[c] ?? "").replace(/\s+/g, " ").trim();
        if (!v)
            return;
        update(c, [...draft[c], v]);
        setInputs({ ...inputs, [c]: "" });
    };
    const move = (c, i, d) => {
        const l = [...draft[c]];
        const j = i + d;
        if (j < 0 || j >= l.length)
            return;
        [l[i], l[j]] = [l[j], l[i]];
        update(c, l);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("p", { className: "muted small", children: [t("A vendég a kosárban egy érintéssel hozzáadhatja ezeket a megjegyzéshez (pl. „Jéggel”). Kategóriánként legfeljebb"), " ", CHIP_LIMITS.perCategory, t(", egyenként max."), " ", CHIP_LIMITS.maxLength, " ", t("karakter.")] }), _jsx("div", { className: "chip-cats", children: CATEGORY_ORDER.map((c) => (_jsxs("section", { className: "card", "aria-label": t(CATEGORY_LABEL[c]), children: [_jsxs("div", { className: "row spread", children: [_jsx("b", { children: t(CATEGORY_LABEL[c]) }), _jsx("button", { type: "button", className: "btn ghost small", onClick: () => update(c, [...DEFAULT_NOTE_CHIPS[c]]), children: t("Alapértelmezés") })] }), _jsxs("div", { className: "chip-edit-list", children: [draft[c].length === 0 && _jsx("span", { className: "muted small", children: t("Nincs gyorsválasztó ennél a kategóriánál.") }), draft[c].map((chip, i) => (_jsxs("span", { className: "chip-edit", children: [_jsx("button", { type: "button", className: "mv", "aria-label": t("{chip} előrébb", { chip }), onClick: () => move(c, i, -1), disabled: i === 0, children: "\u2039" }), chip, _jsx("button", { type: "button", className: "x", "aria-label": t("{chip} törlése", { chip }), onClick: () => update(c, draft[c].filter((_, j) => j !== i)), children: "\u2715" })] }, chip + i)))] }), _jsxs("form", { className: "code-row", onSubmit: (e) => {
                                e.preventDefault();
                                add(c);
                            }, children: [_jsx("input", { "aria-label": t("Új gyorsválasztó: {p0}", { p0: t(CATEGORY_LABEL[c]) }), placeholder: t("pl. Extra citrom"), maxLength: CHIP_LIMITS.maxLength, value: inputs[c] ?? "", onChange: (e) => setInputs({ ...inputs, [c]: e.target.value }) }), _jsx("button", { className: "btn", type: "submit", disabled: draft[c].length >= CHIP_LIMITS.perCategory, children: t("Hozzáad") })] })] }, c))) }), errors.length > 0 && (_jsx("div", { className: "error", role: "alert", children: errors.map((e) => (_jsx("div", { children: e }, e))) })), _jsxs("div", { className: "savebar", children: [_jsx("button", { className: "btn ghost", disabled: !dirty, onClick: () => setDraft(null), children: t("Elvetés") }), _jsx("button", { className: "btn primary", disabled: !dirty, onClick: () => onSave(draft), children: t("Gyorsválasztók mentése") })] })] }));
}
