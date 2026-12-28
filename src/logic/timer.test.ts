import { describe, it, expect } from 'vitest';
import { buildBlindStructure } from './blinds';
import { advanceClock, changeLevel, pauseClock, startClock } from './timer';
import { DEFAULT_FINANCE } from './finances';
import type { Tournament } from '../types/tournament';

const clock: Tournament = {
  settings: { players: 7, totalMinutes: 180, breakMinutes: 5 },
  players: [],
  teams: [],
  finance: DEFAULT_FINANCE,
  stack: { 5: 10, 25: 12, 50: 9, 100: 12, 500: 6, 1000: 0 },
  levels: buildBlindStructure(180, 5000, 7, 15, 5),
  currentLevel: 0,
  running: true,
  remainingSeconds: 900,
  elapsedSeconds: 0,
  endsAt: 900000,
};
describe('tournament timer', () => {
  it('advances automatically without carrying over scheduling delays', () => {
    const next = advanceClock(clock, 900350);
    expect(next).toMatchObject({
      currentLevel: 1,
      running: true,
      endsAt: 1800000,
      elapsedSeconds: 900,
      remainingSeconds: 900,
    });
    expect(advanceClock(next, 900500)).toBe(next);
  });
  it('accounts for all levels and the break after a reload', () => {
    const paused = advanceClock(clock, 3650000);
    expect(paused).toMatchObject({ currentLevel: 4, remainingSeconds: 250, elapsedSeconds: 3650 });
    const after = advanceClock(paused, 4130000);
    expect(after).toMatchObject({ currentLevel: 5, remainingSeconds: 670, elapsedSeconds: 4130 });
    expect(after).toEqual(advanceClock(clock, 4130000));
  });
  it('pauses, resumes and preserves running state on manual skips', () => {
    const paused = pauseClock(clock, 30000);
    expect(advanceClock(paused, 300000)).toBe(paused);
    expect(changeLevel(paused, 1, 310000).running).toBe(false);
    const resumed = startClock(paused, 400000);
    expect(resumed.endsAt).toBe(1270000);
    expect(changeLevel(resumed, 1, 430000)).toMatchObject({
      running: true,
      elapsedSeconds: 60,
      endsAt: 1330000,
      currentLevel: 1,
    });
  });
  it('stops once and cannot restart an expired last level', () => {
    const final = advanceClock(clock, 12000000);
    expect(final).toMatchObject({
      currentLevel: 12,
      elapsedSeconds: 10800,
      remainingSeconds: 0,
      running: false,
      endsAt: undefined,
    });
    expect(startClock(final, 12001000)).toBe(final);
  });
});
