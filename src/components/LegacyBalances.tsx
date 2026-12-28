import { cents, money } from '../logic/finances';
import type { Tournament } from '../types/tournament';
export function LegacyBalances({
  tournament: t,
  onDecide,
}: {
  tournament: Tournament;
  onDecide: (include: boolean) => void;
}) {
  const amounts = t.pendingBalances!;
  const balanced = Object.values(amounts).reduce((sum, n) => sum + cents(n), 0) === 0;
  return (
    <main className="screen results">
      <h1>Frühere Salden prüfen</h1>
      <section className="panel">
        <p>
          Die alte Version hat diese Beträge gespeichert. Sie können aus mehreren Runden oder bereits
          bezahlten Turnieren stammen.{' '}
          {t.result ? 'Die letzte gespeicherte Runde bleibt separat erhalten.' : ''}
        </p>
        <div className="settlement-list">
          {t.players.map((p) => (
            <div key={p.id}>
              <b>{p.name}</b>
              <strong>{money(amounts[p.id] ?? 0)}</strong>
            </div>
          ))}
        </div>
        <p className="hint">
          Nur übernehmen, wenn alle Beträge noch offen sind. Andernfalls die alten Beträge separat klären.
        </p>
        {!balanced && (
          <p className="validation">
            Die alten Beträge ergeben nicht null und können nicht automatisch übernommen werden.
          </p>
        )}
      </section>
      <div className="round-actions">
        <button className="primary" onClick={() => onDecide(false)}>
          Ohne alte Salden fortfahren
        </button>
        <button disabled={!balanced} onClick={() => onDecide(true)}>
          Offene Salden übernehmen
        </button>
      </div>
    </main>
  );
}
