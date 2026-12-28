import { cents, ledgerKey, payoutByPlayer, playerContribution, mainPrizes } from './finances';
import type { FinanceResult, Player, Tournament, Session, Round } from '../types/tournament';

export function readBalance(player: Player) {
  const value = Number(localStorage.getItem(ledgerKey(player.name)));
  return Number.isFinite(value) ? cents(value) / 100 : 0;
}

export function roundBalances(t: Pick<Tournament, 'players' | 'teams' | 'finance'>, result: FinanceResult) {
  const payouts = payoutByPlayer(t.players, t.teams, t.finance, result);
  return Object.fromEntries(
    t.players.map((p) => [
      p.id,
      (cents(payouts[p.id]) - cents(playerContribution(p, t.teams, t.finance))) / 100,
    ]),
  );
}
export function validResult(t: Tournament, result: FinanceResult) {
  const prizes = mainPrizes(t.players, t.finance);
  const ids = result.podium.filter(Boolean);
  return (
    ids.every((id) => t.players.some((p) => p.id === id)) &&
    new Set(ids).size === ids.length &&
    prizes.every((n, i) => !n || result.podium[i]) &&
    (!t.teams.length || !t.finance.teamPot || t.teams.some((team) => team.id === result.winningTeamId))
  );
}
export function editingView(t: Tournament): Tournament {
  const round = t.editing === undefined ? undefined : t.rounds?.[t.editing];
  return round ? { ...t, ...round, cash: t.draftCash ?? round.cash ?? t.cash, result: undefined } : t;
}
export function recordRound(t: Tournament, result: FinanceResult): Tournament {
  const correction = t.editing !== undefined;
  if (!correction && t.result) return t;
  const rounds = [...(t.rounds ?? [])];
  const index = t.editing ?? rounds.length;
  const prior = rounds[index];
  const view = editingView(t);
  if ((correction && !prior) || !validResult(view, result)) return t;
  const changes = roundBalances(view, result);
  const undo = prior ? roundBalances({ players: t.players, ...prior }, prior.result) : {};
  const balances = Object.fromEntries(
    t.players.map((p) => [
      p.id,
      (cents(t.balances?.[p.id] ?? 0) - cents(undo[p.id] ?? 0) + cents(changes[p.id])) / 100,
    ]),
  );
  rounds[index] = { finance: view.finance, teams: view.teams, result, cash: !!view.cash };
  const current = !correction || (t.result && index === rounds.length - 1);
  return {
    ...t,
    balances,
    rounds,
    result: current ? result : t.result,
    page: correction ? t.page : 'results',
    editing: undefined,
    draft: undefined,
    draftCash: undefined,
    cash: current ? !!view.cash : t.cash,
  };
}

// History and tournament state are committed together, including corrections.
export function book(session: Session, result: FinanceResult): Session {
  const t = session.tournament;
  if (!t) return session;
  const next = recordRound(t, result);
  if (next === t) return session;
  const history = { ...session.history };
  for (const p of t.players) {
    const key = ledgerKey(p.name);
    let amount = history[key];
    if (amount === undefined) {
      try {
        amount = readBalance(p);
      } catch {
        amount = 0;
      }
    }
    history[key] = (cents(amount) + cents(next.balances![p.id]) - cents(t.balances?.[p.id] ?? 0)) / 100;
  }
  return { ...session, history, tournament: next };
}

export function cashPayouts(players: Player[], rounds: Round[]) {
  const payouts: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]));
  for (const round of rounds) {
    const paid = payoutByPlayer(players, round.teams, round.finance, round.result);
    for (const p of players) payouts[p.id] = (cents(payouts[p.id]) + cents(paid[p.id])) / 100;
  }
  return payouts;
}

export function acceptBalances(t: Tournament, include: boolean): Tournament {
  const balances = { ...t.balances };
  if (include) {
    for (const p of t.players)
      balances[p.id] = (cents(balances[p.id] ?? 0) + cents(t.pendingBalances?.[p.id] ?? 0)) / 100;
  }
  return {
    ...t,
    balances,
    pendingBalances: undefined,
    carryIn: include ? (t.pendingBalances ?? t.carryIn) : undefined,
    legacyBalances: include,
    cash: false,
  };
}
