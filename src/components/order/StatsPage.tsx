// Pult → Statisztika. Alap (a mai nap): mindenkinek. Haladó + korábbi időszakok + CSV: csak előfizetéssel –
// a hozzáférést a szerver dönti el (service: staffAdvancedStats / staffOrdersCsv). A demóban a csomag váltható.
import { useEffect, useMemo, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { usePerformBack } from "./nav";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { formatHuf } from "../../domain/order/money";
import { formatDuration } from "../../domain/order/fulfillment";
import { DEFAULT_TARGET_MS, startOfLocalDay, type AdvancedStats, type BasicDailyStats, type PeriodTotals } from "../../domain/order/stats";
import { staffAdvancedStats, staffDailyStats, staffOrdersCsv, staffSetDemoPlan } from "../../domain/order/service";
import type { VenuePlan } from "../../domain/order/types";

const STAFF = DEMO_STAFF;
const V = DEMO_VENUE.id;
const DAY = 24 * 3600_000;
const WEEKDAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const PERIODS = [
  { id: "7", label: "7 nap", days: 7 },
  { id: "30", label: "30 nap", days: 30 },
  { id: "90", label: "90 nap", days: 90 },
  { id: "365", label: "1 év", days: 365 },
] as const;

const dur = (ms?: number) => (ms === undefined ? "–" : formatDuration(ms));
const pct = (x?: number) => (x === undefined ? "–" : `${Math.round(x * 100)}%`);
const huf = (x?: number) => (x === undefined ? "–" : formatHuf(x));

function Delta({ cur, prev, lowerIsBetter, fmt }: { cur?: number; prev?: number; lowerIsBetter?: boolean; fmt: (x: number) => string }) {
  if (cur === undefined || prev === undefined || prev === 0) return null;
  const diff = cur - prev;
  if (diff === 0) return <span className="delta">= előző</span>;
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  return (
    <span className={`delta ${good ? "good" : "bad"}`}>
      {diff > 0 ? "▲" : "▼"} {fmt(Math.abs(diff))} az előző időszakhoz képest
    </span>
  );
}

export function StatsPage() {
  const { backend, version } = useBackend();
  const performBack = usePerformBack();
  const [daily, setDaily] = useState<{ stats: BasicDailyStats; plan: VenuePlan } | null>(null);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("30");
  const [targetMin, setTargetMin] = useState(DEFAULT_TARGET_MS / 60_000);
  const [adv, setAdv] = useState<AdvancedStats | "locked" | null>(null);
  const [samples, setSamples] = useState(backend.sampleCount());

  useEffect(() => {
    staffDailyStats(backend.deps, STAFF, V).then((r) => r.ok && setDaily(r.value));
  }, [backend, version]);

  const range = useMemo(() => {
    const days = PERIODS.find((p) => p.id === period)!.days;
    const to = startOfLocalDay(Date.now()) + DAY; // a mai nap végéig
    return { fromMs: to - days * DAY, toMs: to };
  }, [period, version]);

  useEffect(() => {
    staffAdvancedStats(backend.deps, STAFF, V, { ...range, targetMs: targetMin * 60_000 }).then((r) =>
      setAdv(r.ok ? r.value : r.error === "subscription_required" ? "locked" : null),
    );
  }, [backend, version, range, targetMin, daily?.plan]);

  const setPlan = async (p: VenuePlan) => {
    await staffSetDemoPlan(backend.deps, STAFF, V, p);
  };
  const downloadCsv = async () => {
    const r = await staffOrdersCsv(backend.deps, STAFF, V, range);
    if (!r.ok) return;
    const url = URL.createObjectURL(new Blob(["﻿" + r.value], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rendelesek-${new Date(range.fromMs).toISOString().slice(0, 10)}-${new Date(range.toMs - 1).toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const s = daily?.stats;
  const plan = daily?.plan ?? "basic";
  return (
    <>
      <TopBar title="Statisztika" sub={DEMO_VENUE.name} onBack={() => performBack(backAction({ name: "stats" }))} />
      <main className="wide stats-page">
        <div className="plan-switch card" role="group" aria-label="Csomag (demó)">
          <span className="muted small">Csomag (demó):</span>
          <button className={`chip ${plan === "basic" ? "on" : ""}`} aria-pressed={plan === "basic"} onClick={() => setPlan("basic")}>
            Alap
          </button>
          <button className={`chip ${plan === "pro" ? "on" : ""}`} aria-pressed={plan === "pro"} onClick={() => setPlan("pro")}>
            Előfizetett
          </button>
          <span className="muted small">Élesben a csomagot csak a szerver állítja – a böngészőből nem kapcsolható be.</span>
        </div>

        <section aria-label="Ma">
          <h2>Ma {s && <span className="muted small">· {s.day}</span>}</h2>
          <p className="muted small">Ingyenes – csak a mai nap, élőben. Az átfutási idő a fizetés igazolásától a „Kész” gombig tart.</p>
          {s && (
            <>
              <div className="stats">
                <Stat label="Fizetett rendelés" value={String(s.orders)} />
                <Stat label="Bevétel (visszatérítés után)" value={formatHuf(s.revenueHuf)} />
                <Stat label="Átlagos kosár" value={huf(s.avgBasketHuf)} />
                <Stat label="Borravaló" value={formatHuf(s.tipsHuf)} />
                <Stat label="Átlagos átfutás" value={dur(s.avgMs)} />
                <Stat label="Medián átfutás" value={dur(s.medianMs)} />
                <Stat label="Leglassabb" value={s.slowest ? `${dur(s.slowest.ms)} (#${s.slowest.pickupCode})` : "–"} />
                <Stat label="Folyamatban / legrégebben vár" value={`${s.inProgress} / ${dur(s.oldestWaitingMs)}`} />
                <Stat label="Elutasítva" value={String(s.rejected)} />
                <Stat label="Visszatérítve" value={`${s.refunds.count} db · ${formatHuf(s.refunds.huf)}`} />
                <Stat label="Platform-jutalék" value={formatHuf(s.commissionHuf)} />
              </div>
              <div className="card">
                <b>Ma a legtöbbet rendelt</b>
                {s.topItems.length ? (
                  <ol className="top-items">
                    {s.topItems.map((t) => (
                      <li key={t.name}>
                        {t.name} <span className="muted">· {t.qty} db</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted small">Ma még nincs rendelés.</p>
                )}
              </div>
            </>
          )}
        </section>

        <section aria-label="Haladó statisztika" className="adv">
          <h2>Haladó statisztika {plan !== "pro" && <span className="lock">🔒 Előfizetéssel</span>}</h2>
          {adv === "locked" || plan !== "pro" ? (
            <div className="card locked">
              <p>Előfizetéssel elérhető:</p>
              <ul>
                <li>korábbi napok, hetek, hónapok – összevetés az előző időszakkal</li>
                <li>csúcsidők: rendelések a hét napjai és órái szerint</li>
                <li>gyorsaság részletesen: várakozás, készítés, kihozatal, P90, célidő-teljesülés, lassulás forgalomban</li>
                <li>legjobban és legkevésbé fogyó tételek, akciók és kódok hatása, asztalonkénti forgalom</li>
                <li>vendégvélemények alakulása és összefüggése a gyorsasággal</li>
                <li>visszatérő vendégek aránya (álnevesítve)</li>
                <li>CSV-export a könyveléshez</li>
              </ul>
              <p className="muted small">Az adatok előfizetés nélkül is megmaradnak – előfizetéskor visszamenőleg is látszanak.</p>
            </div>
          ) : (
            adv && <Advanced adv={adv} period={period} setPeriod={setPeriod} targetMin={targetMin} setTargetMin={setTargetMin} onCsv={downloadCsv} />
          )}
        </section>

        <details className="card">
          <summary>
            <b>Demó-eszközök: minta-rendelések</b>
          </summary>
          <p className="muted small">
            Csak a kitalált „Demó Kocsma” helyhez: az elmúlt 30 napra generál minta-rendeléseket („minta-” azonosítóval), hogy a statisztika
            kipróbálható legyen. Valódi helyhez soha nem készül ilyen adat.
          </p>
          <div className="row wrap">
            <button className="btn" onClick={() => setSamples(backend.addSampleOrders())}>
              Minta-rendelések (30 nap)
            </button>
            <button className="btn ghost" disabled={!samples} onClick={() => (backend.clearSampleOrders(), setSamples(0))}>
              Minták törlése{samples ? ` (${samples})` : ""}
            </button>
          </div>
        </details>
      </main>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <b className="num">{value}</b>
    </div>
  );
}

function Advanced({ adv, period, setPeriod, targetMin, setTargetMin, onCsv }: {
  adv: AdvancedStats;
  period: string;
  setPeriod: (p: (typeof PERIODS)[number]["id"]) => void;
  targetMin: number;
  setTargetMin: (n: number) => void;
  onCsv: () => void;
}) {
  const t: PeriodTotals = adv.totals;
  const p: PeriodTotals = adv.previous;
  const maxHeat = Math.max(1, ...adv.heatmap.flat());
  const hours = Array.from({ length: 10 }, (_, i) => i + 14).concat([0, 1, 2]); // 14:00–02:59
  const maxDay = Math.max(1, ...adv.days.map((d) => d.orders));
  return (
    <>
      <div className="row wrap adv-controls">
        <div className="chips" role="group" aria-label="Időszak">
          {PERIODS.map((x) => (
            <button key={x.id} className={`chip ${period === x.id ? "on" : ""}`} aria-pressed={period === x.id} onClick={() => setPeriod(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <label className="small">
          Célidő:{" "}
          <input className="field mini-field" type="number" min={1} max={180} value={targetMin} onChange={(e) => setTargetMin(Math.min(180, Math.max(1, Number(e.target.value) || 10)))} /> perc
        </label>
        <button className="btn" onClick={onCsv}>
          ⬇ CSV-export
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="muted small">Rendelések</span>
          <b className="num">{t.orders}</b>
          <Delta cur={t.orders} prev={p.orders} fmt={(x) => String(x)} />
        </div>
        <div className="stat">
          <span className="muted small">Bevétel</span>
          <b className="num">{formatHuf(t.revenueHuf)}</b>
          <Delta cur={t.revenueHuf} prev={p.revenueHuf} fmt={formatHuf} />
        </div>
        <div className="stat">
          <span className="muted small">Átlagos átfutás</span>
          <b className="num">{dur(t.avgMs)}</b>
          <Delta cur={t.avgMs} prev={p.avgMs} lowerIsBetter fmt={formatDuration} />
        </div>
        <div className="stat">
          <span className="muted small">Átlagos kosár</span>
          <b className="num">{huf(t.avgBasketHuf)}</b>
          <Delta cur={t.avgBasketHuf} prev={p.avgBasketHuf} fmt={formatHuf} />
        </div>
      </div>

      <div className="adv-grid">
        <div className="card">
          <h3>Napi rendelésszám</h3>
          {adv.days.length ? (
            <div className="bars" role="img" aria-label="Napi rendelésszám oszlopdiagram">
              {adv.days.map((d) => (
                <div key={d.day} className="bar" title={`${d.day}: ${d.orders} rendelés, átlag ${dur(d.avgMs)}`}>
                  <span style={{ height: `${(d.orders / maxDay) * 100}%` }} />
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">Ebben az időszakban nincs rendelés.</p>
          )}
        </div>

        <div className="card">
          <h3>Csúcsidők (rendelések, 14–03 óra)</h3>
          <div className="heat" role="table" aria-label="Rendelések a hét napjai és órái szerint">
            <div className="heat-row head" role="row">
              <span />
              {hours.map((h) => (
                <span key={h} className="muted">
                  {h}
                </span>
              ))}
            </div>
            {adv.heatmap.map((row, wd) => (
              <div className="heat-row" role="row" key={wd}>
                <span className="muted">{WEEKDAYS[wd]}</span>
                {hours.map((h) => (
                  <span key={h} className="cell" title={`${WEEKDAYS[wd]} ${h}:00 – ${row[h]} rendelés`} style={{ opacity: row[h] ? 0.15 + (row[h] / maxHeat) * 0.85 : 0.06 }} />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>Gyorsaság részletesen</h3>
          <Row k="Várakozás az elfogadásig" v={dur(adv.phases.waitMs)} />
          <Row k="Készítés (elfogadás → Kész)" v={dur(adv.phases.prepMs)} />
          <Row k="Kihozatal (Kész → Kihozva)" v={dur(adv.phases.deliveryMs)} />
          <Row k="Medián átfutás" v={dur(t.medianMs)} />
          <Row k="A leglassabb 10% határa (P90)" v={dur(adv.p90Ms)} />
          <Row k={`Célidőn belül (${targetMin} perc)`} v={`${pct(adv.target.rate)} · ${adv.target.hit}/${adv.target.total}`} />
          <h4>Forgalomban</h4>
          {adv.load.map((l) => (
            <Row key={l.label} k={`${l.label} rendelés mellett`} v={l.count ? `${dur(l.avgMs)} (${l.count})` : "–"} />
          ))}
        </div>

        <div className="card">
          <h3>Termékek</h3>
          <h4>Legjobban fogy</h4>
          {adv.items.top.map((i) => (
            <Row key={i.name} k={i.name} v={`${i.qty} db · ${formatHuf(i.revenueHuf)}`} />
          ))}
          <h4>Legkevésbé fogy</h4>
          {adv.items.bottom.map((i) => (
            <Row key={i.name} k={i.name} v={`${i.qty} db`} />
          ))}
        </div>

        <div className="card">
          <h3>Akciók, kódok</h3>
          {adv.promos.codes.length ? adv.promos.codes.map((c) => <Row key={c.code} k={c.code} v={`${c.uses}× · −${formatHuf(c.discountHuf)}`} />) : <p className="muted small">Nem volt beváltott kód.</p>}
          <Row k="Átlagos kosár kóddal" v={huf(adv.promos.avgBasketWithHuf)} />
          <Row k="Átlagos kosár kód nélkül" v={huf(adv.promos.avgBasketWithoutHuf)} />
          <h3 style={{ marginTop: 14 }}>Asztalok</h3>
          {adv.tables.map((x) => (
            <Row key={x.label} k={x.label} v={`${x.orders} rendelés · ${formatHuf(x.revenueHuf)}`} />
          ))}
        </div>

        <div className="card">
          <h3>Vendégek</h3>
          <Row k="Visszatérő vendégek aránya (rendelések)" v={`${pct(adv.returning.rate)} · ${adv.returning.returningOrders}/${adv.returning.orders}`} />
          <Row k="Különböző vendégek / ebből visszatérő" v={`${adv.returning.guests} / ${adv.returning.returningGuests}`} />
          <p className="muted small">Álnevesítve: a vendég böngészőjének véletlen azonosítója a hellyel együtt lenyomatolva – név, e-mail nélkül.</p>
          <h4>Vélemények</h4>
          <Row k={`Célidőn belüli rendelések után`} v={adv.feedback.fast.count ? `★ ${adv.feedback.fast.avgStars} (${adv.feedback.fast.count})` : "–"} />
          <Row k={`Lassabb rendelések után`} v={adv.feedback.slow.count ? `★ ${adv.feedback.slow.avgStars} (${adv.feedback.slow.count})` : "–"} />
          {adv.feedback.days.length === 0 && <p className="muted small">Ebben az időszakban nem érkezett vélemény.</p>}
        </div>
      </div>
    </>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="row spread kv">
    <span>{k}</span>
    <b className="num">{v}</b>
  </div>
);
