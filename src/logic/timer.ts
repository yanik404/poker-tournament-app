import type { Tournament } from '../types/tournament';

// Keep absolute deadlines even across throttled background tabs and reloads.
export function advanceClock(old: Tournament, now: number): Tournament {
  if (!old.running || old.endsAt === undefined) return old;
  let { currentLevel, elapsedSeconds, remainingSeconds, endsAt } = old;
  while (now >= endsAt) {
    elapsedSeconds += remainingSeconds;
    if (currentLevel === old.levels.length - 1)
      return {
        ...old,
        currentLevel,
        elapsedSeconds,
        remainingSeconds: 0,
        running: false,
        endsAt: undefined,
      };
    currentLevel++;
    remainingSeconds = old.levels[currentLevel].durationSeconds;
    endsAt += remainingSeconds * 1000;
  }
  const left = Math.min(remainingSeconds, Math.ceil((endsAt - now) / 1000));
  if (currentLevel === old.currentLevel && left === old.remainingSeconds) return old;
  return {
    ...old,
    currentLevel,
    endsAt,
    elapsedSeconds: elapsedSeconds + remainingSeconds - left,
    remainingSeconds: left,
  };
}

export function pauseClock(old: Tournament, now: number): Tournament {
  const state = advanceClock(old, now);
  return { ...state, running: false, endsAt: undefined };
}

export function startClock(old: Tournament, now: number): Tournament {
  if (old.running || !old.remainingSeconds || old.result) return old;
  return { ...old, running: true, endsAt: now + old.remainingSeconds * 1000 };
}

export function changeLevel(old: Tournament, direction: 1 | -1, now: number): Tournament {
  const currentLevel = old.currentLevel + direction;
  const next = old.levels[currentLevel];
  if (!next) return old;
  const state = { ...pauseClock(old, now), currentLevel, remainingSeconds: next.durationSeconds };
  return old.running ? startClock(state, now) : state;
}

export function extendClock(t: Tournament, now: number): Tournament {
  if (t.running || t.remainingSeconds !== 0 || t.currentLevel !== t.levels.length - 1 || t.result) return t;
  return startClock({ ...t, remainingSeconds: t.levels[t.currentLevel].durationSeconds }, now);
}
