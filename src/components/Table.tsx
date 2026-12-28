import { useEffect, useRef } from 'react';
import { chipChanges, tableState } from '../logic/table';
import { useWakeLock } from '../hooks/useWakeLock';
import type { Tournament } from '../types/tournament';

export function ChipGuide({ t }: { t: Tournament }) {
  const changes = chipChanges(t);
  if (!changes.length) return null;
  return (
    <div className="chip-guide">
      <h3>Chipwechsel</h3>
      {changes.map((c) => (
        <div key={c.index}>
          <b>Ab Level {c.level}</b>
          <span>
            {c.chips.map((chip) => c.target / chip + ' × ' + chip).join(' oder ')} → 1 × {c.target}
          </span>
        </div>
      ))}
      <p className="hint">
        Diese kleinen Chips braucht ihr für die restlichen Blinds nicht mehr. Nur wertgleich und nach Vorrat
        tauschen. Restchips behalten.
      </p>
    </div>
  );
}

export function TableDraw({ t, onDraw }: { t: Tournament; onDraw: () => void }) {
  return (
    <section className="panel">
      <h2>Sitzordnung</h2>
      {t.seats ? (
        <ol className="seats">
          {tableState(t).seated.map((p, i) => (
            <li key={p.id}>
              <span>{i + 1}</span>
              <b>{p.name}</b>
              {p.id === t.dealer && <em>Startdealer</em>}
            </li>
          ))}
        </ol>
      ) : (
        <p className="hint">Plätze im Uhrzeigersinn, mit zufälligem Startdealer.</p>
      )}
      <button className="table-action" onClick={onDraw}>
        Sitze &amp; Dealer {t.seats ? 'neu ' : ''}auslosen
      </button>
    </section>
  );
}

export function LiveTable({
  t,
  onOut,
  active,
}: {
  t: Tournament;
  onOut: (id: string) => void;
  active: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const held = useWakeLock(t.running);
  useEffect(() => {
    if (!active) dialog.current?.close();
  }, [active]);
  const { out, seated, remaining, average } = tableState(t);
  const current = t.currentLevel;
  const change = chipChanges(t).find(
    (c) => c.index === current || (t.levels[current].isBreak && c.index === current + 1),
  );
  return (
    <>
      <button
        aria-label="Tisch verwalten"
        className="table-trigger"
        onClick={() => dialog.current?.showModal()}
      >
        <span>
          {remaining.length}/{seated.length} im Spiel · Ø{' '}
          {average.toLocaleString('de-CH', { maximumFractionDigits: 0 })} Punkte <b>›</b>
        </span>
        {change && (
          <small>
            Chipwechsel · {change.chips.map((v) => v + 'er').join(', ')} ab Level {change.level}
          </small>
        )}
      </button>
      <dialog className="table-dialog" ref={dialog}>
        <div className="table-heading">
          <h2>Am Tisch</h2>
          <button className="back" onClick={() => dialog.current?.close()}>
            Schliessen
          </button>
        </div>
        <p className="hint" role="status">
          {!t.running
            ? 'Uhr pausiert'
            : held
              ? 'Uhr läuft · Bildschirm bleibt wach'
              : 'Uhr läuft · Wachhalten nicht verfügbar'}
        </p>
        <p>
          {remaining.length} im Spiel · Ø {average.toLocaleString('de-CH', { maximumFractionDigits: 1 })}{' '}
          Punkte
        </p>
        <ol className="seats">
          {seated.map((p, i) => {
            const rank = out.indexOf(p.id);
            const eliminated = rank >= 0;
            const winner = remaining.length === 1 && !eliminated;
            return (
              <li key={p.id}>
                <span>{i + 1}</span>
                <b>
                  {p.name}
                  {p.id === t.dealer && <em>Startdealer</em>}
                  {eliminated && <small>Platz {seated.length - rank}</small>}
                </b>
                {winner ? (
                  <em>Sieger</em>
                ) : (
                  <button
                    className="table-action"
                    aria-label={p.name + (eliminated ? ' zurückholen' : ' ausgeschieden')}
                    onClick={() => onOut(p.id)}
                  >
                    {eliminated ? 'Zurück' : 'Raus'}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        <p className="hint">
          Wenn nur noch eine Person spielt, wird die Platzierung beim Beenden vorgeschlagen. Du kannst sie
          vor dem Speichern anpassen.
        </p>
        <ChipGuide t={t} />
      </dialog>
    </>
  );
}
