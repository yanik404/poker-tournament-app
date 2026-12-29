import { restoreTotals } from './restoreTotals';
import { validateTournament, validSettings } from './validateSave';
import { buildBlindStructure, needsSwitch, schedule } from './blinds';
import { stackValue } from './chips';
import type { Session, Tournament } from '../types/tournament';
import { cents, createBalancedTeams, initialFinance } from './finances';
import { readBalance, roundBalances } from './ledger';

export const KEY = 'poker-tournament-session-v2';
const OLD = 'poker-tournament-active-v1';

function check(t: Tournament) {
  if (
    !validSettings(t.settings) ||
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
function upgrade(t: Tournament, report: (s: string) => void) {
  validateTournament(t, report);
  restoreTotals(t, report);
  if (t.page === 'plan' && (t.stack[5] || needsSwitch(t))) {
    Object.assign(t, schedule(t.settings), { exchanges: undefined, skippedExchanges: undefined });
  }
  for (const round of t.rounds ?? []) round.cash ??= !!t.cash;
  // The saved results screen must use the same snapshot as the balance ledger.
  // Leave a new unfinished round and any in-progress correction alone.
  const last = t.rounds?.[t.rounds.length - 1];
  if (t.page === 'results' && t.result && last) {
    t.finance = last.finance;
    t.teams = last.teams;
    t.cash = last.cash;
    t.result = last.result;
    if (t.editing === undefined) t.draft = undefined;
  }
}

export function readSession(raw: string | null, report: (s: string) => void = () => {}): Session {
  if (raw !== null) {
    let session: Session;
    try {
      session = JSON.parse(raw) as Session;
      if (!session || !('tournament' in session)) throw new Error('Spielstand fehlt');
    } catch {
      report('Der Spielstand ist nicht lesbar. Die Originaldaten bleiben separat erhalten.');
      return { tournament: null };
    }
    function load(t: Tournament, warning: string) {
      try {
        upgrade(t, report);
        return t;
      } catch {
        report(warning);
        return null;
      }
    }
    if (session.tournament !== null)
      session.tournament = load(
        session.tournament,
        'Aktives Turnier beschädigt. Die Buchungen wurden nicht übernommen.',
      );
    const all: Tournament[] = [];
    if (session.archive !== undefined && !Array.isArray(session.archive)) {
      delete session.archive;
      report('Archiv nicht lesbar.');
    }
    for (const backup of [session.previous, ...(session.archive ?? [])]) {
      if (backup === undefined) continue;
      const valid = load(backup, 'Beschädigte Sicherung ausgelassen.');
      if (valid) all.push(valid);
    }
    if (session.previous !== undefined || session.archive !== undefined)
      [session.previous, ...session.archive] = all;
    if (
      session.setup &&
      (!validSettings(session.setup.settings) ||
        !Array.isArray(session.setup.names) ||
        !session.setup.names.every((name) => name == null || typeof name === 'string'))
    ) {
      delete session.setup;
      report('Ungültige Turniereinstellungen zurückgesetzt.');
    }
    if (
      session.history &&
      (typeof session.history !== 'object' ||
        Array.isArray(session.history) ||
        !Object.values(session.history).every(Number.isFinite))
    ) {
      delete session.history;
      report('Ungültige historische Salden ausgelassen.');
    }
    return session;
  }
  const old = localStorage.getItem(OLD);
  if (!old) return { tournament: null };
  const tournament = migrate(JSON.parse(old));
  upgrade(tournament, report);
  return {
    tournament,
    setup: { settings: tournament.settings, names: tournament.players.map((p) => p.name) },
  };
}
