// Böngészős DEMÓ-háttér: a szerveroldali logika (domain/service) itt a böngészőben fut, memóriabeli
// adatbázissal és Barion-szimulátorral. Élesben ugyanezt a Cloud Functions futtatja Firestore-ral és a
// valódi Barionnal – a kliens ott csak a függvényeket hívja, és semmit nem igazolhat magának.
import type { Deps } from "../../domain/order/service";
import type { VenueImage } from "../../domain/order/types";
import { DEMO_COUPONS, DEMO_MENU, DEMO_VENUE, demoTables } from "./demoSeed";
import { emptyFakeBarion, fakeBarion, type FakeBarionData } from "./fakeBarion";
import { emptyData, memoryStore, upgradeData, type MemoryData } from "./memoryStore";
import { webCrypto } from "./webCrypto";
import { generateDemoSamples, isSampleOrder } from "./demoSamples";

const KEY = "sas.demo.v1";
const IMG_PREFIX = "sas.img.";
const GUEST_KEYS = "sas.guestKeys.v1";
/** A demó kuponok egyszer kerülnek a (régebbi) mentett demóba is – ha a kocsmáros törli őket, nem jönnek vissza. */
const COUPONS_SEEDED = "sas.demoCoupons.v1";

interface Saved {
  data: MemoryData;
  barion: FakeBarionData;
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/** A képek (data: URL) külön kulcson vannak, hogy a gyakori mentések kicsik maradjanak. */
function withImages(s: Saved): Saved {
  s.data = upgradeData(s.data);
  s.data.images = s.data.images.map((i) => ({ ...i, src: i.src || safeGet(IMG_PREFIX + i.id) || "" }));
  return s;
}

function load(): Saved | null {
  const raw = safeGet(KEY);
  if (!raw) return null;
  try {
    return withImages(JSON.parse(raw) as Saved);
  } catch {
    return null;
  }
}

async function seed(): Promise<Saved> {
  const data = emptyData();
  data.venues.push({ ...DEMO_VENUE });
  data.menu.push(...DEMO_MENU.map((m) => ({ ...m })));
  data.tables.push(...(await demoTables(webCrypto.sha256Hex)));
  data.codes.push(...DEMO_COUPONS.map((c) => ({ ...c })));
  return { data, barion: emptyFakeBarion() };
}

type Listener = () => void;

export interface DemoBackend {
  deps: Deps;
  store: ReturnType<typeof memoryStore>;
  barion: ReturnType<typeof fakeBarion>;
  /** Igaz, ha a böngésző tárhelye megtelt (sok kép) – a demó memóriában fut tovább, de nem menti. */
  storageFull: boolean;
  subscribe(l: Listener): () => void;
  reset(): Promise<void>;
  rememberGuestKey(orderId: string, guestKey: string): void;
  guestKey(orderId: string): string | null;
  /** Csak a kitalált demó helyhez: minta-rendelések az elmúlt 30 napra (statisztika kipróbálásához). */
  addSampleOrders(): number;
  clearSampleOrders(): number;
  sampleCount(): number;
}

export async function createDemoBackend(): Promise<DemoBackend> {
  let saved = load() ?? (await seed());
  if (!safeGet(COUPONS_SEEDED)) {
    for (const c of DEMO_COUPONS) if (!saved.data.codes.some((x) => x.id === c.id || x.code === c.code)) saved.data.codes.push({ ...c });
    try {
      localStorage.setItem(COUPONS_SEEDED, "1");
    } catch {
      /* tiltott tár */
    }
  }
  const listeners = new Set<Listener>();
  const notify = () => listeners.forEach((l) => l());
  let storageFull = false;
  const writtenImages = new Set(saved.data.images.map((i) => i.id));

  const persist = () => {
    try {
      // új képek külön kulcsra, törölt képek kulcsa törlődik
      const ids = new Set(saved.data.images.map((i) => i.id));
      for (const i of saved.data.images)
        if (!writtenImages.has(i.id) && i.src) {
          localStorage.setItem(IMG_PREFIX + i.id, i.src);
          writtenImages.add(i.id);
        }
      for (const id of [...writtenImages])
        if (!ids.has(id)) {
          localStorage.removeItem(IMG_PREFIX + id);
          writtenImages.delete(id);
        }
      const slim: Saved = { ...saved, data: { ...saved.data, images: saved.data.images.map((i): VenueImage => ({ ...i, src: "" })) } };
      localStorage.setItem(KEY, JSON.stringify(slim));
      storageFull = false;
    } catch {
      storageFull = true; // betelt / tiltott tár: a demó memóriában fut tovább
    }
    notify();
  };

  const build = () => {
    const store = memoryStore(saved.data, persist);
    const barion = fakeBarion(saved.barion, "#/barion-szimulator/", persist);
    const deps: Deps = {
      store,
      barion,
      crypto: webCrypto,
      now: () => Date.now(),
      config: {
        platformPayee: "platform@example.invalid",
        redirectBaseUrl: `${location.origin}${location.pathname}#/rendeles`,
        callbackUrl: "demo://callback",
      },
    };
    return { store, barion, deps };
  };
  let parts = build();

  const backend: DemoBackend = {
    get deps() {
      return parts.deps;
    },
    get store() {
      return parts.store;
    },
    get barion() {
      return parts.barion;
    },
    get storageFull() {
      return storageFull;
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    async reset() {
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith("sas.")) localStorage.removeItem(k);
        sessionStorage.clear();
      } catch {
        /* nincs tár */
      }
      writtenImages.clear();
      saved = await seed();
      parts = build();
      persist();
    },
    addSampleOrders() {
      const venue = saved.data.venues.find((v) => v.id === DEMO_VENUE.id && v.demo);
      if (!venue) return 0;
      saved.data.orders = saved.data.orders.filter((o) => !isSampleOrder(o));
      const samples = generateDemoSamples(venue, saved.data.menu, saved.data.tables, Date.now());
      saved.data.orders.push(...samples);
      persist();
      return samples.length;
    },
    clearSampleOrders() {
      const before = saved.data.orders.length;
      saved.data.orders = saved.data.orders.filter((o) => !isSampleOrder(o));
      persist();
      return before - saved.data.orders.length;
    },
    sampleCount() {
      return saved.data.orders.filter(isSampleOrder).length;
    },
    rememberGuestKey(orderId, guestKey) {
      try {
        const m = JSON.parse(localStorage.getItem(GUEST_KEYS) ?? "{}") as Record<string, string>;
        m[orderId] = guestKey;
        localStorage.setItem(GUEST_KEYS, JSON.stringify(m));
      } catch {
        /* nincs tár */
      }
    },
    guestKey(orderId) {
      try {
        return (JSON.parse(localStorage.getItem(GUEST_KEYS) ?? "{}") as Record<string, string>)[orderId] ?? null;
      } catch {
        return null;
      }
    },
  };

  // több fül (vendég-telefon + pult) szinkronja: a pult mentése után a vendég étlapja azonnal frissül
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      saved = withImages(JSON.parse(e.newValue) as Saved);
      for (const i of saved.data.images) writtenImages.add(i.id);
      parts = build();
      notify();
    } catch {
      /* sérült adat: kihagyjuk */
    }
  });
  return backend;
}
