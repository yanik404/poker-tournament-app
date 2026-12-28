import { cents, ledgerKey, payoutByPlayer, playerContribution } from './finances';
import type { Player, Tournament, FinanceResult } from '../types/tournament';

export function readBalance(player: Player) {
  const value = Number(localStorage.getItem(ledgerKey(player.name)));
  return Number.isFinite(value) ? cents(value) / 100 : 0;
}
export function roundBalances(t: Tournament, result: FinanceResult) {
  const payouts = payoutByPlayer(t.players, t.teams, t.finance, result);
  return Object.fromEntries(
    t.players.map((p) => [
      p.id,
      (cents(payouts[p.id]) - cents(playerContribution(p, t.teams, t.finance))) / 100,
    ]),
  );
}
export function recordRound(t: Tournament, result: FinanceResult): Tournament {
  if (t.result) return t;
  const changes = roundBalances(t, result);
  const balances = Object.fromEntries(
    t.players.map((p) => [p.id, (cents(t.balances?.[p.id] ?? 0) + cents(changes[p.id])) / 100]),
  );
  return { ...t, balances, result, page: 'results' };
}

// Keep lifetime history separate from the cash owed in this tournament.
export function addToHistory(t: Tournament, result: FinanceResult) {
  const changes = roundBalances(t, result);
  for (const p of t.players)
    localStorage.setItem(ledgerKey(p.name), String((cents(readBalance(p)) + cents(changes[p.id])) / 100));
}
