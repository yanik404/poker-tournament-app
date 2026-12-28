import type { Tournament } from '../types/tournament';
import { cents } from './finances';
import { roundBalances } from './ledger';

// Rebuild from the source rounds. Executed payments settle the debt separately
// and must never change the tournament's win/loss figures.
export function restoreTotals(t: Tournament, report: (msg: string) => void) {
  const { players, rounds = [], balances, carryIn } = t;
  const complete = (values?: Record<string, number>) =>
    !!values &&
    players.every(
      (p) => Number.isSafeInteger(cents(values[p.id])) && values[p.id] === cents(values[p.id]) / 100,
    ) &&
    players.reduce((sum, p) => sum + cents(values[p.id]), 0) === 0;
  const net = Object.fromEntries(players.map((p) => [p.id, 0]));
  for (const r of rounds) {
    const result = roundBalances({ players, teams: r.teams, finance: r.finance }, r.result);
    for (const p of players) net[p.id] += cents(result[p.id]);
  }
  const amounts = (f: (id: string) => number) =>
    Object.fromEntries(players.map((p) => [p.id, f(p.id) / 100]));
  if (t.legacyBalances && !carryIn) {
    // Old imports stored only the combined balance. Don't invent a missing opening balance.
    if (!complete(balances)) {
      report('Frühere Überträge sind unvollständig. Das Turnier bleibt zur Prüfung in den Originaldaten.');
      throw new Error('Übertrag fehlt');
    }
    t.carryIn = amounts((id) => cents(balances![id]) - net[id]);
  }
  if (t.carryIn) {
    if (!complete(t.carryIn)) throw new Error('Ungültige Überträge');
    for (const p of players) net[p.id] += cents(t.carryIn[p.id]);
  }
  if (!rounds.length && !t.carryIn) {
    if (balances && Object.values(balances).some((n) => n !== 0)) throw new Error('Fehlende Rundendaten');
    return;
  }
  const actual = amounts((id) => net[id]);
  if (!complete(actual)) throw new Error('Fehlerhafte Runden');
  if (!complete(balances) || players.some((p) => balances![p.id] !== actual[p.id])) {
    t.balances = actual;
    report('Salden aus den gespeicherten Runden wiederhergestellt. Markierte Zahlungen bleiben erhalten.');
  }
}
