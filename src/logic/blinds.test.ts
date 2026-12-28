import { describe, expect, it } from 'vitest';
import { buildBlindStructure } from './blinds';

describe('blind structure', () => {
  it('opens with 25/50, payable with one chip per blind', () => {
    const levels = buildBlindStructure(180, 5000, 7);
    expect(levels[0].smallBlind).toBe(25);
    expect(levels[0].bigBlind).toBe(50);
  });

  it('raises the finishing blinds for a larger field at equal stack and duration', () => {
    const four = buildBlindStructure(180, 5000, 4).filter((level) => !level.isBreak);
    const ten = buildBlindStructure(180, 5000, 10).filter((level) => !level.isBreak);
    expect(ten[ten.length - 1].bigBlind).toBeGreaterThan(four[four.length - 1].bigBlind);
  });

  it('adds an optional break', () => {
    expect(buildBlindStructure(180, 5000, 7, 15, 10).some((level) => level.isBreak)).toBe(true);
  });

  it('uses the complete requested duration including a break', () => {
    const levels = buildBlindStructure(180, 5000, 7, 15, 5);
    expect(levels.reduce((sum, level) => sum + level.durationSeconds, 0)).toBe(180 * 60);
  });

  it('does not stretch a one-hour event just to create extra levels', () => {
    const levels = buildBlindStructure(60, 2000, 7, 20, 0);
    expect(levels.reduce((sum, level) => sum + level.durationSeconds, 0)).toBe(60 * 60);
  });
});
