import type { Tournament, Team, Settings } from '../types/tournament';
import { schedule } from './blinds';
import { createBalancedTeams } from './finances';
import { shuffled } from './table';

function pairs(teams: Team[]) {
  const result = new Set<string>();
  for (const team of teams)
    for (const [i, a] of team.memberIds.entries()) {
      for (const b of team.memberIds.slice(i + 1)) result.add(JSON.stringify([a, b].sort()));
    }
  return result;
}

// Prefer new partners, even when the team numbers change.
export function drawTeams(t: Tournament, random = Math.random) {
  const rounds = t.rounds ?? [];
  const previous = rounds[rounds.length - 1]?.teams ?? [];
  const last = pairs(previous);
  const current = pairs(t.teams);
  let best = t.teams,
    score = Infinity;
  for (let attempt = 0; attempt < 64; attempt++) {
    let candidate = createBalancedTeams(shuffled(t.players, random));
    // With pairs we can always rotate one partner from each team, even if
    // the RNG repeatedly returns the same permutation.
    const source = previous.length ? previous : t.teams;
    if (attempt >= 62 && source.length > 1 && source.every((team) => team.memberIds.length === 2)) {
      const ids = source.map((team) => [...team.memberIds]);
      if (attempt === 63) ids[0].reverse();
      candidate = candidate.map((team, i) => ({
        ...team,
        memberIds: [ids[i][0], ids[(i + 1) % ids.length][1]],
      }));
    }
    const group = [...pairs(candidate)];
    const repeated = group.filter((p) => last.has(p)).length;
    const unchanged = group.every((p) => current.has(p));
    const cost = repeated * 2 + Number(unchanged);
    if (cost < score) {
      score = cost;
      best = candidate;
    }
    if (!score) break;
  }
  return best;
}

export function replan(t: Tournament, settings: Settings): Tournament {
  if (t.page !== 'plan' || settings.players !== t.players.length) return t;
  return { ...t, ...schedule(settings), skippedExchanges: undefined, exchanges: undefined };
}

export function nextRound(t: Tournament): Tournament {
  if (t.editing !== undefined || !(t.page === 'final' || (t.page === 'results' && t.result))) return t;
  const previous = t.rounds?.[t.rounds.length - 1];
  // A final settlement can also be reached after discarding an unfinished draft.
  const base = previous
    ? {
        ...t,
        finance: previous.finance,
        teams: previous.teams,
        cash: previous.cash ?? t.cash,
        inputs: undefined,
      }
    : t;
  return {
    ...base,
    ...schedule(t.settings),
    page: 'plan',
    teams: base.teams.length ? drawTeams(base) : [],
    eliminated: undefined,
    skippedExchanges: undefined,
    exchanges: undefined,
    result: undefined,
    draft: undefined,
    draftCash: undefined,
  };
}
