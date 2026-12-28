import { it, expect } from 'vitest';
import { cents, createBalancedTeams, initialFinance, mainPrizes, payoutByPlayer } from './finances';
import { recordRound } from './ledger';
import { suggestTransfers } from './settlement';
import type { Tournament, FinanceResult } from '../types/tournament';
const players = Array.from({ length: 25 }, (_, i) => ({ name: 'P' + i, id: String(i) }));
it('pays only the two heads-up places and supports a custom split', () => {
  const pair = players.slice(0, 2),
    finance = initialFinance(2);
  expect(mainPrizes(pair, finance)).toEqual([30, 0, 0]);
  expect(mainPrizes(pair, { ...finance, prizePercentages: [70, 30, 0] })).toEqual([21, 9, 0]);
});
it('shares 70 CHF across three winners without losing a cent', () => {
  const field = players.slice(0, 7);
  const result: FinanceResult = { podium: ['0', '1', '2'], winningTeamId: 'team-3' };
  const paid = payoutByPlayer(field, createBalancedTeams(field), initialFinance(7), result);
  expect([paid[4], paid[5], paid[6]]).toEqual([23.34, 23.33, 23.33]);
});
it('balances every player after two rounds and settlement for every table size', () => {
  for (let count = 2; count <= 25; count++) {
    const field = players.slice(0, count);
    const teams = count >= 4 ? createBalancedTeams(field) : [];
    if (teams.length) expect(new Set(teams.flatMap((t) => t.memberIds)).size).toEqual(count);
    const finance = { ...initialFinance(count), buyIn: 7.05, teamPot: 10.01 };
    const result: FinanceResult = {
      podium: ['0', '1', count === 2 ? '' : '2'],
      winningTeamId: teams[teams.length - 1]?.id,
    };
    const t = { players: field, teams, finance, balances: {} } as Tournament;
    const once = recordRound(t, result);
    expect(recordRound(once, result)).toBe(once);
    const twice = recordRound({ ...once, result: undefined }, result);
    const balances = field.map((p) => ({ ...p, amount: twice.balances![p.id] }));
    const net = Object.fromEntries(balances.map((p) => [p.name, cents(p.amount)]));
    for (const transfer of suggestTransfers(balances)) {
      net[transfer.from] += cents(transfer.amount);
      net[transfer.to] -= cents(transfer.amount);
    }
    expect(Object.values(net).every((n) => n === 0)).toBe(true);
  }
});
