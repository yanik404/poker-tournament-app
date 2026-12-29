import { useEffect, useRef } from 'react';

export function useTournamentTimer(
  deadline: number | undefined,
  onTick: (now: number) => void,
  onEnd: () => void,
  overtime: boolean,
) {
  const lastSignal = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (deadline === undefined) return;
    const tick = () => {
      const now = Date.now();
      onTick(now);
      if (!overtime && now >= deadline && lastSignal.current !== deadline) {
        lastSignal.current = deadline;
        onEnd();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline, onTick, onEnd, overtime]);
}
