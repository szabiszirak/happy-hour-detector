// A vendég véleménye a kihozott rendeléséről: csillag, saját hangulatcímkék (ajánlás csak más vendégek
// címkéiből), rövid vélemény és – csak a személyzetnek – javaslat. 24 óráig módosítható.
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { FEEDBACK_RULES, normalizeTag, type TagCount } from "../../domain/order/feedback";
import { feedbackTagSuggestions, getMyFeedback, submitFeedback, type MyFeedback } from "../../domain/order/service";

export function FeedbackForm({ orderId, guestKey }: { orderId: string; guestKey: string }) {
  const { backend, version } = useBackend();
  const [mine, setMine] = useState<MyFeedback | null>(null);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [comment, setComment] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [hints, setHints] = useState<TagCount[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getMyFeedback(backend.deps, orderId, guestKey).then((m) => {
      setMine(m);
      if (m?.feedback && !editing) {
        setRating(m.feedback.rating);
        setTags(m.feedback.tags);
        setComment(m.feedback.comment ?? "");
        setSuggestion(m.suggestion ?? "");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, orderId, guestKey, version]);

  useEffect(() => {
    let alive = true;
    feedbackTagSuggestions(backend.deps, orderId, guestKey, tagInput, tags).then((h) => alive && setHints(h));
    return () => {
      alive = false;
    };
  }, [backend, orderId, guestKey, tagInput, tags, version]);

  if (!mine) return null;
  const hasFeedback = !!mine.feedback;
  if (mine.block && !hasFeedback) return mine.block.includes("kihozatala után") ? null : <p className="muted small">{mine.block}</p>;

  const addTag = (raw: string) => {
    const t = normalizeTag(raw);
    if (!t) return setErrors([`A címke 2–${FEEDBACK_RULES.tagMax} karakter: betű, szám, szóköz vagy kötőjel.`]);
    if (tags.includes(t)) return setTagInput("");
    if (tags.length >= FEEDBACK_RULES.maxTags) return setErrors([`Legfeljebb ${FEEDBACK_RULES.maxTags} címkét adhatsz.`]);
    setErrors([]);
    setTags([...tags, t]);
    setTagInput("");
  };

  async function send() {
    const r = await submitFeedback(backend.deps, orderId, guestKey, { rating, tags, comment, suggestion });
    if (!r.ok) return setErrors(r.messages);
    setErrors([]);
    setEditing(false);
    setSaved(true);
  }

  // beküldött vélemény nézete
  if (hasFeedback && !editing) {
    const f = mine.feedback!;
    const hours = mine.editableForMs ? Math.ceil(mine.editableForMs / 3600_000) : 0;
    return (
      <div className="card led-left feedback-card">
        <b>{saved ? "Köszönjük a véleményed!" : "A véleményed"}</b>
        <div className="fb-stars-static" aria-label={`${f.rating} csillag`}>
          {"★".repeat(f.rating)}
          <span className="muted">{"★".repeat(5 - f.rating)}</span>
        </div>
        {f.tags.length > 0 && (
          <div className="fb-tags">
            {f.tags.map((t) => (
              <span key={t} className="fb-tag own">
                {t}
              </span>
            ))}
          </div>
        )}
        {f.comment && <div>„{f.comment}”</div>}
        {mine.suggestion && <div className="muted small">Javaslatod a helynek (csak a személyzet látja): „{mine.suggestion}”</div>}
        <div className="muted small">A címkéid akkor jelennek meg nyilvánosan, ha legalább még egy vendég ugyanezt írja.</div>
        {!mine.block && (
          <button className="btn" onClick={() => setEditing(true)}>
            Módosítom (még kb. {hours} óráig)
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      className="card led-left feedback-card"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <b>Milyen volt?</b>
      <div className="muted small">A véleményed a többi vendéget segíti. Csak rendelés után, a saját rendelésedhez írhatsz.</div>
      <div className="star-pick" role="radiogroup" aria-label="Értékelés 1–5 csillag">
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} csillag`} className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>
            ★
          </button>
        ))}
      </div>
      <div className="fieldset">
        <span>Hangulat – a te szavaiddal (max. {FEEDBACK_RULES.maxTags} címke)</span>
        {tags.length > 0 && (
          <div className="fb-tags">
            {tags.map((t) => (
              <button type="button" key={t} className="fb-tag own" onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`${t} címke törlése`}>
                {t} ✕
              </button>
            ))}
          </div>
        )}
        <div className="code-row" style={{ marginTop: 0 }}>
          <input
            aria-label="Új hangulatcímke"
            placeholder="pl. élő zene, csendes, jó terasz"
            value={tagInput}
            maxLength={FEEDBACK_RULES.tagMax + 1}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                if (tagInput.trim()) addTag(tagInput);
              }
            }}
          />
          <button type="button" className="btn" onClick={() => addTag(tagInput)} disabled={!tagInput.trim()}>
            Hozzáad
          </button>
        </div>
        {hints.length > 0 && (
          <div className="fb-hints">
            <span className="muted small">Mások itt ezt írták:</span>
            {hints.map((h) => (
              <button type="button" key={h.tag} className="chip small-chip" onClick={() => addTag(h.tag)}>
                {h.tag} · {h.count}
              </button>
            ))}
          </div>
        )}
      </div>
      <label className="fieldset">
        <span>Vélemény (nyilvános, nem kötelező)</span>
        <textarea className="field" rows={3} maxLength={FEEDBACK_RULES.commentMax} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Mi tetszett, mi nem?" />
        <small className="muted">
          {comment.length}/{FEEDBACK_RULES.commentMax}
        </small>
      </label>
      <label className="fieldset">
        <span>Javaslat a helynek – csak a személyzet látja (nem kötelező)</span>
        <textarea className="field" rows={2} maxLength={FEEDBACK_RULES.suggestionMax} value={suggestion} onChange={(e) => setSuggestion(e.target.value)} placeholder="pl. legyen alkoholmentes csapolt sör" />
      </label>
      {errors.length > 0 && (
        <div className="error" role="alert">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        {hasFeedback && (
          <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
            Mégse
          </button>
        )}
        <button className="btn primary" type="submit" disabled={rating === 0}>
          {hasFeedback ? "Módosítás mentése" : "Vélemény beküldése"}
        </button>
      </div>
    </form>
  );
}
