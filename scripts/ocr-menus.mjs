// Képként közölt itallapok szövegfelismerése (OCR) – a felhasználó jóváhagyásával (1c, 2026-12-09).
//
//   node scripts/ocr-menus.mjs <menus-raw mappa> <kimeneti mappa>
//
// Egy „Itallapok letöltése…” futás eredményéből (menus-raw/index.json) azokat a honlapokat veszi, ahol az itallap csak
// képként van, vagy a PDF-itallapnak nincs szövege (beszkennelt). Az oldalakat újra letölti (robots.txt, bemutatkozó
// User-Agent, 1,5 mp szünet), kiválasztja az itallap-képeket, és tesseracttal (magyar + angol) kiolvassa a szöveget.
// Kimenet: NN.ocr.txt (szöveg) + NN.jpg (kicsinyített kép a kézi ellenőrzéshez) + index.json. A repóba NEM kerül.
// Árat ebből csak kézi ellenőrzés után veszünk fel: a kiolvasott szövegnek és a képnek is egyeznie kell.
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { countPrices, parseRobots, pickMenuImages, USER_AGENT } from "./menu-crawl-lib.mjs";

const [rawDir = "menus-raw", outDir = "menus-ocr"] = process.argv.slice(2);
const DELAY_MS = 1500;
const TIMEOUT_MS = 30000;
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_IMAGES = 8;
const MAX_PDF_PAGES = 4;
const PARALLEL_HOSTS = 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT, "accept-language": "hu,en;q=0.7" }, redirect: "follow", signal: ctrl.signal });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return { ok: false, error: "túl nagy" };
    return { ok: res.ok, type: res.headers.get("content-type") ?? "", buf, finalUrl: res.url };
  } catch (e) {
    return { ok: false, error: String(e?.message ?? e) };
  } finally {
    clearTimeout(t);
  }
}

const robotsCache = new Map();
async function allowed(url) {
  const u = new URL(url);
  if (!robotsCache.has(u.origin)) {
    const r = await get(`${u.origin}/robots.txt`);
    robotsCache.set(u.origin, r.ok && /text\/plain|octet-stream|^$/.test(r.type ?? "") ? parseRobots(r.buf.toString("utf8")) : () => true);
    await sleep(DELAY_MS);
  }
  return robotsCache.get(u.origin)(u.pathname + u.search);
}

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts });

/** Egy képfájl szövege: szürkeárnyalat, a kicsi képek felnagyítva, tesseract (magyar + angol, oszlopos tördelés). */
function ocrImage(file, work) {
  const prep = join(work, "prep.png");
  run("convert", [file + "[0]", "-auto-orient", "-colorspace", "Gray", "-resize", "1800x<", "-resize", "4000x4000>", "-normalize", prep]);
  return run("tesseract", [prep, "stdout", "-l", "hun+eng", "--psm", "4", "-c", "preserve_interword_spaces=1"]).toString("utf8");
}

/** A kézi ellenőrzéshez: kicsinyített, színes JPEG. */
function viewJpeg(file, out) {
  run("convert", [file + "[0]", "-auto-orient", "-resize", "1500x1500>", "-quality", "72", out]);
}

async function ocrSite(r, idx) {
  const rec = { url: r.url, host: r.host, placeIds: r.placeIds, names: r.names, images: [], note: null };
  const dir = join(outDir, String(idx).padStart(3, "0") + "-" + (r.host ?? "x").replace(/[^a-z0-9.-]/gi, "_"));
  const work = join(tmpdir(), `ocr-${idx}`);
  mkdirSync(work, { recursive: true });
  const addResult = (pageUrl, imageUrl, src) => {
    mkdirSync(dir, { recursive: true });
    const n = String(rec.images.length).padStart(2, "0");
    let text = "";
    try {
      text = ocrImage(src, work);
      viewJpeg(src, join(dir, `${n}.jpg`));
    } catch (e) {
      rec.note = (rec.note ? rec.note + "; " : "") + `nem olvasható kép: ${imageUrl}`;
      return;
    }
    writeFileSync(join(dir, `${n}.ocr.txt`), `URL: ${pageUrl}\nKÉP: ${imageUrl}\nLETÖLTVE: ${new Date().toISOString().slice(0, 10)}\n\n${text}\n`);
    rec.images.push({ page: pageUrl, image: imageUrl, file: `${dir.slice(outDir.length + 1)}/${n}.ocr.txt`, jpg: `${dir.slice(outDir.length + 1)}/${n}.jpg`, chars: text.length, prices: countPrices(text) });
  };

  // beszkennelt PDF-ek: oldalanként képpé alakítva
  for (const p of r.pages.filter((p) => p.kind === "pdf" && p.chars < 80)) {
    if (rec.images.length >= MAX_IMAGES || !(await allowed(p.url))) continue;
    const res = await get(p.url);
    await sleep(DELAY_MS);
    if (!res.ok) continue;
    const pdf = join(work, "in.pdf");
    writeFileSync(pdf, res.buf);
    try {
      run("pdftoppm", ["-r", "200", "-jpeg", "-l", String(MAX_PDF_PAGES), pdf, join(work, "pg")]);
    } catch {
      continue;
    }
    for (let i = 1; i <= MAX_PDF_PAGES && rec.images.length < MAX_IMAGES; i++) {
      for (const name of [`pg-${i}.jpg`, `pg-0${i}.jpg`]) {
        try {
          readFileSync(join(work, name));
        } catch {
          continue;
        }
        addResult(p.url, `${p.url}#oldal=${i}`, join(work, name));
        break;
      }
    }
  }

  // HTML-oldalak itallap-képei
  const seen = new Set();
  for (const p of r.pages.filter((p) => p.kind === "html")) {
    if (rec.images.length >= MAX_IMAGES) break;
    if (!(await allowed(p.url))) continue;
    const page = await get(p.url);
    await sleep(DELAY_MS);
    if (!page.ok || !/html|text/i.test(page.type)) continue;
    for (const img of pickMenuImages(page.buf.toString("utf8"), page.finalUrl || p.url, MAX_IMAGES)) {
      if (rec.images.length >= MAX_IMAGES || seen.has(img)) continue;
      seen.add(img);
      if (!(await allowed(img))) continue;
      const res = await get(img);
      await sleep(DELAY_MS);
      if (!res.ok || !/image/i.test(res.type)) continue;
      const file = join(work, "img");
      writeFileSync(file, res.buf);
      addResult(page.finalUrl || p.url, img, file);
    }
  }
  rmSync(work, { recursive: true, force: true });
  rec.status = rec.images.some((i) => i.prices >= 3) ? "van ár a képen" : rec.images.length ? "a képen nincs olvasható ár" : "nincs itallap-kép";
  return rec;
}

const index = JSON.parse(readFileSync(join(rawDir, "index.json"), "utf8"));
const targets = index.results.filter(
  (r) => r.status === "itallap csak képként" || (r.status !== "van ár" && r.pages.some((p) => p.kind === "pdf" && p.chars < 80)),
);
// ugyanaz a honlap (lánc) csak egyszer
const uniq = [...new Map(targets.map((r) => [r.url.replace(/\/+$/, ""), r])).values()];
mkdirSync(outDir, { recursive: true });
const results = new Array(uniq.length);
let next = 0;
async function worker() {
  while (next < uniq.length) {
    const i = next++;
    results[i] = await ocrSite(uniq[i], i);
    console.log(`${String(i + 1).padStart(3)}/${uniq.length} ${results[i].status.padEnd(28)} ${results[i].images.length} kép  ${uniq[i].url}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL_HOSTS }, worker));
const counts = {};
for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
writeFileSync(join(outDir, "index.json"), JSON.stringify({ fetchedAt: new Date().toISOString(), sourceFetchedAt: index.fetchedAt, counts, results }, null, 2));
const summary = [`## Itallap-képek szövegfelismerése – ${new Date().toISOString().slice(0, 10)}`, "", `- Honlapok: ${results.length}`, ...Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`)].join("\n");
console.log("\n" + summary);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n", { flag: "a" });
