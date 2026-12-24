// Kocsmai játékok: hely és játékosok → játékválasztó → menetek egy telefonon körbeadva → eredmény és tét.
import { useMemo, useRef, useState } from "react";
import { getLang, t } from "../../i18n";
import { useApp } from "../../context";
import { track } from "../../data/telemetry";
import { distanceM, formatDistance } from "../../domain/geo";
import { dareDeck } from "../../domain/gameCards";
import {
  addWin, checkPlayers, drawCard, formatScore, gamePlaces, MAX_NAME, MAX_PLAYERS, MINI_GAMES, miniGame, MIN_PLAYERS, newMatchSetup, outcome, parseSession,
  PLAYERS_ERROR, rankScores, serializeSession, shuffle, STAKES, stakeText, type GameSession, type MatchSetup, type MiniGameId, type Score,
} from "../../domain/games";
import { MiniGameTurn, TAP_GUARD_MS } from "./MiniGames";
import { TruthOrDare } from "./TruthOrDare";

const KEY = "hhd.games";
function load(): GameSession {
  try {
    return parseSession(localStorage.getItem(KEY), new Date());
  } catch {
    return parseSession(null, new Date());
  }
}
function store(s: GameSession) {
  try {
    localStorage.setItem(KEY, serializeSession(new Date(), s));
  } catch {
    /* privát mód: csak erre a megnyitásra */
  }
}

interface Match {
  id: MiniGameId;
  setup: MatchSetup;
  order: string[];
  scores: Score[];
  /** a soron lévő játékos megkapta a telefont */
  playing: boolean;
}
type Screen = "setup" | "menu" | "match" | "result" | "truth";

export function GamesSheet({ placeId, onClose }: { placeId?: string | null; onClose: () => void }) {
  const { places, pos, user } = useApp();
  const [session, setSession] = useState<GameSession>(() => {
    const s = load();
    return placeId ? { ...s, placeId, wins: s.placeId === placeId ? s.wins : {} } : s;
  });
  const [screen, setScreen] = useState<Screen>("setup");
  const [names, setNames] = useState<string[]>(() => (session.players.length ? session.players : [user.displayName.slice(0, MAX_NAME), ""]));
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [leaving, setLeaving] = useState<"back" | "close" | null>(null);
  const [dare, setDare] = useState<{ card: string; used: string[] } | null>(null);
  const place = places.find((p) => p.id === session.placeId);
  const suggestions = useMemo(() => gamePlaces(places, query, pos), [places, query, pos]);

  const update = (patch: Partial<GameSession>) => {
    const s = { ...session, ...patch };
    setSession(s);
    store(s);
  };
  const begin = () => {
    if (!place) return setError(t("Válasszátok ki, melyik kocsmában vagytok."));
    const c = checkPlayers(names);
    if (!c.ok) return setError(t(PLAYERS_ERROR[c.error]));
    setError(null);
    setNames(c.names);
    const wins = Object.fromEntries(Object.entries(session.wins).filter(([n]) => c.names.includes(n)));
    update({ players: c.names, wins });
    setScreen("menu");
  };
  const startMatch = (id: MiniGameId) => {
    setDare(null);
    setMatch({ id, setup: newMatchSetup(Math.random), order: shuffle(session.players, Math.random), scores: [], playing: false });
    setScreen("match");
    track("game_start", { game: id, players: session.players.length });
  };
  const ranked = match ? rankScores(match.scores, miniGame(match.id).lowerWins) : [];
  const turnEndedAt = useRef(0);
  const settled = () => performance.now() - turnEndedAt.current > TAP_GUARD_MS;
  const finishTurn = (value: number, tie?: number) => {
    if (!match) return;
    turnEndedAt.current = performance.now();
    const scores = [...match.scores, { player: match.order[match.scores.length], value, tie }];
    setMatch({ ...match, scores, playing: false });
    if (scores.length < match.order.length) return;
    update({ wins: addWin(session.wins, rankScores(scores, miniGame(match.id).lowerWins)) });
    setScreen("result");
    track("game_finish", { game: match.id, players: scores.length });
  };
  const drawDare = () => setDare((d) => drawCard(dareDeck(session.drinkCards), d?.used ?? [], Math.random));
  const leave = (to: "back" | "close") => {
    setLeaving(null);
    if (to === "close") onClose();
    else setScreen(screen === "menu" ? "setup" : "menu");
  };
  // megkezdett játszmánál rákérdezünk, hogy egy véletlen koppintás ne dobja el az eredményeket
  const askLeave = (to: "back" | "close") => (screen === "match" && match && (match.playing || match.scores.length > 0) ? setLeaving(to) : leave(to));
  const standings = session.players.map((p) => ({ p, w: session.wins[p] ?? 0 })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w);
  const game = match ? miniGame(match.id) : null;
  const current = match ? match.order[match.scores.length] : undefined;
  const title = screen === "truth" ? t("🍾 Felelsz vagy mersz") : (screen === "match" || screen === "result") && game ? `${game.icon} ${t(game.name)}` : t("🎮 Kocsmai játékok");

  return (
    <div className="sheet-backdrop">
      <div className="sheet games-sheet" role="dialog" aria-modal="true" aria-label={t("Kocsmai játékok")}>
        <div className="sheet-head">
          {screen !== "setup" && (
            <button className="icon-btn" onClick={() => askLeave("back")} aria-label={t("Vissza")}>
              ←
            </button>
          )}
          <div className="sheet-title">
            <h2>{title}</h2>
            <p className="muted small">{place && screen !== "setup" ? `📍 ${place.name}` : t("Egy telefon elég: körbeadjátok, és a végén kiderül, ki nyert.")}</p>
          </div>
          <button className="icon-btn" onClick={() => askLeave("close")} aria-label={t("Bezárás")}>
            ✕
          </button>
        </div>

        {leaving && (
          <div className="party-empty game-leave" role="alertdialog" aria-label={t("Félbehagyjátok ezt a játszmát?")}>
            <span>{t("Félbehagyjátok ezt a játszmát?")}</span>
            <button className="mini" onClick={() => setLeaving(null)}>
              {t("Folytatjuk")}
            </button>
            <button className="mini danger" onClick={() => leave(leaving)}>
              {t("Félbehagyjuk")}
            </button>
          </div>
        )}

        {screen === "setup" && (
          <>
            <h3 className="sec">{t("Melyik kocsmában vagytok?")}</h3>
            {place ? (
              <div className="game-place">
                <span>
                  <strong>📍 {place.name}</strong>
                  <small className="muted">{place.address}</small>
                </span>
                <button className="mini" onClick={() => update({ placeId: null, wins: {} })}>
                  {t("Másik hely")}
                </button>
              </div>
            ) : (
              <>
                <input className="game-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Keresés név vagy utca szerint")} aria-label={t("Kocsma keresése")} />
                <ul className="game-places">
                  {suggestions.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => {
                          update({ placeId: p.id });
                          setError(null);
                        }}
                      >
                        <span>
                          <strong>{p.name}</strong>
                          <small className="muted">{p.address}</small>
                        </span>
                        <small className="muted">{formatDistance(distanceM(pos, p.location))}</small>
                      </button>
                    </li>
                  ))}
                </ul>
                {!suggestions.length && <p className="empty">{t("Nincs ilyen hely a listában.")}</p>}
              </>
            )}

            <h3 className="sec">{t("Kik játszanak?")}</h3>
            <div className="game-players">
              {names.map((n, i) => (
                <div key={i}>
                  <input
                    value={n}
                    maxLength={MAX_NAME}
                    placeholder={t("{i}. játékos", { i: i + 1 })}
                    aria-label={t("{i}. játékos", { i: i + 1 })}
                    onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                  {names.length > MIN_PLAYERS && (
                    <button className="icon-btn" onClick={() => setNames(names.filter((_, j) => j !== i))} aria-label={t("{i}. játékos törlése", { i: i + 1 })}>
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
            {names.length < MAX_PLAYERS && (
              <button className="btn" onClick={() => setNames([...names, ""])}>
                {t("＋ Még egy játékos")}
              </button>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary game-main" onClick={begin}>
              {t("Tovább a játékokhoz")}
            </button>
            <p className="fine">{t("A nevek csak ezen a telefonon maradnak.")}</p>
          </>
        )}

        {screen === "menu" && (
          <>
            {standings.length > 0 && (
              <p className="game-standings">
                {t("Ma este:")} {standings.map(({ p, w }) => `${p} 🏆 ${w}`).join(" · ")}
              </p>
            )}
            <label className="field">
              <span>{t("Mi a tét?")}</span>
              <select value={session.stake} onChange={(e) => update({ stake: e.target.value as GameSession["stake"] })}>
                {STAKES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(s.label)}
                  </option>
                ))}
              </select>
            </label>
            <div className="game-list">
              {MINI_GAMES.map((g) => (
                <button key={g.id} onClick={() => startMatch(g.id)}>
                  <span className="game-icon">{g.icon}</span>
                  <span>
                    <strong>{t(g.name)}</strong>
                    <small className="muted">{t(g.rules)}</small>
                  </span>
                </button>
              ))}
              <button className="tod-entry" onClick={() => setScreen("truth")}>
                <span className="game-icon">🍾</span>
                <span>
                  <strong>{t("Felelsz vagy mersz")}</strong>
                  <small className="muted">{t("A pörgetés dönti el, ki ad kinek feladatot. Kártyákkal vagy saját ötlettel.")}</small>
                </span>
              </button>
            </div>
            <p className="fine">{t("Az ital, amire meghívjátok egymást, lehet alkoholmentes is.")}</p>
          </>
        )}

        {screen === "match" && match && game && current && (
          match.playing ? (
            <>
              <p className="game-who">{current}</p>
              <MiniGameTurn key={current} id={match.id} setup={match.setup} onDone={(r) => finishTurn(r.value, r.tie)} />
            </>
          ) : (
            <div className="game-pass">
              {match.scores.length > 0 && (
                <p className="muted">
                  {match.scores[match.scores.length - 1].player}: <strong>{formatScore(match.id, match.scores[match.scores.length - 1].value, getLang())}</strong>
                </p>
              )}
              <p className="muted">{t("Add a telefont neki:")}</p>
              <p className="game-next">{current}</p>
              <p className="muted small">{t(game.rules)}</p>
              <button className="btn primary game-main" onClick={() => settled() && setMatch({ ...match, playing: true })}>
                {t("Nálam van, kezdem")}
              </button>
              <p className="fine">{t("{i}. játékos / {total}", { i: match.scores.length + 1, total: match.order.length })}</p>
            </div>
          )
        )}

        {screen === "result" && match && (
          <>
            <div className="game-verdict" role="status">
              <span aria-hidden>{outcome(ranked).tied ? "🤝" : "🏆"}</span>
              <p>{stakeText(session.stake, ranked)}</p>
            </div>
            <ol className="game-ranking">
              {ranked.map((r) => (
                <li key={r.player} className={r.rank === 1 ? "first" : ""}>
                  <span>{r.rank}.</span>
                  <strong>{r.player}</strong>
                  <span>{formatScore(match.id, r.value, getLang())}</span>
                </li>
              ))}
            </ol>
            {session.stake === "lastDare" && !outcome(ranked).tied && (
              <div className="tod-card">
                {dare && <p className="tod-text">{t(dare.card)}</p>}
                <button className="btn" onClick={drawDare}>
                  {dare ? t("🔁 Másikat kérek") : t("🔥 Kihívás húzása")}
                </button>
              </div>
            )}
            <button className="btn primary game-main" onClick={() => settled() && startMatch(match.id)}>
              {t("Visszavágó")}
            </button>
            <button className="btn game-main" onClick={() => settled() && setScreen("menu")}>
              {t("Másik játék")}
            </button>
          </>
        )}

        {screen === "truth" && <TruthOrDare players={session.players} drinkCards={session.drinkCards} setDrinkCards={(v) => update({ drinkCards: v })} />}
      </div>
    </div>
  );
}
