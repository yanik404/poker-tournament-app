import type { ChipStack, Denomination, Tournament } from '../types/tournament';
import { CHIP_STOCK, DENOMINATIONS, stackValue, totalUsage } from './chips';
import { chipChanges } from './table';

function blank(): ChipStack {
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

export function exchangePlan(t: Pick<Tournament, 'levels' | 'stack' | 'players' | 'skippedExchanges'>) {
  const table = totalUsage(t.stack, t.players.length);
  return chipChanges(t).map((change) => {
    const stock = blank(),
      small = blank();
    for (const d of DENOMINATIONS) {
      stock[d] = Math.max(0, CHIP_STOCK[d] - table[d]);
      if (d < change.target) small[d] = table[d];
    }
    const give = replacements(
      stackValue(small),
      DENOMINATIONS.filter((d) => d >= change.target),
      stock,
    );
    const take = blank();
    let due = stackValue(give);
    for (const d of [...DENOMINATIONS].reverse()) {
      take[d] = Math.min(small[d], Math.floor(due / d));
      due -= take[d] * d;
    }
    const skipped = t.skippedExchanges?.includes(change.index) ?? false;
    const rest = blank();
    for (const d of DENOMINATIONS) {
      rest[d] = small[d] - take[d];
      if (!skipped) table[d] += give[d] - take[d];
    }
    return { ...change, take, give, rest, skipped, after: { ...table } };
  });
}
