// Pult → Visszajelzések: a vendégek véleményei, címkéi (mind, darabszámmal) és a csak személyzetnek szóló javaslatok.
// A személyzet nem ír, nem töröl és nem rejt el véleményt – csak olvas, és a javaslatokat olvasottnak jelöli.
import { t as tr, loc } from "../../i18n";
import { useEffect, useState } from "react";
import { useBackend } from "./OrderApp";
import { TopBar } from "./TopBar";
import { FeedbackSummaryView } from "./FeedbackSummary";
import { DEMO_STAFF, DEMO_VENUE } from "../../data/order/demoSeed";
import { backAction } from "../../domain/order/navigation";
import { staffFeedbackInbox, staffMarkSuggestionRead, type FeedbackInbox as Inbox } from "../../domain/order/service";
import { usePerformBack } from "./nav";

const dt = (ms: number) => new Date(ms).toLocaleString(loc(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function FeedbackInbox() {
  const { backend, version } = useBackend();
  const performBack = usePerformBack();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  useEffect(() => {
    staffFeedbackInbox(backend.deps, DEMO_STAFF, DEMO_VENUE.id).then((r) => setInbox(r.ok ? r.value : null));
  }, [backend, version]);
  return (
    <>
      <TopBar title={tr("Visszajelzések")} sub={DEMO_VENUE.name} onBack={() => performBack(backAction({ name: "feedback" }))} />
      <main className="wide">
        <p className="muted small">
          {tr("Ezeket a vendégek írták a kihozott rendelésük után. A véleményeket nem lehet szerkeszteni vagy elrejteni – a javaslatokat csak ti látjátok.")}
        </p>
        {!inbox ? null : (
          <div className="inbox-grid">
            <section className="card" aria-label={tr("Összesítő")}>
              <h3>{tr("Értékelés")}</h3>
              <FeedbackSummaryView summary={inbox.summary} emptyText={tr("Még nincs vélemény.")} />
              {inbox.allTags.length > 0 && (
                <>
                  <h3>{tr("Minden címke")}</h3>
                  <p className="muted small">{tr("Nyilvánosan csak a legalább 2 vendégtől származó címkék látszanak.")}</p>
                  <div className="fb-tags">
                    {inbox.allTags.map((t) => (
                      <span key={t.tag} className={`fb-tag ${t.count < 2 ? "own" : ""}`}>
                        {t.tag} · {t.count}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </section>
            <section className="card" aria-label={tr("Javaslatok")}>
              <h3>
                {tr("Javaslatok a helynek")}{" "}{inbox.unread > 0 && <span className="badge warn">{inbox.unread}{" "}{tr("új")}</span>}
              </h3>
              {!inbox.suggestions.length && <p className="muted small">{tr("Még nincs javaslat.")}</p>}
              <ul className="inbox-list">
                {inbox.suggestions.map((s) => (
                  <li key={s.id} className={s.readAt ? "read" : "unread"}>
                    <div>„{s.text}”</div>
                    <div className="row spread small muted">
                      <span>{dt(s.updatedAt ?? s.createdAt)}</span>
                      <button className="btn ghost small" onClick={() => staffMarkSuggestionRead(backend.deps, DEMO_STAFF, DEMO_VENUE.id, s.id, !s.readAt)}>
                        {s.readAt ? tr("Olvasatlannak jelöl") : "Elolvastam"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card wide-col" aria-label={tr("Minden vélemény")}>
              <h3>{tr("Minden vélemény (")}{inbox.feedback.length})</h3>
              <ul className="inbox-list">
                {inbox.feedback.map((f) => (
                  <li key={f.id}>
                    <div className="row spread">
                      <span className="fb-stars-static">{"★".repeat(f.rating)}</span>
                      <span className="muted small">{dt(f.updatedAt ?? f.createdAt)}</span>
                    </div>
                    {f.comment && <div>„{f.comment}”</div>}
                    {f.tags.length > 0 && <div className="muted small">{f.tags.join(" · ")}</div>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
