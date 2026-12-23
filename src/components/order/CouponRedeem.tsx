// Pult: kupon beváltása – a vendég 4 karakteres kódja (az appból) vagy egy titkos kód szava. A szerver dönt:
// érvényes-e, nem járt-e le (10 perc), használta-e már a vendég ma / ezen a héten, és nem fogyott-e el.
import { t as tr, loc } from "../../i18n";
import { useState } from "react";
import { useBackend } from "./OrderApp";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { staffRedeemCoupon, type RedeemResult } from "../../domain/order/couponService";

export function CouponRedeem() {
  const { backend } = useBackend();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<RedeemResult | null>(null);
  const [busy, setBusy] = useState(false);
  const data = backend.store.data;
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const todays = data.redemptions.filter((r) => r.venueId === DEMO_VENUE.id && r.via === "bar" && r.at >= todayStart).length;

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    setBusy(true);
    const r = await staffRedeemCoupon(backend.deps, DEMO_STAFF, DEMO_VENUE.id, input);
    setBusy(false);
    setResult(r);
    if (r.ok) setInput("");
  }

  return (
    <>
      <button className="btn" onClick={() => (setOpen(true), setResult(null))}>
        {tr("🎟️ Kupon beváltása")}
        {todays > 0 ? tr(" (ma {n})", { n: todays }) : ""}
      </button>
      {open && (
        <div className="sheet-bg" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="sheet redeem-sheet" role="dialog" aria-modal="true" aria-label={tr("Kupon beváltása")}>
            <div className="row spread">
              <h2>{tr("Kupon beváltása")}</h2>
              <button className="btn ghost small" onClick={() => setOpen(false)}>
                {tr("Bezárás")}
              </button>
            </div>
            <p className="muted small">{tr("Írd be a vendég telefonján látható 4 karakteres kódot (vagy a titkos kód szavát, pl. szórólapról).")}</p>
            <form className="redeem-row" onSubmit={redeem}>
              <input
                className="field redeem-input"
                aria-label={tr("Beváltókód")}
                placeholder="K7P3"
                value={input}
                maxLength={20}
                autoFocus
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => (setInput(e.target.value.toUpperCase()), setResult(null))}
              />
              <button className="btn primary" type="submit" disabled={busy || !input.trim()}>
                {tr("Beváltás")}
              </button>
            </form>
            {result &&
              (result.ok ? (
                <div className="card led-left redeem-ok" role="status">
                  <b>{tr("✓ Érvényes – beváltva")}</b>
                  <div>
                    <b>{result.title}</b> · {result.deal}
                  </div>
                  {result.instructions.length > 0 && (
                    <ul className="redeem-list">
                      {result.instructions.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  )}
                  <div className="muted small">
                    {result.perGuest} · {tr("eddig {n} beváltás", { n: result.usedCount })}
                    {result.maxUses !== undefined ? ` / ${result.maxUses}` : ""} · {new Date().toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              ) : (
                <div className="card led-left warn" role="alert">
                  <b>{tr("✗ Nem váltható be")}</b>
                  <div>{result.message}</div>
                </div>
              ))}
          </div>
        </div>
      )}
    </>
  );
}
