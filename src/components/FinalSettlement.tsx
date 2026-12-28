import { money, cents } from '../logic/finances';
import { cashPayouts } from '../logic/ledger';
import { suggestTransfers } from '../logic/settlement';
import type { Tournament } from '../types/tournament';
import { PaymentMode } from './PaymentMode';

export function FinalSettlement({
  tournament: t,
  onNewTournament,
  onMode,
  onEdit,
}: {
  tournament: Tournament;
  onNewTournament: () => void;
  onMode: (cash: boolean) => void;
  onEdit: (index: number) => void;
}) {
  const balances = t.players.map((p) => ({ ...p, amount: t.balances?.[p.id] ?? 0 }));
  const balanced = balances.reduce((sum, p) => sum + cents(p.amount), 0) === 0;
  const transfers = balanced ? suggestTransfers(balances) : [];
  const cash = cashPayouts(t.players, t.rounds ?? []);
  const total = Object.values(cash).reduce((n, a) => n + cents(a), 0) / 100;
  return (
    <main className="screen results">
      <h1>Turnier abgeschlossen</h1>
      <section className="panel">
        <h2>{t.cash ? 'Aus der Kasse auszahlen' : 'Zahlungsvorschlag'}</h2>
        <PaymentMode tournament={t} onMode={onMode} />
        {!balanced ? (
          <p className="validation">Die Salden ergeben nicht null. Bitte die früheren Zahlungen prüfen.</p>
        ) : t.cash ? (
          <>
            <h3>Gesamte Auszahlung · {money(total)}</h3>
            <div className="settlement-list">
              {t.players
                .filter((p) => cash[p.id] > 0)
                .map((p) => (
                  <div key={p.id}>
                    <b>{p.name}</b>
                    <strong>{money(cash[p.id])}</strong>
                  </div>
                ))}
            </div>
            <p className="hint">Es sind keine weiteren Zahlungen zwischen Spielern nötig.</p>
          </>
        ) : transfers.length ? (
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
              <b>Runde {i + 1}</b>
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
            Korrekturen berechnen alles neu. Bereits ausgeführte Zahlungen werden dabei nicht erfasst.
          </p>
        </section>
      )}
      <button className="primary" onClick={onNewTournament}>
        Neues Turnier erstellen
      </button>
    </main>
  );
}
