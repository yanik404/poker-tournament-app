import { useEffect, useRef } from 'react';
import { exchangePlan } from '../logic/exchange';
import { DENOMINATIONS, stackValue } from '../logic/chips';
import type { ChipStack } from '../types/tournament';
import { tableState } from '../logic/table';
import { useWakeLock } from '../hooks/useWakeLock';
import type { Tournament } from '../types/tournament';

function quantities(stack: ChipStack) {
  return DENOMINATIONS.filter((d) => stack[d] > 0)
    .map((d) => stack[d] + ' × ' + d)
    .join(' + ');
}
export function ChipGuide({ t, onSkip }: { t: Tournament; onSkip?: (index: number) => void }) {
  const changes = exchangePlan(t);
  if (!changes.length) return null;
  return (
    <section className="exchange">
      <h3>Chipwechsel</h3>
      <p className="hint">
        Mengen für den ganzen Tisch. Jeder Wechsel berücksichtigt den Koffer und die vorherigen Wechsel. Pro
        Person nur wertgleich tauschen. Restchips behalten.
      </p>
      {changes.map((c) => (
        <div key={c.index} className={'exchange-step' + (c.skipped ? ' skipped' : '')}>
          <b>
            Ab Level {c.level}
            {c.skipped ? ' · ausgelassen' : ''}
          </b>
          {stackValue(c.give) > 0 ? (
            <>
              <div>
                <small>Einsammeln</small>
                {quantities(c.take)}
              </div>
              <div>
                <small>Ausgeben</small>
                {quantities(c.give)}
              </div>
              {stackValue(c.rest) > 0 && <p>Rest am Tisch · {quantities(c.rest)}</p>}
            </>
          ) : (
            <p>Kein wertgleicher Wechsel möglich. Chips behalten.</p>
          )}
          {onSkip && (
            <button
              type="button"
              className="table-action"
              aria-pressed={c.skipped}
              aria-label={'Wechsel ab Level ' + c.level + (c.skipped ? ' einplanen' : ' auslassen')}
              onClick={() => onSkip(c.index)}
            >
              {c.skipped ? 'Wieder einplanen' : 'Wechsel auslassen'}
            </button>
          )}
        </div>
      ))}
    </section>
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
  onSkip,
  active,
}: {
  t: Tournament;
  onSkip: (index: number) => void;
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
  const change = exchangePlan(t)
    .filter((c) => !c.skipped && stackValue(c.give) > 0)
    .find((c) => c.index === current || (t.levels[current].isBreak && c.index === current + 1));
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
            Chipwechsel ·{' '}
            {DENOMINATIONS.filter((d) => change.take[d])
              .map((d) => d + 'er')
              .join(', ')}{' '}
            ab Level {change.level}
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
        <ChipGuide t={t} onSkip={onSkip} />
      </dialog>
    </>
  );
}
