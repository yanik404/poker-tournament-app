import { BalanceInfo } from './BalanceInfo';
import { ranking } from '../logic/ranking';
import { money } from '../logic/finances';
import type { Session } from '../types/tournament';
export function Ranking({ session }: { session: Session }) {
  const rows = ranking(session);
  if (!rows.length) return null;
  return (
    <details className="panel ranking">
      <summary>Rangliste · alle Turniere</summary>
      <p className="hint">
        Gespeicherte Runden in diesem Browser, nach Saldo sortiert. Gleiche Namen zählen zusammen. Siege
        zählen für Platz 1. Alte Salden ohne Rundendetails sind ausgenommen.
      </p>
      <ol>
        {rows.map((r, i) => (
          <li key={r.name}>
            <div>
              <b>
                {i + 1}. {r.name}
              </b>
              <BalanceInfo name={r.name} amount={r.net / 100} session={session} />
            </div>
            <small>
              {r.rounds} {r.rounds === 1 ? 'Runde' : 'Runden'} · {r.wins} {r.wins === 1 ? 'Sieg' : 'Siege'}
            </small>
            <small>
              Gewinn {money(r.profit / 100)} · Verlust {money(Math.abs(r.loss) / 100)}
            </small>
          </li>
        ))}
      </ol>
    </details>
  );
}
