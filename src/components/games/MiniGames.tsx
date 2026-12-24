// Az öt minijáték. Mindegyik egy játékos egy menetét játssza le, és a végén egyszer hívja az onDone-t.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { loc, t } from "../../i18n";
import { average, pourLevel, reflexResult, type MatchSetup, type MiniGameId } from "../../domain/games";

export interface TurnResult {
  value: number;
  tie?: number;
}
interface TurnProps {
  setup: MatchSetup;
  onDone: (r: TurnResult) => void;
}

/** Azonnali koppintás (érintés / egér lenyomása, billentyűzeten szóköz vagy Enter). */
const press = (f: () => void) => ({
  onPointerDown: f,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
    e.preventDefault();
    f();
  },
});

/** Képernyőváltás után ennyi ideig nem számít a koppintás (az előző gomb felengedése ne nyomja meg az újat). */
export const TAP_GUARD_MS = 350;

const Step = ({ i, n }: { i: number; n: number }) => <p className="game-step">{t("{i}. kör / {total}", { i, total: n })}</p>;

function Reflex({ onDone }: TurnProps) {
  const ROUNDS = 3;
  const [phase, setPhase] = useState<"ready" | "wait" | "go" | "shown">("ready");
  const [results, setResults] = useState<number[]>([]);
  const [early, setEarly] = useState(false);
  const startAt = useRef(0);

  useEffect(() => {
    if (phase !== "wait") return;
    const id = setTimeout(() => {
      startAt.current = performance.now();
      setPhase("go");
    }, 1400 + Math.random() * 2600);
    return () => clearTimeout(id);
  }, [phase]);

  const add = (ms: number | "early") => {
    setEarly(ms === "early");
    setResults((r) => [...r, reflexResult(ms)]);
    setPhase("shown");
  };
  const tap = () => {
    if (phase === "wait") add("early");
    else if (phase === "go") add(performance.now() - startAt.current);
    else if (phase === "ready") setPhase("wait");
    else if (results.length < ROUNDS) setPhase("wait");
    else onDone({ value: average(results) });
  };
  const last = results[results.length - 1];
  return (
    <>
      <Step i={Math.min(ROUNDS, results.length + (phase === "shown" ? 0 : 1))} n={ROUNDS} />
      <button className={`game-pad reflex ${phase}`} {...press(tap)}>
        {phase === "ready" && t("Koppints az induláshoz")}
        {phase === "wait" && t("Várj a zöldre…")}
        {phase === "go" && t("MOST!")}
        {phase === "shown" && (
          <>
            <strong>{early ? t("Túl korán! 1000 ms") : `${last} ms`}</strong>
            <span>{results.length < ROUNDS ? t("Koppints a következő körhöz") : t("Koppints a befejezéshez")}</span>
          </>
        )}
      </button>
    </>
  );
}

function Pour({ setup, onDone }: TurnProps) {
  const [round, setRound] = useState(0);
  const [level, setLevel] = useState(0);
  const [phase, setPhase] = useState<"idle" | "pouring" | "done">("idle");
  const errors = useRef<number[]>([]);
  const startAt = useRef(0);
  const doneAt = useRef(0);
  const { target, speed } = setup.pour[round];

  const stop = () => {
    if (phase !== "pouring") return;
    const l = pourLevel(performance.now() - startAt.current, speed);
    setLevel(l);
    errors.current = [...errors.current.slice(0, round), Math.abs(l - target)];
    doneAt.current = performance.now();
    setPhase("done");
  };
  const stopRef = useRef(stop);
  stopRef.current = stop;

  useEffect(() => {
    if (phase !== "pouring") return;
    let raf = 0;
    const tick = () => {
      const l = pourLevel(performance.now() - startAt.current, speed);
      setLevel(l);
      if (l >= 100) stopRef.current();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // az ujj a gombon kívül is felengedhető
    const up = () => stopRef.current();
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", up);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", up);
    };
  }, [phase, speed]);

  const start = () => {
    if (phase !== "idle") return;
    startAt.current = performance.now();
    setPhase("pouring");
  };
  const err = errors.current[round];
  const next = () => {
    if (performance.now() - doneAt.current < TAP_GUARD_MS) return; // a csap elengedése ne lépjen tovább
    if (round + 1 >= setup.pour.length) return onDone({ value: average(errors.current) });
    setRound(round + 1);
    setLevel(0);
    setPhase("idle");
  };
  return (
    <>
      <Step i={round + 1} n={setup.pour.length} />
      <div className="game-glass" aria-hidden>
        <div className="game-beer" style={{ height: `${level}%` }} />
        <div className="game-line" style={{ bottom: `${target}%` }} />
      </div>
      <p className="game-note" aria-live="polite">
        {phase === "done" ? (level >= 100 ? t("Kifolyt! {p}% eltérés", { p: Math.round(err) }) : t("{p}% eltérés a vonaltól", { p: err.toLocaleString(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })) : t("A vonal: {p}%", { p: target })}
      </p>
      {phase === "done" ? (
        <button key="next" className="btn primary game-main" onClick={next}>
          {round + 1 < setup.pour.length ? t("Következő pohár") : t("Kész")}
        </button>
      ) : (
        <button key="tap" className={`btn primary game-main game-tap ${phase}`} {...press(start)}>
          {phase === "pouring" ? t("Engedd el a vonalnál!") : t("🍺 Tartsd nyomva a csapoláshoz")}
        </button>
      )}
    </>
  );
}

function Timing({ setup, onDone }: TurnProps) {
  const TRIES = 2;
  const target = setup.timingMs;
  const [phase, setPhase] = useState<"idle" | "run" | "done">("idle");
  const [errs, setErrs] = useState<number[]>([]);
  const [shown, setShown] = useState(0);
  const [stopped, setStopped] = useState(0);
  const startAt = useRef(0);
  useEffect(() => {
    if (phase !== "run") return;
    const id = setInterval(() => setShown(performance.now() - startAt.current), 50);
    return () => clearInterval(id);
  }, [phase]);
  const tap = () => {
    if (phase === "idle") {
      startAt.current = performance.now();
      setShown(0);
      setPhase("run");
    } else if (phase === "run") {
      const ms = performance.now() - startAt.current;
      if (ms < 300) return; // véletlen dupla koppintás
      setStopped(ms);
      setErrs((e) => [...e, Math.min(10000, Math.abs(ms - target))]);
      setPhase("done");
    } else if (errs.length < TRIES) setPhase("idle");
    else onDone({ value: average(errs) });
  };
  return (
    <>
      <Step i={Math.min(TRIES, errs.length + (phase === "done" ? 0 : 1))} n={TRIES} />
      <p className="game-goal">{t("Állítsd meg {s} másodpercnél", { s: target / 1000 })}</p>
      <button className={`game-pad timing ${phase}`} {...press(tap)}>
        {phase === "idle" && <strong>{t("Indítás")}</strong>}
        {phase === "run" && (
          <>
            <strong>{shown < 2000 ? (shown / 1000).toFixed(1) : "?"}</strong>
            <span>{t("Koppints a megállításhoz")}</span>
          </>
        )}
        {phase === "done" && (
          <>
            <strong>{(stopped / 1000).toFixed(2)}</strong>
            <span>{errs.length < TRIES ? t("Koppints a következő körhöz") : t("Koppints a befejezéshez")}</span>
          </>
        )}
      </button>
    </>
  );
}

const CATCH_MS = 12000;
const CATCH_ITEMS = ["🍺", "🥨", "🍺", "🧹"] as const;
function Catch({ onDone }: TurnProps) {
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState(CATCH_MS);
  const [points, setPoints] = useState(0);
  const [item, setItem] = useState<{ cell: number; icon: string; key: number } | null>(null);
  const times = useRef<number[]>([]);
  const shownAt = useRef(0);
  const endAt = useRef(0);
  const next = () =>
    setItem((p) => {
      let cell = Math.floor(Math.random() * 12);
      if (p && cell === p.cell) cell = (cell + 5) % 12;
      return { cell, icon: CATCH_ITEMS[Math.floor(Math.random() * CATCH_ITEMS.length)], key: (p?.key ?? 0) + 1 };
    });
  useEffect(() => {
    if (!item || !running) return;
    shownAt.current = performance.now();
    const id = setTimeout(next, 850);
    return () => clearTimeout(id);
  }, [item, running]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const l = Math.max(0, endAt.current - performance.now());
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        setItem(null);
      }
    }, 100);
    return () => clearInterval(id);
  }, [running]);
  const start = () => {
    endAt.current = performance.now() + CATCH_MS;
    setRunning(true);
    next();
  };
  const hit = (cell: number) => {
    if (!running || !item || item.cell !== cell) return;
    if (item.icon === "🧹") setPoints((p) => Math.max(0, p - 1));
    else {
      setPoints((p) => p + 1);
      times.current.push(performance.now() - shownAt.current);
    }
    next();
  };
  const over = !running && left === 0;
  return (
    <>
      <p className="game-step">
        {t("{n} pont", { n: points })} · {t("{s} mp van hátra", { s: Math.ceil(left / 1000) })}
      </p>
      <div className="game-grid">
        {Array.from({ length: 12 }, (_, i) => (
          <button key={i} className="game-cell" {...press(() => hit(i))} aria-label={item?.cell === i ? item.icon : t("üres mező")}>
            {item?.cell === i ? <span key={item.key}>{item.icon}</span> : null}
          </button>
        ))}
      </div>
      {!running && (
        <button className="btn primary game-main" onClick={over ? () => onDone({ value: points, tie: average(times.current) }) : start}>
          {over ? t("Kész") : t("Indítás")}
        </button>
      )}
    </>
  );
}

const PADS = ["🍺", "🍷", "🍸", "🥤"] as const;
const MEMORY_MAX = 20;
function Memory({ onDone }: TurnProps) {
  const [order, setOrder] = useState<number[]>([]);
  const [phase, setPhase] = useState<"idle" | "show" | "input" | "over">("idle");
  const [lit, setLit] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  const spent = useRef(0);
  const taps = useRef(0);
  const lastTap = useRef(0);
  const grow = () => {
    setOrder((o) => [...o, Math.floor(Math.random() * 4)]);
    setPhase("show");
  };
  useEffect(() => {
    if (phase !== "show") return;
    const ids: ReturnType<typeof setTimeout>[] = [];
    const step = 620;
    order.forEach((p, i) => {
      ids.push(setTimeout(() => setLit(p), 500 + i * step), setTimeout(() => setLit(null), 500 + i * step + 420));
    });
    ids.push(
      setTimeout(() => {
        setAt(0);
        lastTap.current = performance.now();
        setPhase("input");
      }, 500 + order.length * step),
    );
    return () => ids.forEach(clearTimeout);
  }, [phase, order]);
  const tap = (p: number) => {
    if (phase !== "input") return;
    const now = performance.now();
    spent.current += now - lastTap.current;
    taps.current += 1;
    lastTap.current = now;
    setLit(p);
    setTimeout(() => setLit(null), 140);
    if (order[at] !== p) return setPhase("over");
    if (at + 1 < order.length) return setAt(at + 1);
    if (order.length >= MEMORY_MAX) {
      setAt(order.length);
      return setPhase("over");
    }
    grow();
  };
  const completed = phase === "over" && at === order.length ? order.length : Math.max(0, order.length - 1);
  return (
    <>
      <p className="game-step" aria-live="polite">
        {phase === "idle" && t("Figyeld a rendelést, aztán koppints ugyanabban a sorrendben.")}
        {phase === "show" && t("Figyelj… {n} ital", { n: order.length })}
        {phase === "input" && t("Te jössz: {at} / {total}", { at, total: order.length })}
        {phase === "over" && t("Vége! {n} ital megjegyezve", { n: completed })}
      </p>
      <div className="game-pads">
        {PADS.map((icon, i) => (
          <button key={icon} className={`game-drink ${lit === i ? "lit" : ""}`} disabled={phase !== "input"} {...press(() => tap(i))} aria-label={icon}>
            {icon}
          </button>
        ))}
      </div>
      {phase === "idle" && (
        <button className="btn primary game-main" onClick={grow}>
          {t("Indítás")}
        </button>
      )}
      {phase === "over" && (
        <button className="btn primary game-main" onClick={() => onDone({ value: completed, tie: taps.current ? spent.current / taps.current : 0 })}>
          {t("Kész")}
        </button>
      )}
    </>
  );
}

const TURNS: Record<MiniGameId, (p: TurnProps) => JSX.Element> = { reflex: Reflex, pour: Pour, timing: Timing, catch: Catch, memory: Memory };
export function MiniGameTurn({ id, ...props }: TurnProps & { id: MiniGameId }) {
  const Turn = TURNS[id];
  return (
    <div className="game-turn">
      <Turn {...props} />
    </div>
  );
}
