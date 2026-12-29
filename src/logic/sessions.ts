import type { Session, Tournament } from '../types/tournament';
import { pauseClock } from './timer';

export function hasResults(t: Tournament) {
  return !!(t.rounds?.length || t.legacyBalances || t.pendingBalances);
}

export function finishWithoutBooking(t: Tournament, now: number): Tournament {
  if (
    !hasResults(t) ||
    t.result ||
    t.editing !== undefined ||
    !['clock', 'results', 'plan'].includes(t.page ?? '')
  )
    return t;
  return { ...pauseClock(t, now), page: 'final', draft: undefined, draftCash: undefined };
}

export function backups(s: Session): Tournament[] {
  return s.previous ? [s.previous, ...(s.archive ?? [])] : (s.archive ?? []);
}

// Previously saved tournaments remain available after another reset. Restoring
// moves one snapshot into the active slot, so it can never be booked twice.
export function archiveCurrent(s: Session, now: number): Session {
  if (!s.tournament) return s;
  return {
    ...s,
    tournament: null,
    setup: { settings: s.tournament.settings, names: s.tournament.players.map((p) => p.name) },
    previous: { ...pauseClock(s.tournament, now), archivedAt: now },
    archive: backups(s),
  };
}

export function restoreBackup(s: Session, index: number): Session {
  const all = backups(s);
  if (
    !all[index] ||
    (s.tournament && (hasResults(s.tournament) || !['plan', 'setup'].includes(s.tournament.page ?? '')))
  )
    return s;
  const [saved] = all.splice(index, 1);
  const [previous, ...archive] = all;
  return {
    ...s,
    previous,
    archive,
    tournament: { ...saved, archivedAt: undefined },
    setup: { settings: saved.settings, names: saved.players.map((p) => p.name) },
  };
}
