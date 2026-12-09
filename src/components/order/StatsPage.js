import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
import { DEFAULT_TARGET_MS, startOfLocalDay } from "../../domain/order/stats";
import { staffAdvancedStats, staffDailyStats, staffOrdersCsv, staffSetDemoPlan } from "../../domain/order/service";
const STAFF = DEMO_STAFF;
const V = DEMO_VENUE.id;
const DAY = 24 * 3600000;
const WEEKDAYS_HU = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const WEEKDAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const weekday = (i) => (getLang() === "en" ? WEEKDAYS_EN : WEEKDAYS_HU)[i];
const PERIODS = [
    { id: "7", label: "7 nap", days: 7 },
    { id: "30", label: "30 nap", days: 30 },
    { id: "90", label: "90 nap", days: 90 },
    { id: "365", label: "1 év", days: 365 },
];
const dur = (ms) => (ms === undefined ? "–" : formatDuration(ms));
const pct = (x) => (x === undefined ? "–" : `${Math.round(x * 100)}%`);
const huf = (x) => (x === undefined ? "–" : fmtHuf(x));
function Delta({ cur, prev, lowerIsBetter, fmt }) {
    if (cur === undefined || prev === undefined || prev === 0)
        return null;
    const diff = cur - prev;
    if (diff === 0)
        return _jsx("span", { className: "delta", children: tr("= előző") });
    const good = lowerIsBetter ? diff < 0 : diff > 0;
    return (_jsxs("span", { className: `delta ${good ? "good" : "bad"}`, children: [diff > 0 ? "▲" : "▼", " ", fmt(Math.abs(diff)), " ", tr("az előző időszakhoz képest")] }));
}
export function StatsPage() {
    const { backend, version } = useBackend();
    const performBack = usePerformBack();
    const [daily, setDaily] = useState(null);
    const [period, setPeriod] = useState("30");
    const [targetMin, setTargetMin] = useState(DEFAULT_TARGET_MS / 60000);
    const [adv, setAdv] = useState(null);
    const [samples, setSamples] = useState(backend.sampleCount());
    useEffect(() => {
        staffDailyStats(backend.deps, STAFF, V).then((r) => r.ok && setDaily(r.value));
    }, [backend, version]);
    const range = useMemo(() => {
        const days = PERIODS.find((p) => p.id === period).days;
        const to = startOfLocalDay(Date.now()) + DAY; // a mai nap végéig
        return { fromMs: to - days * DAY, toMs: to };
    }, [period, version]);
    useEffect(() => {
        staffAdvancedStats(backend.deps, STAFF, V, { ...range, targetMs: targetMin * 60000 }).then((r) => setAdv(r.ok ? r.value : r.error === "subscription_required" ? "locked" : null));
    }, [backend, version, range, targetMin, daily?.plan]);
    const setPlan = async (p) => {
        await staffSetDemoPlan(backend.deps, STAFF, V, p);
    };
    const downloadCsv = async () => {
        const r = await staffOrdersCsv(backend.deps, STAFF, V, range);
        if (!r.ok)
            return;
        const url = URL.createObjectURL(new Blob(["﻿" + r.value], { type: "text/csv;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `rendelesek-${new Date(range.fromMs).toISOString().slice(0, 10)}-${new Date(range.toMs - 1).toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    const s = daily?.stats;
    const plan = daily?.plan ?? "basic";
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: tr("Statisztika"), sub: DEMO_VENUE.name, onBack: () => performBack(backAction({ name: "stats" })) }), _jsxs("main", { className: "wide stats-page", children: [_jsxs("div", { className: "plan-switch card", role: "group", "aria-label": tr("Csomag (demó)"), children: [_jsx("span", { className: "muted small", children: tr("Csomag (demó):") }), _jsx("button", { className: `chip ${plan === "basic" ? "on" : ""}`, "aria-pressed": plan === "basic", onClick: () => setPlan("basic"), children: tr("Alap") }), _jsx("button", { className: `chip ${plan === "pro" ? "on" : ""}`, "aria-pressed": plan === "pro", onClick: () => setPlan("pro"), children: tr("Előfizetett") }), _jsx("span", { className: "muted small", children: tr("Élesben a csomagot csak a szerver állítja – a böngészőből nem kapcsolható be.") })] }), _jsxs("section", { "aria-label": tr("Ma"), children: [_jsxs("h2", { children: [tr("Ma"), " ", s && _jsxs("span", { className: "muted small", children: ["\u00B7 ", s.day] })] }), _jsx("p", { className: "muted small", children: tr("Ingyenes – csak a mai nap, élőben. Az átfutási idő a fizetés igazolásától a „Kész” gombig tart.") }), s && (_jsxs(_Fragment, { children: [_jsxs("div", { className: "stats", children: [_jsx(Stat, { label: tr("Fizetett rendelés"), value: String(s.orders) }), _jsx(Stat, { label: tr("Bevétel (visszatérítés után)"), value: huf(s.revenueHuf) }), _jsx(Stat, { label: tr("Átlagos kosár"), value: huf(s.avgBasketHuf) }), _jsx(Stat, { label: tr("Borravaló"), value: huf(s.tipsHuf) }), _jsx(Stat, { label: tr("Átlagos átfutás"), value: dur(s.avgMs) }), _jsx(Stat, { label: tr("Medián átfutás"), value: dur(s.medianMs) }), _jsx(Stat, { label: tr("Leglassabb"), value: s.slowest ? `${dur(s.slowest.ms)} (#${s.slowest.pickupCode})` : "–" }), _jsx(Stat, { label: tr("Folyamatban / legrégebben vár"), value: `${s.inProgress} / ${dur(s.oldestWaitingMs)}` }), _jsx(Stat, { label: tr("Elutasítva"), value: String(s.rejected) }), _jsx(Stat, { label: tr("Visszatérítve"), value: `${s.refunds.count} db · ${huf(s.refunds.huf)}` }), _jsx(Stat, { label: tr("Platform-jutalék"), value: huf(s.commissionHuf) })] }), _jsxs("div", { className: "card", children: [_jsx("b", { children: tr("Ma a legtöbbet rendelt") }), s.topItems.length ? (_jsx("ol", { className: "top-items", children: s.topItems.map((t) => (_jsxs("li", { children: [t.name, " ", _jsxs("span", { className: "muted", children: ["\u00B7 ", t.qty, " ", tr("db")] })] }, t.name))) })) : (_jsx("p", { className: "muted small", children: tr("Ma még nincs rendelés.") }))] })] }))] }), _jsxs("section", { "aria-label": tr("Haladó statisztika"), className: "adv", children: [_jsxs("h2", { children: [tr("Haladó statisztika"), " ", plan !== "pro" && _jsx("span", { className: "lock", children: tr("🔒 Előfizetéssel") })] }), adv === "locked" || plan !== "pro" ? (_jsxs("div", { className: "card locked", children: [_jsx("p", { children: tr("Előfizetéssel elérhető:") }), _jsxs("ul", { children: [_jsx("li", { children: tr("korábbi napok, hetek, hónapok – összevetés az előző időszakkal") }), _jsx("li", { children: tr("csúcsidők: rendelések a hét napjai és órái szerint") }), _jsx("li", { children: tr("gyorsaság részletesen: várakozás, készítés, kihozatal, P90, célidő-teljesülés, lassulás forgalomban") }), _jsx("li", { children: tr("legjobban és legkevésbé fogyó tételek, akciók és kódok hatása, asztalonkénti forgalom") }), _jsx("li", { children: tr("vendégvélemények alakulása és összefüggése a gyorsasággal") }), _jsx("li", { children: tr("visszatérő vendégek száma") }), _jsx("li", { children: tr("CSV-export a könyveléshez") })] }), _jsx("p", { className: "muted small", children: tr("Az adatok előfizetés nélkül is megmaradnak – előfizetéskor visszamenőleg is látszanak.") })] })) : (adv && _jsx(Advanced, { adv: adv, period: period, setPeriod: setPeriod, targetMin: targetMin, setTargetMin: setTargetMin, onCsv: downloadCsv }))] }), _jsxs("details", { className: "card", children: [_jsx("summary", { children: _jsx("b", { children: tr("Demó-eszközök: minta-rendelések") }) }), _jsx("p", { className: "muted small", children: tr("Csak a kitalált „Demó Kocsma” helyhez: az elmúlt 30 napra generál minta-rendeléseket („minta-” azonosítóval), hogy a statisztika kipróbálható legyen. Valódi helyhez soha nem készül ilyen adat.") }), _jsxs("div", { className: "row wrap", children: [_jsx("button", { className: "btn", onClick: () => setSamples(backend.addSampleOrders()), children: tr("Minta-rendelések (30 nap)") }), _jsxs("button", { className: "btn ghost", disabled: !samples, onClick: () => (backend.clearSampleOrders(), setSamples(0)), children: [tr("Minták törlése"), samples ? ` (${samples})` : ""] })] })] })] })] }));
}
function Stat({ label, value }) {
    return (_jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: label }), _jsx("b", { className: "num", children: value })] }));
}
function Advanced({ adv, period, setPeriod, targetMin, setTargetMin, onCsv }) {
    const t = adv.totals;
    const p = adv.previous;
    const maxHeat = Math.max(1, ...adv.heatmap.flat());
    const hours = Array.from({ length: 10 }, (_, i) => i + 14).concat([0, 1, 2]); // 14:00–02:59
    const maxDay = Math.max(1, ...adv.days.map((d) => d.orders));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "row wrap adv-controls", children: [_jsx("div", { className: "chips", role: "group", "aria-label": tr("Időszak"), children: PERIODS.map((x) => (_jsx("button", { className: `chip ${period === x.id ? "on" : ""}`, "aria-pressed": period === x.id, onClick: () => setPeriod(x.id), children: tr(x.label) }, x.id))) }), _jsxs("label", { className: "small", children: [tr("Célidő:"), " ", _jsx("input", { className: "field mini-field", type: "number", min: 1, max: 180, value: targetMin, onChange: (e) => setTargetMin(Math.min(180, Math.max(1, Number(e.target.value) || 10))) }), " ", tr("perc")] }), _jsx("button", { className: "btn", onClick: onCsv, children: tr("⬇ CSV-export") })] }), _jsxs("div", { className: "stats", children: [_jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Rendelések") }), _jsx("b", { className: "num", children: t.orders }), _jsx(Delta, { cur: t.orders, prev: p.orders, fmt: (x) => String(x) })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Bevétel") }), _jsx("b", { className: "num", children: huf(t.revenueHuf) }), _jsx(Delta, { cur: t.revenueHuf, prev: p.revenueHuf, fmt: fmtHuf })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Átlagos átfutás") }), _jsx("b", { className: "num", children: dur(t.avgMs) }), _jsx(Delta, { cur: t.avgMs, prev: p.avgMs, lowerIsBetter: true, fmt: formatDuration })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { className: "muted small", children: tr("Átlagos kosár") }), _jsx("b", { className: "num", children: huf(t.avgBasketHuf) }), _jsx(Delta, { cur: t.avgBasketHuf, prev: p.avgBasketHuf, fmt: fmtHuf })] })] }), _jsxs("div", { className: "adv-grid", children: [_jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Napi rendelésszám") }), adv.days.length ? (_jsx("div", { className: "bars", role: "img", "aria-label": tr("Napi rendelésszám oszlopdiagram"), children: adv.days.map((d) => (_jsx("div", { className: "bar", title: tr("{day}: {orders} rendelés, átlag {p2}", { day: d.day, orders: d.orders, p2: dur(d.avgMs) }), children: _jsx("span", { style: { height: `${(d.orders / maxDay) * 100}%` } }) }, d.day))) })) : (_jsx("p", { className: "muted small", children: tr("Ebben az időszakban nincs rendelés.") }))] }), _jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Csúcsidők (rendelések, 14–03 óra)") }), _jsxs("div", { className: "heat", role: "table", "aria-label": tr("Rendelések a hét napjai és órái szerint"), children: [_jsxs("div", { className: "heat-row head", role: "row", children: [_jsx("span", {}), hours.map((h) => (_jsx("span", { className: "muted", children: h }, h)))] }), adv.heatmap.map((row, wd) => (_jsxs("div", { className: "heat-row", role: "row", children: [_jsx("span", { className: "muted", children: weekday(wd) }), hours.map((h) => (_jsx("span", { className: "cell", title: tr("{p0} {h}:00 – {p2} rendelés", { p0: weekday(wd), h, p2: row[h] }), style: { opacity: row[h] ? 0.15 + (row[h] / maxHeat) * 0.85 : 0.06 } }, h)))] }, wd)))] })] }), _jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Gyorsaság részletesen") }), _jsx(Row, { k: tr("Várakozás az elfogadásig"), v: dur(adv.phases.waitMs) }), _jsx(Row, { k: tr("Készítés (elfogadás → Kész)"), v: dur(adv.phases.prepMs) }), _jsx(Row, { k: tr("Kihozatal (Kész → Kihozva)"), v: dur(adv.phases.deliveryMs) }), _jsx(Row, { k: tr("Medián átfutás"), v: dur(t.medianMs) }), _jsx(Row, { k: tr("A leglassabb 10% határa (P90)"), v: dur(adv.p90Ms) }), _jsx(Row, { k: tr("Célidőn belül ({targetMin} perc)", { targetMin }), v: `${pct(adv.target.rate)} · ${adv.target.hit}/${adv.target.total}` }), _jsx("h4", { children: tr("Forgalomban") }), adv.load.map((l) => (_jsx(Row, { k: tr("{label} rendelés mellett", { label: l.label }), v: l.count ? `${dur(l.avgMs)} (${l.count})` : "–" }, l.label)))] }), _jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Termékek") }), _jsx("h4", { children: tr("Legjobban fogy") }), adv.items.top.map((i) => (_jsx(Row, { k: i.name, v: `${i.qty} db · ${huf(i.revenueHuf)}` }, i.name))), _jsx("h4", { children: tr("Legkevésbé fogy") }), adv.items.bottom.map((i) => (_jsx(Row, { k: i.name, v: `${i.qty} db` }, i.name)))] }), _jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Akciók, kódok") }), adv.promos.codes.length ? adv.promos.codes.map((c) => _jsx(Row, { k: c.code, v: `${c.uses}× · −${huf(c.discountHuf)}` }, c.code)) : _jsx("p", { className: "muted small", children: tr("Nem volt beváltott kód.") }), _jsx(Row, { k: tr("Átlagos kosár kóddal"), v: huf(adv.promos.avgBasketWithHuf) }), _jsx(Row, { k: tr("Átlagos kosár kód nélkül"), v: huf(adv.promos.avgBasketWithoutHuf) }), _jsx("h3", { style: { marginTop: 14 }, children: tr("Asztalok") }), adv.tables.map((x) => (_jsx(Row, { k: tr(x.label), v: tr("{orders} rendelés · {p1}", { orders: x.orders, p1: huf(x.revenueHuf) }) }, x.label)))] }), _jsxs("div", { className: "card", children: [_jsx("h3", { children: tr("Vendégek") }), _jsx(Row, { k: tr("Visszatérő vendégek"), v: tr("{returningGuests} fő", { returningGuests: adv.returning.returningGuests }) }), _jsx("h4", { children: tr("Vélemények") }), _jsx(Row, { k: tr("Célidőn belüli rendelések után"), v: adv.feedback.fast.count ? `★ ${adv.feedback.fast.avgStars} (${adv.feedback.fast.count})` : "–" }), _jsx(Row, { k: tr("Lassabb rendelések után"), v: adv.feedback.slow.count ? `★ ${adv.feedback.slow.avgStars} (${adv.feedback.slow.count})` : "–" }), adv.feedback.days.length === 0 && _jsx("p", { className: "muted small", children: tr("Ebben az időszakban nem érkezett vélemény.") })] })] })] }));
}
const Row = ({ k, v }) => (_jsxs("div", { className: "row spread kv", children: [_jsx("span", { children: k }), _jsx("b", { className: "num", children: v })] }));
