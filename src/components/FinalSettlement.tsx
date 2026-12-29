import { BalanceInfo } from './BalanceInfo';
import { useRef, type MouseEvent } from 'react';
import { money } from '../logic/finances';
import { paymentPlan, party, roundSummary, settlementText } from '../logic/paymentStatus';
import { Share } from './Share';
import type { Tournament, Payment } from '../types/tournament';
export function FinalSettlement({
  tournament: t,
  onNewTournament,
  onNextRound,
  onPaid,
  ranking,
  onEdit,
}: {
  tournament: Tournament;
  onPaid: (items: Payment[]) => void;
  ranking: React.ReactNode;
  onNextRound: () => void;
  onNewTournament: () => void;

  onEdit: (index: number) => void;
}) {
  // Rows move as they are paid. Suppress a second physical tap on the same
  // spot before it reaches the next row. A label can forward a second click to its checkbox.
  // Count each pointer press once and leave keyboard activation alone.
  const pointer = useRef(false);
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);
  function preventRepeat(e: MouseEvent<HTMLElement>) {
    if (!e.detail || !pointer.current) return;
    pointer.current = false;
    const tap = lastTap.current;
    const now = performance.now();
    if (tap && now - tap.at < 500 && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 28) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    lastTap.current = (e.target as Element).closest('.transfer-list label')
      ? { x: e.clientX, y: e.clientY, at: now }
      : null;
  }
  const plan = paymentPlan(t);
  const { balances, balanced, cashRounds, directRounds, total, open, paid, adjusted } = plan;
  const text = settlementText(t, plan);
  const cash = open.filter((x) => x.from === null);
  const transfers = open.filter((x) => x.from !== null);
  const checklist = (items: Payment[], done = false) => (
    <ol className="transfer-list">
      {items.map((x, i) => (
        <li key={JSON.stringify([x.from, x.to, x.amount, i])}>
          <label>
            <input
              type="checkbox"
              checked={done}
              onChange={() => onPaid(done ? paid.filter((item) => item !== x) : [...paid, x])}
            />
            <span>
              <b>{party(t, x.from)}</b> → <b>{party(t, x.to)}</b>
              <small>
                {money(x.amount)} · {done ? 'Bezahlt' : 'Als bezahlt markieren'}
              </small>
            </span>
          </label>
        </li>
      ))}
    </ol>
  );
  const direct = directRounds.length > 0 || t.legacyBalances || !cashRounds.length;
  const list = (numbers: number[]) =>
    numbers.length ? (numbers.length > 1 ? 'Runden ' : 'Runde ') + numbers.join(', ') : '';
  return (
    <main
      className="screen results"
      onPointerDownCapture={() => {
        pointer.current = true;
      }}
      onClickCapture={preventRepeat}
    >
      <h1>Turnierabrechnung</h1>
      <button className="table-action" onClick={onNextRound}>
        Nächste Runde mit denselben Spielern
      </button>
      {!balanced ? (
        <p className="validation">Einsätze und Gewinne stimmen nicht überein. Bitte die Runden prüfen.</p>
      ) : (
        <>
          {adjusted && (
            <section className="panel">
              <h2>Aktueller Zahlungsstand</h2>
              <p className="hint">
                Bereits gezahlte Beträge sind abgezogen. Auch Rückzahlungen sind hier berücksichtigt.
              </p>
              {open.length ? checklist(open) : <p className="hint">Keine Zahlung mehr offen.</p>}
            </section>
          )}
          {!adjusted && !!cashRounds.length && (
            <section className="panel">
              <h2>Aus der Kasse auszahlen</h2>
              <p className="hint">{list(cashRounds)} · Die Einsätze liegen bereits in der Kasse.</p>
              <h3>Gesamte Auszahlung · {money(total)}</h3>
              {cash.length ? checklist(cash) : <p className="hint">Keine Auszahlung mehr offen.</p>}
            </section>
          )}
          {!adjusted && direct && (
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
                checklist(transfers)
              ) : (
                <p className="hint">Alle Salden sind bereits ausgeglichen.</p>
              )}
            </section>
          )}
          {!!paid.length && (
            <section className="panel paid">
              <h2>
                {open.length ? 'Schon bezahlt' : 'Alles bezahlt'} · {paid.length}
              </h2>
              <p className="hint">Häkchen entfernen, um eine Zahlung wieder zu öffnen.</p>
              {checklist(paid, true)}
            </section>
          )}
          <Share key={text} text={text} />
        </>
      )}
      <section className="panel">
        <h2>Endsaldo</h2>
        <p className="hint">Gewinn abzüglich Einsätzen über alle Runden. Nur zur Übersicht.</p>
        <div className="settlement-list">
          {balances.map((p) => (
            <div key={p.id}>
              <b>{p.name}</b>
              <BalanceInfo name={p.name} amount={p.amount} t={t} id={p.id} />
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
              <span>{roundSummary(t, i)}</span>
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
            Platzierung und Zahlungsart lassen sich pro Runde korrigieren. Markierte Zahlungen bleiben
            berücksichtigt. Bei einem Wechsel der Zahlungsart bitte prüfen, welche Einsätze tatsächlich in
            der Kasse liegen.
          </p>
        </section>
      )}
      {ranking}
      <button className="primary" onClick={onNewTournament}>
        Neues Turnier erstellen
      </button>
    </main>
  );
}
