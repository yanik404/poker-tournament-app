import { money, cents } from '../logic/finances';
import { suggestTransfers } from '../logic/settlement';
import type { Tournament } from '../types/tournament';
export function FinalSettlement({
  tournament,
  onNewTournament,
}: {
  tournament: Tournament;
  onNewTournament: () => void;
}) {
  const balances = tournament.players.map((player) => ({
    id: player.id,
    name: player.name,
    amount: tournament.balances?.[player.id] ?? 0,
  }));
  const balanced = balances.reduce((sum, p) => sum + cents(p.amount), 0) === 0;
  const transfers = balanced ? suggestTransfers(balances) : [];
  return (
    <main className="screen results">
      <h1>Turnier abgeschlossen</h1>
      <section className="panel">
        <h2>Endsaldo</h2>
        {tournament.legacyBalances && (
          <p className="validation">Alter Spielstand mit früheren Salden. Bitte vor dem Bezahlen prüfen.</p>
        )}
        <div className="settlement-list">
          {balances.map((balance) => (
            <div key={balance.id}>
              <b>{balance.name}</b>
              <strong className={balance.amount >= 0 ? 'positive' : 'negative'}>
                {balance.amount >= 0 ? '+' : ''}
                {money(balance.amount)}
              </strong>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Zahlungsvorschlag</h2>
        {!balanced ? (
          <p className="validation">
            Die übernommenen Salden ergeben nicht null. Bitte die früheren Zahlungen prüfen.
          </p>
        ) : transfers.length ? (
          <ol className="transfer-list">
            {transfers.map((transfer, index) => (
              <li key={index}>
                <b>{transfer.from}</b>
                <span>gibt {money(transfer.amount)} an</span>
                <b>{transfer.to}</b>
              </li>
            ))}
          </ol>
        ) : (
          <p className="hint">Alle Salden sind bereits ausgeglichen.</p>
        )}
      </section>
      <button className="primary" onClick={onNewTournament}>
        Neues Turnier erstellen
      </button>
    </main>
  );
}
