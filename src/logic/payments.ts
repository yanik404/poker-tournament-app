import type { Tournament } from '../types/tournament';
import { cents, payoutByPlayer, playerContribution } from './finances';
import { suggestTransfers } from './settlement';

// Full balances contain every round and confirmed carryovers. Cash players
// already paid their stakes, so exclude these rounds from direct transfers.
export function payments(t: Tournament) {
  const balances = t.players.map((p) => ({ ...p, amount: t.balances?.[p.id] ?? 0 }));
  const open = balances.map((p) => cents(p.amount));
  const payouts = balances.map(() => 0);
  let collected = 0;
  const cashRounds: number[] = [],
    directRounds: number[] = [];
  for (const [index, round] of (t.rounds ?? []).entries()) {
    if (!(round.cash ?? t.cash)) {
      directRounds.push(index + 1);
      continue;
    }
    cashRounds.push(index + 1);
    const won = payoutByPlayer(t.players, round.teams, round.finance, round.result);
    t.players.forEach((p, i) => {
      const stake = cents(playerContribution(p, round.teams, round.finance));
      const gross = cents(won[p.id]);
      collected += stake;
      payouts[i] += gross;
      open[i] -= gross - stake;
    });
  }
  const balanced =
    open.reduce((a, b) => a + b, 0) === 0 && payouts.reduce((a, b) => a + b, 0) === collected;
  const transfers = balanced
    ? suggestTransfers(balances.map((p, i) => ({ ...p, amount: open[i] / 100 })))
    : [];
  const cash = t.players.map((p, i) => ({ ...p, amount: payouts[i] / 100 })).filter((p) => p.amount > 0);
  return { balances, balanced, transfers, cash, cashRounds, directRounds, total: collected / 100 };
}
