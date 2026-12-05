// Vevői figyelmeztetés összeg felett: a küszöböt a vendég maga állítja (a böngészőjében marad meg).
// Ha a végösszeg eléri vagy meghaladja, a kosárban figyelmeztetés látszik, a „Fizetés” gomb után pedig
// felugró ablakban kell megerősítenie („Mégsem” / „Átnéztem, fizetek”).
import { useState } from "react";
import { AMOUNT_WARNING, normalizeThreshold, parseStoredThreshold, THRESHOLD_ERROR_TEXT } from "../../domain/order/amountWarning";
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

type Line = { name: string; qty: number; totalHuf: number };

function TopLines({ lines }: { lines: Line[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="small">
      {lines.map((l) => (
        <li key={l.name}>
          {l.qty} × {l.name} – <span className="num">{formatHuf(l.totalHuf)}</span>
        </li>
      ))}
    </ul>
  );
}

export function AmountWarning({ totalHuf, threshold, setThreshold, topLines }: {
  totalHuf: number;
  threshold: number;
  setThreshold: (huf: number) => void;
  topLines: Line[];
}) {
  const [editing, setEditing] = useState(false);
  const over = totalHuf >= threshold;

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
    <div className="amount-warn" role="status">
      <b>⚠ A rendelésed {formatHuf(totalHuf)} – eléri a beállított {formatHuf(threshold)}-os határt.</b>
      <p className="small">Fizetés előtt nézd át a tételeket és a mennyiségeket. Fizetés után a rendelés már nem módosítható.</p>
      <TopLines lines={topLines} />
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

/** A „Fizetés” gomb után felugró megerősítés a beállított határ felett. */
export function AmountConfirmDialog({ totalHuf, threshold, topLines, onCancel, onConfirm }: {
  totalHuf: number;
  threshold: number;
  topLines: Line[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="sheet-bg center amount-confirm-bg" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog amount-confirm" role="alertdialog" aria-modal="true" aria-labelledby="amount-confirm-title" aria-describedby="amount-confirm-desc">
        <p id="amount-confirm-title">⚠ {formatHuf(totalHuf)} – eléri a beállított {formatHuf(threshold)}-os határt</p>
        <div id="amount-confirm-desc" className="small">
          Nézd át a tételeket és a mennyiségeket. Fizetés után a rendelés már nem módosítható.
        </div>
        <TopLines lines={topLines} />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn ghost" autoFocus onClick={onCancel}>
            Mégsem
          </button>
          <button className="btn primary" onClick={onConfirm}>
            Átnéztem, fizetek
          </button>
        </div>
      </div>
    </div>
  );
}
