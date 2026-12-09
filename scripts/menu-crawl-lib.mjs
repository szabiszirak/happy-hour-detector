// Tiszta segédfüggvények a honlap-letöltőhöz (scripts/fetch-menus.mjs). Hálózatot nem használnak, tesztelhetők.

export const USER_AGENT = "HappyHourDetector-bot/1.0 (+https://github.com/szabiszirak/happy-hour-detector)";

/** Közösségi oldalak és jegy-/rendelőplatformok: ezekről nem töltünk le (feltételek, bejelentkezés). */
const SKIP_HOSTS = /(^|\.)(facebook\.com|fb\.com|instagram\.com|tiktok\.com|twitter\.com|x\.com|linktr\.ee|google\.[a-z.]+|goo\.gl|tripadvisor\.[a-z.]+|wolt\.com|foodora\.hu|netpincer\.hu|youtube\.com)$/i;

export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Letölthető-e egyáltalán a honlap (http/https, nem közösségi oldal). Visszaad: null vagy az ok. */
export function skipReason(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "hibás cím";
  }
  if (!/^https?:$/.test(u.protocol)) return "nem webcím";
  if (SKIP_HOSTS.test(u.hostname)) return "közösségi / harmadik fél oldala";
  return null;
}

/**
 * robots.txt értelmezése: a ránk (HappyHourDetector-bot) vagy mindenkire (*) vonatkozó Disallow / Allow sorok.
 * A saját csoportunk felülírja a „*” csoportot. Visszaad: (path) => engedélyezett-e.
 */
export function parseRobots(text, agent = "happyhourdetector-bot") {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of (text ?? "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "disallow" || key === "allow") cur.rules.push({ allow: key === "allow", path: val });
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.toLowerCase().startsWith(a)));
  const any = groups.filter((g) => g.agents.includes("*"));
  const rules = (mine.length ? mine : any).flatMap((g) => g.rules).filter((r) => r.path !== "" || r.allow);
  return (path) => {
    let best = null;
    for (const r of rules) {
      if (r.path === "") continue;
      const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
      if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return !best || best.allow;
  };
}

/** Itallapra utaló link (cím vagy linkszöveg alapján). */
const MENU_HINT = /happy|itallap|ital-lap|itallista|italok|italkinálat|italkínálat|kínálat|kinalat|\bbar-?menu|\bfood\b|ételek|etelek|sörök|sorok|\bborok\b|borlap|\bwines?\b|spirits|pálinkák|palinkak|\bmen[uü]\b|menu|menü|étlap|etlap|drinks?|cocktail|koktél|koktel|\bbeers?\b|sörlap|sorlap|söreink|soreink|\bsör\b|tap-?list|csapolt|árlista|arlista|árlap|arlap|\bárak\b|\barak\b|price/i;
const SKIP_LINK = /\.(jpe?g|png|gif|webp|svg|mp4|zip|docx?|xlsx?)(\?|#|$)|^mailto:|^tel:|^javascript:|#$/i;

/** A HTML-ből kigyűjti a linkeket (abszolút címmel, linkszöveggel). */
export function extractLinks(html, baseUrl) {
  const out = [];
  const re = /<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html ?? ""))) {
    const href = m[2].trim();
    if (!href || SKIP_LINK.test(href)) continue;
    let abs;
    try {
      abs = new URL(href, baseUrl);
    } catch {
      continue;
    }
    abs.hash = "";
    const text = htmlToText(m[3]).replace(/\s+/g, " ").trim();
    out.push({ url: abs.toString(), text });
  }
  return out;
}

/**
 * Melyik linkeket kövessük: azonos honlapon belüli, itallapra utaló oldalak és bárhol lévő PDF-ek,
 * amelyek címe vagy linkszövege itallapra utal. Legfeljebb `max` darab, sorrendben, ismétlés nélkül.
 */
export function pickMenuLinks(links, siteUrl, max = 8) {
  const siteHost = hostOf(siteUrl);
  const seen = new Set();
  const picked = [];
  for (const l of links) {
    const host = hostOf(l.url);
    if (!host || seen.has(l.url)) continue;
    const isPdf = /\.pdf(\?|$)/i.test(l.url);
    const sameSite = host === siteHost || host.endsWith("." + siteHost) || siteHost.endsWith("." + host);
    const hint = MENU_HINT.test(decodeURIComponentSafe(l.url)) || MENU_HINT.test(l.text);
    if (!hint) continue;
    if (!sameSite && !isPdf) continue;
    if (skipReason(l.url)) continue;
    seen.add(l.url);
    picked.push({ ...l, pdf: isPdf });
    if (picked.length >= max) break;
  }
  return picked;
}

/** Kapcsolat- / bemutatkozó / nyitvatartás-oldal (a nyitvatartáshoz): azonos honlapon belül, legfeljebb `max` darab. */
const INFO_HINT = /kapcsolat|elérhetőség|elerhetoseg|contact|rólunk|rolunk|\babout\b|nyitva\s*tart|nyitvatart|opening[-\s]*hours|\bhours\b|információ|informacio|\binfo\b/i;
export function pickInfoLinks(links, siteUrl, max = 2) {
  const siteHost = hostOf(siteUrl);
  const seen = new Set();
  const picked = [];
  for (const l of links) {
    const host = hostOf(l.url);
    if (!host || seen.has(l.url) || /\.pdf(\?|$)/i.test(l.url)) continue;
    const sameSite = host === siteHost || host.endsWith("." + siteHost) || siteHost.endsWith("." + host);
    if (!sameSite || skipReason(l.url)) continue;
    if (!INFO_HINT.test(decodeURIComponentSafe(l.url)) && !INFO_HINT.test(l.text)) continue;
    if (MENU_HINT.test(decodeURIComponentSafe(l.url))) continue; // az itallap-oldalakat a pickMenuLinks már viszi
    seen.add(l.url);
    picked.push(l);
    if (picked.length >= max) break;
  }
  return picked;
}

/** Ha a nyitóoldalon nincs itallapra utaló link (pl. képes vagy szkriptes menü), ezeket a szokásos címeket próbáljuk. */
export const GUESS_MENU_PATHS = ["/itallap", "/menu", "/drinks", "/arlap"];
export function guessMenuUrls(baseUrl) {
  let u;
  try {
    u = new URL(baseUrl);
  } catch {
    return [];
  }
  return GUESS_MENU_PATHS.map((p) => ({ url: new URL(p, u.origin).toString(), text: "", guessed: true }));
}

function decodeURIComponentSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", ndash: "–", mdash: "—", hellip: "…" };

/** HTML → olvasható szöveg (script/style nélkül, blokkelemek helyén sortöréssel). */
export function htmlToText(html) {
  return (html ?? "")
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/td|\/th|\/dt|\/dd)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : all;
      }
      return ENTITIES[e.toLowerCase()] ?? all;
    })
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Hány forintár-szerű szám van a szövegben (pl. „1 290 Ft”, „990,-”, „1.490 HUF”, „Ft 890”). */
export function countPrices(text) {
  const re = /(\b\d{1,2}[ . ]?\d{3}|\b\d{3,5})\s?(Ft|HUF|,-|\.-)(?![a-z])|(Ft|HUF)\s?\d{3,5}\b/gi;
  return ((text ?? "").match(re) ?? []).length;
}

/** Van-e jele, hogy az itallap csak képként szerepel (kép, amelynek címe / alt szövege itallapra utal). */
export function hasMenuImage(html) {
  const re = /<img\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html ?? ""))) if (MENU_HINT.test(m[0])) return true;
  return false;
}

/** Hányszor szerepel a „happy hour” (vagy írásváltozata) a szövegben. */
export function countHappyHour(text) {
  return ((text ?? "").match(/happy[\s\-_]*hour|happyhour|happy[\s-]*óra/gi) ?? []).length;
}

const IMG_EXT = /\.(jpe?g|png|webp)(\?|$)/i;
const IMG_SKIP = /logo|icon|favicon|sprite|avatar|banner-?ad|\.svg|\.gif|facebook|instagram|tripadvisor|google|placeholder|1x1|pixel/i;
/** Italra utaló kép (előre kerül), szemben az étlappal / általános menüvel. */
const DRINK_HINT = /itallap|ital-lap|itallista|italok|drinks?|sör|sor[oö]k|beers?|bor(ok|lap)?\b|wines?|koktél|koktel|cocktail|spirits|pálinka|palinka|tap-?list|csapolt|happy|árlista|arlista|árlap|arlap|price/i;

/** A srcset legnagyobb képe (szélesség vagy sűrűség szerint). */
function largestFromSrcset(srcset) {
  let best = null;
  for (const part of (srcset ?? "").split(",")) {
    const [u, d = "1x"] = part.trim().split(/\s+/);
    if (!u) continue;
    const n = parseFloat(d) * (d.endsWith("x") ? 1000 : 1);
    if (!best || n > best.n) best = { u, n };
  }
  return best?.u ?? null;
}

const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(tag);
  return m ? m[2].trim() : null;
};

/**
 * Itallapnak tűnő képek egy oldalon: <img>, amelynek címkéjében (src, alt, class, title) itallapra utaló szó van,
 * és képfájlra mutató link (<a href="…jpg">), amelynek címe vagy szövege ilyen. Ital-képek előre, ismétlés nélkül,
 * legfeljebb `max` darab; logók, ikonok, közösségi képek kimaradnak.
 */
export function pickMenuImages(html, pageUrl, max = 6) {
  const found = [];
  const add = (raw, hint) => {
    if (!raw || raw.startsWith("data:")) return;
    let abs;
    try {
      abs = new URL(raw, pageUrl);
    } catch {
      return;
    }
    if (!/^https?:$/.test(abs.protocol)) return;
    abs.hash = "";
    const url = abs.toString();
    if (!IMG_EXT.test(abs.pathname) || IMG_SKIP.test(url)) return;
    if (!MENU_HINT.test(hint) || found.some((f) => f.url === url)) return;
    found.push({ url, drink: DRINK_HINT.test(hint) });
  };
  const img = /<img\b[^>]*>/gi;
  let m;
  while ((m = img.exec(html ?? ""))) {
    const tag = m[0];
    const src = largestFromSrcset(attr(tag, "srcset") ?? attr(tag, "data-srcset")) ?? attr(tag, "data-src") ?? attr(tag, "data-lazy-src") ?? attr(tag, "src");
    add(src, tag);
  }
  const a = /<a\b[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = a.exec(html ?? ""))) if (IMG_EXT.test(m[2])) add(m[2], `${m[2]} ${m[0].slice(0, 300)} ${htmlToText(m[3])}`);
  return [...found.filter((f) => f.drink), ...found.filter((f) => !f.drink)].slice(0, max).map((f) => f.url);
}
