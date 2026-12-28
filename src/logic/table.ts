import type { Tournament, FinanceResult, Denomination } from '../types/tournament';
import { DENOMINATIONS, stackValue } from './chips';
import { mainPrizes } from './finances';
import { levelNumber } from './blinds';

export function shuffled<T>(items: T[], random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function drawTable(t: Tournament): Tournament {
  const seats = shuffled(t.players.map((p) => p.id));
  return { ...t, seats, dealer: seats[Math.floor(Math.random() * seats.length)] };
}

export function tableState(t: Tournament) {
  const out = t.eliminated ?? [];
  const seated = (t.seats ?? t.players.map((p) => p.id)).map((id) => t.players.find((p) => p.id === id)!);
  const remaining = seated.filter((p) => !out.includes(p.id));
  const average = (stackValue(t.stack) * seated.length) / remaining.length;
  return { out, seated, remaining, average };
}
export function toggleOut(t: Tournament, id: string): Tournament {
  const { out, remaining } = tableState(t);
  if (!out.includes(id) && (remaining.length <= 1 || !remaining.some((p) => p.id === id))) return t;
  const eliminated = out.includes(id) ? out.filter((x) => x !== id) : [...out, id];
  const next = { ...t, eliminated };
  // A team choice can save the old suggested podium as part of the draft.
  // Only a real change at the table invalidates that draft's placements.
  if (t.draft) next.draft = { ...t.draft, ...suggestedPodium(next) };
  return next;
}

export function suggestedPodium(t: Tournament): FinanceResult {
  const { out, remaining } = tableState(t);
  const podium: FinanceResult['podium'] = ['', '', ''];
  if (remaining.length === 1) {
    const order = [remaining[0].id, ...[...out].reverse()];
    mainPrizes(t.players, t.finance).forEach((amount, i) => {
      if (i === 0 || amount) podium[i] = order[i];
    });
  }
  return { podium };
}

// Only retire a chip once every remaining blind can use larger denominations.
export function chipChanges(t: Pick<Tournament, 'levels' | 'stack'>) {
  const changes = new Map<
    number,
    { index: number; level: number; chips: Denomination[]; target: Denomination }
  >();
  const { levels, stack } = t;
  for (const [i, chip] of DENOMINATIONS.entries()) {
    const target = DENOMINATIONS[i + 1];
    if (!target || !stack[chip]) continue;
    let index = -1;
    for (let j = levels.length - 1; j >= 0; j--) {
      const l = levels[j];
      if (l.isBreak) continue;
      if (l.smallBlind % target || l.bigBlind % target) break;
      index = j;
    }
    if (index < 0) continue;
    const prior = changes.get(index);
    changes.set(index, {
      index,
      level: levelNumber(levels, index),
      chips: [...(prior?.chips ?? []), chip],
      target,
    });
  }
  return [...changes.values()];
}
