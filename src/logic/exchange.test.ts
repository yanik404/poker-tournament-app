import { expect, it } from 'vitest';
import { buildBlindStructure } from './blinds';
import { calculateStartingStack, CHIP_STOCK, DENOMINATIONS, stackValue, totalUsage } from './chips';
import { exchangePlan } from './exchange';
import { createBalancedTeams, initialFinance } from './finances';
import { recordRound } from './ledger';
import { party, settlementText } from './paymentStatus';
import { readSession } from './storage';
import { suggestedPodium, toggleOut } from './table';
import type { Tournament } from '../types/tournament';

function table(count = 7, hours = 3): Tournament {
  const total = hours * 60;
  const players = Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: 'Spieler ' + (i + 1),
  }));
  const stack = calculateStartingStack(count, total);
  const levels = buildBlindStructure(total, stackValue(stack), count, 15, 5);
  return {
    players,
    stack,
    levels,
    settings: { players: count, totalMinutes: total, breakMinutes: 5 },
    teams: [],
    finance: initialFinance(count),
    currentLevel: 0,
    elapsedSeconds: 0,
    remainingSeconds: levels[0].durationSeconds,
    running: false,
    page: 'clock',
  };
}

it('updates drafted placements but retains the selected team after correcting eliminations', () => {
  const t = table(6);
  t.teams = createBalancedTeams(t.players);
  t.finance.teamSize = 2;
  t.eliminated = ['6', '5', '4', '3', '2'];
  t.draft = { ...suggestedPodium(t), winningTeamId: 'team-1' };
  const two = toggleOut(t, '2');
  expect(two.draft?.podium).toEqual(['', '', '']);
  const corrected = toggleOut(two, '1');
  expect(corrected.draft).toEqual({ podium: ['2', '1', '3'], winningTeamId: 'team-1' });
  expect(recordRound(corrected, corrected.draft!).balances).toMatchObject({ '1': 32, '2': 50 });
});

it('distinguishes cash from identically named players, including old saves', () => {
  const t = table(2);
  t.players[0].name = 'Turnierkasse';
  t.players[1].name = 'Turnierkasse (Topf)';
  const end = recordRound({ ...t, cash: true }, { podium: ['1', '', ''] });
  const label = party(end, null);
  expect(end.players.map((p) => p.name)).not.toContain(label);
  expect(settlementText(end)).toContain(label + ' → Turnierkasse ·');
});

it('repairs invalid seating and eliminations without inventing a winner', () => {
  const t = table(2),
    warnings: string[] = [];
  const saved = readSession(
    JSON.stringify({ tournament: { ...t, seats: ['1', '1'], eliminated: ['1', '2'], dealer: 'bad' } }),
    (s) => warnings.push(s),
  );
  expect(saved.tournament).toEqual(t);
  expect(warnings.length).toBe(3);
});
it('isolates damaged rounds and payments but keeps other games playable', () => {
  const good = table();
  const bad = { ...good, rounds: [{}] };
  const damaged = { ...good, paid: [{ from: '1', to: 'missing', amount: 15 }] };
  const saved = readSession(JSON.stringify({ tournament: good, previous: bad, archive: [damaged, good] }));
  expect(saved.tournament).toEqual(good);
  expect(saved.previous).toEqual(good);
  expect(saved.archive).toEqual([]);
  expect(readSession(JSON.stringify({ tournament: bad, previous: good })).previous).toEqual(good);
  expect(readSession('{')).toEqual({ tournament: null });
});
it('keeps archived results when the abandoned follow-up plan had invalid draft amounts', () => {
  const t = recordRound(table(2), { podium: ['1', '', ''] });
  const final = { ...t, result: undefined, page: 'final', finance: { ...t.finance, buyIn: -5 } };
  expect(readSession(JSON.stringify({ tournament: final })).tournament?.rounds).toEqual(t.rounds);
});
it('uses higher chips when the next denomination is short', () => {
  const t = table();
  const [first, second] = exchangePlan(t);
  expect(first.level).toBe(5);
  expect(first.take[5]).toBe(70);
  expect(first.give[25]).toBe(14);
  expect(second.level).toBe(7);
  expect(second.take[25]).toBe(98);
  expect(second.give[50]).toBe(37);
  expect(second.give[100]).toBe(6);
  expect(stackValue(second.rest)).toBe(0);
  const skipped = exchangePlan({ ...t, skippedExchanges: [first.index] });
  expect(skipped[0].after).toEqual(totalUsage(t.stack, 7));
  expect(skipped[1].take).toMatchObject({ 5: 70, 25: 84 });
  expect(skipped[1].after).toEqual(second.after);
});

it('preserves points and never exceeds stock across exchanges and skipped levels', () => {
  let remainders = 0;
  for (let n = 2; n <= 25; n++) {
    const t = table(n);
    for (const skippedExchanges of [[], [exchangePlan(t)[0]?.index]]) {
      let before = totalUsage(t.stack, n);
      for (const c of exchangePlan({ ...t, skippedExchanges })) {
        expect(stackValue(c.take)).toBe(stackValue(c.give));
        expect(stackValue(c.after)).toBe(stackValue(before));
        if (stackValue(c.rest) > 0) remainders++;
        for (const d of DENOMINATIONS) {
          expect(c.take[d]).toBeLessThanOrEqual(before[d]);
          expect(c.give[d] + before[d]).toBeLessThanOrEqual(CHIP_STOCK[d]);
          expect(c.after[d]).toBe(before[d] + (c.skipped ? 0 : c.give[d] - c.take[d]));
          if (d < c.target) expect(c.rest[d] + c.take[d]).toBe(before[d]);
        }
        before = c.after;
      }
    }
  }
  expect(remainders).toBeGreaterThan(0);
});
