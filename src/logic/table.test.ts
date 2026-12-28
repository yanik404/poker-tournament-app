import { expect, it } from 'vitest';
import type { Tournament, FinanceResult } from '../types/tournament';
import { calculateStartingStack, stackValue } from './chips';
import { buildBlindStructure } from './blinds';
import { initialFinance } from './finances';
import { drawTable, shuffled, tableState, toggleOut, chipChanges, suggestedPodium } from './table';
import { recordRound } from './ledger';
import { ranking } from './ranking';
import { paymentPlan, settlementText } from './paymentStatus';
import { archiveCurrent, restoreBackup } from './sessions';
import { readSession } from './storage';

const stack = calculateStartingStack(2, 180);
const t: Tournament = {
  settings: { players: 2, totalMinutes: 180, breakMinutes: 5 },
  stack,
  players: [
    { id: 'a', name: 'Ada' },
    { id: 'b', name: 'Ben' },
  ],
  teams: [],
  finance: initialFinance(2),
  levels: buildBlindStructure(180, stackValue(stack), 2, 15, 5),
  remainingSeconds: 900,
  elapsedSeconds: 0,
  currentLevel: 0,
  running: false,
};
const ada: FinanceResult = { podium: ['a', '', ''] };
const ben: FinanceResult = { podium: ['b', '', ''] };

it('draws every seat once without reassigning player identities', () => {
  const original = t.players.slice();
  expect(shuffled(t.players, () => 0)).toEqual([original[1], original[0]]);
  const x = drawTable(t);
  expect(x.players).toEqual(original);
  expect(x.seats).toContain(x.dealer);
  expect(
    tableState(x)
      .seated.map((p) => p.id)
      .sort(),
  ).toEqual(['a', 'b']);
});
it('suggests winners in reverse elimination order and protects the last player', () => {
  const start = { ...t, players: [...t.players, { id: 'c', name: 'Chris' }], finance: initialFinance(3) };
  const first = toggleOut(start, 'a');
  expect(suggestedPodium(first).podium).toEqual(['', '', '']);
  const last = toggleOut(first, 'c');
  expect(tableState(last).average).toBe(stackValue(stack) * 3);
  expect(toggleOut(last, 'b')).toBe(last);
  expect(suggestedPodium(last).podium).toEqual(['b', 'c', 'a']);
  expect(toggleOut(last, 'c')).toEqual(first);
  expect(suggestedPodium(toggleOut(t, 'b'))).toEqual(ada);
});
it('retains the 25 chip through 50/100 when 75/150 is still coming', () => {
  const levels = buildBlindStructure(180, 5000, 7, 15, 5);
  const hints = chipChanges({ levels, stack });
  expect(hints.find((x) => x.chips.includes(5))?.level).toBeUndefined();
  expect(hints.find((x) => x.chips.includes(25))?.level).toBe(6);
});
it('recalculates the leaderboard once per round across restores and corrections', () => {
  const old = recordRound(t, ada);
  const saved = archiveCurrent({ tournament: old }, 0);
  const restored = restoreBackup(saved, 0);
  expect(ranking(saved)).toEqual(ranking(restored));
  const recent = recordRound({ ...t, players: [{ id: 'a', name: ' ADA ' }, t.players[1]] }, ben);
  const s = { ...saved, tournament: recent };
  expect(ranking(s)).toHaveLength(2);
  expect(ranking(s)[0]).toMatchObject({ rounds: 2, wins: 1, profit: 1500, loss: -1500, net: 0 });
  const corrected = recordRound({ ...recent, editing: 0 }, ada);
  expect(ranking({ ...s, tournament: corrected })[0]).toMatchObject({ rounds: 2, wins: 2, net: 3000 });
});
it('counts an optional free round win without requiring a payment', () => {
  const free = recordRound({ ...t, finance: { ...t.finance, buyIn: 0 } }, ben);
  expect(ranking({ tournament: free })[0]).toMatchObject({ name: 'Ben', wins: 1, net: 0 });
  expect(paymentPlan(free).open).toEqual([]);
});
it.each([true, false])('deducts executed payments when correcting a winner, cash=%s', (cash) => {
  const original = recordRound({ ...t, cash }, ada);
  const paid = paymentPlan(original).open;
  expect(paid).toEqual([{ from: cash ? null : 'b', to: 'a', amount: cash ? 30 : 15 }]);
  const saved = readSession(JSON.stringify({ tournament: { ...original, paid } })).tournament!;
  expect(paymentPlan(saved).open).toEqual([]);
  const changed = recordRound({ ...saved, editing: 0 }, ben);
  const rest = paymentPlan(changed);
  expect(rest.open).toEqual([{ from: 'a', to: 'b', amount: 30 }]);
  const completed = { ...changed, paid: [...paid, ...rest.open] };
  expect(paymentPlan(completed).open).toEqual([]);
  expect(settlementText(completed)).toContain('Alles bezahlt');
  expect(settlementText(completed)).not.toContain('Noch offen');
  expect(settlementText(changed)).toContain('Ada → Ben');
  expect(settlementText(changed)).toContain('1. Ben');
  expect(paymentPlan({ ...changed, paid: [] }).open).toEqual([
    { from: cash ? null : 'a', to: 'b', amount: cash ? 30 : 15 },
  ]);
});
it('can refund the box after a payment mode correction', () => {
  const old = recordRound({ ...t, cash: true }, ada);
  const next = recordRound({ ...old, paid: paymentPlan(old).open, editing: 0, draftCash: false }, ada);
  expect(paymentPlan(next).open).toEqual([
    { from: 'a', to: null, amount: 15 },
    { from: 'b', to: null, amount: 15 },
  ]);
});
it('never shares an unbalanced statement', () => {
  expect(settlementText({ ...t, balances: { a: 1, b: 0 } })).toBe('');
});
