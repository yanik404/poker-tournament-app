import { it, expect } from 'vitest';
import { drawTeams, nextRound, replan } from './nextRound';
import { schedule } from './blinds';
import { book } from './ledger';
import { archiveCurrent, restoreBackup } from './sessions';
import { readSession } from './storage';
import { startClock, advanceClock } from './timer';
import { createBalancedTeams, initialFinance } from './finances';
import { stackValue } from './chips';
import type { Tournament } from '../types/tournament';

function game(): Tournament {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, name: 'Name ' + i }));
  return {
    ...schedule({ players: 6, totalMinutes: 180, levelMinutes: 15, breakMinutes: 5 }),
    players,
    teams: createBalancedTeams(players),
    finance: { ...initialFinance(6), teamSize: 2 },
    balances: {},
    rounds: [],
    page: 'clock',
    seats: players.map((p) => p.id),
    dealer: 'p1',
  };
}
const result = { podium: ['p1', 'p0', 'p4'] as [string, string, string], winningTeamId: 'team-2' };

it('recovers a paused overtime game with its roster and exact elapsed time', () => {
  const live = startClock({ ...game(), eliminated: ['p3'] }, 0);
  const paused = archiveCurrent({ tournament: live }, 10825345);
  expect(paused.setup?.names).toEqual(live.players.map((p) => p.name));
  const restored = restoreBackup(readSession(JSON.stringify(paused)), 0).tournament!;
  expect(restored).toMatchObject({
    running: false,
    elapsedMs: 10825345,
    overtimeMs: 25345,
    eliminated: ['p3'],
    players: live.players,
  });
  expect(advanceClock(startClock(restored, 20000000), 20001000)).toMatchObject({
    elapsedMs: 10826345,
    overtimeMs: 26345,
  });
});

it('retains a booked round and its teams while preparing a shorter second one', () => {
  const first = book({ tournament: game() }, result);
  const t = first.tournament!;
  const second = nextRound({ ...t, eliminated: ['p3'], overtimeMs: 25000, remainingSeconds: 0 });
  expect(second).toMatchObject({
    page: 'plan',
    currentLevel: 0,
    players: t.players,
    seats: t.seats,
    rounds: t.rounds,
    balances: t.balances,
  });
  expect(second.overtimeMs).toBeUndefined();
  expect(second.eliminated).toBeUndefined();
  for (const teams of [second.teams, drawTeams(t, () => 0.99999), drawTeams(second, () => 0.99999)]) {
    expect(teams.flatMap((team) => team.memberIds).sort()).toEqual(t.seats);
    for (const group of teams)
      for (const prev of t.teams)
        expect(group.memberIds.some((id) => !prev.memberIds.includes(id))).toBe(true);
  }
  const shorter = replan(second, {
    ...second.settings,
    totalMinutes: 90,
    breakMinutes: 0,
    levelMinutes: 10,
  });
  expect(shorter.levels.reduce((sum, l) => sum + l.durationSeconds, 0)).toBe(5400);
  expect(stackValue(shorter.stack)).toBe(2500);
  expect(shorter.teams).toEqual(second.teams);
  expect(shorter.balances).toEqual(t.balances);
  const restored = readSession(JSON.stringify({ ...first, tournament: shorter })).tournament!;
  const last = book({ ...first, tournament: { ...restored, page: 'results' } }, result).tournament!;
  expect(last.rounds).toHaveLength(2);
  expect(last.rounds![0]).toEqual(t.rounds![0]);
  expect(last.rounds![1].teams).toEqual(second.teams);
  const final: Tournament = { ...last, page: 'final', paid: [{ from: 'p0', to: 'p1', amount: 2 }] };
  expect(nextRound(final).paid).toEqual(final.paid);
});
it('does not reset stacks or replan during play', () => {
  const live = startClock(game(), 50);
  expect(nextRound(live)).toBe(live);
  expect(replan(live, { ...live.settings, totalMinutes: 90 })).toBe(live);
});
