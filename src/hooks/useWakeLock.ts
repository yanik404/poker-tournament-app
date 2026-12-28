import { useEffect, useState } from 'react';

export function useWakeLock(running: boolean) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    setHeld(false);
    if (!running || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let request = 0;
    const refresh = async () => {
      const attempt = ++request;
      if (document.visibilityState !== 'visible') {
        void lock?.release().catch(() => {});
        lock = undefined;
        setHeld(false);
        return;
      }
      if (lock && !lock.released) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (attempt !== request) {
          void next.release().catch(() => {});
          return;
        }
        lock = next;
        setHeld(!next.released);
        next.addEventListener(
          'release',
          () => {
            if (lock === next) {
              lock = undefined;
              setHeld(false);
            }
          },
          { once: true },
        );
      } catch {
        if (attempt === request) setHeld(false);
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      ++request;
      document.removeEventListener('visibilitychange', refresh);
      void lock?.release().catch(() => {});
      lock = undefined;
    };
  }, [running]);
  return held;
}
