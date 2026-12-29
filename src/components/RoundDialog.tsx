import { useEffect, useRef, useState } from 'react';
import type { Tournament } from '../types/tournament';

export type Prompt = 'archive' | 'cancel' | 'finish' | 'back' | 'time' | 'new';
export function RoundDialog({
  kind,
  t,
  onStay,
  onConfirm,
  onTime,
}: {
  kind: Prompt;
  t: Tournament;
  onStay: () => void;
  onConfirm: () => void;
  onTime: (seconds: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const initial = t.remainingSeconds || t.levels[t.currentLevel].durationSeconds;
  const [minutes, setMinutes] = useState(String(Math.floor(initial / 60)));
  const [seconds, setSeconds] = useState(String(initial % 60).padStart(2, '0'));
  const duration = Number(minutes) * 60 + Number(seconds);
  const valid =
    [minutes, seconds].every((s) => /^\d{1,2}$/.test(s)) && Number(seconds) < 60 && duration > 0;
  function adjust(delta: number) {
    const total = Math.max(1, Math.min(5999, (valid ? duration : initial) + delta));
    setMinutes(String(Math.floor(total / 60)));
    setSeconds(String(total % 60).padStart(2, '0'));
  }
  const [title, description, action] = {
    archive: [
      'Runde unterbrechen?',
      'Die Uhr pausiert. Du findest diese Runde mit allen Spielern, Chips und Ergebnissen auf der Startseite unter „Letztes Turnier wiederherstellen“.',
      'Pausieren & zur Startseite',
    ],
    cancel: [
      'Runde ohne Ergebnis abbrechen?',
      'Die laufende Runde wird nicht abgerechnet. Die bisherigen Ergebnisse bleiben erhalten.' +
        (t.cash ? ' Gebt bereits kassierte Einsätze dieser Runde zurück.' : ''),
      'Runde abbrechen & abrechnen',
    ],
    finish: [
      'Zur Abrechnung wechseln?',
      'Die geplante Runde wird nicht gestartet. Die bisherigen Ergebnisse bleiben erhalten.',
      'Zur Abrechnung',
    ],
    back: [
      'Beim Turnier bleiben?',
      t.running
        ? 'Die Uhr läuft weiter. Du kannst die Runde auch pausieren und später fortsetzen.'
        : 'Deine Spieler und Ergebnisse bleiben auf diesem Gerät gespeichert.',
      t.page === 'clock' ? 'Pausieren & zur Startseite' : '',
    ],
    time: [
      'Restzeit ändern',
      'Die Uhr ist pausiert. Die Änderung gilt nur für das aktuelle Level.',
      'Zeit übernehmen',
    ],
    new: [
      'Neues Turnier beginnen?',
      'Deine Abrechnung bleibt im Archiv. Die Spielernamen werden übernommen. Für eine weitere Runde mit denselben Salden wähle „Nächste Runde“.',
      'Archivieren & neu beginnen',
    ],
  }[kind];
  return (
    <dialog
      className="table-dialog round-dialog"
      ref={ref}
      aria-labelledby="prompt-title"
      onCancel={(e) => {
        e.preventDefault();
        onStay();
      }}
    >
      <h2 id="prompt-title">{title}</h2>
      <p className="hint">{description}</p>
      {kind === 'time' ? (
        <>
          <div className="time-editor">
            <label>
              Minuten
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={minutes}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
            <label>
              Sekunden
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={seconds}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setSeconds(e.target.value)}
              />
            </label>
          </div>
          <div className="time-editor">
            <button onClick={() => adjust(-300)}>−5 Min.</button>
            <button onClick={() => adjust(300)}>+5 Min.</button>
          </div>
          {!valid && <p className="validation">Gib eine Zeit zwischen 00:01 und 99:59 ein.</p>}
          <button className="primary" disabled={!valid} onClick={() => onTime(duration)}>
            {action}
          </button>
          <button className="back" onClick={onStay}>
            Abbrechen
          </button>
        </>
      ) : (
        <>
          <p className="roster">{t.players.map((p) => p.name).join(' · ')}</p>
          <button className="primary" onClick={onStay}>
            {t.page === 'clock' ? 'Zurück zur Uhr' : 'Beim Turnier bleiben'}
          </button>
          {action && (
            <button className="table-action" onClick={onConfirm}>
              {action}
            </button>
          )}
        </>
      )}
    </dialog>
  );
}
