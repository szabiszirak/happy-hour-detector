// Pult → Statisztika. Alap (a mai nap): mindenkinek. Haladó + korábbi időszakok + CSV: csak előfizetéssel –
// a hozzáférést a szerver dönti el (service: staffAdvancedStats / staffOrdersCsv). A demóban a csomag váltható.
import { getLang, t as tr, huf as fmtHuf } from "../../i18n";
import { useEffect, useMemo, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { usePerformBack } from "./nav";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { formatDuration } from "../../domain/order/fulfillment";
import { DEFAULT_TARGET_MS, startOfLocalDay, type AdvancedStats, type BasicDailyStats, type PeriodTotals } from "../../domain/order/stats";
import { staffAdvancedStats, staffDailyStats, staffOrdersCsv, staffSetDemoPlan } from "../../domain/order/service";
import type { VenuePlan } from "../../domain/order/types";

const STAFF = DEMO_STAFF;
const V = DEMO_VENUE.id;
const DAY = 24 * 3600_000;
const WEEKDAYS_HU = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const WEEKDAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekday = (i: number) => (getLang() === "en" ? WEEKDAYS_EN : WEEKDAYS_HU)[i];
const PERIODS = [
  { id: "7", label: "7 nap", days: 7 },
  { id: "30", label: "30 nap", days: 30 },
  { id: "90", label: "90 nap", days: 90 },
  { id: "365", label: "1 év", days: 365 },
] as const;

const dur = (ms?: number) => (ms === undefined ? "–" : formatDuration(ms));
const pct = (x?: number) => (x === undefined ? "–" : `${Math.round(x * 100)}%`);
const huf = (x?: number) => (x === undefined ? "–" : fmtHuf(x));

function Delta({ cur, prev, lowerIsBetter, fmt }: { cur?: number; prev?: number; lowerIsBetter?: boolean; fmt: (x: number) => string }) {
  if (cur === undefined || prev === undefined || prev === 0) return null;
  const diff = cur - prev;
  if (diff === 0) return <span className="delta">{tr("= előző")}</span>;
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  return (
    <span className={`delta ${good ? "good" : "bad"}`}>
      {diff > 0 ? "▲" : "▼"} {fmt(Math.abs(diff))}{" "}{tr("az előző időszakhoz képest")}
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
      <TopBar title={tr("Statisztika")} sub={DEMO_VENUE.name} onBack={() => performBack(backAction({ name: "stats" }))} />
      <main className="wide stats-page">
        <div className="plan-switch card" role="group" aria-label={tr("Csomag (demó)")}>
          <span className="muted small">{tr("Csomag (demó):")}</span>
          <button className={`chip ${plan === "basic" ? "on" : ""}`} aria-pressed={plan === "basic"} onClick={() => setPlan("basic")}>
            {tr("Alap")}
          </button>
          <button className={`chip ${plan === "pro" ? "on" : ""}`} aria-pressed={plan === "pro"} onClick={() => setPlan("pro")}>
            {tr("Előfizetett")}
          </button>
          <span className="muted small">{tr("Élesben a csomagot csak a szerver állítja – a böngészőből nem kapcsolható be.")}</span>
        </div>

        <section aria-label={tr("Ma")}>
          <h2>{tr("Ma")}{" "}{s && <span className="muted small">· {s.day}</span>}</h2>
          <p className="muted small">{tr("Ingyenes – csak a mai nap, élőben. Az átfutási idő a fizetés igazolásától a „Kész” gombig tart.")}</p>
          {s && (
            <>
              <div className="stats">
                <Stat label={tr("Fizetett rendelés")} value={String(s.orders)} />
                <Stat label={tr("Bevétel (visszatérítés után)")} value={huf(s.revenueHuf)} />
                <Stat label={tr("Átlagos kosár")} value={huf(s.avgBasketHuf)} />
                <Stat label={tr("Borravaló")} value={huf(s.tipsHuf)} />
                <Stat label={tr("Átlagos átfutás")} value={dur(s.avgMs)} />
                <Stat label={tr("Medián átfutás")} value={dur(s.medianMs)} />
                <Stat label={tr("Leglassabb")} value={s.slowest ? `${dur(s.slowest.ms)} (#${s.slowest.pickupCode})` : "–"} />
                <Stat label={tr("Folyamatban / legrégebben vár")} value={`${s.inProgress} / ${dur(s.oldestWaitingMs)}`} />
                <Stat label={tr("Elutasítva")} value={String(s.rejected)} />
                <Stat label={tr("Visszatérítve")} value={`${s.refunds.count} db · ${huf(s.refunds.huf)}`} />
                <Stat label={tr("Platform-jutalék")} value={huf(s.commissionHuf)} />
              </div>
              <div className="card">
                <b>{tr("Ma a legtöbbet rendelt")}</b>
                {s.topItems.length ? (
                  <ol className="top-items">
                    {s.topItems.map((t) => (
                      <li key={t.name}>
                        {t.name} <span className="muted">· {t.qty}{" "}{tr("db")}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted small">{tr("Ma még nincs rendelés.")}</p>
                )}
              </div>
            </>
          )}
        </section>

        <section aria-label={tr("Haladó statisztika")} className="adv">
          <h2>{tr("Haladó statisztika")}{" "}{plan !== "pro" && <span className="lock">{tr("🔒 Előfizetéssel")}</span>}</h2>
          {adv === "locked" || plan !== "pro" ? (
            <div className="card locked">
              <p>{tr("Előfizetéssel elérhető:")}</p>
              <ul>
                <li>{tr("korábbi napok, hetek, hónapok – összevetés az előző időszakkal")}</li>
                <li>{tr("csúcsidők: rendelések a hét napjai és órái szerint")}</li>
                <li>{tr("gyorsaság részletesen: várakozás, készítés, kihozatal, P90, célidő-teljesülés, lassulás forgalomban")}</li>
                <li>{tr("legjobban és legkevésbé fogyó tételek, akciók és kódok hatása, asztalonkénti forgalom")}</li>
                <li>{tr("vendégvélemények alakulása és összefüggése a gyorsasággal")}</li>
                <li>{tr("visszatérő vendégek száma")}</li>
                <li>{tr("CSV-export a könyveléshez")}</li>
              </ul>
              <p className="muted small">{tr("Az adatok előfizetés nélkül is megmaradnak – előfizetéskor visszamenőleg is látszanak.")}</p>
            </div>
          ) : (
            adv && <Advanced adv={adv} period={period} setPeriod={setPeriod} targetMin={targetMin} setTargetMin={setTargetMin} onCsv={downloadCsv} />
          )}
        </section>

        <details className="card">
          <summary>
            <b>{tr("Demó-eszközök: minta-rendelések")}</b>
          </summary>
          <p className="muted small">
            {tr("Csak a kitalált „Demó Kocsma” helyhez: az elmúlt 30 napra generál minta-rendeléseket („minta-” azonosítóval), hogy a statisztika kipróbálható legyen. Valódi helyhez soha nem készül ilyen adat.")}
          </p>
          <div className="row wrap">
            <button className="btn" onClick={() => setSamples(backend.addSampleOrders())}>
              {tr("Minta-rendelések (30 nap)")}
            </button>
            <button className="btn ghost" disabled={!samples} onClick={() => (backend.clearSampleOrders(), setSamples(0))}>
              {tr("Minták törlése")}{samples ? ` (${samples})` : ""}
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
        <div className="chips" role="group" aria-label={tr("Időszak")}>
          {PERIODS.map((x) => (
            <button key={x.id} className={`chip ${period === x.id ? "on" : ""}`} aria-pressed={period === x.id} onClick={() => setPeriod(x.id)}>
              {tr(x.label)}
            </button>
          ))}
        </div>
        <label className="small">
          {tr("Célidő:")}{" "}
          <input className="field mini-field" type="number" min={1} max={180} value={targetMin} onChange={(e) => setTargetMin(Math.min(180, Math.max(1, Number(e.target.value) || 10)))} />{" "}{tr("perc")}
        </label>
        <button className="btn" onClick={onCsv}>
          {tr("⬇ CSV-export")}
        </button>
      </div>

      <div className="stats">
        <div className="stat">
          <span className="muted small">{tr("Rendelések")}</span>
          <b className="num">{t.orders}</b>
          <Delta cur={t.orders} prev={p.orders} fmt={(x) => String(x)} />
        </div>
        <div className="stat">
          <span className="muted small">{tr("Bevétel")}</span>
          <b className="num">{huf(t.revenueHuf)}</b>
          <Delta cur={t.revenueHuf} prev={p.revenueHuf} fmt={fmtHuf} />
        </div>
        <div className="stat">
          <span className="muted small">{tr("Átlagos átfutás")}</span>
          <b className="num">{dur(t.avgMs)}</b>
          <Delta cur={t.avgMs} prev={p.avgMs} lowerIsBetter fmt={formatDuration} />
        </div>
        <div className="stat">
          <span className="muted small">{tr("Átlagos kosár")}</span>
          <b className="num">{huf(t.avgBasketHuf)}</b>
          <Delta cur={t.avgBasketHuf} prev={p.avgBasketHuf} fmt={fmtHuf} />
        </div>
      </div>

      <div className="adv-grid">
        <div className="card">
          <h3>{tr("Napi rendelésszám")}</h3>
          {adv.days.length ? (
            <div className="bars" role="img" aria-label={tr("Napi rendelésszám oszlopdiagram")}>
              {adv.days.map((d) => (
                <div key={d.day} className="bar" title={tr("{day}: {orders} rendelés, átlag {p2}", { day: d.day, orders: d.orders, p2: dur(d.avgMs) })}>
                  <span style={{ height: `${(d.orders / maxDay) * 100}%` }} />
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">{tr("Ebben az időszakban nincs rendelés.")}</p>
          )}
        </div>

        <div className="card">
          <h3>{tr("Csúcsidők (rendelések, 14–03 óra)")}</h3>
          <div className="heat" role="table" aria-label={tr("Rendelések a hét napjai és órái szerint")}>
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
                <span className="muted">{weekday(wd)}</span>
                {hours.map((h) => (
                  <span key={h} className="cell" title={tr("{p0} {h}:00 – {p2} rendelés", { p0: weekday(wd), h, p2: row[h] })} style={{ opacity: row[h] ? 0.15 + (row[h] / maxHeat) * 0.85 : 0.06 }} />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3>{tr("Gyorsaság részletesen")}</h3>
          <Row k={tr("Várakozás az elfogadásig")} v={dur(adv.phases.waitMs)} />
          <Row k={tr("Készítés (elfogadás → Kész)")} v={dur(adv.phases.prepMs)} />
          <Row k={tr("Kihozatal (Kész → Kihozva)")} v={dur(adv.phases.deliveryMs)} />
          <Row k={tr("Medián átfutás")} v={dur(t.medianMs)} />
          <Row k={tr("A leglassabb 10% határa (P90)")} v={dur(adv.p90Ms)} />
          <Row k={tr("Célidőn belül ({targetMin} perc)", { targetMin })} v={`${pct(adv.target.rate)} · ${adv.target.hit}/${adv.target.total}`} />
          <h4>{tr("Forgalomban")}</h4>
          {adv.load.map((l) => (
            <Row key={l.label} k={tr("{label} rendelés mellett", { label: l.label })} v={l.count ? `${dur(l.avgMs)} (${l.count})` : "–"} />
          ))}
        </div>

        <div className="card">
          <h3>{tr("Termékek")}</h3>
          <h4>{tr("Legjobban fogy")}</h4>
          {adv.items.top.map((i) => (
            <Row key={i.name} k={i.name} v={`${i.qty} db · ${huf(i.revenueHuf)}`} />
          ))}
          <h4>{tr("Legkevésbé fogy")}</h4>
          {adv.items.bottom.map((i) => (
            <Row key={i.name} k={i.name} v={`${i.qty} db`} />
          ))}
        </div>

        <div className="card">
          <h3>{tr("Akciók, kódok")}</h3>
          {adv.promos.codes.length ? adv.promos.codes.map((c) => <Row key={c.code} k={c.code} v={`${c.uses}× · −${huf(c.discountHuf)}`} />) : <p className="muted small">{tr("Nem volt beváltott kód.")}</p>}
          <Row k={tr("Átlagos kosár kóddal")} v={huf(adv.promos.avgBasketWithHuf)} />
          <Row k={tr("Átlagos kosár kód nélkül")} v={huf(adv.promos.avgBasketWithoutHuf)} />
          <h3 style={{ marginTop: 14 }}>{tr("Asztalok")}</h3>
          {adv.tables.map((x) => (
            <Row key={x.label} k={tr(x.label)} v={tr("{orders} rendelés · {p1}", { orders: x.orders, p1: huf(x.revenueHuf) })} />
          ))}
        </div>

        <div className="card">
          <h3>{tr("Vendégek")}</h3>
          <Row k={tr("Visszatérő vendégek")} v={tr("{returningGuests} fő", { returningGuests: adv.returning.returningGuests })} />
          <h4>{tr("Vélemények")}</h4>
          <Row k={tr("Célidőn belüli rendelések után")} v={adv.feedback.fast.count ? `★ ${adv.feedback.fast.avgStars} (${adv.feedback.fast.count})` : "–"} />
          <Row k={tr("Lassabb rendelések után")} v={adv.feedback.slow.count ? `★ ${adv.feedback.slow.avgStars} (${adv.feedback.slow.count})` : "–"} />
          {adv.feedback.days.length === 0 && <p className="muted small">{tr("Ebben az időszakban nem érkezett vélemény.")}</p>}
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
