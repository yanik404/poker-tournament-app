import { expect, it } from 'vitest';
import { book } from './ledger';
import { payments } from './payments';
import { readSession } from './storage';
import { archiveCurrent, backups, finishWithoutBooking, restoreBackup } from './sessions';
import { startClock, changeLevel, pauseClock, advanceClock } from './timer';
import type { Tournament, Session, FinanceResult } from '../types/tournament';

const initial: Tournament = {
  settings: { players: 2, totalMinutes: 60, breakMinutes: 0 },
  stack: { 5: 10, 25: 12, 50: 9, 100: 12, 500: 0, 1000: 0 },
  players: [
    { id: 'a', name: 'Anna' },
    { id: 'b', name: 'Ben' },
  ],
  teams: [],
  finance: { teamPot: 0, teamSize: 0, buyIn: 15, prizePercentages: [100, 0, 0] },
  levels: [1, 2, 3, 4].map((x) => ({
    id: String(x),
    durationSeconds: 900,
    smallBlind: 10 * x,
    bigBlind: 20 * x,
  })),
  page: 'clock',
  running: false,
  elapsedSeconds: 0,
  currentLevel: 0,
  remainingSeconds: 900,
};
const anna: FinanceResult = { podium: ['a', '', ''] };
const ben: FinanceResult = { podium: ['b', '', ''] };
function mixed() {
  const first = book({ tournament: initial }, anna);
  return book({ ...first, tournament: { ...first.tournament!, result: undefined, cash: true } }, ben);
}
it('cancels an unbooked round, leaving previous results and history unchanged', () => {
  const previous = mixed();
  for (const page of ['plan', 'clock', 'results'] as const) {
    const next = {
      ...previous.tournament!,
      page,
      result: undefined,
      draft: anna,
      cash: false,
      endsAt: 900000,
      running: true,
    };
    const t = finishWithoutBooking(next, 750);
    expect(t).toMatchObject({
      page: 'final',
      running: false,
      remainingMs: 899250,
      endsAt: undefined,
      draft: undefined,
    });
    expect(t.rounds).toEqual(previous.tournament!.rounds);
    expect(payments(t)).toEqual(payments(previous.tournament!));
  }
  expect(finishWithoutBooking(initial, 123)).toBe(initial);
});
it('restores older results after setup, a plan and subsequent resets', () => {
  const old = mixed();
  const archive = archiveCurrent(old, 1000);
  for (const page of ['plan', 'setup'] as const) {
    const restored = restoreBackup({ ...archive, tournament: { ...initial, page } }, 0);
    expect(restored.tournament).toEqual(old.tournament);
    expect(restored.history).toEqual(old.history);
  }
  const next = archiveCurrent({ ...archive, tournament: startClock(initial, 1500) }, 2000);
  const saved = readSession(JSON.stringify(next));
  expect(backups(saved)).toHaveLength(2);
  expect(saved.previous).toMatchObject({ running: false, remainingMs: 899500 });
  const restored = restoreBackup(saved, 1);
  expect(restored.tournament).toEqual(old.tournament);
  expect(backups(restored)).toHaveLength(1);
  expect(restoreBackup(restored, 0)).toBe(restored);
});
it('separates cash and transfers even when both net balances cancel out', () => {
  const t = mixed().tournament!;
  expect(t.balances).toEqual({ a: 0, b: 0 });
  const p = payments(t);
  expect(p.total).toBe(30);
  expect(p.cash).toEqual([{ id: 'b', name: 'Ben', amount: 30 }]);
  expect(p.transfers).toEqual([{ from: 'Ben', to: 'Anna', amount: 15 }]);
  expect(p.cashRounds).toEqual([2]);
  expect(p.directRounds).toEqual([1]);
});
it('only changes the selected round when correcting its mode', () => {
  const previous = mixed();
  const revised = book(
    { ...previous, tournament: { ...previous.tournament!, page: 'final', editing: 0, draftCash: true } },
    anna,
  );
  expect(revised.history).toEqual(previous.history);
  const p = payments(revised.tournament!);
  expect(p.total).toBe(60);
  expect(p.transfers).toEqual([]);
  expect(p.cashRounds).toEqual([1, 2]);
  expect(payments(previous.tournament!).cashRounds).toEqual([2]);
});
it('freezes earlier modes on upgrade, including archived games', () => {
  const t = mixed().tournament!;
  for (const r of t.rounds!) delete r.cash;
  const migrated = readSession(JSON.stringify({ tournament: t, previous: t, archive: [t] } as Session));
  for (const entry of [migrated.tournament!, ...backups(migrated)]) {
    entry.cash = false;
    expect(payments(entry).total).toBe(60);
  }
});
it('carries exact time through ten short pauses, JSON and automatic level transition', () => {
  let t = initial;
  for (let i = 0; i < 10; i++) {
    t = pauseClock(startClock(t, i * 2000), i * 2000 + 950);
    t = JSON.parse(JSON.stringify(t));
  }
  expect(t).toMatchObject({
    elapsedMs: 9500,
    remainingMs: 890500,
    remainingSeconds: 891,
    elapsedSeconds: 9,
  });
  const running = startClock(t, 20000);
  expect(advanceClock(running, 910499).currentLevel).toBe(0);
  expect(advanceClock(running, 910500)).toMatchObject({
    currentLevel: 1,
    elapsedMs: 900000,
    remainingMs: 900000,
  });
});
it('preserves elapsed fractions when skipping or catching up on levels', () => {
  const running = startClock(initial, 0);
  const moved = changeLevel(running, 1, 900255);
  expect(moved).toMatchObject({ currentLevel: 2, elapsedMs: 900255, remainingMs: 900000 });
  expect(pauseClock(moved, 901025)).toMatchObject({ elapsedMs: 901025, remainingMs: 899230 });
});
