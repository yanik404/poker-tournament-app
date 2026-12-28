import type { ChipStack, Denomination, Tournament, ExchangeRow } from '../types/tournament';
import { CHIP_STOCK, DENOMINATIONS, stackValue, totalUsage } from './chips';
import { chipChanges } from './table';

export function blank(): ChipStack {
  return { 5: 0, 25: 0, 50: 0, 100: 0, 500: 0, 1000: 0 };
}

// Every denomination is a multiple of the preceding one. Largest first
// therefore gives the maximum reachable value at or below the budget.
function maximum(limit: number, values: Denomination[], stock: ChipStack) {
  let left = limit;
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i];
    left -= Math.min(stock[value], Math.floor(left / value)) * value;
  }
  return limit - left;
}

// Among exact solutions, prefer smaller replacement chips for making change.
function replacements(limit: number, values: Denomination[], stock: ChipStack) {
  const give = blank();
  let left = maximum(limit, values, stock);
  for (const [i, d] of values.entries()) {
    const larger = values.slice(i + 1);
    let n = Math.min(stock[d], Math.floor(left / d));
    while (n > 0 && maximum(left - n * d, larger, stock) !== left - n * d) n--;
    give[d] = n;
    left -= n * d;
  }
  return give;
}

type Source = Pick<
  Tournament,
  'players' | 'stack' | 'levels' | 'skippedExchanges' | 'exchanges' | 'page' | 'currentLevel' | 'eliminated'
>;
export type Counts = { id: string; available: ChipStack };
export function quantities(stack: ChipStack) {
  return DENOMINATIONS.filter((d) => stack[d] > 0)
    .map((d) => stack[d] + ' × ' + d)
    .join(' + ');
}
function sum(rows: ExchangeRow[], field: 'take' | 'give') {
  const total = blank();
  for (const row of rows) for (const d of DENOMINATIONS) total[d] += row[field][d];
  return total;
}
function reserve(table: ChipStack) {
  const free = blank();
  for (const d of DENOMINATIONS) free[d] = CHIP_STOCK[d] - table[d];
  return free;
}
function smaller(table: ChipStack, target: number) {
  const small = blank();
  for (const d of DENOMINATIONS) if (d < target) small[d] = table[d];
  return small;
}
function takeExact(small: ChipStack, value: number) {
  const take = blank();
  for (const d of [...DENOMINATIONS].reverse()) {
    take[d] = Math.min(small[d], Math.floor(value / d));
    value -= take[d] * d;
  }
  if (value !== 0) throw new Error('Kein wertgleicher Wechsel');
  return take;
}

// Each seat has a separate budget. Give large chips first where they fit,
// then break them down using spare smaller denominations for easier betting.
export function distribute(table: ChipStack, target: Denomination, inputs: Counts[]) {
  const free = reserve(table);
  const values = DENOMINATIONS.filter((d) => d >= target);
  const pool = { ...table };
  const rows = inputs.map(({ id, available }) => {
    for (const d of DENOMINATIONS) {
      const n = available[d];
      if (!Number.isInteger(n) || n < 0 || n > pool[d])
        throw new Error('Anzahl der ' + d + 'er am Tisch überschritten.');
      pool[d] -= n;
    }
    const small = smaller(available, target);
    return { id, small, left: stackValue(small), give: blank() };
  });
  for (const d of [...values].reverse()) {
    for (const row of rows) {
      const count = Math.min(free[d], Math.floor(row.left / d));
      row.give[d] = count;
      row.left -= count * d;
      free[d] -= count;
    }
  }
  return rows.map(({ id, small, give }) => {
    const amount = stackValue(give);
    for (const d of values) free[d] += give[d];
    const actual = replacements(amount, values, free);
    for (const d of values) free[d] -= actual[d];
    return { id, take: takeExact(small, amount), give: actual };
  });
}

export function summarize(rows: ExchangeRow[], before: ChipStack, target: Denomination) {
  const take = sum(rows, 'take'),
    give = sum(rows, 'give');
  const rest = smaller(before, target),
    after = { ...before };
  for (const d of DENOMINATIONS) {
    rest[d] -= take[d];
    after[d] += give[d] - take[d];
  }
  return { take, give, rest, after };
}

export function exchangePlan(t: Source) {
  let table = totalUsage(t.stack, t.players.length);
  const last = Math.max(-1, ...Object.keys(t.exchanges ?? {}).map(Number));
  const forecast = t.page === 'plan' || !t.page;
  const current = t.currentLevel ?? 0;
  const through = current + (t.levels[current]?.isBreak ? 1 : 0);
  return chipChanges(t).map((change) => {
    const { target, index } = change;
    const before = table;
    const saved = t.exchanges?.[index];
    const skipped = !saved && !!t.skippedExchanges?.includes(index);
    const known = index === 0 && (forecast || current === 0);
    const initial = known
      ? Array.from(t.players, (p, i) => ({ id: p?.id ?? String(i), available: t.stack }))
      : undefined;
    const rows = saved ?? distribute(before, target, initial ?? [{ id: '', available: before }]);
    const proposal = summarize(rows, before, target);
    // In a live game an unconfirmed exchange must not create fictitious stock.
    if (saved || (!skipped && forecast)) table = proposal.after;
    return {
      ...change,
      ...proposal,
      after: table,
      before,
      rows,
      known,
      skipped,
      confirmed: !!saved,
      locked: index < last,
      due: index <= through,
    };
  });
}
export type ExchangeStep = ReturnType<typeof exchangePlan>[number];

function validRows(t: Source, rows: ExchangeRow[], before: ChipStack, target: Denomination) {
  if (!Array.isArray(rows) || !rows.length || new Set(rows.map((r) => r.id)).size !== rows.length)
    return false;
  if (
    !rows.every(
      (r) =>
        t.players.some((p) => p.id === r.id) &&
        DENOMINATIONS.every(
          (d) =>
            [r.give[d], r.take[d]].every((n) => Number.isInteger(n) && n >= 0 && n <= CHIP_STOCK[d]) &&
            (d < target ? r.give[d] === 0 : r.take[d] === 0),
        ) &&
        stackValue(r.take) > 0 &&
        stackValue(r.take) === stackValue(r.give),
    )
  )
    return false;
  const total = summarize(rows, before, target);
  return DENOMINATIONS.every((d) => total.after[d] >= 0 && total.after[d] <= CHIP_STOCK[d]);
}
export function validateExchanges(t: Tournament) {
  if (t.exchanges === undefined) return;
  if (!t.exchanges || typeof t.exchanges !== 'object' || Array.isArray(t.exchanges))
    throw new Error('Chipwechsel ungültig');
  let table = totalUsage(t.stack, t.players.length);
  let checked = 0;
  for (const { index, target } of chipChanges(t)) {
    const entries = t.exchanges[index];
    if (entries === undefined) continue;
    if (!validRows(t, entries, table, target)) throw new Error('Chipwechsel ungültig');
    table = summarize(entries, table, target).after;
    checked++;
  }
  if (checked !== Object.keys(t.exchanges).length) throw new Error('Chipwechsel ohne Level');
}

export function bookExchange(t: Tournament, index: number, rows: ExchangeRow[] | null): Tournament {
  const step = exchangePlan(t).find((s) => s.index === index);
  if (!step || step.locked || step.skipped || t.page !== 'clock') return t;
  const exchanges = { ...t.exchanges };
  if (rows === null) delete exchanges[index];
  else {
    if (step.known && rows.some((row) => DENOMINATIONS.some((d) => row.take[d] > t.stack[d]))) return t;
    if (!step.due || step.confirmed || !validRows(t, rows, step.before, step.target)) return t;
    exchanges[index] = rows;
  }
  return { ...t, exchanges };
}

export function reverseText(rows: ExchangeRow[]) {
  return (
    quantities(sum(rows, 'give')) +
    ' zurück in den Koffer. ' +
    quantities(sum(rows, 'take')) +
    ' zurück an den Tisch.'
  );
}

export function rewind(t: Tournament, destination: number) {
  const next = t.levels[destination];
  if (!next) return { message: '', exchanges: t.exchanges };
  const through = destination + (next.isBreak ? 1 : 0);
  const from = t.currentLevel + (t.levels[t.currentLevel].isBreak ? 1 : 0);
  const exchanges = { ...t.exchanges };
  const warnings: string[] = [];
  for (const c of exchangePlan(t).reverse()) {
    if (c.index <= through || c.index > from || c.skipped || !stackValue(c.take)) continue;
    if (c.confirmed) {
      warnings.push('Wechsel ab Level ' + c.level + ' rückgängig machen. ' + reverseText(c.rows));
      delete exchanges[c.index];
    } else {
      warnings.push(
        'Falls ihr ab Level ' +
          c.level +
          ' schon gewechselt habt, tauscht nur die tatsächlich ausgegebenen Chips zurück. Beim vollständigen Wechsel gilt folgende Aufteilung. ' +
          reverseText(c.rows),
      );
    }
  }
  return {
    message: warnings.length
      ? 'Für die Blinds ' +
        next.smallBlind +
        ' / ' +
        next.bigBlind +
        ' werden wieder kleinere Chips benötigt.\n\n' +
        warnings.join('\n\n') +
        '\n\nNur wertgleich tauschen. Rückwechsel bestätigen und zurückgehen?'
      : '',
    exchanges: t.exchanges ? exchanges : undefined,
  };
}
