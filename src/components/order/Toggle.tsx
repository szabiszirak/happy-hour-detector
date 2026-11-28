// Gyors be/ki kapcsoló (pl. Elfogyott / Elérhető, akció látható / rejtett). 44 px magas érintési felület.
export function Toggle({ checked, onChange, on, off, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; on: string; off: string; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked ? "is-on" : "is-off"}`} disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="knob" aria-hidden="true" />
      <span className="toggle-text">{checked ? on : off}</span>
    </button>
  );
}
