import type { ReactNode } from "react";

/** Fejléc: bal felső sarokban mindig ugyanott a Vissza gomb (a kezdőnézet kivételével). */
export function TopBar({ title, sub, right, demo = true, onBack, backLabel = "Vissza" }: { title: string; sub?: string; right?: ReactNode; demo?: boolean; onBack?: () => void; backLabel?: string }) {
  return (
    <>
      <header className="top">
        {onBack ? (
          <button className="back" onClick={onBack} aria-label={backLabel} title={backLabel}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Vissza</span>
          </button>
        ) : (
          <div className="logo" aria-hidden="true">
            🍺
          </div>
        )}
        <div className="grow">
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {right}
      </header>
      {demo && (
        <div className="demo-band" role="note">
          DEMÓ – kitalált hely és árak, szimulált Barion-fizetés. Valódi pénz nem mozog.
        </div>
      )}
    </>
  );
}
