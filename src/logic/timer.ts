import type { Tournament } from '../types/tournament';

// Retain millisecond precision across pauses. The whole seconds are display
// values and serve as a fallback for older saves.
function sample(old: Tournament, now: number, exact: boolean): Tournament {
  if (!old.running || old.endsAt === undefined) return old;
  let { currentLevel, endsAt } = old;
  let elapsed = old.elapsedMs ?? old.elapsedSeconds * 1000;
  let remaining = old.remainingMs ?? old.remainingSeconds * 1000;
  while (now >= endsAt) {
    elapsed += remaining;
    if (currentLevel === old.levels.length - 1) {
      // Once the last level expires, endsAt anchors the count-up clock.
      // Only add overtime that wasn't already included in the saved elapsed time.
      const prior = old.overtimeMs ?? 0;
      const overtimeMs = Math.max(prior, now - endsAt);
      const elapsedMs = elapsed + overtimeMs - prior;
      const elapsedSeconds = Math.floor(elapsedMs / 1000);
      if (
        !exact &&
        old.overtimeMs !== undefined &&
        Math.floor(prior / 1000) === Math.floor(overtimeMs / 1000) &&
        elapsedSeconds === old.elapsedSeconds
      )
        return old;
      return {
        ...old,
        currentLevel,
        elapsedMs,
        elapsedSeconds,
        remainingMs: 0,
        remainingSeconds: 0,
        endsAt,
        overtimeMs,
      };
    }
    currentLevel++;
    remaining = old.levels[currentLevel].durationSeconds * 1000;
    endsAt += remaining;
  }
  const remainingMs = Math.min(remaining, endsAt - now);
  const elapsedMs = elapsed + remaining - remainingMs;
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  if (
    !exact &&
    currentLevel === old.currentLevel &&
    remainingSeconds === old.remainingSeconds &&
    elapsedSeconds === old.elapsedSeconds
  )
    return old;
  return { ...old, currentLevel, endsAt, elapsedMs, remainingMs, elapsedSeconds, remainingSeconds };
}
export function advanceClock(old: Tournament, now: number) {
  return sample(old, now, false);
}
export function pauseClock(old: Tournament, now: number): Tournament {
  return { ...sample(old, now, true), running: false, endsAt: undefined };
}
export function startClock(old: Tournament, now: number): Tournament {
  if (old.running || old.result) return old;
  if (!old.remainingSeconds) {
    if (old.currentLevel !== old.levels.length - 1) return old;
    const overtimeMs = old.overtimeMs ?? 0;
    return { ...old, running: true, overtimeMs, endsAt: now - overtimeMs };
  }
  return { ...old, running: true, endsAt: now + (old.remainingMs ?? old.remainingSeconds * 1000) };
}
function resetLevel(old: Tournament, index: number) {
  const seconds = old.levels[index].durationSeconds;
  return {
    ...old,
    overtimeMs: undefined,
    currentLevel: index,
    remainingSeconds: seconds,
    remainingMs: seconds * 1000,
  };
}
export function changeLevel(old: Tournament, direction: 1 | -1, now: number): Tournament {
  const paused = pauseClock(old, now);
  const index = paused.currentLevel + direction;
  if (!paused.levels[index]) return advanceClock(old, now);
  const state = resetLevel(paused, index);
  return old.running ? startClock(state, now) : state;
}
export function extendClock(t: Tournament, now: number): Tournament {
  if (t.remainingSeconds !== 0 || t.currentLevel !== t.levels.length - 1 || t.result) return t;
  return startClock(resetLevel(pauseClock(t, now), t.currentLevel), now);
}

export function setRemaining(t: Tournament, seconds: number, now: number): Tournament {
  if (t.page !== 'clock' || t.result || !Number.isSafeInteger(seconds) || seconds < 1 || seconds > 5999)
    return t;
  const state = pauseClock(t, now);
  const adjusted = {
    ...state,
    remainingMs: seconds * 1000,
    remainingSeconds: seconds,
    overtimeMs: undefined,
  };
  return t.running ? startClock(adjusted, now) : adjusted;
}
