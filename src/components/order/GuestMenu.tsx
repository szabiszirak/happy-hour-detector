// Vendég: étlap (akciókkal, képekkel) → kosár (kóddal) → fizetés. A kliens csak tételazonosítót és darabszámot
// küld; az árat, a kód kedvezményét és a végösszeget a szerver számolja (quoteCart / createOrder).
import { APP_NAME } from "../../brand";
import { Fx } from "../Price";
import { t as tr, huf, dn, tableName } from "../../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { guestDeviceId } from "../../data/order/guestDevice";
import { AmountConfirmDialog, AmountWarning, useAmountThreshold } from "./AmountWarning";
import { payClickAction, type AmountAck } from "../../domain/order/amountWarning";
import { useBackend } from "./OrderApp";
import { ItemImage } from "./ItemImage";
import { TopBar } from "./TopBar";
import { guestSession } from "../../data/order/guestSession";
import { noticeText, parseCart, reconcileCart, serializeCart, type CartNotice } from "../../domain/order/cartPersist";
import { cartSummary, changeQty, hasChip, removeLine, restoreLine, setNote as setLineNote, toggleNoteChip, type RemovedLine } from "../../domain/order/cartOps";
import { isActiveForGuest, isRepeatable, repeatOrder, summarizeLines } from "../../domain/order/guestOrders";
import { GUEST_STATUS_TEXT } from "../../domain/order/orderState";
import { BLOCK_TEXT, groupMenu } from "../../domain/order/menu";
import { tipOptions } from "../../domain/order/money";
import { backAction } from "../../domain/order/navigation";
import { FeedbackSummaryView } from "./FeedbackSummary";
import type { FeedbackSummary } from "../../domain/order/feedback";
import { createOrder, getGuestOrder, getVenueFeedback, quoteCart, resolveTable, type CreateOrderResult, type GuestOrderView, type Quote, type TableInfo } from "../../domain/order/service";
import type { CartLine } from "../../domain/order/types";
import { listVenueCoupons } from "../../domain/order/couponService";
import { couponCovered, couponNeed as needFor, couponPortion, couponUseNote, unitDeal, type CouponCard } from "../../domain/order/coupons";
import { usePerformBack } from "./nav";
import { go } from "./route";

function errorText(r: Extract<CreateOrderResult, { ok: false }>): string {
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

export function GuestMenu({ token, openCart = false }: { token: string; openCart?: boolean }) {
  const { backend, version } = useBackend();
  const performBack = usePerformBack();
  const [info, setInfo] = useState<TableInfo | null | undefined>(undefined);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [code, setCode] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [notices, setNotices] = useState<CartNotice[]>([]);
  const [textNotices, setTextNotices] = useState<string[]>(() => guestSession.takeNotices(token));
  const [undo, setUndo] = useState<{ text: string; restore: (c: CartLine[]) => CartLine[] } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [noteFull, setNoteFull] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<GuestOrderView[]>([]);
  const [feedback, setFeedback] = useState<FeedbackSummary | null>(null);
  const [coupons, setCoupons] = useState<CouponCard[]>([]);
  const [open, setOpen] = useState(openCart);
  const [tipPct, setTipPct] = useState(0);
  const [age, setAge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  /** Fizetésre küldés után a (még kirajzolt) étlap már nem mentheti vissza a kosarat. */
  const leaving = useRef(false);

  // 1) hely + étlap + akciók + képek – minden adatváltozáskor (a pult mentése után azonnal) újratöltjük
  useEffect(() => {
    resolveTable(backend.deps, token).then(setInfo);
  }, [backend, token, version]);

  // 2) a kosár visszatöltése és egyeztetése az aktuális étlappal (elfogyott / árváltozás → értesítés)
  useEffect(() => {
    if (!info || leaving.current) return;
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
    if (r.notices.length) setNotices((n) => [...n, ...r.notices].slice(-4));
    guestSession.setCartRaw(token, serializeCart(r.lines, info.menu, saved.code));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info, token]);

  useEffect(() => setOpen(openCart), [openCart]);

  // a vendég korábbi rendelései ebben a böngészőfülben (ismétléshez és az élő rendelés sávjához)
  useEffect(() => {
    let alive = true;
    const ids = guestSession.orders(token);
    Promise.all(
      ids.map(async (id) => {
        const key = backend.guestKey(id);
        return key ? getGuestOrder(backend.deps, id, key) : null;
      }),
    ).then((list) => alive && setMyOrders(list.filter((v): v is GuestOrderView => !!v)));
    return () => {
      alive = false;
    };
  }, [backend, token, version]);

  // vendégvélemények (csak amit vendégek írtak – üresen indul)
  useEffect(() => {
    if (!info) return;
    let alive = true;
    getVenueFeedback(backend.deps, info.venueId).then((f) => alive && setFeedback(f));
    return () => {
      alive = false;
    };
  }, [backend, info, version]);

  // nyilvános kuponok (a vendég által ma / ezen a héten már felhasználtak jelölve)
  useEffect(() => {
    if (!info) return;
    let alive = true;
    listVenueCoupons(backend.deps, info.venueId, guestDeviceId()).then((c) => alive && setCoupons(c));
    return () => {
      alive = false;
    };
  }, [backend, info, version]);

  // visszavonás: 5 mp után eltűnik
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);

  // 3) a kosár mentése + szerveroldali árajánlat (kóddal) minden változáskor
  useEffect(() => {
    if (!info || loadedFor.current !== token || leaving.current) return;
    guestSession.setCartRaw(token, serializeCart(cart, info.menu, code || undefined));
    if (!cart.length) return setQuote(null);
    let alive = true;
    quoteCart(backend.deps, token, cart, code || undefined, guestDeviceId()).then((q) => {
      if (!alive) return;
      if (q.ok) {
        setQuote(q.quote);
        if (code) setCodeMsg(tr("Kód beváltva: {p0} (−{p1})", { p0: couponTitle(q.quote.promo?.code) ?? q.quote.promo?.code ?? "", p1: huf(q.quote.discountHuf) }));
      } else if (q.error === "bad_code") {
        setCodeMsg(q.message);
        setCode(""); // érvénytelen kód: kódtalan árajánlat
      } else setQuote(null);
    });
    return () => {
      alive = false;
    };
  }, [backend, token, cart, code, info]);

  const groups = useMemo(() => groupMenu(info?.menu ?? []), [info]);
  const { count, kinds } = cartSummary(cart);
  const qty = (id: string) => cart.filter((l) => l.itemId === id).reduce((s, l) => s + l.qty, 0);
  const subtotal = quote?.subtotalHuf ?? 0;
  const tip = tipOptions(subtotal).find((t) => t.percent === tipPct)?.huf ?? 0;
  const total = subtotal + tip;
  const [threshold, setThreshold] = useAmountThreshold();
  const [reviewOpen, setReviewOpen] = useState(false);

  const onBack = () => performBack(backAction({ name: "table", token }, { overlayOpen: open, cartCount: count }), { closeOverlay: () => setOpen(false) });

  if (info === undefined) return <TopBar title={APP_NAME} sub={tr("Betöltés…")} onBack={() => go("#/")} />;
  if (info === null)
    return (
      <>
        <TopBar title={APP_NAME} onBack={() => go("#/")} />
        <main>
          <div className="card led-left warn">
            <b>{tr("Ez a QR-kód nem érvényes.")}</b>
            <p className="muted">{tr("Lehet, hogy a hely lecserélte a kódokat. Kérj újat a személyzettől.")}</p>
          </div>
        </main>
      </>
    );

  const add = (id: string, d: number) => {
    const line = cart.find((l) => l.itemId === id);
    if (d < 0 && line && line.qty + d <= 0) return remove(id); // utolsó darab: eltávolítás visszavonhatóan
    setCart((c) => changeQty(c, id, d));
  };
  const remove = (id: string) => {
    const r = removeLine(cart, id);
    if (!r.removed) return;
    const removed: RemovedLine = r.removed;
    setCart(r.cart);
    setUndo({ text: tr("{p0} kivéve a kosárból.", { p0: itemById(id)?.name ?? "Tétel" }), restore: (c) => restoreLine(c, removed) });
  };
  const clearAll = () => {
    const before = cart;
    setCart([]);
    setConfirmClear(false);
    setUndo({ text: tr("A kosár kiürítve."), restore: () => before });
  };
  const setNote = (id: string, note: string) => setCart((c) => setLineNote(c, id, note));
  const toggleChip = (id: string, chip: string) => {
    const line = cart.find((l) => l.itemId === id);
    const r = toggleNoteChip(line?.note, chip);
    if (!r.ok) return setNoteFull(id);
    setNoteFull(null);
    setNote(id, r.note);
  };
  const lastRepeatable = myOrders.find((o) => isRepeatable(o.status));
  const activeOrder = myOrders.find((o) => isActiveForGuest(o.status));
  const repeat = (o: GuestOrderView) => {
    const r = repeatOrder(cart, o.lines, info.menu);
    setCart(r.cart);
    setNotices((n) => [...n, ...r.notices].slice(-4));
    if (r.added > 0) setOpen(true);
  };
  const blocked = info.blocks.length > 0;
  // Kupon a QR-rendelésben: plusz / mínusz, mint egy italnál (a kosár nem nyílik ki). Egy rendeléshez egy kupon;
  // az 1+1-nél az első „+” a párt teszi be (2 db), és ha a jogosult italok száma a kupon minimuma alá csökken,
  // a kupon kikerül a rendelésből.
  const couponNeed = (c: CouponCard) => needFor(c.kind);
  const couponQty = (c: CouponCard) => c.itemIds.reduce((n, id) => n + qty(id), 0);
  const couponPlus = (c: CouponCard, itemId: string) => {
    const portion = couponPortion(c);
    if (code === c.code && portion !== undefined && couponQty(c) >= portion) return; // egy rendelésben egy adag
    if (code !== c.code) {
      setCart((x) => changeQty(x, itemId, Math.max(1, couponNeed(c) - couponQty(c))));
      setCodeMsg(null);
      setCode(c.code);
      setCodeInput(c.code);
    } else setCart((x) => changeQty(x, itemId, 1));
  };
  const couponMinus = (c: CouponCard, itemId: string) => {
    const have = qty(itemId);
    if (!have) return;
    if (couponQty(c) - 1 >= couponNeed(c)) return add(itemId, -1);
    // a kupon minimuma alá menne: a kupon kikerül, és a hozzá betett darab(ok) is
    const drop = Math.min(have, couponNeed(c));
    setCode("");
    setCodeInput("");
    setCodeMsg(null);
    if (drop >= have) remove(itemId);
    else setCart((x) => changeQty(x, itemId, -drop));
  };
  const itemById = (id: string) => info.menu.find((m) => m.id === id);

  async function pay(ack: AmountAck | null = null) {
    if (!quote) return;
    // a beállított határ felett előbb felugró ablak: „Mégsem” / „Átnéztem, fizetek”
    if (payClickAction(total, threshold, ack) === "review") return setReviewOpen(true);
    setReviewOpen(false);
    setBusy(true);
    setErr(null);
    const deviceId = guestDeviceId();
    const r = await createOrder(backend.deps, { token, cart, tipHuf: tip, ageConfirmed: age, ...(code ? { promoCode: code } : {}), expectedTotalHuf: total, ...(deviceId ? { deviceId } : {}) });
    setBusy(false);
    if (!r.ok) {
      if (r.error === "price_changed") setQuote(r.quote); // a kosár a szerver új árát mutatja, a vendég újra jóváhagy
      return setErr(errorText(r));
    }
    leaving.current = true;
    backend.rememberGuestKey(r.orderId, r.guestKey);
    guestSession.addOrder(token, r.orderId);
    guestSession.setPendingOrder(r.orderId);
    guestSession.setCartRaw(token, null); // a kifizetésre küldött kosár kiürül; visszalépéskor a rendelésből töltjük vissza
    guestSession.setCartRaw(`${token}.pending`, serializeCart(cart, info!.menu, code || undefined));
    go(r.redirectUrl.replace(/^.*#/, "#")); // élesben: window.location = Barion fizetőoldal
  }

  const lineQuote = (id: string) => quote?.lines.find((l) => l.itemId === id);
  function couponTitle(c?: string) {
    return coupons.find((x) => x.code === c)?.title;
  }
  const topLines = cart
    .map((l) => ({ name: itemById(l.itemId)?.name ?? "", qty: l.qty, totalHuf: lineQuote(l.itemId)?.lineTotalHuf ?? (itemById(l.itemId)?.priceHuf ?? 0) * l.qty }))
    .sort((a, b) => b.totalHuf - a.totalHuf)
    .slice(0, 3);

  return (
    <>
      <TopBar title={info.venueName} sub={info.tableLabel} demo={info.demo} onBack={onBack} />
      <main>
        {blocked && (
          <div className="card led-left warn" role="alert">
            {info.blocks.map((b) => (
              <div key={b}>{BLOCK_TEXT[b]}</div>
            ))}
          </div>
        )}
        {activeOrder && (
          <a className="card led-left live-order" href={`#/rendeles?order=${activeOrder.id}`}>
            <span>
              {tr("Aktív rendelés")}{" "}<b>#{activeOrder.pickupCode}</b> – {GUEST_STATUS_TEXT[activeOrder.status]}
            </span>
            <span aria-hidden="true">→</span>
          </a>
        )}
        {lastRepeatable && !blocked && (
          <div className="card repeat-bar">
            <div style={{ minWidth: 0 }}>
              <div className="muted small">{tr("Előző rendelésed")}</div>
              <div className="ellipsis">{summarizeLines(lastRepeatable.lines)}</div>
            </div>
            <button className="btn primary" onClick={() => repeat(lastRepeatable)}>
              {tr("Újra kérem")}
            </button>
          </div>
        )}
        {textNotices.length > 0 && !open && (
          <div className="card led-left warn notices" role="status">
            {textNotices.map((n, i) => (
              <div key={i}>{n}</div>
            ))}
            <button className="btn ghost small" onClick={() => setTextNotices([])}>
              {tr("Rendben")}
            </button>
          </div>
        )}
        {notices.length > 0 && !open && (
          <div className="card led-left warn notices" role="status">
            {notices.map((n, i) => (
              <div key={i}>{noticeText(n)}</div>
            ))}
            <button className="btn ghost small" onClick={() => setNotices([])}>
              {tr("Rendben")}
            </button>
          </div>
        )}

        {coupons.length > 0 && (
          <section aria-label={tr("Kuponok")}>
            <h2 className="cat hh">{tr("🎟️ Kuponok")}</h2>
            <div className="coupons">
              {coupons.map((c) => {
                const active = code === c.code;
                const note = couponUseNote(c, Date.now());
                const other = !active && code ? coupons.find((x) => x.code === code) : undefined;
                const items = c.itemIds.map(itemById).filter((m): m is NonNullable<typeof m> => !!m && m.available).slice(0, 6);
                const covered = couponCovered(c, items.map((m) => m.id), qty);
                const portion = couponPortion(c);
                const full = active && portion !== undefined && couponQty(c) >= portion;
                return (
                  <div className={`coupon ${active ? "on" : ""} ${note.used ? "used" : ""}`} key={c.id}>
                    <div className="coupon-main">
                      <div className="coupon-title">
                        {c.title}
                        {active && <span className="coupon-in">{tr(" ✓ A kosárban")}</span>}
                      </div>
                      <div className="small">{c.deal}</div>
                      <div className="muted small">{c.perGuest}</div>
                      {note.text && <div className={`small coupon-next ${note.used ? "used" : "muted"}`}>{note.text}</div>}
                      {other && !note.used && <div className="muted small">{tr("Egy rendeléshez egy kupon – ez lecseréli ezt: {title}", { title: other.title })}</div>}
                    </div>
                    {!note.used && items.length > 0 && (
                      <div className="coupon-items">
                        {items.map((m) => {
                          const d = unitDeal(c, m.priceHuf);
                          const n = active ? covered[m.id] ?? 0 : 0;
                          return (
                            <div className="coupon-item" key={m.id}>
                              <div className="coupon-item-main">
                                <div className="ellipsis">{dn(tr(m.name))}</div>
                                <div className="small coupon-price num">
                                  {d.units === 2 ? tr("2 db: ") : ""}
                                  <s className="muted">{huf(d.fromHuf)}</s> → <b>{huf(d.toHuf)}</b>
                                </div>
                              </div>
                              <div className="qty">
                                {n > 0 && (
                                  <>
                                    <button aria-label={tr("{name}: eggyel kevesebb", { name: m.name })} onClick={() => couponMinus(c, m.id)}>
                                      −
                                    </button>
                                    <b>{n}</b>
                                  </>
                                )}
                                <button className="add" aria-label={tr("{name} a kosárba a kuponnal", { name: m.name })} onClick={() => couponPlus(c, m.id)} disabled={blocked || full}>
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {full && <div className="muted small">{tr("A kupon egy rendelésben egyszer jár – további italt az étlapról tehetsz be, teljes áron.")}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {info.posts.length > 0 && (
          <section aria-label={tr("Akciók")}>
            <h2 className="cat hh">{tr("Akciók most")}</h2>
            <div className="posts">
              {info.posts.map((p) => (
                <article className="post" key={p.id}>
                  <ItemImage imageId={p.imageId} images={info.images} name={p.title} category="cocktail" wide />
                  <div className="post-body">
                    <b>{p.title}</b>
                    {p.caption && <div className="muted small">{p.caption}</div>}
                    {p.itemIds
                      .map(itemById)
                      .filter((m): m is NonNullable<typeof m> => !!m && m.available)
                      .map((m) => (
                        <button key={m.id} className="btn post-add" onClick={() => add(m.id, 1)} disabled={blocked} aria-label={tr("{name} a kosárba az akcióból", { name: m.name })}>
                          <span>+ {dn(tr(m.name))}</span>
                          <span className="num price-stack left">{huf(m.priceHuf)}<Fx huf={m.priceHuf} /></span>
                        </button>
                      ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {feedback && feedback.count > 0 && (
          <a className="card feedback-compact" href="#velemenyek" onClick={(e) => (e.preventDefault(), document.getElementById("velemenyek")?.scrollIntoView({ behavior: "smooth" }))}>
            <FeedbackSummaryView summary={feedback} emptyText="" compact />
          </a>
        )}
        <div className="cat-bar">
          <div className="chips" role="tablist" aria-label={tr("Kategóriák")}>
            {groups.map((g) => (
              <button key={g.category} className="chip" onClick={() => document.getElementById(`cat-${g.category}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                {tr(g.label)}
              </button>
            ))}
          </div>
        </div>
        {groups.map((g) => (
          <section key={g.category} id={`cat-${g.category}`} style={{ scrollMarginTop: 110 }}>
            <h2 className="cat">{tr(g.label)}</h2>
            <div className="card list">
              {g.items.map((i) => (
                <div key={i.id} className={`item ${i.available ? "" : "off"}`}>
                  <ItemImage imageId={i.imageId} images={info.images} name={i.name} category={i.category} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="name">{dn(tr(i.name))}</div>
                    <div className="muted small">
                      {i.volume ? `${i.volume} · ` : ""}
                      <span className="num price-stack left">{huf(i.priceHuf)}<Fx huf={i.priceHuf} /></span>
                      {!i.available && " · elfogyott"}
                    </div>
                  </div>
                  {i.available && (
                    <div className="qty">
                      {qty(i.id) > 0 && (
                        <>
                          <button aria-label={tr("{name}: eggyel kevesebb", { name: i.name })} onClick={() => add(i.id, -1)}>
                            −
                          </button>
                          <b>{qty(i.id)}</b>
                        </>
                      )}
                      <button className="add" aria-label={tr("{name}: kosárba", { name: i.name })} onClick={() => add(i.id, 1)} disabled={blocked}>
                        +
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
        <section id="velemenyek" className="feedback-block" aria-label={tr("Vendégek véleménye")}>
          <h2 className="cat">{tr("Vendégek véleménye")}</h2>
          <div className="card">
            {feedback && <FeedbackSummaryView summary={feedback} emptyText={tr("Még nincs vélemény. Az első rendelésed kihozatala után te is írhatsz.")} />}
          </div>
        </section>
      </main>

      {count > 0 && !open && (
        <div className="cartbar">
          <button className="btn primary block" onClick={() => setOpen(true)}>
            <span>{tr("Kosár (")}{count})</span>
            <span className="num">{quote ? huf(quote.subtotalHuf) : "…"} →</span>
          </button>
        </div>
      )}

      {open && (
        <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={tr("Kosár")}>
            <div className="row spread cart-head">
              <h2>{tr("Rendelésed · {table}", { table: tableName(info.tableLabel) })}</h2>
              {cart.length > 0 && (
                <span className="muted small">
                  {tr("{n} tétel", { n: count })} · {tr("{n} féle", { n: kinds })}
                </span>
              )}
            </div>
            {cart.length > 1 &&
              (confirmClear ? (
                <div className="confirm-inline row wrap" role="alert">
                  <span className="small">{tr("Kiveszel mindent a kosárból?")}</span>
                  <button className="btn ghost small" onClick={() => setConfirmClear(false)}>
                    {tr("Mégse")}
                  </button>
                  <button className="btn danger small" onClick={clearAll}>
                    {tr("Kosár ürítése")}
                  </button>
                </div>
              ) : (
                <button className="btn ghost small clear-btn" onClick={() => setConfirmClear(true)}>
                  {tr("Kosár ürítése")}
                </button>
              ))}
            {notices.length > 0 && (
              <div className="notice warn-notice" role="status">
                {notices.map((n, i) => (
                  <div key={i}>{noticeText(n)}</div>
                ))}
              </div>
            )}
            {!cart.length && <p className="muted">{tr("A kosarad üres.")}</p>}
            {cart.map((l) => {
              const item = itemById(l.itemId);
              if (!item) return null;
              const q = lineQuote(l.itemId);
              return (
                <div className="line" key={l.itemId}>
                  <div>
                    <b>{dn(tr(item.name))}</b>
                    <div className="qty" style={{ marginTop: 6 }}>
                      <button onClick={() => add(l.itemId, -1)} aria-label={tr("{name}: kevesebb", { name: item.name })}>
                        −
                      </button>
                      <b>{l.qty}</b>
                      <button className="add" onClick={() => add(l.itemId, 1)} aria-label={tr("{name}: több", { name: item.name })}>
                        +
                      </button>
                      <button className="remove" onClick={() => remove(l.itemId)} aria-label={tr("{name} eltávolítása a kosárból", { name: item.name })}>
                        {tr("Eltávolít")}
                      </button>
                    </div>
                  </div>
                  <div className="num" style={{ textAlign: "right" }}>
                    {q?.discountHuf ? (
                      <>
                        <s className="muted small">{huf(item.priceHuf * l.qty)}</s>
                        <div style={{ color: "var(--primary-text)" }}>{huf(q.lineTotalHuf)}</div>
                      </>
                    ) : (
                      huf(item.priceHuf * l.qty)
                    )}
                  </div>
                  {info.noteChips[item.category].length > 0 && (
                    <div className="note-chips" role="group" aria-label={tr("{name}: gyorsválasztók", { name: item.name })}>
                      {info.noteChips[item.category].map((chip) => (
                        <button key={chip} type="button" className={`chip small-chip ${hasChip(l.note, chip) ? "on" : ""}`} aria-pressed={hasChip(l.note, chip)} onClick={() => toggleChip(l.itemId, chip)}>
                          {tr(chip)}
                        </button>
                      ))}
                    </div>
                  )}
                  <input placeholder={tr("Megjegyzés (pl. a pult felé)")} maxLength={140} value={l.note ?? ""} onChange={(e) => setNote(l.itemId, e.target.value)} aria-label={tr("{name}: megjegyzés", { name: item.name })} />
                  {noteFull === l.itemId && <div className="error small">{tr("A megjegyzés megtelt (max. 140 karakter).")}</div>}
                </div>
              );
            })}

            {info.hasCodes && cart.length > 0 && (
              <form
                className="code-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  setCodeMsg(null);
                  setCode(codeInput.trim());
                }}
              >
                <input aria-label={tr("Promóciós kód")} placeholder={tr("Promóciós kód")} value={codeInput} maxLength={20} autoCapitalize="characters" onChange={(e) => setCodeInput(e.target.value)} />
                <button className="btn" type="submit">
                  {tr("Beváltom")}
                </button>
              </form>
            )}
            {codeMsg && (
              <div className={quote?.promo ? "ok-msg" : "error"} role="status">
                {codeMsg}
              </div>
            )}

            {cart.length > 0 && (
              <>
                <div style={{ marginTop: 12 }}>
                  <div className="muted small">{tr("Borravaló a személyzetnek (nem kötelező)")}</div>
                  <div className="chips">
                    {tipOptions(subtotal).map((t) => (
                      <button key={t.percent} className={`chip ${tipPct === t.percent ? "on" : ""}`} onClick={() => setTipPct(t.percent)}>
                        {t.percent === 0 ? tr("Nem kérek") : `${t.percent}%`}
                      </button>
                    ))}
                  </div>
                </div>
                {quote && quote.discountHuf > 0 && (
                  <div className="row spread muted">
                    <span>{tr("Kedvezmény (")}{quote.promo?.code})</span>
                    <span className="num">−{huf(quote.discountHuf)}</span>
                  </div>
                )}
                <div className="total">
                  <span>{tr("Összesen")}</span>
                  <span className="num price-stack">{quote ? huf(total) : "…"}{quote && <Fx huf={total} />}</span>
                </div>
                <label className="check">
                  <input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} />
                  <span>{tr("Elmúltam 18 éves. Tudomásul veszem, hogy a személyzet a kihozatalkor ellenőrizheti.")}</span>
                </label>
                <div className="notice">{info.feeText}{" "}{tr("Ha valami elfogyott, a pult elutasíthatja, és az árát automatikusan visszautaljuk.")}</div>
                {err && (
                  <div className="error" role="alert">
                    {err}
                  </div>
                )}
                <div className="notice edit-note">{tr("✎ Fizetés előtt bármit módosíthatsz – fizetés után a rendelés már nem változtatható.")}</div>
                {quote && <AmountWarning totalHuf={total} threshold={threshold} setThreshold={setThreshold} topLines={topLines} />}
                <button className="btn primary block" disabled={busy || !age || !quote || blocked} onClick={() => pay()}>
                  {busy ? tr("Fizetés előkészítése…") : tr("Fizetés Barionnal · {p0}", { p0: quote ? huf(total) : "…" })}
                </button>
                <p className="muted small">
                  {tr("A hely összesítő statisztikájához (pl. visszatérő vendégek száma) a böngésződ egy véletlen azonosítóját a hellyel együtt lenyomatolva tároljuk – név, e-mail-cím vagy pontos hely nélkül.")}
                </p>
              </>
            )}
          </div>
        </div>
      )}
      {undo && (
        <div className="snackbar" role="status">
          <span>{undo.text}</span>
          <button
            className="btn ghost small"
            onClick={() => {
              setCart(undo.restore);
              setUndo(null);
            }}
          >
            {tr("Visszavonás")}
          </button>
        </div>
      )}
      {reviewOpen && (
        <AmountConfirmDialog
          totalHuf={total}
          threshold={threshold}
          topLines={topLines}
          onCancel={() => setReviewOpen(false)}
          onConfirm={() => void pay({ totalHuf: total, thresholdHuf: threshold })}
        />
      )}
    </>
  );
}
