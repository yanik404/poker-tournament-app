import { expect, it } from 'vitest';
import { buildBlindStructure, needsSwitch, switchBlinds } from './blinds';
import { calculateStartingStack, CHIP_STOCK, DENOMINATIONS, stackValue, totalUsage } from './chips';
import { blank, bookExchange, distribute, rewind, exchangePlan } from './exchange';
import { createBalancedTeams, initialFinance } from './finances';
import { recordRound } from './ledger';
import { paymentPlan, party, settlementText } from './paymentStatus';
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
    page: 'plan',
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
function legacyTable(): Tournament {
  const t = table();
  t.stack = { 5: 10, 25: 12, 50: 9, 100: 12, 500: 6, 1000: 0 };
  t.levels = [20, 30, 40, 60, 0, 100, 150, 200, 300, 500, 600, 1000, 1500].map((bigBlind, i) => ({
    ...t.levels[i],
    bigBlind,
    smallBlind: bigBlind / 2,
  }));
  return t;
}
it('refreshes unstarted plans but preserves a live clock until the player switches', () => {
  const old = legacyTable();
  const reloaded = (t: Tournament) => readSession(JSON.stringify({ tournament: t })).tournament!;
  expect(reloaded(old)).toMatchObject(table());
  const live = reloaded({
    ...old,
    page: 'clock',
    remainingSeconds: 213,
    elapsedSeconds: 687,
    cash: true,
    eliminated: ['3'],
  });
  expect(live.levels[0].bigBlind).toBe(20);
  const changed = switchBlinds(live);
  expect(needsSwitch(changed)).toBe(false);
  expect(changed).toMatchObject({ ...live, levels: table().levels });
  expect(reloaded(changed)).toEqual(changed);
  expect(switchBlinds(changed)).toBe(changed);
});
it('exchanges 25s only when all future blinds can be posted without them', () => {
  const [change] = exchangePlan(table());
  expect(change.level).toBe(6);
  expect(change.take[25]).toBe(84);
  expect(change.give).toMatchObject({ 50: 30, 100: 6 });
});
it('uses higher chips when the next denomination is short', () => {
  const t = legacyTable();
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
it('never pools individual remainders at the start, with legacy stacks from 21 to 25 seats', () => {
  let starts = 0;
  for (let n = 21; n <= 25; n++)
    for (let hours = 1; hours <= 2; hours++) {
      const t = table(n, hours);
      // The old stacks contained four 5s per player, too few to exchange per seat.
      t.stack = {
        5: 4,
        25: 3,
        50: n <= 22 ? 4 : hours === 1 ? 2 : 3,
        100: n <= 22 ? 2 : 3,
        500: n <= 22 || hours === 1 ? 2 : 1,
        1000: hours - 1,
      };
      for (const length of [10, 15, 20])
        for (const pause of hours === 1 ? [0] : [0, 5, 10]) {
          t.levels = buildBlindStructure(hours * 60, stackValue(t.stack), n, length, pause);
          const first = exchangePlan(t)[0];
          if (first?.index !== 0) continue;
          starts++;
          for (const row of first.rows) {
            expect(stackValue(row.take)).toBe(stackValue(row.give));
            expect(DENOMINATIONS.every((d) => row.take[d] <= t.stack[d])).toBe(true);
          }
          if (n >= 21 && hours === 1) expect(stackValue(first.take)).toBe(0);
        }
    }
  expect(starts).toBe(60);
});

it('books only completed per-seat exchanges and reverses them at the break boundary', () => {
  const t: Tournament = { ...legacyTable(), page: 'clock', currentLevel: 4 };
  const [first] = exchangePlan(t);
  const offer = t.players.map(({ id }, i) => ({
    id,
    available: { ...blank(), 5: [10, 10, 10, 10, 10, 11, 9][i] },
  }));
  const rows = distribute(first.before, first.target, offer);
  expect(rows.map((r) => r.take[5])).toEqual([10, 10, 10, 10, 10, 10, 5]);
  expect(rows.map((r) => r.give[25])).toEqual([2, 2, 2, 2, 2, 2, 1]);
  const saved = bookExchange(t, first.index, rows);
  const reload = readSession(JSON.stringify({ tournament: saved })).tournament!;
  const [done, next] = exchangePlan(reload);
  expect(done.rest[5]).toBe(5);
  expect(next.before[25]).toBe(97);
  expect(next.before[5]).toBe(5);
  expect(bookExchange(saved, first.index, rows)).toBe(saved);
  expect(rewind({ ...saved, currentLevel: 5 }, 4).message).toBe('');
  expect(rewind(saved, 3).message).toContain('13 × 25');
  expect(rewind(saved, 3).exchanges).toEqual({});
  expect(saved.exchanges?.[first.index]).toEqual(rows);
  expect(bookExchange(saved, first.index, null).exchanges).toEqual({});
});

it('rejects invented exchanges, excess counts and unconfirmed future stock', () => {
  const t: Tournament = { ...legacyTable(), page: 'clock', currentLevel: 0 };
  const [first, next] = exchangePlan(t);
  expect(next.before[25]).toBe(84);
  expect(() =>
    distribute(first.before, first.target, [{ id: '1', available: { ...blank(), 5: 71 } }]),
  ).toThrow();
  const wrong = [{ id: '1', take: { ...blank(), 5: 5 }, give: { ...blank(), 25: 2 } }];
  const active = { ...t, currentLevel: first.index };
  expect(bookExchange(active, first.index, wrong)).toBe(active);
  const restored = readSession(
    JSON.stringify({ tournament: { ...t, exchanges: { [first.index]: wrong } } }),
  );
  expect(restored.tournament?.exchanges).toBeUndefined();
  expect(restored.tournament?.players).toHaveLength(7);
});

it('rebuilds missing and inconsistent balances including archives and paid entries', () => {
  const t = recordRound(table(2), { podium: ['1', '', ''] });
  for (const balances of [undefined, {}, { '1': 0, '2': 0 }, { '1': -20, '2': 20 }, { '1': 15 }]) {
    const corrupt = { ...t, balances, page: 'final' };
    const warnings: string[] = [];
    const saved = readSession(
      JSON.stringify({ tournament: corrupt, previous: corrupt, archive: [corrupt] }),
      (m) => warnings.push(m),
    );
    expect(warnings.length).toBe(3);
    for (const x of [saved.tournament!, saved.previous!, saved.archive![0]]) {
      expect(x.balances).toEqual({ '1': 15, '2': -15 });
      expect(paymentPlan(x).open).toEqual([{ from: '2', to: '1', amount: 15 }]);
    }
    const paid = readSession(
      JSON.stringify({ tournament: { ...corrupt, paid: paymentPlan(t).open } }),
    ).tournament!;
    expect(paymentPlan(paid).open).toEqual([]);
    expect(paid.balances).toEqual(t.balances);
  }
});
it('preserves historical carryovers separately and refuses to guess a lost one', () => {
  const previous = recordRound(table(2), { podium: ['1', '', ''] });
  const known = { ...previous, legacyBalances: true, balances: { '1': 13, '2': -13 } };
  const saved = readSession(JSON.stringify({ tournament: known })).tournament!;
  expect(saved.carryIn).toEqual({ '1': -2, '2': 2 });
  expect(
    readSession(JSON.stringify({ tournament: { ...saved, balances: {} } })).tournament?.balances,
  ).toEqual(known.balances);
  expect(readSession(JSON.stringify({ tournament: { ...known, balances: {} } })).tournament).toBeNull();
});
