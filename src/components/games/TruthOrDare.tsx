// Felelsz vagy mersz: a pörgetés eldönti, ki ad kinek feladatot; ajánlott kártya, vagy saját feladat.
import { useEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import { dareDeck, TRUTH_CARDS } from "../../domain/gameCards";
import { drawCard, drawPair, spinTo, type Pair } from "../../domain/games";
import { track } from "../../data/telemetry";

type Phase = "idle" | "giver" | "target" | "choose" | "card";
const SPIN_MS = 1900;
const MAX_OWN = 200;

export function TruthOrDare({ players, drinkCards, setDrinkCards }: { players: string[]; drinkCards: boolean; setDrinkCards: (v: boolean) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [pair, setPair] = useState<Pair | null>(null);
  const [deg, setDeg] = useState(0);
  const [kind, setKind] = useState<"truth" | "dare">("truth");
  const [card, setCard] = useState("");
  const [own, setOwn] = useState<string | null>(null);
  const used = useRef<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const spin = () => {
    const p = drawPair(players, pair, Math.random);
    if (!p) return;
    setPair(p);
    setOwn(null);
    setPhase("giver");
    const first = spinTo(deg, players.indexOf(p.giver), players.length);
    setDeg(first);
    timers.current = [
      setTimeout(() => {
        setPhase("target");
        setDeg(spinTo(first, players.indexOf(p.target), players.length));
      }, SPIN_MS + 700),
      setTimeout(() => setPhase("choose"), 2 * SPIN_MS + 900),
    ];
    track("truth_dare_spin", { players: players.length });
  };
  const draw = (k: "truth" | "dare", withDrinks = drinkCards) => {
    const d = drawCard(k === "truth" ? TRUTH_CARDS : dareDeck(withDrinks), used.current, Math.random);
    if (!d) return;
    used.current = d.used;
    setKind(k);
    setCard(d.card);
    setOwn(null);
    setPhase("card");
  };
  const spinning = phase === "giver" || phase === "target";
  const giverShown = pair && phase !== "idle" && phase !== "giver";
  const targetShown = pair && (phase === "choose" || phase === "card");

  return (
    <div className="tod">
      {phase !== "card" && (
        <div className="tod-wheel" aria-hidden>
          {players.map((p, i) => {
            const a = ((i * 360) / players.length - 90) * (Math.PI / 180);
            const role = giverShown && p === pair.giver ? "giver" : targetShown && p === pair.target ? "target" : "";
            return (
              <span key={p} className={`tod-name ${role}`} style={{ left: `${50 + 39 * Math.cos(a)}%`, top: `${50 + 42 * Math.sin(a)}%` }}>
                {p}
              </span>
            );
          })}
          <div className="tod-pointer" style={{ transform: `rotate(${deg}deg)`, transitionDuration: `${SPIN_MS}ms` }}>
            <i />
          </div>
        </div>
      )}
      <div aria-live="polite">
        {phase === "giver" && <p className="game-goal">{t("Ki adja a feladatot?")}</p>}
        {phase === "target" && pair && <p className="game-goal">{t("{name} adja a feladatot. És ki kapja?", { name: pair.giver })}</p>}
        {phase === "choose" && pair && (
          <>
            <p className="game-goal">
              {t("{giver} adja, {target} kapja a feladatot.", { giver: pair.giver, target: pair.target })}
            </p>
            <p className="muted center-text">{t("{name}, választasz:", { name: pair.target })}</p>
            <div className="tod-choice">
              <button className="btn" onClick={() => draw("truth")}>
                {t("💬 Felelsz")}
              </button>
              <button className="btn" onClick={() => draw("dare")}>
                {t("🔥 Mersz")}
              </button>
            </div>
          </>
        )}
        {phase === "card" && pair && (
          <div className="tod-card">
            <span className="party-label">{kind === "truth" ? t("💬 Felelsz") : t("🔥 Mersz")}</span>
            <p className="muted small">{t("{giver} adja, {target} kapja a feladatot.", { giver: pair.giver, target: pair.target })}</p>
            {own === null ? (
              <p className="tod-text">{t(card)}</p>
            ) : (
              <label className="field">
                <span>{t("{name} saját feladata", { name: pair.giver })}</span>
                <textarea rows={3} maxLength={MAX_OWN} value={own} autoFocus placeholder={kind === "truth" ? t("Mit kérdezel?") : t("Mi a kihívás?")} onChange={(e) => setOwn(e.target.value)} />
              </label>
            )}
            <div className="party-actions">
              <button className="btn" onClick={() => draw(kind)}>
                {own === null ? t("🔁 Másikat kérek") : t("Mégis ajánlj egyet")}
              </button>
              {own === null && (
                <button className="btn" onClick={() => setOwn("")}>
                  {t("✍️ Sajátot adok")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {phase === "idle" && <p className="muted center-text">{t("A pörgetés kisorsolja, ki ad kinek feladatot.")}</p>}
      {(phase === "idle" || phase === "card" || spinning) && (
        <button className="btn primary game-main" disabled={spinning} onClick={spin}>
          {phase === "card" ? t("Kész, jöhet a következő") : spinning ? t("Pörög…") : t("🍾 Pörgetés")}
        </button>
      )}
      {phase === "card" && (
        <button className="btn ghost game-main" onClick={spin}>
          {t("Passzolom")}
        </button>
      )}
      <label className="check game-check">
        <input type="checkbox" checked={drinkCards} onChange={(e) => setDrinkCards(e.target.checked)} /> {t("Kocsmás és ivós kihívások is")}
      </label>
      <p className="fine">{t("Passzolni mindig lehet, büntetés nélkül. Az ivós feladat legfeljebb egy korty, és alkoholmentes itallal is ér.")}</p>
    </div>
  );
}
