// Vevői figyelmeztetés összeg felett: a küszöböt a vendég maga állítja (a böngészőjében marad meg).
// Ha a végösszeg eléri vagy meghaladja, fizetés előtt pipával meg kell erősítenie, hogy átnézte.
import { useEffect, useState } from "react";
import { AMOUNT_WARNING, normalizeThreshold, parseStoredThreshold, THRESHOLD_ERROR_TEXT, type AmountAck } from "../../domain/order/amountWarning";
import { formatHuf } from "../../domain/order/money";

const KEY = "sas.amountWarnHuf";

export function useAmountThreshold(): [number, (huf: number) => void] {
  const [v, setV] = useState(() => {
    try {
      return parseStoredThreshold(localStorage.getItem(KEY));
    } catch {
      return AMOUNT_WARNING.defaultHuf;
    }
  });
  const set = (huf: number) => {
    setV(huf);
    try {
      localStorage.setItem(KEY, String(huf));
    } catch {
      /* privát mód: a munkamenetben marad */
    }
  };
  return [v, set];
}

function ThresholdEditor({ value, onChange, onDone }: { value: number; onChange: (huf: number) => void; onDone: () => void }) {
  const [text, setText] = useState(String(value));
  const [err, setErr] = useState<string | null>(null);
  const save = (raw: string | number) => {
    const r = normalizeThreshold(raw);
    if (!r.ok) return setErr(THRESHOLD_ERROR_TEXT[r.error]);
    setErr(null);
    onChange(r.huf);
    onDone();
  };
  return (
    <div className="threshold-edit">
      <div className="chips">
        {AMOUNT_WARNING.presets.map((p) => (
          <button key={p} type="button" className={`chip ${value === p ? "on" : ""}`} onClick={() => save(p)}>
            {formatHuf(p)}
          </button>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          save(text);
        }}
      >
        <input
          className="field"
          inputMode="numeric"
          aria-label="Figyelmeztetési határ forintban"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <span className="muted">Ft</span>
        <button className="btn small" type="submit">
          Mentés
        </button>
      </form>
      {err && <div className="error small">{err}</div>}
    </div>
  );
}

export function AmountWarning({ totalHuf, threshold, setThreshold, ack, setAck, topLines }: {
  totalHuf: number;
  threshold: number;
  setThreshold: (huf: number) => void;
  ack: AmountAck | null;
  setAck: (a: AmountAck | null) => void;
  topLines: { name: string; qty: number; totalHuf: number }[];
}) {
  const [editing, setEditing] = useState(false);
  const over = totalHuf >= threshold;
  const checked = !!ack && ack.totalHuf === totalHuf && ack.thresholdHuf === threshold;
  // ha közben változott az összeg vagy a határ, a pipa elvész
  useEffect(() => {
    if (ack && !checked) setAck(null);
  }, [ack, checked, setAck]);

  if (!over)
    return (
      <div className="threshold-line muted small">
        Figyelmeztetés {formatHuf(threshold)} felett{" "}
        <button className="link-btn" onClick={() => setEditing(!editing)} aria-expanded={editing}>
          ✎ módosítás
        </button>
        {editing && <ThresholdEditor value={threshold} onChange={setThreshold} onDone={() => setEditing(false)} />}
      </div>
    );
  return (
    <div className="amount-warn" role="alert">
      <b>⚠ A rendelésed {formatHuf(totalHuf)} – eléri a beállított {formatHuf(threshold)}-os határt.</b>
      <p className="small">Fizetés előtt nézd át a tételeket és a mennyiségeket. Fizetés után a rendelés már nem módosítható.</p>
      {topLines.length > 0 && (
        <ul className="small">
          {topLines.map((l) => (
            <li key={l.name}>
              {l.qty} × {l.name} – <span className="num">{formatHuf(l.totalHuf)}</span>
            </li>
          ))}
        </ul>
      )}
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => setAck(e.target.checked ? { totalHuf, thresholdHuf: threshold } : null)} />
        <span>Átnéztem a tételeket és az összeget.</span>
      </label>
      <div className="small">
        Határ: <b className="num">{formatHuf(threshold)}</b>{" "}
        <button className="link-btn" onClick={() => setEditing(!editing)} aria-expanded={editing}>
          ✎ módosítás
        </button>
      </div>
      {editing && <ThresholdEditor value={threshold} onChange={setThreshold} onDone={() => setEditing(false)} />}
    </div>
  );
}
