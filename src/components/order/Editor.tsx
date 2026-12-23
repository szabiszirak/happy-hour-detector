// Kocsmáros: Kínálat-szerkesztő – étlap (saját árak, képek), akciók (kép + szöveg), kuponok és promóciós kódok.
// Minden mentés a szerveroldali ellenőrzésen megy át (staffSave…), és a vendég étlapján azonnal megjelenik.
import { t, huf, loc } from "../../i18n";
import { useState, type ReactNode } from "react";
import { useBackend } from "./OrderApp";
import { type PreparedImage } from "./ImageUploader";
import { ImageField } from "./ImageField";
import { Toggle } from "./Toggle";
import { CHIP_LIMITS, chipsFor, DEFAULT_NOTE_CHIPS } from "../../domain/order/cartOps";
import { describeUsage, imageUsage } from "../../domain/order/images";
import { ItemImage } from "./ItemImage";
import { TopBar } from "./TopBar";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { CATEGORY_LABEL, CATEGORY_ORDER } from "../../domain/order/menu";
import { backAction, type EditorTab } from "../../domain/order/navigation";
import { describeCode, normalizeCode } from "../../domain/order/promo";
import { endOfDateInput, endToDateInput, perGuestText, startOfDateInput, startToDateInput, suggestCode } from "../../domain/order/coupons";
import {
  staffDeleteImage,
  staffDeletePromoCode,
  staffDeletePromoPost,
  staffSaveImage,
  staffSaveMenuItem,
  staffSavePromoCode,
  staffSavePromoPost,
  staffSetItemAvailable,
  staffSetItemImage,
  staffSetNoteChips,
  staffSetPostActive,
  staffSetPostImage,
} from "../../domain/order/service";
import type { MenuCategory, MenuItem, NoteChips, PerGuestLimit, PromoCode, PromoPost, VenueImage } from "../../domain/order/types";
import { usePerformBack } from "./nav";

const V = DEMO_VENUE.id;
const STAFF = DEMO_STAFF;

type ItemDraft = { id?: string; name: string; category: MenuCategory; price: string; volume: string; available: boolean; imageId?: string };
type PostDraft = { id?: string; createdAt?: number; imageId?: string; title: string; caption: string; itemIds: string[]; active: boolean; endsAt: string };
type CodeDraft = {
  id?: string;
  title: string;
  code: string;
  kind: PromoCode["kind"];
  value: string;
  all: boolean;
  itemIds: string[];
  active: boolean;
  visibility: "public" | "secret";
  perGuest: PerGuestLimit | "";
  startsAt: string;
  endsAt: string;
  maxUses: string;
  minEligible: string;
};
type Sheet = { kind: "item"; draft: ItemDraft } | { kind: "post"; draft: PostDraft } | { kind: "code"; draft: CodeDraft };

const toInt = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/\s/g, "")));
const toLocalInput = (ms?: number) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const fromLocalInput = (s: string) => (s ? new Date(s).getTime() : undefined);

export function Editor({ tab = "menu" }: { tab?: EditorTab }) {
  const { backend } = useBackend();
  const performBack = usePerformBack();
  const data = backend.store.data;
  const menu = data.menu.filter((m) => m.venueId === V);
  const images = data.images.filter((i) => i.venueId === V);
  const posts = data.posts.filter((p) => p.venueId === V).sort((a, b) => b.createdAt - a.createdAt);
  const codes = data.codes.filter((c) => c.venueId === V).sort((a, b) => b.createdAt - a.createdAt);

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [initial, setInitial] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const venue = data.venues.find((v) => v.id === V)!;
  const savedChips = Object.fromEntries(CATEGORY_ORDER.map((c) => [c, chipsFor(c, venue.noteChips)])) as Record<MenuCategory, string[]>;
  const [chipDraft, setChipDraft] = useState<Record<MenuCategory, string[]> | null>(null);
  const chipsDirty = tab === "chips" && !!chipDraft && JSON.stringify(chipDraft) !== JSON.stringify(savedChips);
  const dirty = (!!sheet && JSON.stringify(sheet.draft) !== initial) || chipsDirty;
  const usage = (id: string) => imageUsage(id, menu, posts);

  const open = (s: Sheet) => {
    setSheet(s);
    setInitial(JSON.stringify(s.draft));
    setErrors([]);
  };
  const close = () => {
    setSheet(null);
    setErrors([]);
  };
  const done = (text: string) => {
    close();
    setFlash(text);
    setTimeout(() => setFlash(null), 2500);
  };
  const onBack = () => performBack(backAction({ name: "editor", tab }, { overlayOpen: !!sheet, dirty }), { closeOverlay: close });
  const show = (text: string) => {
    setFlash(text);
    setTimeout(() => setFlash(null), 3000);
  };
  const deleteFromLibrary = async (id: string) => {
    await staffDeleteImage(backend.deps, STAFF, V, id);
    show(t("Kép törölve a képtárból – mindenhonnan lekerült."));
  };
  /** Kép eltávolítása / cseréje a szerkesztő ablakban. Meglévő tételnél / akciónál azonnal mentjük is. */
  const setSheetImage = async (imageId: string | undefined) => {
    if (!sheet || sheet.kind === "code") return;
    const draft = { ...sheet.draft, imageId };
    if (sheet.kind === "item") {
      setSheet({ kind: "item", draft: draft as ItemDraft });
      if (sheet.draft.id) {
        const r = await staffSetItemImage(backend.deps, STAFF, V, sheet.draft.id, imageId ?? null);
        if (r.ok) setInitial((prev) => JSON.stringify({ ...JSON.parse(prev), imageId }));
      }
    } else {
      const postDraftNext = { ...(draft as PostDraft), ...(imageId ? {} : { active: false }) };
      setSheet({ kind: "post", draft: postDraftNext });
      if (sheet.draft.id) {
        const r = await staffSetPostImage(backend.deps, STAFF, V, sheet.draft.id, imageId ?? null);
        if (r.ok) setInitial((prev) => JSON.stringify({ ...JSON.parse(prev), imageId, ...(imageId ? {} : { active: false }) }));
      }
    }
    if (!imageId) show(sheet.draft.id ? t("Kép eltávolítva – mentve.") : t("Kép eltávolítva."));
  };

  const uploadImage = async (img: PreparedImage, alt: string, use: (id: string) => void) => {
    const r = await staffSaveImage(backend.deps, STAFF, { ...img, venueId: V, alt });
    if (!r.ok) return r.messages;
    use(r.value.id);
    return backend.storageFull ? [t("A kép elkészült, de a böngésző tárhelye megtelt – a demó újratöltéskor nem őrzi meg. Törölj régi képeket.")] : null;
  };

  // ---------- mentések ----------
  async function saveItem(d: ItemDraft) {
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
    if (r.ok) done(t("Mentve: {name} – a vendégek már az új adatot látják.", { name: r.value.name }));
    else setErrors(r.messages);
  }
  async function savePost(d: PostDraft) {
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
    if (r.ok) done(r.value.active ? t("Az akció kint van a vendégek étlapján.") : t("Akció mentve (rejtve)."));
    else setErrors(r.messages);
  }
  async function saveCode(d: CodeDraft) {
    const value = d.kind === "bogo" ? 1 : toInt(d.value);
    const startsAt = startOfDateInput(d.startsAt);
    const endsAt = endOfDateInput(d.endsAt);
    const r = await staffSavePromoCode(backend.deps, STAFF, {
      ...(d.id ? { id: d.id } : {}),
      venueId: V,
      code: d.code,
      ...(d.title.trim() ? { title: d.title.trim() } : {}),
      kind: d.kind,
      value: value ?? NaN,
      scope: d.all ? { all: true } : { all: false, itemIds: d.itemIds },
      visibility: d.visibility,
      ...(d.perGuest ? { perGuest: d.perGuest } : {}),
      active: d.active,
      ...(startsAt !== undefined ? { startsAt } : {}),
      ...(endsAt !== undefined ? { endsAt } : {}),
      ...(toInt(d.maxUses) !== undefined ? { maxUses: toInt(d.maxUses) } : {}),
      ...(toInt(d.minEligible) !== undefined ? { minEligibleHuf: toInt(d.minEligible) } : {}),
    });
    if (r.ok) done(r.value.visibility === "public" ? t("Kupon mentve – a vendégek látják az appban: {code}", { code: r.value.code }) : t("Kód mentve: {code}", { code: r.value.code }));
    else setErrors(r.messages);
  }

  const itemDraft = (m?: MenuItem): ItemDraft =>
    m
      ? { id: m.id, name: m.name, category: m.category, price: String(m.priceHuf), volume: m.volume ?? "", available: m.available, imageId: m.imageId }
      : { name: "", category: "beer", price: "", volume: "", available: true };
  const postDraft = (p?: PromoPost): PostDraft =>
    p
      ? { id: p.id, createdAt: p.createdAt, imageId: p.imageId, title: p.title, caption: p.caption ?? "", itemIds: p.itemIds, active: p.active, endsAt: toLocalInput(p.endsAt) }
      : { title: "", caption: "", itemIds: [], active: true, endsAt: "" };
  const codeDraft = (c?: PromoCode): CodeDraft =>
    c
      ? {
          id: c.id,
          title: c.title ?? "",
          code: c.code,
          kind: c.kind,
          value: String(c.value),
          all: c.scope.all,
          itemIds: c.scope.all ? [] : c.scope.itemIds,
          active: c.active,
          visibility: c.visibility ?? "secret",
          perGuest: c.perGuest ?? "",
          startsAt: startToDateInput(c.startsAt),
          endsAt: endToDateInput(c.endsAt),
          maxUses: c.maxUses !== undefined ? String(c.maxUses) : "",
          minEligible: c.minEligibleHuf !== undefined ? String(c.minEligibleHuf) : "",
        }
      : { title: "", code: "", kind: "percent", value: "20", all: false, itemIds: [], active: true, visibility: "public", perGuest: "day", startsAt: "", endsAt: "", maxUses: "", minEligible: "" };
  // beváltások kuponként (pult / rendelés, különböző vendégek)
  const stats = new Map<string, { bar: number; order: number; guests: Set<string> }>();
  for (const r of data.redemptions.filter((x) => x.venueId === V)) {
    const st = stats.get(r.codeId) ?? { bar: 0, order: 0, guests: new Set<string>() };
    st[r.via]++;
    if (r.guestRef) st.guests.add(r.guestRef);
    stats.set(r.codeId, st);
  }

  return (
    <>
      <TopBar title={t("Kínálat")} sub={DEMO_VENUE.name} onBack={onBack} />
      <main className="wide editor">
        <nav className="tabs" aria-label={t("Kínálat részei")}>
          <a className={tab === "menu" ? "on" : ""} href="#/pult/kinalat/etlap">
            {t("Étlap és árak")}
          </a>
          <a className={tab === "posts" ? "on" : ""} href="#/pult/kinalat/akciok">
            {t("Akciók (képek)")}
          </a>
          <a className={tab === "codes" ? "on" : ""} href="#/pult/kinalat/kodok">
            {t("Kuponok")}
          </a>
          <a className={tab === "chips" ? "on" : ""} href="#/pult/kinalat/valasztok">
            {t("Gyorsválasztók")}
          </a>
        </nav>
        {flash && (
          <div className="card led-left ok-msg" role="status">
            {flash}
          </div>
        )}

        {tab === "menu" && (
          <>
            <div className="row spread">
              <p className="muted small">{t("Az árakat te állítod be – mentés után a vendégek telefonján azonnal az új ár és kép látszik.")}</p>
              <button className="btn primary" onClick={() => open({ kind: "item", draft: itemDraft() })}>
                {t("+ Új tétel")}
              </button>
            </div>
            <div className="card list">
              {menu.map((m) => (
                <div className="item" key={m.id}>
                  <ItemImage imageId={m.imageId} images={images} name={m.name} category={m.category} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="name">{m.name}</div>
                    <div className="muted small">
                      {t(CATEGORY_LABEL[m.category])} {m.volume ? `· ${m.volume} ` : ""}· <span className="num">{huf(m.priceHuf)}</span>
                      {!m.available && " · elfogyott"}
                    </div>
                  </div>
                  <Toggle checked={m.available} on={t("Elérhető")} off="Elfogyott" label={t("{name}: elérhető", { name: m.name })} onChange={(v) => staffSetItemAvailable(backend.deps, STAFF, V, m.id, v)} />
                  <button className="btn" onClick={() => open({ kind: "item", draft: itemDraft(m) })} aria-label={t("{name} szerkesztése", { name: m.name })}>
                    {t("Szerkeszt")}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "posts" && (
          <>
            <div className="row spread">
              <p className="muted small">{t("Tölts fel egy képet az akciódról – a vendégek az étlap tetején, rendelés közben látják.")}</p>
              <button className="btn primary" onClick={() => open({ kind: "post", draft: postDraft() })}>
                {t("+ Új akció")}
              </button>
            </div>
            {!posts.length && <div className="card muted">{t("Még nincs akció. Kezdd egy fotóval!")}</div>}
            <div className="posts grid">
              {posts.map((p) => (
                <article className={`post ${p.active ? "" : "off"}`} key={p.id}>
                  <ItemImage imageId={p.imageId} images={images} name={p.title} category="cocktail" wide />
                  <div className="post-body">
                    <b>{p.title}</b>
                    {p.caption && <div className="muted small">{p.caption}</div>}
                    <div className="muted small">{!p.imageId ? t("Nincs kép – rejtve") : p.active ? (p.endsAt && p.endsAt < Date.now() ? t("Lejárt") : t("Látható a vendégeknek")) : "Rejtve"}</div>
                    <div className="row wrap">
                      <Toggle
                        checked={p.active}
                        on={t("Látható")}
                        off="Rejtve"
                        label={t("{title}: látható", { title: p.title })}
                        onChange={async (v) => {
                          const r = await staffSetPostActive(backend.deps, STAFF, V, p.id, v);
                          if (!r.ok) show(r.messages.join(" "));
                        }}
                      />
                      <button className="btn" onClick={() => open({ kind: "post", draft: postDraft(p) })}>
                        {t("Szerkeszt")}
                      </button>
                      {p.imageId && (
                        <button className="btn ghost" onClick={() => staffSetPostImage(backend.deps, STAFF, V, p.id, null).then(() => show(t("Kép eltávolítva – az akció rejtett lett.")))}>
                          {t("✕ Kép")}
                        </button>
                      )}
                      <DeleteButton onConfirm={() => staffDeletePromoPost(backend.deps, STAFF, V, p.id)} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <h2 className="cat">{t("Képtár")}</h2>
            <ImageLibrary images={images} usage={usage} onDelete={deleteFromLibrary} />
          </>
        )}

        {tab === "chips" && (
          <ChipsEditor
            saved={savedChips}
            draft={chipDraft ?? savedChips}
            setDraft={setChipDraft}
            onSave={async (chips) => {
              const r = await staffSetNoteChips(backend.deps, STAFF, V, chips);
              if (r.ok) {
                setChipDraft(null);
                show(t("Gyorsválasztók mentve – a vendégek kosarában már ezek látszanak."));
              } else setErrors(r.messages);
            }}
            errors={tab === "chips" && !sheet ? errors : []}
          />
        )}

        {tab === "codes" && (
          <>
            <div className="row spread">
              <p className="muted small">
                {t("Nyilvános kupon: a vendégek látják az appban, a pultnál egy 4 karakteres kóddal vagy a QR-rendelésnél a kosárban váltják be. Titkos kód: csak aki ismeri (szórólap, Instagram). Te döntöd el, melyik italra, mekkora kedvezmény, meddig és vendégenként milyen gyakran.")}
              </p>
              <button className="btn primary" onClick={() => open({ kind: "code", draft: codeDraft() })}>
                {t("+ Új kupon")}
              </button>
            </div>
            {!codes.length && <div className="card muted">{t("Még nincs kupon.")}</div>}
            <div className="card list">
              {codes.map((c) => {
                const st = stats.get(c.id);
                return (
                <div className="item" key={c.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="name">
                      {c.title ? <b>{c.title}</b> : null} <span className="code-name">{c.code}</span>{" "}
                      <span className={`coupon-vis ${c.visibility === "public" ? "pub" : "sec"}`}>{c.visibility === "public" ? t("🎟️ nyilvános") : t("🔒 titkos")}</span>
                    </div>
                    <div className="muted small">
                      {describeCode(c, menu)} · {perGuestText(c.perGuest)}
                      {c.startsAt ? t(" · ettől: {p0}", { p0: new Date(c.startsAt).toLocaleDateString(loc()) }) : ""}
                      {c.endsAt ? t(" · eddig: {p0}", { p0: new Date(endToDateInput(c.endsAt)).toLocaleDateString(loc()) }) : ""}
                      {!c.active && t(" · kikapcsolva")}
                    </div>
                    <div className="muted small">
                      {t("Beváltva: {n}", { n: c.usedCount })}
                      {c.maxUses !== undefined ? ` / ${c.maxUses}` : ""}
                      {st ? t(" (pultnál {bar}, rendelésben {order}; {guests} vendég)", { bar: st.bar, order: st.order, guests: st.guests.size }) : ""}
                    </div>
                  </div>
                  <label className="switch small">
                    <input type="checkbox" checked={c.active} onChange={(e) => staffSavePromoCode(backend.deps, STAFF, { ...c, active: e.target.checked })} aria-label={t("{code} aktív", { code: c.code })} />
                  </label>
                  <button className="btn" onClick={() => open({ kind: "code", draft: codeDraft(c) })}>
                    {t("Szerkeszt")}
                  </button>
                  <DeleteButton onConfirm={() => staffDeletePromoCode(backend.deps, STAFF, V, c.id)} />
                </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      {sheet && (
        <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && onBack()}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t("Szerkesztés")}>
            {sheet.kind === "item" && (
              <ItemForm
                d={sheet.draft}
                set={(draft) => setSheet({ kind: "item", draft })}
                imageField={
                  <ImageField
                    images={images}
                    value={sheet.draft.imageId}
                    onChange={setSheetImage}
                    onDeleteFromLibrary={deleteFromLibrary}
                    usage={usage}
                    upload={(img, alt) => uploadImage(img, alt, (id) => void setSheetImage(id))}
                  />
                }
              />
            )}
            {sheet.kind === "post" && (
              <PostForm
                d={sheet.draft}
                set={(draft) => setSheet({ kind: "post", draft })}
                images={images}
                menu={menu}
                imageField={
                  <ImageField
                    images={images}
                    value={sheet.draft.imageId}
                    onChange={setSheetImage}
                    onDeleteFromLibrary={deleteFromLibrary}
                    usage={usage}
                    upload={(img, alt) => uploadImage(img, alt, (id) => void setSheetImage(id))}
                    required
                  />
                }
              />
            )}
            {sheet.kind === "code" && <CodeForm d={sheet.draft} set={(draft) => setSheet({ kind: "code", draft })} menu={menu} />}
            {errors.length > 0 && (
              <div className="error" role="alert">
                {errors.map((e) => (
                  <div key={e}>{e}</div>
                ))}
              </div>
            )}
            <div className="row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
              <button className="btn ghost" onClick={onBack}>
                {t("Mégse")}
              </button>
              <button
                className="btn primary"
                onClick={() => (sheet.kind === "item" ? saveItem(sheet.draft) : sheet.kind === "post" ? savePost(sheet.draft) : saveCode(sheet.draft))}
              >
                {t("Mentés")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="fieldset">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? (
    <button className="btn danger" onClick={onConfirm} onBlur={() => setSure(false)} autoFocus>
      {t("Biztosan törlöd?")}
    </button>
  ) : (
    <button className="btn ghost" onClick={() => setSure(true)}>
      {t("Törlés")}
    </button>
  );
}

function ImageLibrary({ images, onDelete, usage }: { images: readonly VenueImage[]; onDelete: (id: string) => void; usage: (id: string) => { items: string[]; posts: string[] } }) {
  if (!images.length) return <div className="card muted small">{t("Még nincs feltöltött kép. Képet egy tételnél vagy egy új akciónál tölthetsz fel.")}</div>;
  return (
    <div className="library">
      {images.map((i) => (
        <figure key={i.id} className="card">
          <img src={i.src} alt={i.alt || t("Feltöltött kép")} />
          <figcaption className="muted small">
            {i.alt || t("leírás nélkül")} · {i.width}×{i.height}
            <br />
            {describeUsage(usage(i.id))}
          </figcaption>
          <DeleteButton onConfirm={() => onDelete(i.id)} />
        </figure>
      ))}
    </div>
  );
}

function ItemForm({ d, set, imageField }: { d: ItemDraft; set: (d: ItemDraft) => void; imageField: ReactNode }) {
  return (
    <>
      <h2>{d.id ? t("Tétel szerkesztése") : t("Új tétel")}</h2>
      <Field label={t("Név")}>
        <input className="field" value={d.name} maxLength={60} onChange={(e) => set({ ...d, name: e.target.value })} />
      </Field>
      <div className="two">
        <Field label={t("Ár (Ft)")} hint={t("Egész forint – ezt látja és fizeti a vendég.")}>
          <input className="field" inputMode="numeric" value={d.price} onChange={(e) => set({ ...d, price: e.target.value.replace(/[^\d\s]/g, "") })} />
        </Field>
        <Field label={t("Kiszerelés")}>
          <input className="field" placeholder={t("0,5 l · 4 cl")} value={d.volume} maxLength={20} onChange={(e) => set({ ...d, volume: e.target.value })} />
        </Field>
      </div>
      <Field label={t("Kategória")}>
        <select className="field" value={d.category} onChange={(e) => set({ ...d, category: e.target.value as MenuCategory })}>
          {CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {t(CATEGORY_LABEL[c])}
            </option>
          ))}
        </select>
      </Field>
      <label className="check">
        <input type="checkbox" checked={d.available} onChange={(e) => set({ ...d, available: e.target.checked })} />
        <span>{t("Rendelhető (ha kifogyott, vedd ki a pipát)")}</span>
      </label>
      <div className="fieldset">
        <span>{t("Kép")}</span>
        {imageField}
      </div>
    </>
  );
}

function PostForm({ d, set, images, menu, imageField }: { d: PostDraft; set: (d: PostDraft) => void; images: readonly VenueImage[]; menu: readonly MenuItem[]; imageField: ReactNode }) {
  return (
    <>
      <h2>{d.id ? t("Akció szerkesztése") : t("Új akció")}</h2>
      <div className="fieldset">
        <span>{t("Kép (a megjelenéshez kötelező)")}</span>
        {imageField}
      </div>
      <Field label={t("Cím")}>
        <input className="field" placeholder={t("pl. Happy hour 17–19")} value={d.title} maxLength={40} onChange={(e) => set({ ...d, title: e.target.value })} />
      </Field>
      <Field label={t("Rövid leírás (nem kötelező)")}>
        <input className="field" placeholder={t("pl. Minden csapolt sörre")} value={d.caption} maxLength={140} onChange={(e) => set({ ...d, caption: e.target.value })} />
      </Field>
      <div className="fieldset">
        <span>{t("Italok, amiket a vendég innen egy érintéssel kosárba tehet (max. 6)")}</span>
        <div className="checks">
          {menu.map((m) => (
            <label key={m.id} className="check small">
              <input
                type="checkbox"
                checked={d.itemIds.includes(m.id)}
                onChange={(e) => set({ ...d, itemIds: e.target.checked ? [...d.itemIds, m.id] : d.itemIds.filter((x) => x !== m.id) })}
              />
              <span>
                {m.name} · {huf(m.priceHuf)}
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="two">
        <Field label={t("Meddig látszódjon (nem kötelező)")}>
          <input className="field" type="datetime-local" value={d.endsAt} onChange={(e) => set({ ...d, endsAt: e.target.value })} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={d.active} disabled={!d.imageId} onChange={(e) => set({ ...d, active: e.target.checked })} />
          <span>{t("Látható a vendégeknek")}{!d.imageId ? t(" (előbb adj hozzá képet)") : ""}</span>
        </label>
      </div>
      <div className="muted small">{t("Előnézet – így látja a vendég:")}</div>
      <article className="post preview">
        <ItemImage imageId={d.imageId} images={images} name={d.title || t("Akció")} category="cocktail" wide />
        <div className="post-body">
          <b>{d.title || t("Akció címe")}</b>
          {d.caption && <div className="muted small">{d.caption}</div>}
        </div>
      </article>
    </>
  );
}

function CodeForm({ d, set, menu }: { d: CodeDraft; set: (d: CodeDraft) => void; menu: readonly MenuItem[] }) {
  const value = d.kind === "bogo" ? 1 : (toInt(d.value) ?? 0);
  const preview = d.all || d.itemIds.length ? describeCode({ kind: d.kind, value, scope: d.all ? { all: true } : { all: false, itemIds: d.itemIds } }, menu) : "";
  const kinds: { k: PromoCode["kind"]; label: string }[] = [
    { k: "percent", label: t("Százalék (−%)") },
    { k: "amount", label: t("Forint (−Ft)") },
    { k: "fixedPrice", label: t("Akciós ár") },
    { k: "bogo", label: t("1+1") },
  ];
  const limits: { k: PerGuestLimit | ""; label: string }[] = [
    { k: "once", label: t("Egyszer") },
    { k: "day", label: t("Naponta 1×") },
    { k: "week", label: t("Hetente 1×") },
    { k: "month", label: t("Havonta 1×") },
    { k: "", label: t("Korlátlan") },
  ];
  return (
    <>
      <h2>{d.id ? t("Kupon szerkesztése") : t("Új kupon")}</h2>
      <Field label={t("A kupon neve (ezt látja a vendég)")} hint={t("pl. Téli Soproni-akció – legfeljebb 40 karakter")}>
        <input className="field" maxLength={40} placeholder={t("pl. Happy Thursday")} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
      </Field>
      <div className="fieldset">
        <span>{t("Ki láthatja?")}</span>
        <div className="seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={d.visibility === "public"} className={d.visibility === "public" ? "on" : ""} onClick={() => set({ ...d, visibility: "public" })}>
            {t("🎟️ Mindenki az appban")}
          </button>
          <button type="button" role="radio" aria-checked={d.visibility === "secret"} className={d.visibility === "secret" ? "on" : ""} onClick={() => set({ ...d, visibility: "secret" })}>
            {t("🔒 Titkos kód")}
          </button>
        </div>
        <span className="muted small">
          {d.visibility === "public"
            ? t("Megjelenik a hely adatlapján és a QR-étlapon. A vendég a pultnál egy 4 karakteres kódot mutat, vagy a QR-rendelésnél a kosárba teszi.")
            : t("Nem jelenik meg sehol – csak aki ismeri a kódot (szórólap, Instagram), az írhatja be a kosárban, vagy mondhatja a pultnál.")}
        </span>
      </div>
      <Field label={t("Kód")} hint={d.code ? t("Így kell beírni: {p0} (kis/nagybetű, ékezet nem számít)", { p0: normalizeCode(d.code) || "–" }) : t("3–16 karakter: betű, szám, kötőjel")}>
        <div className="row">
          <input className="field code-input" placeholder={t("pl. NYAR10")} value={d.code} maxLength={20} onChange={(e) => set({ ...d, code: e.target.value })} />
          <button type="button" className="btn" onClick={() => set({ ...d, code: suggestCode(d.title) })}>
            {t("Generálás")}
          </button>
        </div>
      </Field>
      <div className="fieldset">
        <span>{t("Kedvezmény")}</span>
        <div className="seg wrap" role="radiogroup">
          {kinds.map((x) => (
            <button key={x.k} type="button" role="radio" aria-checked={d.kind === x.k} className={d.kind === x.k ? "on" : ""} onClick={() => set({ ...d, kind: x.k })}>
              {x.label}
            </button>
          ))}
        </div>
        {d.kind === "bogo" ? (
          <span className="muted small">{t("Két jogosult italból az olcsóbbik ingyenes (egy beváltás = 2 ital).")}</span>
        ) : (
          <input
            className="field"
            inputMode="numeric"
            aria-label={d.kind === "percent" ? t("Százalék") : d.kind === "fixedPrice" ? t("Akciós ár forintban") : t("Összeg forintban")}
            placeholder={d.kind === "percent" ? t("pl. 20 (%)") : d.kind === "fixedPrice" ? t("pl. 990 (Ft – ennyiért adod)") : t("pl. 300 (Ft kedvezmény)")}
            value={d.value}
            onChange={(e) => set({ ...d, value: e.target.value.replace(/[^\d\s]/g, "") })}
          />
        )}
      </div>
      <div className="fieldset">
        <span>{t("Melyik italra?")}</span>
        <div className="seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={!d.all} className={!d.all ? "on" : ""} onClick={() => set({ ...d, all: false })}>
            {t("Kiválasztott italokra")}
          </button>
          <button type="button" role="radio" aria-checked={d.all} className={d.all ? "on" : ""} onClick={() => set({ ...d, all: true })}>
            {t("Minden italra")}
          </button>
        </div>
        {!d.all && (
          <div className="checks">
            {menu.map((m) => (
              <label key={m.id} className="check small">
                <input
                  type="checkbox"
                  checked={d.itemIds.includes(m.id)}
                  onChange={(e) => set({ ...d, itemIds: e.target.checked ? [...d.itemIds, m.id] : d.itemIds.filter((x) => x !== m.id) })}
                />
                <span>
                  {m.name} · {huf(m.priceHuf)}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="fieldset">
        <span>{t("Egy vendég milyen gyakran használhatja?")}</span>
        <div className="seg wrap" role="radiogroup">
          {limits.map((x) => (
            <button key={x.k || "none"} type="button" role="radio" aria-checked={d.perGuest === x.k} className={d.perGuest === x.k ? "on" : ""} onClick={() => set({ ...d, perGuest: x.k })}>
              {x.label}
            </button>
          ))}
        </div>
        {d.perGuest === "day" && <span className="muted small">{t("A nap hajnali 5-kor fordul: aki éjjel 1-kor váltotta be, az még az aznapi kuponját használta el.")}</span>}
      </div>
      <div className="two">
        <Field label={t("Mettől? (nem kötelező)")}>
          <input className="field" type="date" value={d.startsAt} onChange={(e) => set({ ...d, startsAt: e.target.value })} />
        </Field>
        <Field label={t("Meddig? (nem kötelező)")} hint={t("Az utolsó nap éjszakája is belefér (másnap hajnali 5-ig).")}>
          <input className="field" type="date" value={d.endsAt} onChange={(e) => set({ ...d, endsAt: e.target.value })} />
        </Field>
      </div>
      <div className="two">
        <Field label={t("Összesen hány darab? (nem kötelező)")}>
          <input className="field" inputMode="numeric" placeholder={t("korlátlan")} value={d.maxUses} onChange={(e) => set({ ...d, maxUses: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label={t("Minimum rendelés a QR-rendelésnél (Ft, nem kötelező)")}>
          <input className="field" inputMode="numeric" placeholder={t("nincs")} value={d.minEligible} onChange={(e) => set({ ...d, minEligible: e.target.value.replace(/\D/g, "") })} />
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" checked={d.active} onChange={(e) => set({ ...d, active: e.target.checked })} />
        <span>{t("Aktív (beváltható)")}</span>
      </label>
      {preview && (
        <div className="notice">
          {t("Előnézet:")} <b>{d.title.trim() || preview}</b> – {preview} · {perGuestText(d.perGuest || undefined)}
        </div>
      )}
    </>
  );
}

/** Gyorsválasztók szerkesztése kategóriánként: hozzáadás, törlés, sorrend, alapértelmezés visszaállítása. */
function ChipsEditor({
  saved,
  draft,
  setDraft,
  onSave,
  errors,
}: {
  saved: Record<MenuCategory, string[]>;
  draft: Record<MenuCategory, string[]>;
  setDraft: (d: Record<MenuCategory, string[]> | null) => void;
  onSave: (c: NoteChips) => void;
  errors: string[];
}) {
  const [inputs, setInputs] = useState<Partial<Record<MenuCategory, string>>>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const update = (c: MenuCategory, list: string[]) => setDraft({ ...draft, [c]: list });
  const add = (c: MenuCategory) => {
    const v = (inputs[c] ?? "").replace(/\s+/g, " ").trim();
    if (!v) return;
    update(c, [...draft[c], v]);
    setInputs({ ...inputs, [c]: "" });
  };
  const move = (c: MenuCategory, i: number, d: number) => {
    const l = [...draft[c]];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    update(c, l);
  };
  return (
    <>
      <p className="muted small">
        {t("A vendég a kosárban egy érintéssel hozzáadhatja ezeket a megjegyzéshez (pl. „Jéggel”). Kategóriánként legfeljebb")}{" "}{CHIP_LIMITS.perCategory}{t(", egyenként max.")}{" "}{CHIP_LIMITS.maxLength}{" "}{t("karakter.")}
      </p>
      <div className="chip-cats">
        {CATEGORY_ORDER.map((c) => (
          <section className="card" key={c} aria-label={t(CATEGORY_LABEL[c])}>
            <div className="row spread">
              <b>{t(CATEGORY_LABEL[c])}</b>
              <button type="button" className="btn ghost small" onClick={() => update(c, [...DEFAULT_NOTE_CHIPS[c]])}>
                {t("Alapértelmezés")}
              </button>
            </div>
            <div className="chip-edit-list">
              {draft[c].length === 0 && <span className="muted small">{t("Nincs gyorsválasztó ennél a kategóriánál.")}</span>}
              {draft[c].map((chip, i) => (
                <span className="chip-edit" key={chip + i}>
                  <button type="button" className="mv" aria-label={t("{chip} előrébb", { chip })} onClick={() => move(c, i, -1)} disabled={i === 0}>
                    ‹
                  </button>
                  {chip}
                  <button type="button" className="x" aria-label={t("{chip} törlése", { chip })} onClick={() => update(c, draft[c].filter((_, j) => j !== i))}>
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <form
              className="code-row"
              onSubmit={(e) => {
                e.preventDefault();
                add(c);
              }}
            >
              <input aria-label={t("Új gyorsválasztó: {p0}", { p0: t(CATEGORY_LABEL[c]) })} placeholder={t("pl. Extra citrom")} maxLength={CHIP_LIMITS.maxLength} value={inputs[c] ?? ""} onChange={(e) => setInputs({ ...inputs, [c]: e.target.value })} />
              <button className="btn" type="submit" disabled={draft[c].length >= CHIP_LIMITS.perCategory}>
                {t("Hozzáad")}
              </button>
            </form>
          </section>
        ))}
      </div>
      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}
      <div className="savebar">
        <button className="btn ghost" disabled={!dirty} onClick={() => setDraft(null)}>
          {t("Elvetés")}
        </button>
        <button className="btn primary" disabled={!dirty} onClick={() => onSave(draft)}>
          {t("Gyorsválasztók mentése")}
        </button>
      </div>
    </>
  );
}
