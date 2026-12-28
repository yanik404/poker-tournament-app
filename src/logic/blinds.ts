import type { Level } from '../types/tournament';

const standard = [
  20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500,
  3000, 4000, 5000, 6000, 8000, 10000,
];
const nearest = (values: number[], target: number) =>
  values.reduce((best, value) => (Math.abs(value - target) < Math.abs(best - target) ? value : best));

// The last level aims for about ten big blinds per player heads-up.
// Preserve that target even when there are more levels than standard stakes.
function stakesFor(count: number, chips: number, minimumOpening: number) {
  const final = nearest(standard, Math.max(100, chips / 20));
  if (count === 1) return [20];
  let choices = standard.filter((bb) => bb <= final);
  if (choices.filter((bb) => bb >= minimumOpening).length < count) {
    choices = [];
    for (let bb = 20; bb <= final; bb += 10) {
      if (bb <= 300 || (bb <= 500 && bb % 20 === 0) || (bb <= 2000 && bb % 50 === 0) || bb % 100 === 0)
        choices.push(bb);
    }
  }
  // Work backwards to find the lowest stake that still reaches the target
  // without a jump greater than 2x. Short turbo games start higher.
  const minima = [final];
  while (minima.length < count) minima.unshift(choices.find((bb) => bb * 2 >= minima[0])!);
  const opening = Math.max(minima[0], count > 30 ? 50 : minimumOpening);
  const stakes = [opening];
  for (let i = 1; i < count; i++) {
    const previous = stakes[i - 1];
    const ideal = opening * (final / opening) ** (i / (count - 1));
    const candidates = choices.filter(
      (bb, index) =>
        bb > previous && bb <= previous * 2 && bb >= minima[i] && choices.length - index >= count - i,
    );
    // Outside the setup range, repeat a stake instead of exceeding the target.
    stakes.push(candidates.length ? nearest(candidates, ideal) : previous);
  }
  return stakes;
}

export function levelNumber(levels: Level[], index: number) {
  return levels.slice(0, index + 1).filter((level) => !level.isBreak).length;
}

export function buildBlindStructure(
  totalMinutes: number,
  startStack: number,
  players: number,
  requestedLevelMinutes = 15,
  breakMinutes = 0,
): Level[] {
  const length = requestedLevelMinutes >= 3 ? requestedLevelMinutes : 15;
  const pause = breakMinutes > 0 && totalMinutes >= 60 + breakMinutes + 3 ? breakMinutes : 0;
  const durations: number[] = [];
  let breakIndex = -1;
  function addSegment(minutes: number) {
    while (minutes > 0) {
      const duration = minutes < length + 3 ? minutes : length;
      durations.push(duration);
      minutes -= duration;
    }
  }
  if (pause) {
    addSegment(60);
    breakIndex = durations.length;
  }
  addSegment(totalMinutes - (pause ? 60 + pause : 0));
  // With only four or five red chips a player cannot post 20 and then 10
  // without change. Start with 25/50 or higher for those tables.
  const stakes = stakesFor(
    durations.length,
    startStack * Math.max(2, Math.floor(players)),
    players >= 10 ? 50 : 20,
  );
  if (startStack < 20 * stakes[0]) {
    // Use a divisor of 60 to keep both the scheduled break and end exact.
    const shorter = [15, 12, 10, 6].find((m) => m < length);
    if (shorter && Math.ceil((totalMinutes - pause) / shorter) > durations.length)
      return buildBlindStructure(totalMinutes, startStack, players, shorter, breakMinutes);
  }
  const levels: Level[] = durations.map((minutes, index) => ({
    id: 'level-' + (index + 1),
    smallBlind: stakes[index] / 2,
    bigBlind: stakes[index],
    durationSeconds: minutes * 60,
  }));
  if (pause)
    levels.splice(breakIndex, 0, {
      id: 'break-1',
      smallBlind: 0,
      bigBlind: 0,
      durationSeconds: pause * 60,
      isBreak: true,
    });
  return levels;
}
