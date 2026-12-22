// Service worker – a telepíthető app (PWA) offline működéséhez. A build (vite.config.ts, „hhd-sw” bővítmény)
// esbuilddel külön fájlba (sw.js) fordítja, és beírja a verziót meg az előre letöltendő fájlok listáját.
// A szabályok tiszta függvényekben vannak (src/domain/pwaCache.ts, tesztelve).
import {
  MAP_CACHE,
  MAP_CACHE_MAX_ENTRIES,
  RUNTIME_CACHE,
  cacheRule,
  parseByteRange,
  precacheName,
  rangeCacheKey,
  staleCaches,
} from "./domain/pwaCache";

declare const __PRECACHE__: string[];
declare const __VERSION__: string;

// a DOM-os típusokkal együtt fordul, ezért a worker-típusokat nem húzzuk be
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sw = self as any;
const CACHE = precacheName(__VERSION__);
const PRECACHED = new Set(__PRECACHE__);
const abs = (rel: string) => new URL(rel, sw.registration.scope).toString();

sw.addEventListener("install", (e: any) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(__PRECACHE__.map((p) => new Request(abs(p), { cache: "reload" })))),
  );
});

sw.addEventListener("activate", (e: any) => {
  e.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(staleCaches(names, __VERSION__).map((n) => caches.delete(n)));
      await sw.clients.claim();
    })(),
  );
});

// az app „Frissítés” gombja küldi: az új verzió azonnal átveszi az irányítást
sw.addEventListener("message", (e: any) => {
  if (e.data && e.data.type === "SKIP_WAITING") sw.skipWaiting();
});

let putsSinceTrim = 0;
async function trimMapCache(): Promise<void> {
  const c = await caches.open(MAP_CACHE);
  const keys = await c.keys();
  const extra = keys.length - MAP_CACHE_MAX_ENTRIES;
  for (let i = 0; i < extra; i++) await c.delete(keys[i]); // a legrégebbiek
}

/** Térkép-tartomány: hálózat először (mindig a friss térkép), offline a már letöltött részek. */
async function mapRange(req: Request): Promise<Response> {
  const range = req.headers.get("range") ?? "";
  const key = rangeCacheKey(req.url, range);
  const cache = await caches.open(MAP_CACHE);
  try {
    const res = await fetch(req);
    if (res.status === 206 && parseByteRange(range)) {
      const body = await res.clone().arrayBuffer();
      const headers = new Headers({ "Content-Type": res.headers.get("Content-Type") ?? "application/octet-stream" });
      const cr = res.headers.get("Content-Range");
      if (cr) headers.set("X-Content-Range", cr);
      const etag = res.headers.get("ETag");
      if (etag) headers.set("X-ETag", etag);
      await cache.put(key, new Response(body, { status: 200, headers }));
      if (++putsSinceTrim >= 100) {
        putsSinceTrim = 0;
        trimMapCache().catch(() => undefined);
      }
    }
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (!hit) throw err;
    const headers = new Headers({ "Content-Type": hit.headers.get("Content-Type") ?? "application/octet-stream" });
    const cr = hit.headers.get("X-Content-Range");
    if (cr) headers.set("Content-Range", cr);
    const etag = hit.headers.get("X-ETag");
    if (etag) headers.set("ETag", etag);
    return new Response(await hit.arrayBuffer(), { status: 206, headers });
  }
}

sw.addEventListener("fetch", (e: any) => {
  const req: Request = e.request;
  const rule = cacheRule(
    { url: req.url, method: req.method, mode: req.mode, hasRange: req.headers.has("range") },
    sw.registration.scope,
    PRECACHED,
  );
  if (rule === "bypass") return;
  if (rule === "map-range") {
    e.respondWith(mapRange(req));
    return;
  }
  if (rule === "navigate") {
    // hálózat először (friss index.html), offline a letöltött app
    e.respondWith(
      fetch(req).catch(async () => (await caches.match(abs("index.html"), { ignoreVary: true })) ?? Response.error()),
    );
    return;
  }
  if (rule === "precache") {
    e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(req)));
    return;
  }
  // runtime: hely-ikonok – első betöltéskor elmentve
  e.respondWith(
    (async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone()).catch(() => undefined);
      return res;
    })(),
  );
});
