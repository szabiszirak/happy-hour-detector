import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Vendég: étlap (akciókkal, képekkel) → kosár (kóddal) → fizetés. A kliens csak tételazonosítót és darabszámot
// küld; az árat, a kód kedvezményét és a végösszeget a szerver számolja (quoteCart / createOrder).
import { Fx } from "../Price";
import { t as tr, huf, dn, tableName } from "../../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { guestDeviceId } from "../../data/order/guestDevice";
import { AmountConfirmDialog, AmountWarning, useAmountThreshold } from "./AmountWarning";
import { payClickAction } from "../../domain/order/amountWarning";
import { useBackend } from "./OrderApp";
import { ItemImage } from "./ItemImage";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { noticeText, parseCart, reconcileCart, serializeCart } from "../../domain/order/cartPersist";
import { cartSummary, changeQty, hasChip, removeLine, restoreLine, setNote as setLineNote, toggleNoteChip } from "../../domain/order/cartOps";
import { isActiveForGuest, isRepeatable, repeatOrder, summarizeLines } from "../../domain/order/guestOrders";
import { GUEST_STATUS_TEXT } from "../../domain/order/orderState";
import { BLOCK_TEXT, groupMenu } from "../../domain/order/menu";
import { tipOptions } from "../../domain/order/money";
import { backAction } from "../../domain/order/navigation";
import { FeedbackSummaryView } from "./FeedbackSummary";
import { createOrder, getGuestOrder, getVenueFeedback, quoteCart, resolveTable } from "../../domain/order/service";
import { usePerformBack } from "./nav";
import { go } from "./route";
function errorText(r) {
    switch (r.error) {
        case "bad_token":
            return tr("Ez a QR-kód már nem érvényes.");
        case "age_not_confirmed":
            return tr("Alkoholt csak 18 év felett rendelhetsz – pipáld ki a jelölőnégyzetet.");
        case "blocked":
            return r.blocks.map((b) => BLOCK_TEXT[b]).join(" ");
        case "bad_cart":
            return tr("A kosár megváltozott (pl. valami elfogyott) – nézd át újra.");
        case "bad_code":
            return r.message;
        case "price_changed":
            return tr("Az ár közben változott: az új végösszeg {p0}. Nézd át, és ha rendben van, fizess újra.", { p0: huf(r.newTotalHuf) });
        case "bad_tip":
            return r.message ?? tr("Hibás borravaló.");
        case "too_large":
            return tr("Ez a rendelés túl nagy – kérlek, oszd több részre.");
        case "payment_start_failed":
            return tr("A fizetés most nem indult el. Semmit nem terheltünk – próbáld újra pár perc múlva.");
    }
}
export function GuestMenu({ token, openCart = false }) {
    const { backend, version } = useBackend();
    const performBack = usePerformBack();
    const [info, setInfo] = useState(undefined);
    const [cart, setCart] = useState([]);
    const [code, setCode] = useState("");
    const [codeInput, setCodeInput] = useState("");
    const [codeMsg, setCodeMsg] = useState(null);
    const [quote, setQuote] = useState(null);
    const [notices, setNotices] = useState([]);
    const [textNotices, setTextNotices] = useState(() => guestSession.takeNotices(token));
    const [undo, setUndo] = useState(null);
    const [confirmClear, setConfirmClear] = useState(false);
    const [noteFull, setNoteFull] = useState(null);
    const [myOrders, setMyOrders] = useState([]);
    const [feedback, setFeedback] = useState(null);
    const [open, setOpen] = useState(openCart);
    const [tipPct, setTipPct] = useState(0);
    const [age, setAge] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState(null);
    const loadedFor = useRef(null);
    /** Fizetésre küldés után a (még kirajzolt) étlap már nem mentheti vissza a kosarat. */
    const leaving = useRef(false);
    // 1) hely + étlap + akciók + képek – minden adatváltozáskor (a pult mentése után azonnal) újratöltjük
    useEffect(() => {
        resolveTable(backend.deps, token).then(setInfo);
    }, [backend, token, version]);
    // 2) a kosár visszatöltése és egyeztetése az aktuális étlappal (elfogyott / árváltozás → értesítés)
    useEffect(() => {
        if (!info || leaving.current)
            return;
        guestSession.setLastTable(token);
        const saved = parseCart(guestSession.cartRaw(token));
        const names = Object.fromEntries(info.menu.map((m) => [m.id, m.name]));
        const r = reconcileCart(loadedFor.current === token ? { ...saved, lines: cart } : saved, info.menu, names);
        if (loadedFor.current !== token) {
            loadedFor.current = token;
            if (saved.code) {
                setCode(saved.code);
                setCodeInput(saved.code);
            }
        }
        setCart(r.lines);
        if (r.notices.length)
            setNotices((n) => [...n, ...r.notices].slice(-4));
        guestSession.setCartRaw(token, serializeCart(r.lines, info.menu, saved.code));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [info, token]);
    useEffect(() => setOpen(openCart), [openCart]);
    // a vendég korábbi rendelései ebben a böngészőfülben (ismétléshez és az élő rendelés sávjához)
    useEffect(() => {
        let alive = true;
        const ids = guestSession.orders(token);
        Promise.all(ids.map(async (id) => {
            const key = backend.guestKey(id);
            return key ? getGuestOrder(backend.deps, id, key) : null;
        })).then((list) => alive && setMyOrders(list.filter((v) => !!v)));
        return () => {
            alive = false;
        };
    }, [backend, token, version]);
    // vendégvélemények (csak amit vendégek írtak – üresen indul)
    useEffect(() => {
        if (!info)
            return;
        let alive = true;
        getVenueFeedback(backend.deps, info.venueId).then((f) => alive && setFeedback(f));
        return () => {
            alive = false;
        };
    }, [backend, info, version]);
    // visszavonás: 5 mp után eltűnik
    useEffect(() => {
        if (!undo)
            return;
        const t = setTimeout(() => setUndo(null), 5000);
        return () => clearTimeout(t);
    }, [undo]);
    // 3) a kosár mentése + szerveroldali árajánlat (kóddal) minden változáskor
    useEffect(() => {
        if (!info || loadedFor.current !== token || leaving.current)
            return;
        guestSession.setCartRaw(token, serializeCart(cart, info.menu, code || undefined));
        if (!cart.length)
            return setQuote(null);
        let alive = true;
        quoteCart(backend.deps, token, cart, code || undefined).then((q) => {
            if (!alive)
                return;
            if (q.ok) {
                setQuote(q.quote);
                if (code)
                    setCodeMsg(tr("Kód beváltva: {p0} (−{p1})", { p0: q.quote.promo?.code ?? "", p1: huf(q.quote.discountHuf) }));
            }
            else if (q.error === "bad_code") {
                setCodeMsg(q.message);
                setCode(""); // érvénytelen kód: kódtalan árajánlat
            }
            else
                setQuote(null);
        });
        return () => {
            alive = false;
        };
    }, [backend, token, cart, code, info]);
    const groups = useMemo(() => groupMenu(info?.menu ?? []), [info]);
    const { count, kinds } = cartSummary(cart);
    const qty = (id) => cart.filter((l) => l.itemId === id).reduce((s, l) => s + l.qty, 0);
    const subtotal = quote?.subtotalHuf ?? 0;
    const tip = tipOptions(subtotal).find((t) => t.percent === tipPct)?.huf ?? 0;
    const total = subtotal + tip;
    const [threshold, setThreshold] = useAmountThreshold();
    const [reviewOpen, setReviewOpen] = useState(false);
    const onBack = () => performBack(backAction({ name: "table", token }, { overlayOpen: open, cartCount: count }), { closeOverlay: () => setOpen(false) });
    if (info === undefined)
        return _jsx(TopBar, { title: tr("Happy Hour Detector"), sub: tr("Betöltés…"), onBack: () => go("#/") });
    if (info === null)
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Happy Hour Detector"), onBack: () => go("#/") }), _jsx("main", { children: _jsxs("div", { className: "card led-left warn", children: [_jsx("b", { children: tr("Ez a QR-kód nem érvényes.") }), _jsx("p", { className: "muted", children: tr("Lehet, hogy a hely lecserélte a kódokat. Kérj újat a személyzettől.") })] }) })] }));
    const add = (id, d) => {
        const line = cart.find((l) => l.itemId === id);
        if (d < 0 && line && line.qty + d <= 0)
            return remove(id); // utolsó darab: eltávolítás visszavonhatóan
        setCart((c) => changeQty(c, id, d));
    };
    const remove = (id) => {
        const r = removeLine(cart, id);
        if (!r.removed)
            return;
        const removed = r.removed;
        setCart(r.cart);
        setUndo({ text: tr("{p0} kivéve a kosárból.", { p0: itemById(id)?.name ?? "Tétel" }), restore: (c) => restoreLine(c, removed) });
    };
    const clearAll = () => {
        const before = cart;
        setCart([]);
        setConfirmClear(false);
        setUndo({ text: tr("A kosár kiürítve."), restore: () => before });
    };
    const setNote = (id, note) => setCart((c) => setLineNote(c, id, note));
    const toggleChip = (id, chip) => {
        const line = cart.find((l) => l.itemId === id);
        const r = toggleNoteChip(line?.note, chip);
        if (!r.ok)
            return setNoteFull(id);
        setNoteFull(null);
        setNote(id, r.note);
    };
    const lastRepeatable = myOrders.find((o) => isRepeatable(o.status));
    const activeOrder = myOrders.find((o) => isActiveForGuest(o.status));
    const repeat = (o) => {
        const r = repeatOrder(cart, o.lines, info.menu);
        setCart(r.cart);
        setNotices((n) => [...n, ...r.notices].slice(-4));
        if (r.added > 0)
            setOpen(true);
    };
    const blocked = info.blocks.length > 0;
    const itemById = (id) => info.menu.find((m) => m.id === id);
    async function pay(ack = null) {
        if (!quote)
            return;
        // a beállított határ felett előbb felugró ablak: „Mégsem” / „Átnéztem, fizetek”
        if (payClickAction(total, threshold, ack) === "review")
            return setReviewOpen(true);
        setReviewOpen(false);
        setBusy(true);
        setErr(null);
        const deviceId = guestDeviceId();
        const r = await createOrder(backend.deps, { token, cart, tipHuf: tip, ageConfirmed: age, ...(code ? { promoCode: code } : {}), expectedTotalHuf: total, ...(deviceId ? { deviceId } : {}) });
        setBusy(false);
        if (!r.ok) {
            if (r.error === "price_changed")
                setQuote(r.quote); // a kosár a szerver új árát mutatja, a vendég újra jóváhagy
            return setErr(errorText(r));
        }
        leaving.current = true;
        backend.rememberGuestKey(r.orderId, r.guestKey);
        guestSession.addOrder(token, r.orderId);
        guestSession.setPendingOrder(r.orderId);
        guestSession.setCartRaw(token, null); // a kifizetésre küldött kosár kiürül; visszalépéskor a rendelésből töltjük vissza
        guestSession.setCartRaw(`${token}.pending`, serializeCart(cart, info.menu, code || undefined));
        go(r.redirectUrl.replace(/^.*#/, "#")); // élesben: window.location = Barion fizetőoldal
    }
    const lineQuote = (id) => quote?.lines.find((l) => l.itemId === id);
    const topLines = cart
        .map((l) => ({ name: itemById(l.itemId)?.name ?? "", qty: l.qty, totalHuf: lineQuote(l.itemId)?.lineTotalHuf ?? (itemById(l.itemId)?.priceHuf ?? 0) * l.qty }))
        .sort((a, b) => b.totalHuf - a.totalHuf)
        .slice(0, 3);
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: info.venueName, sub: info.tableLabel, demo: info.demo, onBack: onBack }), _jsxs("main", { children: [blocked && (_jsx("div", { className: "card led-left warn", role: "alert", children: info.blocks.map((b) => (_jsx("div", { children: BLOCK_TEXT[b] }, b))) })), activeOrder && (_jsxs("a", { className: "card led-left live-order", href: `#/rendeles?order=${activeOrder.id}`, children: [_jsxs("span", { children: [tr("Aktív rendelés"), " ", _jsxs("b", { children: ["#", activeOrder.pickupCode] }), " \u2013 ", GUEST_STATUS_TEXT[activeOrder.status]] }), _jsx("span", { "aria-hidden": "true", children: "\u2192" })] })), lastRepeatable && !blocked && (_jsxs("div", { className: "card repeat-bar", children: [_jsxs("div", { style: { minWidth: 0 }, children: [_jsx("div", { className: "muted small", children: tr("Előző rendelésed") }), _jsx("div", { className: "ellipsis", children: summarizeLines(lastRepeatable.lines) })] }), _jsx("button", { className: "btn primary", onClick: () => repeat(lastRepeatable), children: tr("Újra kérem") })] })), textNotices.length > 0 && !open && (_jsxs("div", { className: "card led-left warn notices", role: "status", children: [textNotices.map((n, i) => (_jsx("div", { children: n }, i))), _jsx("button", { className: "btn ghost small", onClick: () => setTextNotices([]), children: tr("Rendben") })] })), notices.length > 0 && !open && (_jsxs("div", { className: "card led-left warn notices", role: "status", children: [notices.map((n, i) => (_jsx("div", { children: noticeText(n) }, i))), _jsx("button", { className: "btn ghost small", onClick: () => setNotices([]), children: tr("Rendben") })] })), info.posts.length > 0 && (_jsxs("section", { "aria-label": tr("Akciók"), children: [_jsx("h2", { className: "cat hh", children: tr("Akciók most") }), _jsx("div", { className: "posts", children: info.posts.map((p) => (_jsxs("article", { className: "post", children: [_jsx(ItemImage, { imageId: p.imageId, images: info.images, name: p.title, category: "cocktail", wide: true }), _jsxs("div", { className: "post-body", children: [_jsx("b", { children: p.title }), p.caption && _jsx("div", { className: "muted small", children: p.caption }), p.itemIds
                                                    .map(itemById)
                                                    .filter((m) => !!m && m.available)
                                                    .map((m) => (_jsxs("button", { className: "btn post-add", onClick: () => add(m.id, 1), disabled: blocked, "aria-label": tr("{name} a kosárba az akcióból", { name: m.name }), children: [_jsxs("span", { children: ["+ ", dn(tr(m.name))] }), _jsxs("span", { className: "num price-stack left", children: [huf(m.priceHuf), _jsx(Fx, { huf: m.priceHuf })] })] }, m.id)))] })] }, p.id))) })] })), feedback && feedback.count > 0 && (_jsx("a", { className: "card feedback-compact", href: "#velemenyek", onClick: (e) => (e.preventDefault(), document.getElementById("velemenyek")?.scrollIntoView({ behavior: "smooth" })), children: _jsx(FeedbackSummaryView, { summary: feedback, emptyText: "", compact: true }) })), _jsx("div", { className: "cat-bar", children: _jsx("div", { className: "chips", role: "tablist", "aria-label": tr("Kategóriák"), children: groups.map((g) => (_jsx("button", { className: "chip", onClick: () => document.getElementById(`cat-${g.category}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), children: tr(g.label) }, g.category))) }) }), groups.map((g) => (_jsxs("section", { id: `cat-${g.category}`, style: { scrollMarginTop: 110 }, children: [_jsx("h2", { className: "cat", children: tr(g.label) }), _jsx("div", { className: "card list", children: g.items.map((i) => (_jsxs("div", { className: `item ${i.available ? "" : "off"}`, children: [_jsx(ItemImage, { imageId: i.imageId, images: info.images, name: i.name, category: i.category }), _jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsx("div", { className: "name", children: dn(tr(i.name)) }), _jsxs("div", { className: "muted small", children: [i.volume ? `${i.volume} · ` : "", _jsxs("span", { className: "num price-stack left", children: [huf(i.priceHuf), _jsx(Fx, { huf: i.priceHuf })] }), !i.available && " · elfogyott"] })] }), i.available && (_jsxs("div", { className: "qty", children: [qty(i.id) > 0 && (_jsxs(_Fragment, { children: [_jsx("button", { "aria-label": tr("{name}: eggyel kevesebb", { name: i.name }), onClick: () => add(i.id, -1), children: "\u2212" }), _jsx("b", { children: qty(i.id) })] })), _jsx("button", { className: "add", "aria-label": tr("{name}: kosárba", { name: i.name }), onClick: () => add(i.id, 1), disabled: blocked, children: "+" })] }))] }, i.id))) })] }, g.category))), _jsxs("section", { id: "velemenyek", className: "feedback-block", "aria-label": tr("Vendégek véleménye"), children: [_jsx("h2", { className: "cat", children: tr("Vendégek véleménye") }), _jsx("div", { className: "card", children: feedback && _jsx(FeedbackSummaryView, { summary: feedback, emptyText: tr("Még nincs vélemény. Az első rendelésed kihozatala után te is írhatsz.") }) })] })] }), count > 0 && !open && (_jsx("div", { className: "cartbar", children: _jsxs("button", { className: "btn primary block", onClick: () => setOpen(true), children: [_jsxs("span", { children: [tr("Kosár ("), count, ")"] }), _jsxs("span", { className: "num", children: [quote ? huf(quote.subtotalHuf) : "…", " \u2192"] })] }) })), open && (_jsx("div", { className: "sheet-bg", onClick: (e) => e.target === e.currentTarget && setOpen(false), children: _jsxs("div", { className: "sheet", role: "dialog", "aria-modal": "true", "aria-label": tr("Kosár"), children: [_jsxs("div", { className: "row spread cart-head", children: [_jsx("h2", { children: tr("Rendelésed · {table}", { table: tableName(info.tableLabel) }) }), cart.length > 0 && (_jsxs("span", { className: "muted small", children: [tr("{n} tétel", { n: count }), " \u00B7 ", tr("{n} féle", { n: kinds })] }))] }), cart.length > 1 &&
                            (confirmClear ? (_jsxs("div", { className: "confirm-inline row wrap", role: "alert", children: [_jsx("span", { className: "small", children: tr("Kiveszel mindent a kosárból?") }), _jsx("button", { className: "btn ghost small", onClick: () => setConfirmClear(false), children: tr("Mégse") }), _jsx("button", { className: "btn danger small", onClick: clearAll, children: tr("Kosár ürítése") })] })) : (_jsx("button", { className: "btn ghost small clear-btn", onClick: () => setConfirmClear(true), children: tr("Kosár ürítése") }))), notices.length > 0 && (_jsx("div", { className: "notice warn-notice", role: "status", children: notices.map((n, i) => (_jsx("div", { children: noticeText(n) }, i))) })), !cart.length && _jsx("p", { className: "muted", children: tr("A kosarad üres.") }), cart.map((l) => {
                            const item = itemById(l.itemId);
                            if (!item)
                                return null;
                            const q = lineQuote(l.itemId);
                            return (_jsxs("div", { className: "line", children: [_jsxs("div", { children: [_jsx("b", { children: dn(tr(item.name)) }), _jsxs("div", { className: "qty", style: { marginTop: 6 }, children: [_jsx("button", { onClick: () => add(l.itemId, -1), "aria-label": tr("{name}: kevesebb", { name: item.name }), children: "\u2212" }), _jsx("b", { children: l.qty }), _jsx("button", { className: "add", onClick: () => add(l.itemId, 1), "aria-label": tr("{name}: több", { name: item.name }), children: "+" }), _jsx("button", { className: "remove", onClick: () => remove(l.itemId), "aria-label": tr("{name} eltávolítása a kosárból", { name: item.name }), children: tr("Eltávolít") })] })] }), _jsx("div", { className: "num", style: { textAlign: "right" }, children: q?.discountHuf ? (_jsxs(_Fragment, { children: [_jsx("s", { className: "muted small", children: huf(item.priceHuf * l.qty) }), _jsx("div", { style: { color: "var(--primary-text)" }, children: huf(q.lineTotalHuf) })] })) : (huf(item.priceHuf * l.qty)) }), info.noteChips[item.category].length > 0 && (_jsx("div", { className: "note-chips", role: "group", "aria-label": tr("{name}: gyorsválasztók", { name: item.name }), children: info.noteChips[item.category].map((chip) => (_jsx("button", { type: "button", className: `chip small-chip ${hasChip(l.note, chip) ? "on" : ""}`, "aria-pressed": hasChip(l.note, chip), onClick: () => toggleChip(l.itemId, chip), children: tr(chip) }, chip))) })), _jsx("input", { placeholder: tr("Megjegyzés (pl. a pult felé)"), maxLength: 140, value: l.note ?? "", onChange: (e) => setNote(l.itemId, e.target.value), "aria-label": tr("{name}: megjegyzés", { name: item.name }) }), noteFull === l.itemId && _jsx("div", { className: "error small", children: tr("A megjegyzés megtelt (max. 140 karakter).") })] }, l.itemId));
                        }), info.hasCodes && cart.length > 0 && (_jsxs("form", { className: "code-row", onSubmit: (e) => {
                                e.preventDefault();
                                setCodeMsg(null);
                                setCode(codeInput.trim());
                            }, children: [_jsx("input", { "aria-label": tr("Promóciós kód"), placeholder: tr("Promóciós kód"), value: codeInput, maxLength: 20, autoCapitalize: "characters", onChange: (e) => setCodeInput(e.target.value) }), _jsx("button", { className: "btn", type: "submit", children: tr("Beváltom") })] })), codeMsg && (_jsx("div", { className: quote?.promo ? "ok-msg" : "error", role: "status", children: codeMsg })), cart.length > 0 && (_jsxs(_Fragment, { children: [_jsxs("div", { style: { marginTop: 12 }, children: [_jsx("div", { className: "muted small", children: tr("Borravaló a személyzetnek (nem kötelező)") }), _jsx("div", { className: "chips", children: tipOptions(subtotal).map((t) => (_jsx("button", { className: `chip ${tipPct === t.percent ? "on" : ""}`, onClick: () => setTipPct(t.percent), children: t.percent === 0 ? tr("Nem kérek") : `${t.percent}%` }, t.percent))) })] }), quote && quote.discountHuf > 0 && (_jsxs("div", { className: "row spread muted", children: [_jsxs("span", { children: [tr("Kedvezmény ("), quote.promo?.code, ")"] }), _jsxs("span", { className: "num", children: ["\u2212", huf(quote.discountHuf)] })] })), _jsxs("div", { className: "total", children: [_jsx("span", { children: tr("Összesen") }), _jsxs("span", { className: "num price-stack", children: [quote ? huf(total) : "…", quote && _jsx(Fx, { huf: total })] })] }), _jsxs("label", { className: "check", children: [_jsx("input", { type: "checkbox", checked: age, onChange: (e) => setAge(e.target.checked) }), _jsx("span", { children: tr("Elmúltam 18 éves. Tudomásul veszem, hogy a személyzet a kihozatalkor ellenőrizheti.") })] }), _jsxs("div", { className: "notice", children: [info.feeText, " ", tr("Ha valami elfogyott, a pult elutasíthatja, és az árát automatikusan visszautaljuk.")] }), err && (_jsx("div", { className: "error", role: "alert", children: err })), _jsx("div", { className: "notice edit-note", children: tr("✎ Fizetés előtt bármit módosíthatsz – fizetés után a rendelés már nem változtatható.") }), quote && _jsx(AmountWarning, { totalHuf: total, threshold: threshold, setThreshold: setThreshold, topLines: topLines }), _jsx("button", { className: "btn primary block", disabled: busy || !age || !quote || blocked, onClick: () => pay(), children: busy ? tr("Fizetés előkészítése…") : tr("Fizetés Barionnal · {p0}", { p0: quote ? huf(total) : "…" }) }), _jsx("p", { className: "muted small", children: tr("A hely összesítő statisztikájához (pl. visszatérő vendégek száma) a böngésződ egy véletlen azonosítóját a hellyel együtt lenyomatolva tároljuk – név, e-mail-cím vagy pontos hely nélkül.") })] }))] }) })), undo && (_jsxs("div", { className: "snackbar", role: "status", children: [_jsx("span", { children: undo.text }), _jsx("button", { className: "btn ghost small", onClick: () => {
                            setCart(undo.restore);
                            setUndo(null);
                        }, children: tr("Visszavonás") })] })), reviewOpen && (_jsx(AmountConfirmDialog, { totalHuf: total, threshold: threshold, topLines: topLines, onCancel: () => setReviewOpen(false), onConfirm: () => void pay({ totalHuf: total, thresholdHuf: threshold }) }))] }));
}
