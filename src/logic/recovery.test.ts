import { describe, it, expect } from 'vitest';
import { book, recordRound, validResult, cashPayouts, acceptBalances } from './ledger';
import { DEFAULT_FINANCE, createBalancedTeams, cents } from './finances';
import { migrate } from './storage';
import { advanceClock, extendClock } from './timer';
import type { Tournament, FinanceResult, Session } from '../types/tournament';

const players = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: 'P' + i }));
const start: Tournament = {
  players,
  teams: [],
  finance: DEFAULT_FINANCE,
  settings: { players: 6, totalMinutes: 60, breakMinutes: 0 },
  balances: {},
  stack: { 5: 10, 25: 12, 50: 9, 100: 12, 500: 0, 1000: 0 },
  currentLevel: 0,
  levels: [{ id: 'last', smallBlind: 300, bigBlind: 600, durationSeconds: 900 }],
  running: false,
  remainingSeconds: 0,
  elapsedSeconds: 3600,
  page: 'results',
};
const normal: FinanceResult = { podium: ['0', '1', '2'] };
const alternate: FinanceResult = { podium: ['3', '1', '2'] };
const winner: FinanceResult = { podium: ['0', '', ''] };
const all = { ...DEFAULT_FINANCE, prizePercentages: [100, 0, 0] as [number, number, number] };

describe('rounds and corrections', () => {
  it('only requires paid places and a funded team', () => {
    const t = { ...start, teams: createBalancedTeams(players), finance: { ...all, teamPot: 0 } };
    expect(validResult(t, winner)).toBe(true);
    expect(validResult({ ...t, finance: all }, winner)).toBe(false);
    expect(validResult({ ...t, finance: all }, { ...winner, winningTeamId: 'team-1' })).toBe(true);
    const two: Tournament = { ...start, finance: { ...DEFAULT_FINANCE, prizePercentages: [70, 30, 0] } };
    expect(validResult(two, { podium: ['0', '1', ''] })).toBe(true);
    expect(validResult(two, winner)).toBe(false);
    expect(recordRound(two, { podium: ['0', '0', ''] })).toBe(two);
  });
  it('replaces an earlier result with its original stakes and keeps the later round', () => {
    const one = book({ tournament: start }, normal);
    const two = book(
      { ...one, tournament: { ...one.tournament!, result: undefined, finance: { ...all, buyIn: 20 } } },
      winner,
    );
    const correction: Session = {
      ...two,
      tournament: { ...two.tournament!, page: 'final', editing: 0, draft: alternate },
    };
    const next = book(correction, alternate);
    const t = next.tournament!;
    expect(t.rounds).toHaveLength(2);
    expect(t.result).toEqual(winner);
    expect(t.balances).toEqual({ '0': 85, '1': -8, '2': -17, '3': 10, '4': -35, '5': -35 });
    expect(next.history?.['poker-ledger:p0']).toBe(85);
    expect(t.draft).toBeUndefined();
    expect(t.editing).toBeUndefined();
    expect(book(next, alternate)).toBe(next);
    expect(cashPayouts(players, t.rounds!)).toEqual({
      '0': 120,
      '1': 27,
      '2': 18,
      '3': 45,
      '4': 0,
      '5': 0,
    });
  });
  it('reverses a winning team and retains every cent', () => {
    const field = players.slice(0, 5);
    const t = {
      ...start,
      players: field,
      teams: createBalancedTeams(field),
      finance: { ...all, teamPot: 10.01 },
    };
    const first = recordRound(t, { ...winner, winningTeamId: 'team-1' });
    const newResult = { ...winner, winningTeamId: 'team-2' };
    const revised = recordRound({ ...first, editing: 0 }, newResult);
    expect(revised.balances).toEqual(recordRound(t, newResult).balances);
    expect(Object.values(cashPayouts(field, revised.rounds!)).reduce((a, b) => a + cents(b), 0)).toBe(
      12505,
    );
  });
});

describe('legacy balance decisions', () => {
  it('isolates prior amounts and never adds a saved round twice', () => {
    const saved = recordRound(start, normal);
    const t = migrate({ ...saved, balances: { ...saved.balances, '0': 60, '1': -18 } });
    expect(t.balances).toEqual(saved.balances);
    expect(t.pendingBalances?.['0']).toBe(30);
    expect(acceptBalances(t, false).balances?.['1']).toBe(12);
    const accepted = acceptBalances(t, true);
    expect(accepted.balances?.['1']).toBe(-18);
    expect(acceptBalances(accepted, true).balances).toEqual(accepted.balances);
  });
  it('does not request a decision for a clean saved game', () => {
    const saved = recordRound(start, normal);
    const migrated = migrate(saved);
    expect(migrated.pendingBalances).toBeUndefined();
    expect(migrated.rounds).toHaveLength(1);
  });
});

it('repeats the last level only after expiry and preserves total elapsed time', () => {
  const t = extendClock({ ...start, page: 'clock' }, 1000);
  expect(t).toMatchObject({ running: true, endsAt: 901000, remainingSeconds: 900, elapsedSeconds: 3600 });
  expect(extendClock(t, 2000)).toBe(t);
  expect(advanceClock(t, 901000)).toMatchObject({
    running: true,
    overtimeMs: 0,
    remainingSeconds: 0,
    elapsedSeconds: 4500,
  });
});
