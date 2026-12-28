import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '../types/tournament';
import { KEY, readSession } from '../logic/storage';

const empty: Session = { tournament: null };
export function useSession() {
  const [session, render] = useState<Session>(empty);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const recovery = useRef<string | null>(null);
  const current = useRef(empty);
  const raw = useRef<string | null>(null);
  const owner = useRef(false);
  const takeover = useRef(() => {});
  const writable = useRef(true);
  const sync = useCallback(() => {
    try {
      raw.current = localStorage.getItem(KEY);
      const issues = new Set<string>();
      current.current = readSession(raw.current, (msg) => issues.add(msg));
      writable.current = true;
      recovery.current = issues.size ? raw.current : null;
      setWarning([...issues].join(' '));
      setError('');
      render(current.current);
    } catch {
      writable.current = false;
      setError(
        'Der Spielstand lässt sich nicht lesen. Er bleibt unverändert. Neue Eingaben sind nur in diesem Fenster verfügbar.',
      );
    }
    setReady(true);
  }, []);

  useEffect(() => {
    let release: (() => void) | undefined;
    let request: AbortController | undefined;
    function claim(force = false) {
      if (request) return;
      const controller = new AbortController();
      request = controller;
      sync();
      const enable = () => {
        if (controller.signal.aborted) return;
        sync();
        owner.current = true;
        setActive(true);
      };
      if (!navigator.locks) {
        enable();
        return;
      }
      void navigator.locks
        .request(KEY, force ? { steal: true } : { signal: controller.signal }, async () => {
          if (controller.signal.aborted) return;
          enable();
          await new Promise<void>((resolve) => {
            release = resolve;
          });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          if (owner.current || force) {
            // A tab explicitly took control. Queue this one as a viewer.
            leave();
            claim();
          } else enable();
        });
    }
    function leave() {
      owner.current = false;
      setActive(false);
      request?.abort();
      request = undefined;
      release?.();
      release = undefined;
    }
    function changed(e: StorageEvent) {
      if (e.key === KEY || e.key === null) sync();
    }
    takeover.current = () => {
      if (!owner.current) {
        leave();
        claim(true);
      }
    };
    const onShow = () => claim();
    claim();
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('storage', changed);
    return () => {
      leave();
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('storage', changed);
    };
  }, [sync]);
  // Write at the action boundary. A second tab cannot commit stale React state.
  const commit = useCallback(
    (action: (s: Session) => Session) => {
      if (!owner.current) return;
      const before = current.current;
      const next = action(before);
      if (before === next) return;
      if (writable.current) {
        try {
          if (localStorage.getItem(KEY) !== raw.current) {
            sync();
            return;
          }
          // Preserve the exact source before committing the repaired session.
          if (recovery.current !== null) {
            localStorage.setItem(KEY + '-recovery-' + Date.now(), recovery.current);
            recovery.current = null;
          }
          const encoded = JSON.stringify(next);
          localStorage.setItem(KEY, encoded);
          raw.current = encoded;
          setError('');
        } catch {
          setError('Speichern fehlgeschlagen. Bitte das Fenster offen lassen und die Ergebnisse sichern.');
        }
      }
      current.current = next;
      render(next);
    },
    [sync],
  );
  return {
    session,
    ready,
    active,
    error: [warning, error].filter(Boolean).join(' '),
    commit,
    takeover: () => takeover.current(),
  };
}
