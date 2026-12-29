import type { FinanceResult, Player, Round, Session, Tournament } from '../types/tournament';
import { cents, ledgerKey, mainPrizes, payoutByPlayer, playerContribution } from './finances';
import { backups } from './sessions';

// All amounts in this view are integer Rappen. Use the actual awards so that the
// extra Rappen from splitting a pot go to the same people as in the ledger.
export function roundDetail(players: Player[], id: string, round: Round, number: number) {
  const { finance, teams, result } = round;
  const player = players.find((p) => p.id === id)!;
  const team = teams.find((t) => t.memberIds.includes(id));
  const winner = teams.find((t) => t.id === result.winningTeamId);
  const place = result.podium.indexOf(id);
  const prizes = mainPrizes(players, finance);
  const main = place < 0 ? 0 : cents(prizes[place]);
  const gross = cents(payoutByPlayer(players, teams, finance, result)[id]);
  const cost = cents(playerContribution(player, teams, finance));
  const buyIn = cents(finance.buyIn);
  const weights = finance.prizePercentages.slice(0, players.length).map(cents);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  return {
    number,
    cash: !!round.cash,
    buyIn,
    teamCost: cost - buyIn,
    mainPot: players.length * buyIn,
    main,
    place: place < 0 ? undefined : place + 1,
    roundedMain:
      place >= 0 && totalWeight > 0 && (players.length * buyIn * (weights[place] ?? 0)) % totalWeight !== 0,
    percent: place >= 0 && totalWeight ? (100 * (weights[place] ?? 0)) / totalWeight : 0,
    teamPot: team ? players.length * cents(finance.teamPot) : 0,
    team: team?.name,
    partners:
      team?.memberIds.filter((m) => m !== id).map((m) => players.find((p) => p.id === m)!.name) ?? [],
    winner: winner?.name,
    won: !!team && team === winner,
    teamSize: team?.memberIds.length ?? 0,
    share: gross - main,
    net: gross - cost,
    pending: prizes.some((n, i) => n > 0 && !result.podium[i]) || !!(team && finance.teamPot && !winner),
  };
}

export function balanceDetails(t: Tournament, id: string, preview?: FinanceResult) {
  const rounds = t.rounds ?? [];
  // A correction previews the selected round in its original position.
  const index = preview ? (t.editing ?? rounds.length) : rounds.length;
  const items = rounds.slice(0, index).map((round, i) => roundDetail(t.players, id, round, i + 1));
  if (preview)
    items.push(
      roundDetail(
        t.players,
        id,
        { finance: t.finance, teams: t.teams, cash: t.cash, result: preview },
        index + 1,
      ),
    );
  return { carry: cents(t.carryIn?.[id] ?? 0), items };
}

export function rankingDetails(session: Session, name: string) {
  const key = ledgerKey(name);
  const items = [];
  let game = 0;
  for (const t of [...backups(session)].reverse().concat(session.tournament ? [session.tournament] : [])) {
    const player = t.players.find((p) => ledgerKey(p.name) === key);
    if (!player || !t.rounds?.length) continue;
    game++;
    for (const item of balanceDetails(t, player.id).items) items.push({ ...item, game });
  }
  return { carry: 0, items };
}
