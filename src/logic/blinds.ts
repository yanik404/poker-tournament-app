import { calculateStartingStack, stackValue } from './chips';
import type { Level, Settings, Tournament } from '../types/tournament';

const standard = [
  50, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000, 5000, 6000,
  8000, 10000,
];
const nearest = (values: number[], target: number) =>
  values.reduce((best, value) => (Math.abs(value - target) < Math.abs(best - target) ? value : best));

// The last level aims for about ten big blinds per player heads-up.
// Preserve that target even when there are more levels than standard stakes.
function stakesFor(count: number, chips: number) {
  const final = Math.max(50 * count, nearest(standard, Math.max(100, chips / 20)));
  if (count <= 1) return [50];
  let choices = standard.filter((bb) => bb <= final);
  if (choices.length < count || choices[choices.length - 1] !== final)
    choices = Array.from({ length: final / 50 }, (_, i) => (i + 1) * 50);
  // Work backwards to find the lowest stake that still reaches the target
  // without a jump greater than 2x. Short turbo games start higher.
  const minima = [final];
  while (minima.length < count) minima.unshift(choices.find((bb) => bb * 2 >= minima[0])!);
  const opening = minima[0];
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
  const points = startStack * Math.max(2, Math.floor(players));
  // For small tables, extend the levels instead of using blinds below 25
  // or ending with fewer than eight big blinds per equal heads-up stack.
  if (durations.length * 50 > points / 16) {
    const longer = [15, 20, 30, 60].find(
      (m) => m > length && Math.ceil((totalMinutes - pause) / m) * 50 <= points / 16,
    );
    if (longer) return buildBlindStructure(totalMinutes, startStack, players, longer, breakMinutes);
  }
  const stakes = stakesFor(durations.length, points);
  if (startStack < 20 * stakes[0]) {
    // Use a divisor of 60 to keep both the scheduled break and end exact.
    const shorter = [15, 12, 10, 6].find((m) => m < length);
    if (
      shorter &&
      Math.ceil((totalMinutes - pause) / shorter) > durations.length &&
      Math.ceil((totalMinutes - pause) / shorter) * 50 <= points / 16
    )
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

export function schedule(settings: Settings) {
  const stack = calculateStartingStack(settings.players, settings.totalMinutes);
  const levels = buildBlindStructure(
    settings.totalMinutes,
    stackValue(stack),
    settings.players,
    settings.levelMinutes,
    settings.breakMinutes,
  );
  return {
    settings,
    stack,
    levels,
    currentLevel: 0,
    remainingSeconds: levels[0].durationSeconds,
    remainingMs: undefined,
    elapsedMs: undefined,
    overtimeMs: undefined,
    elapsedSeconds: 0,
    running: false,
    endsAt: undefined,
  };
}

export function needsSwitch(t: Tournament) {
  // A recorded colour-up already requires all subsequent blinds to be divisible by 25.
  return (
    !Object.keys(t.exchanges ?? {}).length &&
    t.levels
      .slice(t.currentLevel)
      .some(
        (l) =>
          !l.isBreak && (l.smallBlind < 25 || l.smallBlind % 25 !== 0 || l.smallBlind * 2 !== l.bigBlind),
      )
  );
}

export function switchBlinds(t: Tournament): Tournament {
  if (!needsSwitch(t)) return t;
  const stakes = stakesFor(
    t.levels.filter((l) => !l.isBreak).length,
    stackValue(t.stack) * t.players.length,
  );
  let previous = 0,
    index = 0;
  const levels = t.levels.map((l) => {
    if (l.isBreak) return l;
    const bigBlind = Math.max(previous + 50, stakes[index++], 50 * Math.ceil(l.bigBlind / 50));
    previous = bigBlind;
    return { ...l, smallBlind: bigBlind / 2, bigBlind };
  });
  return { ...t, levels, skippedExchanges: undefined };
}
