import { money } from '../logic/finances';
import { payments } from '../logic/payments';
import type { Tournament } from '../types/tournament';
export function FinalSettlement({
  tournament: t,
  onNewTournament,

  onEdit,
}: {
  tournament: Tournament;
  onNewTournament: () => void;

  onEdit: (index: number) => void;
}) {
  const { balances, balanced, cash, cashRounds, directRounds, transfers, total } = payments(t);
  const direct = directRounds.length > 0 || t.legacyBalances || !cashRounds.length;
  const list = (numbers: number[]) =>
    numbers.length ? (numbers.length > 1 ? 'Runden ' : 'Runde ') + numbers.join(', ') : '';
  return (
    <main className="screen results">
      <h1>Turnier abgeschlossen</h1>
      {!balanced ? (
        <p className="validation">Einsätze und Gewinne stimmen nicht überein. Bitte die Runden prüfen.</p>
      ) : (
        <>
          {!!cashRounds.length && (
            <section className="panel">
              <h2>Aus der Kasse auszahlen</h2>
              <p className="hint">{list(cashRounds)} · Die Einsätze liegen bereits in der Kasse.</p>
              <h3>Gesamte Auszahlung · {money(total)}</h3>
              <div className="settlement-list">
                {cash.map((p) => (
                  <div key={p.id}>
                    <b>{p.name}</b>
                    <strong>{money(p.amount)}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
          {direct && (
            <section className="panel">
              <h2>Zahlungsvorschlag</h2>
              <p className="hint">
                {list(directRounds)}
                {t.legacyBalances
                  ? directRounds.length
                    ? ' und übernommene Salden'
                    : 'Übernommene Salden'
                  : ''}{' '}
                · Nur offene Einsätze untereinander verrechnen.
              </p>
              {transfers.length ? (
                <ol className="transfer-list">
                  {transfers.map((x, i) => (
                    <li key={i}>
                      <b>{x.from}</b>
                      <span>gibt {money(x.amount)} an</span>
                      <b>{x.to}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="hint">Alle Salden sind bereits ausgeglichen.</p>
              )}
            </section>
          )}
        </>
      )}
      <section className="panel">
        <h2>Endsaldo</h2>
        <p className="hint">Gewinn abzüglich Einsätzen über alle Runden. Nur zur Übersicht.</p>
        <div className="settlement-list">
          {balances.map((p) => (
            <div key={p.id}>
              <b>{p.name}</b>
              <strong className={p.amount >= 0 ? 'positive' : 'negative'}>
                {p.amount >= 0 ? '+' : ''}
                {money(p.amount)}
              </strong>
            </div>
          ))}
        </div>
      </section>
      {!!t.rounds?.length && (
        <section className="panel">
          <h2>Ergebnisse</h2>
          {t.rounds.map((r, i) => (
            <div key={i} className="round-summary">
              <b>
                Runde {i + 1} · {r.cash ? 'Kasse' : 'Verrechnen'}
              </b>
              <span>
                {r.result.podium
                  .map((id) => t.players.find((p) => p.id === id)?.name)
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <button
                className="back"
                aria-label={'Runde ' + (i + 1) + ' korrigieren'}
                onClick={() => onEdit(i)}
              >
                Korrigieren
              </button>
            </div>
          ))}
          <p className="hint">
            Platzierung und Zahlungsart lassen sich pro Runde korrigieren. Bereits ausgeführte Zahlungen
            werden dabei nicht erfasst.
          </p>
        </section>
      )}
      <button className="primary" onClick={onNewTournament}>
        Neues Turnier erstellen
      </button>
    </main>
  );
}
