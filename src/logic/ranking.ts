import type { Session } from '../types/tournament';
import { backups } from './sessions';
import { roundBalances } from './ledger';
import { cents, ledgerKey } from './finances';

export function ranking(session: Session) {
  const totals = new Map<
    string,
    { name: string; rounds: number; wins: number; profit: number; loss: number; net: number }
  >();
  for (const t of [session.tournament, ...backups(session)]) {
    if (!t) continue;
    for (const round of t.rounds ?? []) {
      const amounts = roundBalances({ players: t.players, ...round }, round.result);
      for (const p of t.players) {
        const key = ledgerKey(p.name);
        const row = totals.get(key) ?? { name: p.name, rounds: 0, wins: 0, profit: 0, loss: 0, net: 0 };
        const change = cents(amounts[p.id]);
        row.rounds++;
        if (round.result.podium[0] === p.id) row.wins++;
        row.profit += Math.max(change, 0);
        row.loss += Math.min(change, 0);
        row.net += change;
        totals.set(key, row);
      }
    }
  }
  return [...totals.values()].sort(
    (a, b) => b.net - a.net || b.wins - a.wins || a.name.localeCompare(b.name, 'de-CH'),
  );
}
