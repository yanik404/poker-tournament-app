import { useState } from 'react';
import { money, payoutByPlayer, playerContribution } from '../logic/finances';
import { roundBalances } from '../logic/ledger';
import type { FinanceResult, Tournament } from '../types/tournament';

export function Results({
  tournament: t,
  onBack,
  onSaved,
  onNextRound,
  onFinish,
}: {
  tournament: Tournament;
  onBack: () => void;
  onSaved: (result: FinanceResult) => void;
  onNextRound: () => void;
  onFinish: () => void;
}) {
  const [podium, setPodium] = useState<FinanceResult['podium']>(t.result?.podium ?? ['', '', '']);
  const [winningTeamId, setWinningTeamId] = useState(t.result?.winningTeamId ?? '');
  const saved = !!t.result;
  const result = { podium, winningTeamId };
  const payouts = payoutByPlayer(t.players, t.teams, t.finance, result);
  const changes = roundBalances(t, result);
  const places = podium.slice(0, t.players.length);
  const valid =
    places.every(Boolean) && new Set(places).size === places.length && (!t.teams.length || !!winningTeamId);
  return (
    <main className="screen results">
      {!saved && (
        <button className="back" onClick={onBack}>
          ‹ Zurück zur Uhr
        </button>
      )}
      <h1>{saved ? 'Runde gespeichert' : 'Runde beenden'}</h1>
      <section className="panel">
        <h2>Hauptpot · Platzierungen</h2>
        {places.map((id, i) => (
          <label className="select-label podium" key={i}>
            {i + 1}. Platz
            <select
              disabled={saved}
              aria-label={i + 1 + '. Platz'}
              value={id}
              onChange={(e) => {
                const updated: FinanceResult['podium'] = [...podium];
                updated[i] = e.target.value;
                setPodium(updated);
              }}
            >
              <option value="">Spieler wählen</option>
              {t.players.map((p) => (
                <option key={p.id} value={p.id} disabled={podium.includes(p.id) && id !== p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>
      {!!t.teams.length && (
        <section className="panel">
          <h2>Team-Pot</h2>
          <label className="select-label">
            Gewinnerteam
            <select
              disabled={saved}
              aria-label="Gewinnerteam"
              value={winningTeamId}
              onChange={(e) => setWinningTeamId(e.target.value)}
            >
              <option value="">Team wählen</option>
              {t.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name} ·{' '}
                  {team.memberIds.map((id) => t.players.find((p) => p.id === id)?.name).join(' / ')}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}
      <section className="panel">
        <h2>{saved ? 'Turniersaldo nach dieser Runde' : 'Diese Runde'}</h2>
        <div className="settlement-list">
          {t.players.map((p) => {
            const amount = saved ? t.balances![p.id] : changes[p.id];
            return (
              <div key={p.id}>
                <b>{p.name}</b>
                <span>
                  Einzahlung {money(playerContribution(p, t.teams, t.finance))} · Gewinn{' '}
                  {money(payouts[p.id])}
                </span>
                <strong className={amount >= 0 ? 'positive' : 'negative'}>
                  {amount >= 0 ? '+' : ''}
                  {money(amount)}
                </strong>
              </div>
            );
          })}
        </div>
        <p className="hint">
          Mit «Nächste Runde» werden die Salden weitergeführt. Ein neues Turnier beginnt bei null.
        </p>
      </section>
      {!saved ? (
        <button className="primary" disabled={!valid} onClick={() => onSaved(result)}>
          Auszahlung & Saldo speichern
        </button>
      ) : (
        <div className="round-actions">
          <button className="primary" onClick={onNextRound}>
            Nächste Runde
          </button>
          <button className="finish-button" onClick={onFinish}>
            Turnier abschliessen
          </button>
        </div>
      )}
    </main>
  );
}
