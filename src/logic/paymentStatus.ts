import type { Payment, Tournament } from '../types/tournament';
import { cents, money, ledgerKey } from './finances';
import { payments } from './payments';
import { suggestTransfers } from './settlement';

export function paymentPlan(t: Tournament) {
  const base = payments(t);
  const id = (name: string) => t.players.find((p) => p.name === name)!.id;
  const planned: Payment[] = [
    ...base.cash.map((p) => ({ from: null, to: p.id, amount: p.amount })),
    ...base.transfers.map((p) => ({ from: id(p.from), to: id(p.to), amount: p.amount })),
  ];
  const paid = t.paid ?? [];
  const open = [...planned];
  // Preserve the original instructions while ticking off individual payments.
  for (const done of paid) {
    const i = open.findIndex((p) => p.from === done.from && p.to === done.to && p.amount === done.amount);
    if (i === -1) {
      // Changed results can even require money back from a former winner.
      // Treat the cash box as its own participant, using integer cents.
      const rest = new Map<string | null, number>([...t.players.map((p) => [p.id, 0] as const), [null, 0]]);
      function apply(p: Payment, sign: number) {
        const n = cents(p.amount) * sign;
        rest.set(p.from, rest.get(p.from)! - n);
        rest.set(p.to, rest.get(p.to)! + n);
      }
      planned.forEach((p) => apply(p, 1));
      paid.forEach((p) => apply(p, -1));
      const remaining = suggestTransfers(
        [...rest].map(([key, value]) => ({ id: key ?? '', name: key ?? '', amount: value / 100 })),
      ).map((p) => ({ from: p.from || null, to: p.to || null, amount: p.amount }));
      return { ...base, open: remaining, paid, adjusted: true };
    }
    open.splice(i, 1);
  }
  return { ...base, open, paid, adjusted: false };
}

export function party(t: Tournament, id: string | null) {
  if (id !== null) return t.players.find((p) => p.id === id)?.name ?? 'Unbekannt';
  const taken = new Set(t.players.map((p) => ledgerKey(p.name)));
  let label = 'Turnierkasse';
  while (taken.has(ledgerKey(label))) label += ' (Topf)';
  return label;
}
export function roundSummary(t: Tournament, index: number) {
  const r = t.rounds![index];
  const team = r.teams.find((x) => x.id === r.result.winningTeamId);
  const places = r.result.podium.map((id, i) => (id ? i + 1 + '. ' + party(t, id) : '')).filter(Boolean);
  if (team) places.push(team.name + ' (' + team.memberIds.map((id) => party(t, id)).join(', ') + ')');
  return places.join(' · ') || 'Ohne Platzierung';
}

export function settlementText(t: Tournament, plan = paymentPlan(t)) {
  if (!plan.balanced) return '';
  const line = (p: Payment) => party(t, p.from) + ' → ' + party(t, p.to) + ' · ' + money(p.amount);
  const lines = [
    '♠ Pokerabend · Abrechnung',
    '',
    plan.open.length ? 'Noch offen' : 'Alles bezahlt',
    ...plan.open.map(line),
  ];
  if (plan.paid.length) lines.push('', 'Bereits bezahlt', ...plan.paid.map(line));
  lines.push(
    '',
    'Endsaldo inkl. Einsätze (nur zur Übersicht)',
    ...plan.balances.map((p) => p.name + ' · ' + (p.amount > 0 ? '+' : '') + money(p.amount)),
  );
  if (t.rounds?.length)
    lines.push(
      '',
      'Ergebnisse',
      ...t.rounds.map(
        (r, i) =>
          'Runde ' + (i + 1) + ' · ' + (r.cash ? 'Kasse' : 'Verrechnen') + ' · ' + roundSummary(t, i),
      ),
    );
  return lines.join('\n');
}
