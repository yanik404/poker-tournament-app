import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { balanceDetails, rankingDetails, type roundDetail } from '../logic/balanceDetails';
import { cents } from '../logic/finances';
import type { FinanceResult, Session, Tournament } from '../types/tournament';
import '../balance.css';

type Entry = ReturnType<typeof roundDetail> & { game?: number };
type Props = { name: string; amount: number } & (
  { t: Tournament; id: string; preview?: FinanceResult } | { session: Session }
);
const currency = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pot = (n: number) => currency.format(n / 100).replace(/\.00$/, '') + ' CHF';
const signed = (n: number) =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + currency.format(Math.abs(n) / 100) + ' CHF';
const shade = (n: number) => (n < 0 ? 'negative' : n > 0 ? 'positive' : '');
const label = (r: Entry) => (r.game ? 'Turnier ' + r.game + ' · ' : '') + 'Runde ' + r.number;

function Line({ title, note, amount }: { title: string; note?: string; amount: number }) {
  return (
    <div className="calc-line">
      <div>
        {title}
        {note && <small>{note}</small>}
      </div>
      <b className={shade(amount)}>{signed(amount)}</b>
    </div>
  );
}
function Receipt({ r }: { r: Entry }) {
  const rate = r.percent.toLocaleString('de-CH', { maximumFractionDigits: 2 });
  const teamNote = r.won
    ? pot(r.teamPot) + ' geteilt durch ' + r.teamSize
    : r.winner
      ? r.winner + ' hat gewonnen'
      : 'Gewinnerteam noch offen';
  return (
    <div className="receipt">
      <Line title="Buy-in" amount={-r.buyIn} />
      {r.teamCost > 0 && (
        <Line
          title="Teambeitrag"
          note={r.partners.length ? r.team + ' mit ' + r.partners.join(' und ') : r.team}
          amount={-r.teamCost}
        />
      )}
      {r.mainPot > 0 && (
        <Line
          title={r.place ? r.place + '. Platz' : 'Hauptpot'}
          note={
            r.place
              ? rate + ' % von ' + pot(r.mainPot)
              : r.pending
                ? 'Bisher kein Preis zugeteilt'
                : 'Kein Preisplatz'
          }
          amount={r.main}
        />
      )}
      {r.teamCost > 0 && <Line title={r.won ? 'Teamsieg' : 'Team-Pot'} note={teamNote} amount={r.share} />}
      {((r.won && r.teamPot % r.teamSize !== 0) || r.roundedMain) && (
        <small>Restliche Rappen sind in den Beträgen enthalten.</small>
      )}
      <div className="receipt-total">
        <b>Diese Runde</b>
        <b className={shade(r.net)}>{signed(r.net)}</b>
      </div>
      <small>
        {r.pending
          ? 'Vorschau · Die Platzierung oder das Gewinnerteam ist noch offen.'
          : r.cash
            ? 'Einsatz schon in der Kasse. Sie zahlt den Gewinn aus.'
            : 'Einsatz und Gewinn werden am Ende verrechnet.'}
      </small>
    </div>
  );
}

function Breakdown({ data, onDismiss }: { data: Props; onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const ranking = 'session' in data;
  const preview = !ranking && data.preview;
  const { carry, items } = ranking
    ? rankingDetails(data.session, data.name)
    : balanceDetails(data.t, data.id, data.preview);
  const last = items[items.length - 1];
  const previous = items.slice(0, -1);
  const before = previous.reduce((s, r) => s + r.net, carry);
  const total = cents(data.amount);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  const history = previous
    .slice()
    .reverse()
    .map((r, i) => (
      <details key={i}>
        <summary>
          <span>{label(r)}</span>
          <b className={shade(r.net)}>{signed(r.net)}</b>
        </summary>
        <Receipt r={r} />
      </details>
    ));
  return createPortal(
    <dialog
      className="table-dialog balance-dialog"
      ref={ref}
      aria-labelledby="balance-title"
      onClose={onDismiss}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <div>
        <div className="table-heading">
          <h2 id="balance-title">{data.name}</h2>
          <button className="back" onClick={() => ref.current?.close()}>
            Schliessen
          </button>
        </div>
        <div className="balance-top">
          <b>{ranking ? 'Alle Turniere' : preview ? 'Rundensaldo · Vorschau' : 'Turniersaldo'}</b>
          <strong className={shade(total)}>{signed(total)}</strong>
        </div>
        {(previous.length > 0 || carry !== 0) && (
          <>
            <div className="balance-sums">
              {previous.length ? (
                <details className="earlier">
                  <summary>
                    <span>Saldo vorher</span>
                    <b className={shade(before)}>{signed(before)}</b>
                  </summary>
                  {previous.length === 1 ? (
                    <>
                      <h3>{label(previous[0])} im Detail</h3>
                      <Receipt r={previous[0]} />
                    </>
                  ) : (
                    history
                  )}
                  {!!carry && <Line title="Übertrag aus früherem Spielstand" amount={carry} />}
                </details>
              ) : (
                <Line title="Übertrag" amount={carry} />
              )}
              {last && <Line title={label(last)} amount={last.net} />}
              {preview && <Line title={'Stand nach Runde ' + last.number} amount={before + last.net} />}
            </div>
          </>
        )}
        {last && (
          <>
            <h3>{label(last)} im Detail</h3>
            <Receipt r={last} />
          </>
        )}

        {!ranking && !preview && (
          <p className="hint">
            Der Saldo zeigt Gewinn oder Verlust. Was noch zu zahlen ist, steht in der Abrechnung.
          </p>
        )}
        {ranking && (
          <p className="hint">Alle gespeicherten Runden unter diesem Namen, ohne alte Überträge.</p>
        )}
      </div>
    </dialog>,
    document.body,
  );
}

export function BalanceInfo(props: Props) {
  const [open, setOpen] = useState(false);
  const n = cents(props.amount);
  const scope = 'session' in props ? 'Rangliste' : props.preview ? 'Rundensaldo' : 'Turniersaldo';
  return (
    <div className="balance-amount">
      <strong className={shade(n)}>{signed(n)}</strong>
      <button
        type="button"
        className="info-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={scope + ' von ' + props.name + ' erklären'}
        onClick={() => setOpen(true)}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5" />
          <circle cx="12" cy="7.6" r="1.15" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {open && <Breakdown data={props} onDismiss={() => setOpen(false)} />}
    </div>
  );
}
