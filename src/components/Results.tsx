import { suggestedPodium } from '../logic/table';
import { PaymentMode } from './PaymentMode';
import { validResult, roundBalances } from '../logic/ledger';
import { mainPrizes, money, payoutByPlayer, playerContribution } from '../logic/finances';

import type { FinanceResult, Tournament } from '../types/tournament';

export function Results({
  tournament: t,
  onBack,
  onDraft,
  onEdit,
  onSaved,
  onNextRound,
  onFinish,
  onCancel,
  onMode,
}: {
  tournament: Tournament;
  onBack: () => void;
  onDraft: (r: FinanceResult) => void;
  onEdit: () => void;
  onSaved: (result: FinanceResult) => void;
  onNextRound: () => void;
  onFinish: () => void;
  onCancel?: () => void;
  onMode: (cash: boolean) => void;
}) {
  const editing = t.editing !== undefined;
  const saved = !!t.result;
  const result: FinanceResult = t.draft ?? t.result ?? suggestedPodium(t);
  const { podium, winningTeamId = '' } = result;
  const prizes = mainPrizes(t.players, t.finance);
  const payouts = payoutByPlayer(t.players, t.teams, t.finance, result);
  const members = t.teams
    .find((team) => team.id === winningTeamId)
    ?.memberIds.map((id) => t.players.find((p) => p.id === id)?.name);
  const changes = roundBalances(t, result);
  const places = podium.slice(0, t.players.length);
  const valid = validResult(t, result);
  const suggested = !saved && !editing ? suggestedPodium(t).podium : undefined;
  const mismatch = suggested?.[0] && suggested.some((id, i) => id !== podium[i]);
  return (
    <main className="screen results">
      {!saved && (
        <button className="back" onClick={onBack}>
          {editing ? '‹ Korrektur abbrechen' : '‹ Zurück zur Uhr'}
        </button>
      )}
      <h1>
        {editing
          ? 'Runde ' + (t.editing! + 1) + ' korrigieren'
          : saved
            ? 'Runde gespeichert'
            : 'Runde beenden'}
      </h1>
      {suggested && mismatch && (
        <section className="panel">
          <p className="hint">Die Platzierung weicht vom Tisch ab. Bitte vor dem Speichern prüfen.</p>
          <button className="table-action" onClick={() => onDraft({ ...result, podium: suggested })}>
            Platzierung vom Tisch übernehmen
          </button>
        </section>
      )}
      {editing && (
        <section className="panel">
          <PaymentMode tournament={t} onMode={onMode} />
        </section>
      )}
      {!prizes.some(Boolean) && (
        <section className="panel">
          <label className="select-label">
            Rundensieger (optional)
            <select
              disabled={saved}
              aria-label="Rundensieger (optional)"
              value={podium[0]}
              onChange={(e) => onDraft({ ...result, podium: [e.target.value, '', ''] })}
            >
              <option value="">Ohne Platzierung</option>
              {t.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}
      {prizes.some(Boolean) && (
        <section className="panel">
          <h2>Hauptpot · Platzierungen</h2>
          {places.map(
            (id, i) =>
              prizes[i] > 0 && (
                <label className="select-label podium" key={i}>
                  {i + 1}. Platz
                  <select
                    disabled={saved}
                    aria-label={i + 1 + '. Platz'}
                    value={id}
                    onChange={(e) => {
                      const updated: FinanceResult['podium'] = [...podium];
                      for (let j = 0; j < updated.length; j++) if (!prizes[j]) updated[j] = '';
                      updated[i] = e.target.value;
                      onDraft({ ...result, podium: updated });
                    }}
                  >
                    <option value="">Spieler wählen</option>
                    {t.players.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={podium.some((other, k) => k !== i && prizes[k] > 0 && other === p.id)}
                      >
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              ),
          )}
        </section>
      )}
      {!!t.teams.length && t.finance.teamPot > 0 && (
        <section className="panel">
          <h2>Team-Pot</h2>
          <label className="select-label">
            Gewinnerteam
            <select
              disabled={saved}
              aria-label="Gewinnerteam"
              value={winningTeamId}
              onChange={(e) => onDraft({ ...result, winningTeamId: e.target.value })}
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
          {members && <p className="hint">{members.join(' · ')}</p>}
        </section>
      )}
      <section className="panel">
        <p className="hint">
          {t.cash
            ? 'Die Kasse zahlt den Gewinn dieser Runde beim Turnierabschluss aus.'
            : 'Die Einsätze dieser Runde werden beim Turnierabschluss verrechnet.'}
        </p>
        <h2>{saved ? 'Turniersaldo nach dieser Runde' : 'Diese Runde'}</h2>
        <div className="settlement-list">
          {t.players.map((p) => {
            const amount = saved ? t.balances![p.id] : changes[p.id];
            return (
              <div key={p.id}>
                <b>{p.name}</b>
                <span>
                  Einsatz {money(playerContribution(p, t.teams, t.finance))} · Gewinn {money(payouts[p.id])}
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
          {editing ? 'Korrektur speichern' : 'Auszahlung & Saldo speichern'}
        </button>
      ) : (
        <div className="round-actions">
          <button className="back" onClick={onEdit}>
            Ergebnis korrigieren
          </button>
          <p className="hint">
            Alle Spieler und Salden bleiben erhalten. Für die nächste Runde kannst du die Zeit ändern.
            Aktive Teams werden neu ausgelost.
          </p>
          <button className="primary" onClick={onNextRound}>
            Nächste Runde
          </button>
          <button className="finish-button" onClick={onFinish}>
            Turnier abschliessen
          </button>
        </div>
      )}
      {!saved && !editing && onCancel && (
        <button className="back cancel-round" onClick={onCancel}>
          Runde abbrechen & abrechnen
        </button>
      )}
    </main>
  );
}
