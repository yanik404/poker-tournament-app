import type { FinanceResult, FinanceSettings, Player, Team } from '../types/tournament';

export const DEFAULT_FINANCE: FinanceSettings = {
  buyIn: 15,
  teamSize: 0,
  teamPot: 10,
  prizePercentages: [50, 30, 20],
};
export const money = (amount: number) =>
  new Intl.NumberFormat('de-CH', { style: 'currency', currency: 'CHF' }).format(amount);
export function createTeams(players: Player[], teamSize: 0 | 2 | 3): Team[] {
  if (!teamSize) return [];
  return Array.from({ length: Math.ceil(players.length / teamSize) }, (_, index) => {
    const members = players.slice(index * teamSize, index * teamSize + teamSize);
    return {
      id: `team-${index + 1}`,
      name: `Team ${index + 1}`,
      memberIds: members.map((player) => player.id),
    };
  });
}
/** Builds pairs, with exactly one three-person team when the player count is odd. */
export function createBalancedTeams(players: Player[]): Team[] {
  if (players.length < 2) return [];
  const tripleAtEnd = players.length % 2 === 1;
  const pairCount = tripleAtEnd ? Math.floor(players.length / 2) - 1 : players.length / 2;
  const teams: Team[] = [];
  for (let index = 0; index < pairCount; index++)
    teams.push({
      id: `team-${index + 1}`,
      name: `Team ${index + 1}`,
      memberIds: players.slice(index * 2, index * 2 + 2).map((player) => player.id),
      maxMembers: 2,
    });
  if (tripleAtEnd) {
    const start = pairCount * 2;
    teams.push({
      id: `team-${teams.length + 1}`,
      name: `Team ${teams.length + 1}`,
      memberIds: players.slice(start, start + 3).map((player) => player.id),
      maxMembers: 3,
    });
  }
  return teams;
}

export function initialFinance(count: number): FinanceSettings {
  return count === 2 ? { ...DEFAULT_FINANCE, prizePercentages: [100, 0, 0] } : DEFAULT_FINANCE;
}
export const cents = (amount: number) => Math.round(amount * 100);
export const totalTeamPot = (players: Player[], finance: FinanceSettings) =>
  (players.length * cents(finance.teamPot)) / 100;
export function playerContribution(player: Player, teams: Team[], finance: FinanceSettings): number {
  return (
    (cents(finance.buyIn) +
      (teams.some((team) => team.memberIds.includes(player.id)) ? cents(finance.teamPot) : 0)) /
    100
  );
}

// Use largest remainders, breaking ties in podium / team order.
function split(pot: number, weights: number[]): number[] {
  const sum = weights.reduce((n, w) => n + w, 0);
  if (!sum) return weights.map(() => 0);
  const shares = weights.map((w) => Math.floor((pot * w) / sum));
  const order = weights
    .map((w, i) => ({ i, remainder: (pot * w) % sum }))
    .sort((a, b) => b.remainder - a.remainder);
  const left = pot - shares.reduce((n, w) => n + w, 0);
  for (let i = 0; i < left; i++) shares[order[i].i]++;
  return shares;
}
export function mainPrizes(players: Player[], finance: FinanceSettings): number[] {
  const weights = finance.prizePercentages.map((w, i) => (i < players.length ? cents(w) : 0));
  return split(players.length * cents(finance.buyIn), weights).map((n) => n / 100);
}
export function payoutByPlayer(
  players: Player[],
  teams: Team[],
  finance: FinanceSettings,
  result: FinanceResult,
): Record<string, number> {
  const payout = Object.fromEntries(players.map((player) => [player.id, 0]));
  const prizes = mainPrizes(players, finance);
  result.podium.forEach((id, i) => {
    if (id) payout[id] = prizes[i];
  });
  const winner = teams.find((team) => team.id === result.winningTeamId);
  if (winner) {
    const shares = split(
      players.length * cents(finance.teamPot),
      winner.memberIds.map(() => 1),
    );
    winner.memberIds.forEach((id, i) => {
      payout[id] = (cents(payout[id]) + shares[i]) / 100;
    });
  }
  return payout;
}
export function ledgerKey(name: string) {
  return 'poker-ledger:' + name.trim().normalize().toLocaleLowerCase('de-CH');
}
