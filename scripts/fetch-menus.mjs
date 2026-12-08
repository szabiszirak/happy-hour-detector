// Honlap-letöltő: a területeken belüli helyek SAJÁT honlapjáról letölti az itallapra utaló oldalakat és PDF-eket,
// és nyers szövegként egy mappába menti (GitHub Actionsben ez ideiglenes letöltési csomag lesz, a repóba NEM kerül).
//
//   node scripts/fetch-menus.mjs <data-mappa> <kimeneti-mappa>
//
// Szabályok: robots.txt betartása, bemutatkozó User-Agent, honlaponként egyszerre egy kérés és 1,5 mp szünet,
// legfeljebb 8 itallap-aloldal / PDF + 2 kapcsolat-/nyitvatartás-oldal honlaponként; ha a nyitóoldalon nincs itallap-link,
// néhány szokásos címet (/itallap, /menu…) is megpróbál. Közösségi oldalakat (Facebook, Instagram…) nem töltünk le.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { countHappyHour, countPrices, extractLinks, guessMenuUrls, hasMenuImage, hostOf, htmlToText, parseRobots, pickInfoLinks, pickMenuLinks, skipReason, USER_AGENT } from "./menu-crawl-lib.mjs";

const [dataDir = "data", outDir = "menus-raw"] = process.argv.slice(2);
const DELAY_MS = 1500;
const TIMEOUT_MS = 20000;
const MAX_BYTES = 8 * 1024 * 1024;
const PARALLEL_HOSTS = 4;

const places = JSON.parse(readFileSync(join(dataDir, "places.osm.json"), "utf8")).filter((p) => p.osm?.inMvp);
const webList = existsSync(join(dataDir, "place-websites.json")) ? JSON.parse(readFileSync(join(dataDir, "place-websites.json"), "utf8")) : {};
const websiteOf = (p) => {
  const w = webList[p.id];
  return (typeof w === "string" ? w : w?.url) || p.osm.website || null;
};

// honlaponként (egy lánc több helye ugyanazt a honlapot használhatja)
const sites = new Map();
for (const p of places) {
  const url = websiteOf(p);
  if (!url) continue;
  const key = url.replace(/\/+$/, "");
  if (!sites.has(key)) sites.set(key, { url, placeIds: [], names: [] });
  sites.get(key).placeIds.push(p.id);
  sites.get(key).names.push(p.name);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT, "accept-language": "hu,en;q=0.7" }, redirect: "follow", signal: ctrl.signal });
    const type = res.headers.get("content-type") ?? "";
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return { ok: false, status: res.status, error: "túl nagy" };
    return { ok: res.ok, status: res.status, type, buf, finalUrl: res.url };
  } catch (e) {
    return { ok: false, status: 0, error: String(e.name === "AbortError" ? "időtúllépés" : e.message ?? e) };
  } finally {
    clearTimeout(t);
  }
}

function pdfToText(buf) {
  try {
    return execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", "-", "-"], { input: buf, maxBuffer: 32 * 1024 * 1024 }).toString("utf8");
  } catch {
    return "";
  }
}

const robotsCache = new Map();
async function allowed(url) {
  const u = new URL(url);
  const key = u.origin;
  if (!robotsCache.has(key)) {
    const r = await get(`${key}/robots.txt`);
    robotsCache.set(key, r.ok && /text\/plain|octet-stream|^$/.test(r.type ?? "") ? parseRobots(r.buf.toString("utf8")) : () => true);
    await sleep(DELAY_MS);
  }
  return robotsCache.get(key)(u.pathname + u.search);
}

async function crawl(site, idx) {
  const rec = { url: site.url, host: hostOf(site.url), placeIds: site.placeIds, names: site.names, pages: [], status: "ok", note: null, menuImage: false };
  const skip = skipReason(site.url);
  if (skip) return { ...rec, status: "kihagyva", note: skip };
  const dir = join(outDir, String(idx).padStart(3, "0") + "-" + (rec.host ?? "x").replace(/[^a-z0-9.-]/gi, "_"));
  const save = (kind, url, text) => {
    mkdirSync(dir, { recursive: true });
    const file = join(dir, String(rec.pages.length).padStart(2, "0") + (kind === "pdf" ? ".pdf.txt" : ".txt"));
    writeFileSync(file, `URL: ${url}\nLETÖLTVE: ${new Date().toISOString().slice(0, 10)}\n\n${text}\n`);
    rec.pages.push({ url, kind, file: file.slice(outDir.length + 1), chars: text.length, prices: countPrices(text), hh: countHappyHour(text) });
  };
  if (!(await allowed(site.url))) return { ...rec, status: "robots.txt tiltja" };
  const home = await get(site.url);
  await sleep(DELAY_MS);
  if (!home.ok) return { ...rec, status: "nem elérhető", note: `${home.status} ${home.error ?? ""}`.trim() };
  const base = home.finalUrl || site.url;
  const homeHtml = home.buf.toString("utf8");
  const homeText = /pdf/i.test(home.type) ? pdfToText(home.buf) : htmlToText(homeHtml);
  rec.menuImage ||= hasMenuImage(homeHtml);
  save(/pdf/i.test(home.type) ? "pdf" : "html", base, homeText);

  const homeLinks = extractLinks(homeHtml, base);
  const menuLinks = pickMenuLinks(homeLinks, base, 8);
  // nyitvatartáshoz: kapcsolat / rólunk oldalak; itallap-link nélküli honlapon a szokásos itallap-címek
  const queue = [...menuLinks, ...pickInfoLinks(homeLinks, base, 2), ...(menuLinks.length ? [] : guessMenuUrls(base))];
  const done = new Set([base]);
  while (queue.length && rec.pages.length < 12) {
    const l = queue.shift();
    if (done.has(l.url)) continue;
    done.add(l.url);
    if (!(await allowed(l.url))) {
      rec.note = (rec.note ? rec.note + "; " : "") + `robots.txt tiltja: ${l.url}`;
      continue;
    }
    const r = await get(l.url);
    await sleep(DELAY_MS);
    if (!r.ok) continue;
    // a kitalált cím csak akkor számít, ha nem a nyitóoldalra irányít vissza
    if (l.guessed && (r.finalUrl || l.url).replace(/\/+$/, "") === base.replace(/\/+$/, "")) continue;
    if (/pdf/i.test(r.type) || /\.pdf(\?|$)/i.test(l.url)) {
      save("pdf", r.finalUrl || l.url, pdfToText(r.buf));
    } else if (/html|text/i.test(r.type)) {
      const html = r.buf.toString("utf8");
      const text = htmlToText(html);
      // a kitalált cím (/itallap…) sok honlapon a nyitóoldalt adja vissza „soft 404”-ként – ezt nem mentjük
      if (l.guessed && text === homeText) continue;
      rec.menuImage ||= hasMenuImage(html);
      save("html", r.finalUrl || l.url, text);
      // egy szinttel mélyebbről csak a PDF-eket és a további itallap-oldalakat vesszük
      for (const n of pickMenuLinks(extractLinks(html, r.finalUrl || l.url), base, 4)) if (!done.has(n.url)) queue.push(n);
    }
  }
  const total = rec.pages.reduce((s, p) => s + p.prices, 0);
  rec.status = total >= 5 ? "van ár" : rec.menuImage ? "itallap csak képként" : "nincs ár a szövegben";
  rec.happyHour = rec.pages.some((p) => p.hh > 0);
  return rec;
}

mkdirSync(outDir, { recursive: true });
const list = [...sites.values()];
const results = new Array(list.length);
let next = 0;
async function worker() {
  while (next < list.length) {
    const i = next++;
    results[i] = await crawl(list[i], i);
    console.log(`${String(i + 1).padStart(3)}/${list.length} ${results[i].status.padEnd(22)} ${list[i].url}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL_HOSTS }, worker));

const counts = {};
for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
const placesWithPrices = results.filter((r) => r.status === "van ár").reduce((s, r) => s + r.placeIds.length, 0);
writeFileSync(join(outDir, "index.json"), JSON.stringify({ fetchedAt: new Date().toISOString(), sites: results.length, counts, placesWithPrices, results }, null, 2));
const summary = [
  `## Honlap-letöltés – ${new Date().toISOString().slice(0, 10)}`,
  ``,
  `- Honlapok: ${results.length} (${places.filter(websiteOf).length} hely a ${places.length}-ból)`,
  ...Object.entries(counts).map(([k, v]) => `- ${k}: ${v}`),
  `- Helyek, amelyeknél a honlapon szöveges ár van: **${placesWithPrices}**`,
  `- Honlapok, amelyek említik a happy hourt: **${results.filter((r) => r.happyHour).length}**`,
].join("\n");
console.log("\n" + summary);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n", { flag: "a" });
