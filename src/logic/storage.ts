import type { Tournament } from '../types/tournament';
import { createBalancedTeams, initialFinance } from './finances';
import { readBalance } from './ledger';
const KEY = 'poker-tournament-active-v1';
export const saveTournament = (tournament: Tournament) =>
  localStorage.setItem(KEY, JSON.stringify(tournament));
export const clearTournament = () => localStorage.removeItem(KEY);
export function loadTournament(): Tournament | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Tournament;
    if (
      !saved.settings ||
      !Array.isArray(saved.levels) ||
      !saved.levels[saved.currentLevel] ||
      !saved.levels.every((l) => l.durationSeconds > 0) ||
      !Number.isFinite(saved.remainingSeconds)
    )
      return null;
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
    // Before per-tournament ledgers, only cumulative name balances existed.
    const balances = saved.balances ?? Object.fromEntries(players.map((p) => [p.id, readBalance(p)]));
    const running = page === 'clock' && saved.running && Number.isFinite(saved.endsAt);
    return {
      ...saved,
      players,
      finance,
      teams,
      balances,
      page,
      running,
      endsAt: running ? saved.endsAt : undefined,
      legacyBalances: saved.legacyBalances ?? !saved.balances,
    };
  } catch {
    return null;
  }
}
