import { validateExchanges } from './exchange';
import { DENOMINATIONS } from './chips';
import { ledgerKey } from './finances';
import { validResult } from './ledger';
import type { Tournament, FinanceSettings, Team, FinanceResult, Settings } from '../types/tournament';

const string = (s: unknown) => typeof s === 'string';
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
function check(ok: unknown) {
  if (!ok) throw new Error('Ungültiger Spielstand');
}
export function validSettings(s: Settings) {
  return (
    s &&
    count(s.players) &&
    s.players >= 2 &&
    s.players <= 25 &&
    Number.isFinite(s.totalMinutes) &&
    s.totalMinutes > 0 &&
    s.totalMinutes <= 480 &&
    (s.levelMinutes == null || Number.isFinite(s.levelMinutes)) &&
    Number.isFinite(s.breakMinutes)
  );
}
export function validateTournament(t: Tournament, report: (s: string) => void) {
  check(validSettings(t.settings) && Array.isArray(t.players) && t.players.length === t.settings.players);
  check(t.players.every((p) => string(p.id) && p.id && string(p.name) && p.name.trim()));
  const ids = new Set(t.players.map((p) => p.id));
  check(
    ids.size === t.players.length && new Set(t.players.map((p) => ledgerKey(p.name))).size === ids.size,
  );
  const unique = (list: string[]) =>
    Array.isArray(list) && new Set(list).size === list.length && list.every((x) => ids.has(x));
  check(t.stack && DENOMINATIONS.every((d) => count(t.stack[d])));
  check(
    Array.isArray(t.levels) &&
      count(t.currentLevel) &&
      t.levels[t.currentLevel] &&
      t.levels.every(
        (l) =>
          Number.isFinite(l.durationSeconds) &&
          l.durationSeconds > 0 &&
          count(l.smallBlind) &&
          count(l.bigBlind),
      ),
  );
  check(count(t.remainingSeconds) && count(t.elapsedSeconds) && (!t.running || Number.isFinite(t.endsAt)));
  check(
    (t.remainingMs === undefined || count(t.remainingMs)) &&
      (t.elapsedMs === undefined || count(t.elapsedMs)) &&
      (t.overtimeMs === undefined ||
        (count(t.overtimeMs) && !t.remainingSeconds && t.currentLevel === t.levels.length - 1)),
  );
  check(t.page === undefined || ['plan', 'setup', 'clock', 'results', 'final'].includes(t.page));
  if (t.cash !== undefined) check(typeof t.cash === 'boolean');
  if (t.inputs) check(record(t.inputs) && Object.values(t.inputs).every(string));
  function finances(f: FinanceSettings, teams: Team[], draft = false) {
    check(
      Array.isArray(f.prizePercentages) &&
        f.prizePercentages.length === 3 &&
        [f.buyIn, ...(teams.length ? [f.teamPot] : []), ...f.prizePercentages].every(
          (n) => Number.isFinite(n) && (draft || n >= 0),
        ),
    );
    check(
      Array.isArray(teams) &&
        teams.every(
          (team) => string(team.name) && string(team.id) && unique(team.memberIds) && team.memberIds.length,
        ),
    );
    const members = teams.flatMap((team) => team.memberIds);
    check(
      !teams.length ||
        (unique(members) &&
          members.length === ids.size &&
          new Set(teams.map((team) => team.id)).size === teams.length),
    );
  }
  const shape = (r: FinanceResult) =>
    r &&
    Array.isArray(r.podium) &&
    r.podium.length === 3 &&
    unique(r.podium.filter((id) => id !== '')) &&
    (!r.winningTeamId || string(r.winningTeamId));
  finances(t.finance, t.teams, t.page === 'plan' || t.page === 'setup' || t.page === 'final');
  check(t.rounds === undefined || Array.isArray(t.rounds));
  for (const round of t.rounds ?? []) {
    finances(round.finance, round.teams);
    check(round.cash === undefined || typeof round.cash === 'boolean');
    check(shape(round.result) && validResult({ ...t, ...round }, round.result));
  }
  if (t.editing !== undefined) check(count(t.editing) && t.rounds?.[t.editing]);
  if (t.draft !== undefined) check(shape(t.draft));
  if (t.result !== undefined) check(shape(t.result) && t.rounds?.length);
  for (const balances of [t.pendingBalances, t.carryIn]) {
    if (balances !== undefined)
      check(
        record(balances) && Object.entries(balances).every(([id, n]) => ids.has(id) && Number.isFinite(n)),
      );
  }
  if (t.paid !== undefined)
    check(
      Array.isArray(t.paid) &&
        t.paid.every(
          (p) =>
            p.from !== p.to &&
            (p.from === null || ids.has(p.from)) &&
            (p.to === null || ids.has(p.to)) &&
            Number.isFinite(p.amount) &&
            p.amount > 0,
        ),
    );
  if (
    t.skippedExchanges !== undefined &&
    (!Array.isArray(t.skippedExchanges) || !t.skippedExchanges.every(count))
  ) {
    delete t.skippedExchanges;
    report('Chipwechsel neu berechnet.');
  }
  try {
    validateExchanges(t);
  } catch {
    delete t.exchanges;
    report('Wechselprotokoll beschädigt. Bitte den Chipbestand am Tisch prüfen.');
  }
  if (t.seats !== undefined && (!unique(t.seats) || t.seats.length !== ids.size)) {
    delete t.seats;
    report('Ungültige Sitzordnung zurückgesetzt.');
  }
  if (t.dealer !== undefined && !ids.has(t.dealer)) {
    delete t.dealer;
    report('Ungültigen Startdealer entfernt.');
  }
  if (t.eliminated !== undefined && (!unique(t.eliminated) || t.eliminated.length >= ids.size)) {
    delete t.eliminated;
    if (t.draft && t.editing === undefined) t.draft = { ...t.draft, podium: ['', '', ''] };
    report('Ausscheidungen zurückgesetzt. Bitte die Plätze prüfen.');
  }
}
