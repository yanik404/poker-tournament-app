import { exchangePlan } from './exchange';
import { chipChanges } from './table';
import { it, expect } from 'vitest';
import { blindPieces, calculateStartingStack, stackValue, isWithinStock, DENOMINATIONS } from './chips';
import { buildBlindStructure, levelNumber } from './blinds';

for (let players = 2; players <= 25; players++) {
  it(
    'plays all 135 schedules with ' + players + ' players',
    () => {
      for (let total = 60; total <= 480; total += 30) {
        const stack = calculateStartingStack(players, total);
        const value = stackValue(stack);
        expect(stack[5]).toBe(0);
        expect(isWithinStock(stack, players)).toBe(true);
        const amounts = new Set([0]);
        let tableCoverage = 0;
        for (const chip of DENOMINATIONS) {
          // With change at the table, there must be no gap in the reachable
          // multiples of 25 between zero and the full value in play.
          if (stack[chip]) expect(chip).toBeLessThanOrEqual(tableCoverage + 25);
          tableCoverage += chip * stack[chip] * players;
          for (let i = 0; i < stack[chip]; i++)
            for (const sum of Array.from(amounts)) amounts.add(sum + chip);
        }
        for (const minutes of [10, 15, 20])
          for (const pause of [0, 5, 10]) {
            const levels = buildBlindStructure(total, value, players, minutes, pause);
            const label = [players, total, minutes, pause].join('/');
            for (const { index, target, chips, level } of chipChanges({ levels, stack })) {
              if (index === 0) {
                const seats = Array.from({ length: players }, (_, i) => ({ id: String(i), name: 'P' + i }));
                const [start] = exchangePlan({
                  levels,
                  stack,
                  players: seats,
                  currentLevel: 0,
                  page: 'plan',
                });
                expect(
                  start.rows.every(
                    (r) =>
                      stackValue(r.take) === stackValue(r.give) &&
                      DENOMINATIONS.every((d) => r.take[d] <= stack[d]),
                  ),
                  label,
                ).toBe(true);
              }
              const future = levels.slice(index).filter((l) => !l.isBreak);
              expect(levels[index].isBreak).toBeFalsy();
              expect(level).toEqual(levelNumber(levels, index));
              expect(chips.every((chip) => stack[chip] > 0 && chip < target && target % chip === 0)).toBe(
                true,
              );
              expect(
                future.every((l) => l.smallBlind % target === 0 && l.bigBlind % target === 0),
                label,
              ).toBe(true);
            }
            const play = levels.filter((l) => !l.isBreak);
            const actualMinutes = play[0].durationSeconds / 60;
            if (actualMinutes > minutes)
              expect(Math.ceil((total - (total > 60 ? pause : 0)) / minutes) * 50).toBeGreaterThan(
                (value * players) / 16,
              );
            expect(value / play[0].bigBlind, label).toBeGreaterThanOrEqual(20);
            const remaining = { ...stack };
            for (let due of [play[0].bigBlind, play[0].smallBlind]) {
              for (const chip of [...DENOMINATIONS].reverse()) {
                const used = Math.min(Math.floor(due / chip), remaining[chip]);
                remaining[chip] -= used;
                due -= used * chip;
              }
              expect(due, label).toBe(0);
            }
            const end = play[play.length - 1].bigBlind;
            expect(
              levels.reduce((sum, l) => sum + l.durationSeconds, 0),
              label,
            ).toBe(total * 60);
            expect(
              levels.filter((l) => l.isBreak),
              label,
            ).toHaveLength(total > 60 && pause ? 1 : 0);
            const index = levels.findIndex((l) => l.isBreak);
            if (index >= 0) {
              expect(levels[index].durationSeconds).toBe(pause * 60);
              expect(index * actualMinutes).toBe(60);
              expect(levelNumber(levels, index + 1)).toBe(index + 1);
            }
            expect((value * players) / (2 * end), label).toBeGreaterThanOrEqual(8);
            expect((value * players) / (2 * end), label).toBeLessThanOrEqual(12);
            for (const [i, l] of play.entries()) {
              const prev = play[i - 1]?.bigBlind;
              if (!blindPieces(l, stack).startsWith('SB ') && !i) throw Error(label + ' invalid opening');
              if (
                l.smallBlind * 2 !== l.bigBlind ||
                l.smallBlind < 25 ||
                l.smallBlind % 25 ||
                l.smallBlind + l.bigBlind > tableCoverage ||
                (prev && (l.bigBlind <= prev || l.bigBlind > prev * 2)) ||
                l.durationSeconds < 180 ||
                l.durationSeconds > actualMinutes * 60 ||
                (i < play.length - 1 && l.durationSeconds !== actualMinutes * 60)
              )
                throw Error(label + ' ' + play.map((l) => l.bigBlind).join(','));
              if (!i && (!amounts.has(l.smallBlind) || !amounts.has(l.bigBlind)))
                throw Error(label + ' opening ' + l.bigBlind + ' ' + JSON.stringify(stack));
            }
          }
      }
    },
    20000,
  );
}
it('keeps leftover minutes and splits non-standard levels at the break', () => {
  const levels = buildBlindStructure(123, 5000, 7, 17, 5);
  expect(levels.reduce((n, l) => n + l.durationSeconds, 0)).toBe(123 * 60);
  expect(
    levels
      .slice(
        0,
        levels.findIndex((l) => l.isBreak),
      )
      .reduce((n, l) => n + l.durationSeconds, 0),
  ).toBe(3600);
});
