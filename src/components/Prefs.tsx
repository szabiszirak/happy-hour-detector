import type { Currency, Lang } from "../domain/currency";
import { getCurrency, getLang, setCurrency, setLang, t } from "../i18n";

/** Fejléc: nyelv (HU / EN) és az átszámított árak devizája (€ / $) – két kis legördülő. */
export function PrefsSwitch() {
  return (
    <div className="prefs-switch">
      <select aria-label="Nyelv / Language" title="Nyelv / Language" value={getLang()} onChange={(e) => setLang(e.target.value as Lang)}>
        <option value="hu">HU</option>
        <option value="en">EN</option>
      </select>
      <select aria-label={t("Átszámított árak devizája")} title={t("Átszámított árak devizája")} value={getCurrency()} onChange={(e) => setCurrency(e.target.value as Currency)}>
        <option value="EUR">€ EUR</option>
        <option value="USD">$ USD</option>
      </select>
    </div>
  );
}
