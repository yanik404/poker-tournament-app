import { expect, it } from 'vitest';
import type { FinanceResult, Player, Tournament } from '../types/tournament';
import { balanceDetails, rankingDetails, roundDetail } from './balanceDetails';
import { schedule } from './blinds';
import { createBalancedTeams, initialFinance } from './finances';
import { editingView, recordRound } from './ledger';
import { paymentPlan } from './paymentStatus';
import { readSession } from './storage';
import { nextRound } from './nextRound';
import { ranking } from './ranking';

function game(count = 6): Tournament {
  const players: Player[] = Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: 'P' + (i + 1),
  }));
  return {
    ...schedule({ players: count, totalMinutes: 180, breakMinutes: 5, levelMinutes: 15 }),
    players,
    finance: { ...initialFinance(count), teamSize: 2 },
    teams: createBalancedTeams(players),
    page: 'results',
  };
}
const podium: FinanceResult['podium'] = ['2', '3', '1'];
const third = { podium, winningTeamId: 'team-2' };
function played() {
  const one = recordRound(game(), third);
  const next = nextRound(one);
  const teams = createBalancedTeams([0, 2, 1, 3, 4, 5].map((i) => next.players[i]));
  return recordRound({ ...next, page: 'results', teams, cash: true }, { podium, winningTeamId: 'team-1' });
}
it('explains the exact minus seven example and carries it into a cash round with new partners', () => {
  const t = played();
  const { carry, items } = balanceDetails(t, '1');
  expect(carry).toBe(0);
  expect(items[0]).toMatchObject({
    cash: false,
    net: -700,
    partners: ['P2'],
    place: 3,
    percent: 20,
    mainPot: 9000,
    main: 1800,
    share: 0,
    teamCost: 1000,
    buyIn: 1500,
  });
  expect(items[1]).toMatchObject({ cash: true, net: 2300, partners: ['P3'], teamPot: 6000, share: 3000 });
  expect(t.balances!['1']).toBe(16);
  const plan = paymentPlan(t);
  expect(plan.open).toContainEqual({ from: null, to: '1', amount: 48 });
  const settled = { ...t, paid: plan.open };
  expect(paymentPlan(settled).open).toEqual([]);
  expect(balanceDetails(settled, '1').items).toEqual(items);
});
it('previews an older correction exactly once and preserves later teams and payments', () => {
  const t = played();
  const paid = paymentPlan(t).open;
  const correction = { ...t, page: 'final' as const, editing: 0, paid };
  const result = { podium, winningTeamId: 'team-1' };
  const preview = balanceDetails(editingView(correction), '1', result);
  expect(preview.items).toHaveLength(1);
  expect(preview.items[0]).toMatchObject({ partners: ['P2'], net: 2300, cash: false });
  const saved = recordRound(correction, result);
  expect(saved.rounds![1]).toEqual(t.rounds![1]);
  expect(saved.balances!['1']).toBe(46);
  expect(saved.paid).toEqual(paid);
  expect(paymentPlan(saved).open.length).toBeGreaterThan(0);
  expect(balanceDetails(saved, '1').items.map((r) => r.net)).toEqual([2300, 2300]);
});
it('does not count an inactive team pot and explains a split to the last Rappen', () => {
  const t = game(7);
  const saved = recordRound(t, { podium, winningTeamId: 'team-3' });
  expect(['5', '6', '7'].map((id) => balanceDetails(saved, id).items[0].share)).toEqual([2334, 2333, 2333]);
  const draft = { ...t, teams: [], finance: { ...t.finance, teamSize: 0 as const } };
  expect(balanceDetails(draft, '1', third).items[0]).toMatchObject({
    teamCost: 0,
    teamPot: 0,
    share: 0,
    net: 600,
  });
  const noWinner = { ...saved.rounds![0], result: { podium } };
  expect(roundDetail(t.players, '5', noWinner, 1)).toMatchObject({ pending: true, share: 0 });
});
it('keeps a confirmed carry-in out of a ranking across tournaments', () => {
  const one = recordRound(game(), third);
  const t = played();
  const carryIn = Object.fromEntries(t.players.map((p, i) => [p.id, i === 0 ? 1 : i === 1 ? -1 : 0]));
  const s = readSession(JSON.stringify({ tournament: { ...t, carryIn }, previous: one }));
  const shown = balanceDetails(s.tournament!, '1');
  expect(shown.carry).toBe(100);
  expect(s.tournament!.balances!['1']).toBe(17);
  const history = rankingDetails(s, ' p1 ');
  expect(history.items.map((r) => r.net)).toEqual([-700, -700, 2300]);
  expect(history.carry).toBe(0);
  expect(ranking(s).find((p) => p.name === 'P1')!.net).toBe(900);
});
it('loads the saved podium and team snapshot even if the screen held an older selection', () => {
  const t = played();
  const stale = { ...t, result: third, teams: t.rounds![0].teams, cash: false };
  const restored = readSession(JSON.stringify({ tournament: stale })).tournament!;
  expect(restored.result).toEqual(t.result);
  expect(restored.teams).toEqual(t.teams);
  expect(restored.cash).toBe(true);
  expect(restored.balances).toEqual(t.balances);
});
