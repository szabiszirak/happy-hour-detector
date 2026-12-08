// Havi ár-frissítés (C): a letöltött itallap-szövegből egy nyelvi modell kiolvassa az italokat, de csak az a tétel
// kerülhet be, amelyet a forrásszöveg szó szerint alátámaszt (ár a megadott sorban, név a közelben, kiszerelés
// kiírva). Így a modell nem tud árat „kitalálni”. Tiszta függvények – a hálózati hívás a extract-prices.mjs-ben van.

export const STYLES = ["pilsner", "lager", "ipa", "wheat", "dark", "craft", "cider", "wine", "spritzer", "longdrink", "shot", "nonalcoholic"];
export const LIMITS = { minFt: 200, maxFt: 20000, minL: 0.01, maxL: 1.5 };

export const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ /g, " ");

const STOP = new Set(["a", "az", "es", "and", "the", "of", "l", "cl", "dl", "haz", "hazi", "house", "soft", "drink"]);
export const tokens = (name) => (norm(name).match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 3 && !STOP.has(t));

/** Az ár lehetséges leírásai: 1290, „1 290”, „1.290”. */
export function priceForms(p) {
  const s = String(p);
  const f = new Set([s]);
  if (p >= 1000) for (const sep of [" ", ".", ",", " ", " "]) f.add(s.slice(0, -3) + sep + s.slice(-3));
  return [...f];
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fmt = (x) => String(Number(x.toPrecision(6)));

/**
 * Alátámasztja-e a forrás a tételt. `lines`: a fájl sorai; `e`: {line, name, match?, volumeL, price}.
 * Visszaad: null (rendben) vagy a hiba oka.
 */
export function verifyEntry(lines, e) {
  const i = e.line;
  if (!Number.isInteger(i) || i < 0 || i >= lines.length) return "nincs ilyen sor";
  if (!Number.isFinite(e.price) || e.price < LIMITS.minFt || e.price > LIMITS.maxFt) return "valószerűtlen ár";
  if (!Number.isFinite(e.volumeL) || e.volumeL < LIMITS.minL || e.volumeL > LIMITS.maxL) return "valószerűtlen kiszerelés";
  const near = lines.slice(Math.max(0, i - 1), i + 2).join(" ");
  if (!priceForms(e.price).some((f) => new RegExp(`(?<![\\d.])${esc(f)}(?![\\d])`).test(near))) return "ár nincs a sorban";
  const ctx = norm(lines.slice(Math.max(0, i - 16), i + 1).join(" "));
  const toks = tokens(e.match ?? e.name);
  if (toks.length && !toks.some((t) => ctx.includes(t))) return "név nincs a közelben";
  const win = norm(lines.slice(Math.max(0, i - 40), i + 2).join(" "));
  const v = e.volumeL;
  const forms = [fmt(v).replace(".", ","), fmt(v), `${fmt(v * 10)} ?dl`, `${fmt(v * 10).replace(".", ",")} ?dl`, `${fmt(v * 100)} ?cl`, `${Math.round(v * 1000)} ?ml`];
  if (Math.abs(v - 0.1) < 1e-9) forms.push("/ ?dl");
  const ok = forms.some((f) => new RegExp(`(?<![\\d,.])${f.replace(/\./g, "\\.")}`).test(win));
  return ok ? null : "kiszerelés nincs a forrásban";
}

/** A modellnek küldött szöveg: fájlonként, sorszámozva (0-tól), legfeljebb `maxChars` karakter. */
export function numberedText(files, maxChars = 60000) {
  let out = "";
  for (const f of files) {
    const lines = f.text.split("\n");
    let block = `### ${f.file}\n`;
    lines.forEach((l, i) => (block += `${i}| ${l}\n`));
    if (out.length + block.length > maxChars) {
      out += block.slice(0, Math.max(0, maxChars - out.length));
      break;
    }
    out += block;
  }
  return out;
}

export function buildPrompt(siteName, numbered) {
  return [
    `Az alábbi szöveg a(z) „${siteName}” nevű budapesti vendéglátóhely SAJÁT honlapjáról letöltött oldalak szövege, fájlonként, sorszámozva („sorszám| szöveg”).`,
    "Olvasd ki belőle az ITALOK árait. Szabályok:",
    "- csak ital (sör, bor, fröccs, rövidital, koktél, üdítő); étel nem;",
    "- csak olyan tétel, amelynél az ár ÉS a kiszerelés (pl. 0,5 l, 3 dl, 4 cl) kiírva szerepel a szövegben (a kiszerelés lehet szakaszcímben is);",
    "- a `line` annak a sornak a száma (az adott fájlban), ahol az ár áll; a `file` a fájl neve (pl. 01.txt);",
    "- `price` egész forint (a normál ár, ne a happy hour ár); `volumeL` literben (0,5 l → 0.5; 4 cl → 0.04; 1 dl → 0.1);",
    `- \`style\` ezek egyike: ${STYLES.join(", ")};`,
    "- ha a név a sorban nem szerepel (pl. a kiszerelés szerinti ár egy fajta alatt), a `match` mezőbe írd azt a szót, ami a közelben szerepel;",
    "- semmit ne találj ki; ha bizonytalan vagy, hagyd ki.",
    'Csak egy JSON tömböt adj vissza, magyarázat nélkül: [{"file":"01.txt","line":12,"name":"Soproni (csapolt)","style":"lager","volumeL":0.5,"price":990}]',
    "",
    numbered,
  ].join("\n");
}

/** A modell válaszából a JSON-tömb (az első [...] blokk). Hibás válasz → üres lista. */
export function parseModelJson(text) {
  const a = text.indexOf("[");
  const b = text.lastIndexOf("]");
  if (a < 0 || b <= a) return [];
  try {
    const arr = JSON.parse(text.slice(a, b + 1));
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x === "object") : [];
  } catch {
    return [];
  }
}

/**
 * Egy honlap kiolvasott tételeiből a helyek itallapja: csak a forrással alátámasztott tételek, egyedi
 * (név + kiszerelés) párok. `files`: [{file, url, lines}].
 */
export function verifiedDrinks(placeId, entries, files, fetchedAt) {
  const byFile = new Map(files.map((f) => [f.file, f]));
  const out = [];
  const seen = new Set();
  const rejected = [];
  for (const e of entries) {
    const f = byFile.get(e.file);
    const style = STYLES.includes(e.style) ? e.style : null;
    const name = typeof e.name === "string" ? e.name.trim() : "";
    const why = !f ? "nincs ilyen fájl" : !style ? "ismeretlen stílus" : !name ? "nincs név" : verifyEntry(f.lines, { ...e, name, price: Math.round(Number(e.price)), volumeL: Number(e.volumeL) });
    if (why) {
      rejected.push({ ...e, why });
      continue;
    }
    const key = `${norm(name)}@${Math.round(Number(e.volumeL) * 1000)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: `w-${placeId}-${out.length}`, name, style, volumeL: Number(e.volumeL), price: Math.round(Number(e.price)), source: { kind: "website", url: f.url, fetchedAt } });
  }
  return { drinks: out, rejected };
}

/** Ital-kulcs az összevetéshez: a zárójeles kiegészítés („(csapolt)”) és az írásjelek nem számítanak. */
export const baseKey = (d) => `${norm(d.name).replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, "")}@${Math.round(d.volumeL * 1000)}`;
/** Csak az ár / a kínálat változása számít, a név átfogalmazása nem. */
const sig = (drinks) =>
  JSON.stringify(
    (drinks ?? [])
      .map((d) => `${baseKey(d)}=${d.price}`)
      .sort(),
  );

/**
 * Az új kiolvasás összefésülése a meglévő data/website-prices.json-nel:
 *  - ahol van új (ellenőrzött) itallap, az lép a helyére; ha az árak változtak, a régi a `_previous`-ba kerül
 *    (a kocsmárosú helyeken az app ebből jóváhagyást kér, nem cseréli automatikusan);
 *  - ahol most nem sikerült kiolvasni (elérhetetlen honlap / üres válasz), a régi marad a régi dátummal
 *    (így idővel „lehet, hogy elavult” jelzést kap, egy év után kikerül a rangsorból).
 */
export function mergeWebsitePrices(prev, extracted, fetchedAt, info) {
  const out = { _info: info ?? prev._info, fetchedAt, _previous: {} };
  const ids = new Set([...Object.keys(prev), ...Object.keys(extracted)].filter((k) => !k.startsWith("_") && k !== "fetchedAt"));
  let changed = 0;
  let added = 0;
  for (const id of [...ids].sort()) {
    const old = prev[id];
    const fresh = extracted[id];
    if (fresh?.length) {
      out[id] = fresh;
      if (!old) added++;
      else if (sig(old) !== sig(fresh)) {
        out._previous[id] = old;
        changed++;
      }
    } else if (old) out[id] = old;
  }
  return { data: out, changed, added };
}
