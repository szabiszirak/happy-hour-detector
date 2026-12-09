import { t } from "../i18n";
import { useRef, useState } from "react";
import { drinksForSave, editableDrinks } from "../domain/ownerPricing";
import { PLACE_ICON_IDS, PLACE_ICON_LABELS } from "../domain/placeIcon";
import { iconOf } from "../data/placeIcons";
import { PlaceIconTile } from "./PlaceIcon";
import { formatOpeningHours, parseOpeningHours } from "../domain/openingHours";
import { withEditedHours } from "../domain/websiteHours";
import { useApp } from "../context";
import { brandSuggestions, canonicalBrand, catalogHint, CATEGORY_LABELS, CATEGORY_OF, CATEGORY_ORDER, hintPatch } from "../domain/drinkCatalog";
import { inferSubtype, SUBTYPE_CATEGORY, SUBTYPE_LABELS, SUBTYPE_OPTIONS, type SubtypeCategory } from "../domain/tasteProfile";
import { STYLE_LABELS, VIBE_LABELS, type Drink, type DrinkStyle, type DrinkSubtype, type HappyHourSlot, type Place, type PlaceIconId, type PlacePhoto, type Vibe } from "../domain/types";

const DAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function validate(p: Place): string | null {
  if (!p.name.trim()) return t("Add meg a hely nevét.");
  if (p.info?.openingHours && parseOpeningHours(p.info.openingHours) === null)
    return t("A nyitvatartás formátuma nem érthető (pl. Mo-Th 16:00-24:00; Fr-Sa 16:00-02:00).");
  if ((p.description ?? "").length > 500) return t("A bemutatkozás legfeljebb 500 karakter.");
  for (const d of p.drinks) {
    if (!d.name.trim()) return "Minden italnak legyen neve.";
    if (!(d.price > 0)) return t("{name}: az ár legyen pozitív szám.", { name: d.name });
    if (!(d.volumeL > 0 && d.volumeL <= 3)) return t("{name}: a kiszerelés literben 0 és 3 között legyen.", { name: d.name });
    if (d.hhPrice !== undefined && !(d.hhPrice > 0)) return t("{name}: a HH ár legyen pozitív, vagy hagyd üresen.", { name: d.name });
  }
  for (const h of p.happyHours) {
    if (!h.days.length) return t("Minden happy hour sávhoz jelölj ki legalább egy napot.");
    if (!TIME_RE.test(h.start) || !TIME_RE.test(h.end)) return t("Az időpontok formátuma ÓÓ:PP legyen.");
    if (h.start === h.end) return t("A happy hour kezdete és vége nem lehet azonos.");
  }
  return null;
}

/**
 * Gazdátlan helyet bármelyik belépett felhasználó szerkeszthet (Waze-elv).
 * Ellenőrzött helynél csak a kocsmáros (ownerMode) – ő a nyitvatartást, a bemutatkozást és a fotókat is kezeli.
 */
export function PlaceEditor({ place: shown, onClose, ownerMode = false }: { place: Place; onClose: () => void; ownerMode?: boolean }) {
  const { repo, user, toast, storedPlace } = useApp();
  // a tárolt változatot szerkesztjük (a QR-étlap és a jóváhagyásra váró honlapos ár csak megjelenítési réteg)
  const place = storedPlace(shown.id) ?? shown;
  // a QR-étlap tételei nem itt szerkeszthetők (a rendelési felületen), ezért kimaradnak
  const [p, setP] = useState<Place>(() => ({ ...structuredClone(place), drinks: editableDrinks(structuredClone(place.drinks)) }));
  const menuCount = shown.drinks.filter((d) => d.menuOf).length;
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const iconRef = useRef<HTMLInputElement>(null);

  const addIcon = async (file: File | undefined) => {
    if (iconRef.current) iconRef.current.value = "";
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const url = await repo.uploadPlaceIcon(p.id, file, user);
      setP((cur) => ({ ...cur, info: { ...(cur.info ?? {}), iconUrl: url } }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("A feltöltés nem sikerült."));
    } finally {
      setUploading(false);
    }
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setErr(null);
    try {
      const added: PlacePhoto[] = [];
      for (const f of Array.from(files).slice(0, 6 - (p.photos?.length ?? 0))) added.push(await repo.uploadPlacePhoto(p.id, f, user));
      setP((cur) => ({ ...cur, photos: [...(cur.photos ?? []), ...added] }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t("A feltöltés nem sikerült."));
    } finally {
      setUploading(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  };

  const setDrink = (id: string, patch: Partial<Drink>) =>
    setP({ ...p, drinks: p.drinks.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const setSlot = (id: string, patch: Partial<HappyHourSlot>) =>
    setP({ ...p, happyHours: p.happyHours.map((h) => (h.id === id ? { ...h, ...patch } : h)) });
  const toggleVibe = (v: Vibe) => setP({ ...p, vibes: p.vibes.includes(v) ? p.vibes.filter((x) => x !== v) : [...p.vibes, v] });

  const save = async () => {
    const e = validate(p);
    setErr(e);
    if (e) return;
    // a módosított / új ital a mentőé lesz (kocsmárosnál „Kocsmáros” jelzéssel), a régi megerősítések nem öröklődnek
    const withBrand = p.drinks.map((d) => ({ ...d, brand: d.brand?.trim() ? canonicalBrand(d.brand) : undefined }));
    const { drinks, removedSeedIds } = drinksForSave(place.drinks, withBrand, { owner: ownerMode, userName: user.displayName, now: Date.now() });
    const hiddenDrinkIds = [...new Set([...(p.hiddenDrinkIds ?? []), ...removedSeedIds])];
    try {
      await repo.savePlace(JSON.parse(JSON.stringify({ ...p, name: p.name.trim(), drinks, ...(hiddenDrinkIds.length ? { hiddenDrinkIds } : {}) })), user);
    } catch (x) {
      setErr(x instanceof Error ? x.message : t("A mentés nem sikerült."));
      return;
    }
    toast(ownerMode ? t("Mentve – a helyed adatai frissültek.") : t("Mentve. Köszi, hogy frissítetted!"));
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet editor" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("Hely szerkesztése")}>
        <div className="sheet-head">
          <div>
            {ownerMode && <span className="verified-badge">{t("✓ Kocsmáros")}</span>}
            <h2>{ownerMode ? p.name || t("Szerkesztés") : t("Szerkesztés")}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t("Bezárás")}>
            ✕
          </button>
        </div>

        <label className="field">
          <span>{t("Hely neve")}</span>
          <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </label>
        <label className="field">
          <span>{t("Típus")}</span>
          <select
            aria-label={t("Típus")}
            value={p.info?.icon ?? ""}
            onChange={(e) => setP({ ...p, info: { ...(p.info ?? {}), icon: (e.target.value || undefined) as PlaceIconId | undefined } })}
          >
            <option value="">{t("Automatikus (")}{iconOf({ ...p, info: { ...(p.info ?? {}), icon: undefined } }).label})</option>
            {PLACE_ICON_IDS.map((id) => (
              <option key={id} value={id}>
                {t(PLACE_ICON_LABELS[id])}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t("Cím")}</span>
          <input value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} />
        </label>
        <div className="field">
          <span>{t("Hangulat")}</span>
          <div className="chips">
            {(Object.keys(VIBE_LABELS) as Vibe[]).map((v) => (
              <button key={v} className={`chip ${p.vibes.includes(v) ? "on" : ""}`} onClick={() => toggleVibe(v)}>
                {t(VIBE_LABELS[v])}
              </button>
            ))}
          </div>
        </div>

        {ownerMode && (
          <>
            <div className="field">
              <span>{t("A hely saját ikonja")}</span>
              <div className="icon-row">
                <PlaceIconTile place={p} size={52} />
                <button className="mini" disabled={uploading} onClick={() => iconRef.current?.click()}>
                  {uploading ? t("Feltöltés…") : t("Ikon feltöltése")}
                </button>
                {p.info?.iconUrl && (
                  <button className="mini" onClick={() => setP({ ...p, info: { ...(p.info ?? {}), iconUrl: undefined } })}>
                    {t("Visszaállítás")}
                  </button>
                )}
              </div>
              <span className="fine">{t("Négyzetesre vágjuk (128 px). Ha nincs saját ikon, a honlapod ikonja vagy a csillag látszik.")}</span>
              <input ref={iconRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label={t("Ikon feltöltése")} onChange={(e) => addIcon(e.target.files?.[0])} />
            </div>
            <label className="field">
              <span>{t("Nyitvatartás (OSM formátum)")}</span>
              <input
                value={p.info?.openingHours ?? ""}
                onChange={(e) => setP({ ...p, info: withEditedHours(p.info, e.target.value) })}
                placeholder={t("Mo-Th 16:00-24:00; Fr-Sa 16:00-02:00; Su off")}
              />
              {p.info?.openingHours && (
                <em className={parseOpeningHours(p.info.openingHours) ? "field-ok" : "field-err"}>
                  {parseOpeningHours(p.info.openingHours) ? formatOpeningHours(p.info.openingHours) : t("Nem értelmezhető formátum")}
                </em>
              )}
            </label>
            <label className="field">
              <span>{t("Bemutatkozás (max. 500 karakter)")}</span>
              <textarea rows={3} maxLength={500} value={p.description ?? ""} onChange={(e) => setP({ ...p, description: e.target.value || undefined })} />
            </label>
            <div className="field">
              <span>{t("Fotók (")}{p.photos?.length ?? 0}/6)</span>
              <div className="photo-grid">
                {(p.photos ?? []).map((ph) => (
                  <figure key={ph.id}>
                    <img src={ph.url} alt="" />
                    <button className="icon-btn" aria-label={t("Fotó törlése")} onClick={() => setP({ ...p, photos: (p.photos ?? []).filter((x) => x.id !== ph.id) })}>
                      ✕
                    </button>
                  </figure>
                ))}
                {(p.photos?.length ?? 0) < 6 && (
                  <button className="photo-add" disabled={uploading} onClick={() => photoRef.current?.click()}>
                    {uploading ? t("Feltöltés…") : t("+ Fotó")}
                  </button>
                )}
              </div>
              <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => addPhotos(e.target.files)} aria-label={t("Fotó feltöltése")} />
            </div>
          </>
        )}

        <h3 className="sec">{t("Happy Hour sávok")}</h3>
        {p.happyHours.map((h) => (
          <div key={h.id} className="edit-box">
            <div className="days">
              {DAYS.map((label, i) => {
                const day = i + 1;
                const on = h.days.includes(day);
                return (
                  <button
                    key={label}
                    className={`chip small ${on ? "on" : ""}`}
                    onClick={() => setSlot(h.id, { days: on ? h.days.filter((x) => x !== day) : [...h.days, day].sort() })}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="row">
              <input type="time" value={h.start} onChange={(e) => setSlot(h.id, { start: e.target.value })} aria-label={t("Kezdés")} />
              <span>–</span>
              <input type="time" value={h.end} onChange={(e) => setSlot(h.id, { end: e.target.value })} aria-label={t("Vége")} />
              <button className="mini danger" onClick={() => setP({ ...p, happyHours: p.happyHours.filter((x) => x.id !== h.id) })}>
                {t("Törlés")}
              </button>
            </div>
            <input value={h.note} placeholder={t("Mi az akció? pl. Minden csapolt sör -200 Ft")} onChange={(e) => setSlot(h.id, { note: e.target.value })} />
          </div>
        ))}
        <button
          className="btn ghost"
          onClick={() =>
            setP({ ...p, happyHours: [...p.happyHours, { id: uid("h"), days: [1, 2, 3, 4, 5], start: "16:00", end: "18:00", note: "" }] })
          }
        >
          {t("+ Happy Hour sáv")}
        </button>

        <h3 className="sec">{t("Italok és árak")}</h3>
        {menuCount > 0 && (
          <p className="muted small">{menuCount}{" "}{t("ital a QR-rendelés étlapjáról jön – azokat a rendelési felületen (Pult → Étlap) módosíthatod, itt nem jelennek meg.")}</p>
        )}
        {ownerMode && (
          <p className="muted small">{t("Az általad megadott ár „Kocsmáros” jelzést kap, és elsőbbséget élvez a honlapról vagy vendégtől származó árral szemben.")}</p>
        )}
        {p.drinks.map((d) => (
          <div key={d.id} className="edit-box">
            <div className="row">
              <input value={d.name} placeholder={t("Ital neve (pl. Arany Ászok korsó)")} onChange={(e) => setDrink(d.id, { name: e.target.value })} />
              <select
                value={d.style}
                onChange={(e) => {
                  const style = e.target.value as DrinkStyle;
                  const keep = d.subtype && CATEGORY_OF[style] !== "beer" && SUBTYPE_CATEGORY[d.subtype] === CATEGORY_OF[style];
                  setDrink(d.id, { style, subtype: keep ? d.subtype : undefined });
                }}
              >
                {(Object.keys(STYLE_LABELS) as DrinkStyle[]).map((s) => (
                  <option key={s} value={s}>
                    {t(STYLE_LABELS[s])}
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              // tipp a budapesti italkatalógusból (csak besorolás, árat nem érint)
              const hint = catalogHint(d.name, d.brand);
              const patch = hintPatch(d, hint);
              if (!hint || !patch) return null;
              const parts = [
                t(CATEGORY_LABELS[hint.category]),
                t(STYLE_LABELS[patch.style ?? d.style]),
                hint.subtype && hint.category !== "beer" ? t(SUBTYPE_LABELS[hint.subtype]) : null,
                hint.brand ?? null,
                patch.volumeL ? `${String(patch.volumeL).replace(".", ",")} l` : null,
              ].filter(Boolean);
              return (
                <div className="hint-row">
                  <span>💡 {parts.join(" · ")}</span>
                  <button className="mini" onClick={() => setDrink(d.id, patch)}>
                    {t("Alkalmaz")}
                  </button>
                </div>
              );
            })()}
            <div className="row">
              <input
                className="brand-input"
                value={d.brand ?? ""}
                placeholder={t("Márka (pl. Dreher) – nem kötelező")}
                list={`brands-${CATEGORY_OF[d.style]}`}
                aria-label={t("Márka")}
                onChange={(e) => setDrink(d.id, { brand: e.target.value === "" ? undefined : e.target.value })}
              />
              {CATEGORY_OF[d.style] !== "beer" && (
                <select
                  aria-label={t("Fajta")}
                  value={d.subtype ?? ""}
                  onChange={(e) => setDrink(d.id, { subtype: (e.target.value || undefined) as DrinkSubtype | undefined })}
                >
                  <option value="">
                    {t("Fajta:")}{" "}{(() => {
                      const guess = inferSubtype({ ...d, subtype: undefined });
                      return guess ? t("{p0} (a névből)", { p0: t(SUBTYPE_LABELS[guess]) }) : "nem tudni";
                    })()}
                  </option>
                  {SUBTYPE_OPTIONS[CATEGORY_OF[d.style] as SubtypeCategory].map((o) => (
                    <option key={o.value} value={o.value}>
                      {t(o.label)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="row">
              <label className="inline">
                {t("Liter")}
                <input type="number" step="0.01" min="0.01" value={d.volumeL} onChange={(e) => setDrink(d.id, { volumeL: Number(e.target.value) })} />
              </label>
              <label className="inline">
                {t("Ár (Ft)")}
                <input type="number" step="10" min="0" value={d.price} onChange={(e) => setDrink(d.id, { price: Number(e.target.value) })} />
              </label>
              <label className="inline">
                {t("HH ár")}
                <input
                  type="number"
                  step="10"
                  min="0"
                  value={d.hhPrice ?? ""}
                  placeholder="–"
                  onChange={(e) => setDrink(d.id, { hhPrice: e.target.value === "" ? undefined : Number(e.target.value) })}
                />
              </label>
              <button className="mini danger" onClick={() => setP({ ...p, drinks: p.drinks.filter((x) => x.id !== d.id) })}>
                {t("Törlés")}
              </button>
            </div>
          </div>
        ))}
        <button
          className="btn ghost"
          onClick={() => setP({ ...p, drinks: [...p.drinks, { id: uid("d"), name: "", style: "lager", volumeL: 0.5, price: 0 }] })}
        >
          {t("+ Ital")}
        </button>

        {CATEGORY_ORDER.map((c) => (
          <datalist key={c} id={`brands-${c}`}>
            {brandSuggestions(c).map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        ))}
        {err && <p className="error">{err}</p>}
        <div className="sheet-actions sticky">
          <button className="btn ghost" onClick={onClose}>
            {t("Mégse")}
          </button>
          <button className="btn primary" onClick={save}>
            {t("Mentés")}
          </button>
        </div>
      </div>
    </div>
  );
}
