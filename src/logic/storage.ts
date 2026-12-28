import { buildBlindStructure } from './blinds';
import { stackValue } from './chips';
import type { Session, Tournament } from '../types/tournament';
import { cents, createBalancedTeams, initialFinance } from './finances';
import { readBalance, roundBalances } from './ledger';

export const KEY = 'poker-tournament-session-v2';
const OLD = 'poker-tournament-active-v1';

function check(t: Tournament) {
  if (
    !t.settings ||
    !Array.isArray(t.levels) ||
    !t.levels[t.currentLevel] ||
    !t.levels.every((l) => l.durationSeconds > 0) ||
    !Number.isFinite(t.remainingSeconds)
  )
    throw new Error('Ungültiger Spielstand');
}

export function migrate(saved: Tournament): Tournament {
  check(saved);
  const players =
    saved.players ??
    Array.from({ length: saved.settings.players }, (_, i) => ({
      id: 'player-' + (i + 1),
      name: 'Spieler ' + (i + 1),
    }));
  const finance = saved.finance ?? initialFinance(players.length);
  if (players.length === 2 && finance.prizePercentages[2] !== 0) finance.prizePercentages = [100, 0, 0];
  const teams = saved.teams ?? (finance.teamSize ? createBalancedTeams(players) : []);
  const page = saved.page ?? (saved.result ? 'results' : 'clock');
  const running = page === 'clock' && saved.running && Number.isFinite(saved.endsAt);
  const { settings } = saved;
  const levels =
    page === 'plan'
      ? buildBlindStructure(
          settings.totalMinutes,
          stackValue(saved.stack),
          players.length,
          settings.levelMinutes,
          settings.breakMinutes,
        )
      : saved.levels;
  // Only the last recorded round can be reconstructed with certainty.
  // Never silently add old lifetime totals or amounts from undocumented rounds.
  const known = saved.result ? roundBalances({ players, finance, teams }, saved.result) : {};
  const pending = Object.fromEntries(
    players.map((p) => {
      const old = saved.balances ? (saved.balances[p.id] ?? 0) : readBalance(p);
      return [p.id, (cents(old) - cents(known[p.id] ?? 0)) / 100];
    }),
  );
  const uncertain = Object.values(pending).some((v) => v !== 0);
  return {
    ...saved,
    levels,
    currentLevel: page === 'plan' ? 0 : saved.currentLevel,
    remainingSeconds: page === 'plan' ? levels[0].durationSeconds : saved.remainingSeconds,
    players,
    finance,
    teams,
    balances: known,
    page,
    running,
    endsAt: running ? saved.endsAt : undefined,
    legacyBalances: false,
    pendingBalances: uncertain ? pending : undefined,
    rounds: saved.result ? [{ result: saved.result, finance, teams }] : [],
  };
}
// v7 stored a single mode per tournament. Freeze that mode on each
// historical round before the user can change the next round's settings.
function upgrade(t: Tournament) {
  check(t);
  for (const round of t.rounds ?? []) round.cash ??= !!t.cash;
}

export function readSession(raw: string | null): Session {
  if (raw !== null) {
    const session = JSON.parse(raw) as Session;
    if (!session || !('tournament' in session)) throw new Error('Spielstand fehlt');
    if (session.tournament) upgrade(session.tournament);
    if (session.previous) upgrade(session.previous);
    for (const backup of session.archive ?? []) upgrade(backup);
    return session;
  }
  const old = localStorage.getItem(OLD);
  if (!old) return { tournament: null };
  const tournament = migrate(JSON.parse(old));
  upgrade(tournament);
  return {
    tournament,
    setup: { settings: tournament.settings, names: tournament.players.map((p) => p.name) },
  };
}
