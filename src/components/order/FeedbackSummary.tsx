// Vásárlói vélemények nyilvános összesítője (átlag, eloszlás, a ≥2 vendégtől származó címkék, legutóbbi vélemények).
// Ugyanez jelenik meg a vendég étlapján és a térképes alkalmazás adatlapján. Üres → csak egy üres-állapot szöveg.
import { t as tr, loc } from "../../i18n";
import { formatAverage, type FeedbackSummary } from "../../domain/order/feedback";
import "./feedback.css";

const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
const date = (ms: number) => new Date(ms).toLocaleDateString(loc(), { month: "short", day: "numeric" });

export function FeedbackSummaryView({ summary, emptyText, compact = false }: { summary: FeedbackSummary; emptyText: string; compact?: boolean }) {
  if (summary.count === 0) return <p className="fbk-empty">{emptyText}</p>;
  const max = Math.max(1, ...summary.distribution);
  return (
    <div className="fbk">
      <div className="fbk-head">
        <span className="fbk-avg">{formatAverage(summary.average)}</span>
        <span className="fbk-stars" aria-label={tr("{p0} az 5-ből", { p0: formatAverage(summary.average) })}>
          {stars(summary.average)}
        </span>
        <span className="muted small">{summary.count}{" "}{tr("vélemény")}</span>
        <span className="fbk-verified" title={tr("Csak olyan vendég írhat, aki itt rendelt és fizetett")}>
          {tr("✓ Rendelt itt")}
        </span>
      </div>
      {!compact && (
        <div className="fbk-dist" aria-label={tr("Csillagok eloszlása")}>
          {[5, 4, 3, 2, 1].map((n) => (
            <div className="fbk-dist-row" key={n}>
              <span>{n}★</span>
              <span className="fbk-bar">
                <span style={{ width: `${(summary.distribution[n - 1] / max) * 100}%` }} />
              </span>
              <span>{summary.distribution[n - 1]}</span>
            </div>
          ))}
        </div>
      )}
      {summary.tags.length > 0 && (
        <div className="fbk-tags" aria-label={tr("A vendégek által írt hangulatcímkék")}>
          {summary.tags.map((t) => (
            <span className="fbk-tag" key={t.tag}>
              {t.tag}
              <b>{t.count}</b>
            </span>
          ))}
        </div>
      )}
      {!compact && summary.latest.length > 0 && (
        <ul className="fbk-list">
          {summary.latest.map((f) => (
            <li className="fbk-item" key={f.id}>
              <div className="fbk-meta">
                {"★".repeat(f.rating)}{" "}{tr("· Vendég ·")}{" "}{date(f.createdAt)}
              </div>
              <div>„{f.comment}”</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
