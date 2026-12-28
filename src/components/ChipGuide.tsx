import { useState } from 'react';
import type { Tournament, ExchangeRow, ChipStack } from '../types/tournament';
import { DENOMINATIONS, stackValue } from '../logic/chips';
import {
  blank,
  distribute,
  exchangePlan,
  quantities,
  reverseText,
  summarize,
  type ExchangeStep,
} from '../logic/exchange';

type Save = (index: number, rows: ExchangeRow[] | null) => void;

function Amounts({ take, give, rest }: { take: ChipStack; give: ChipStack; rest: ChipStack }) {
  return (
    <>
      <div>
        <small>Einsammeln</small>
        {quantities(take)}
      </div>
      <div>
        <small>Ausgeben</small>
        {quantities(give)}
      </div>
      {stackValue(rest) > 0 && <p>Rest am Tisch · {quantities(rest)}</p>}
    </>
  );
}

function ExchangeForm({ t, c, save }: { t: Tournament; c: ExchangeStep; save: Save }) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const chips = DENOMINATIONS.filter((d) => d < c.target && c.before[d] > 0);
  const playing = t.players.filter((p) => !t.eliminated?.includes(p.id));
  const inputs = playing.map((p) => {
    const available = blank();
    for (const d of chips) available[d] = Number(fields[p.id + '-' + d] ?? (c.known ? t.stack[d] : 0));
    return { id: p.id, available };
  });
  let rows: ExchangeRow[] = [];
  let error = '';
  for (const d of chips) {
    if (inputs.some((x) => !Number.isInteger(x.available[d]) || x.available[d] < 0))
      error = 'Bitte ganze, positive Stückzahlen oder 0 eintragen.';
    else if (c.known && inputs.some((x) => x.available[d] > t.stack[d]))
      error = 'Jeder Startstack enthält höchstens ' + t.stack[d] + ' × ' + d + '.';
    else if (inputs.reduce((sum, x) => sum + x.available[d], 0) > c.before[d])
      error = 'Am Tisch sind nur ' + c.before[d] + ' × ' + d + '.';
  }
  if (!error) rows = distribute(c.before, c.target, inputs);
  const actual = rows.filter((row) => stackValue(row.give) > 0);
  const summary = summarize(actual, c.before, c.target);
  return (
    <details className="chip-input">
      <summary>Pro Spieler wechseln</summary>
      <p className="hint">
        Trage bei jeder Person die zum Tausch angebotenen Stückzahlen ein. Leere Felder zählen als 0. Nur
        die unten gezeigten Mengen tauschen und danach bestätigen.
      </p>
      {playing.map((p, i) => {
        const row = rows[i];
        const left = { ...inputs[i].available };
        if (row) for (const d of chips) left[d] -= row.take[d];
        return (
          <div className="chip-player" key={p.id}>
            <b>{p.name}</b>
            <div>
              {chips.map((d) => {
                const key = p.id + '-' + d;
                return (
                  <label key={d}>
                    {d}er
                    <input
                      type="number"
                      min={0}
                      max={c.known ? t.stack[d] : c.before[d]}
                      step={1}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={p.name + ' · ' + d + 'er'}
                      value={fields[key] ?? (c.known ? t.stack[d] : '')}
                      onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
                    />
                  </label>
                );
              })}
            </div>
            {row && stackValue(row.take) > 0 && (
              <span>
                {quantities(row.take)} → {quantities(row.give)}
              </span>
            )}
            {row && stackValue(left) > 0 && <small>Behalten · {quantities(left)}</small>}
          </div>
        );
      })}
      {error ? (
        <p role="alert">{error}</p>
      ) : actual.length ? (
        <Amounts {...summary} />
      ) : (
        <p>Aktuell kein wertgleicher Wechsel.</p>
      )}
      <button
        className="table-action"
        disabled={!actual.length || !!error}
        onClick={() => save(c.index, actual)}
      >
        Wechsel bestätigen
      </button>
    </details>
  );
}

export function ChipGuide({
  t,
  onSkip,
  onExchange,
}: {
  t: Tournament;
  onSkip?: (index: number) => void;
  onExchange?: Save;
}) {
  const changes = exchangePlan(t);
  if (!changes.length) return null;
  const live = !!onExchange;
  return (
    <section className="exchange">
      <h3>Chipwechsel</h3>
      <p className="hint">
        {live
          ? 'Nur bestätigte Wechsel ändern den Bestand. Die Obergrenze gilt für den ganzen Tisch. Restchips bleiben bei der jeweiligen Person.'
          : 'Vorschau bei vollständigem Wechsel. Ab Level 2 sind die Mengen Obergrenzen für den Tisch. Die Uhr rechnet mit den tatsächlichen Stückzahlen pro Person.'}
      </p>
      {changes.map((c) => (
        <div key={c.index} className={'exchange-step' + (c.skipped ? ' skipped' : '')}>
          <b>
            Ab Level {c.level}
            {c.confirmed ? ' · bestätigt' : c.skipped ? ' · ausgelassen' : ''}
          </b>
          {!c.skipped && (
            <>
              {stackValue(c.give) > 0 ? (
                <>
                  <small>
                    {c.confirmed
                      ? 'Tatsächlich gewechselt'
                      : c.known
                        ? 'Mit den Startstacks möglich'
                        : 'Obergrenze bei passender Verteilung'}
                  </small>
                  <Amounts {...c} />
                </>
              ) : (
                <p>
                  {c.known
                    ? 'Mit den Startstacks ist pro Person kein wertgleicher Wechsel möglich. Chips behalten.'
                    : 'Kein wertgleicher Wechsel möglich. Chips behalten.'}
                </p>
              )}
              {c.confirmed && (
                <details className="chip-log">
                  <summary>Wechselprotokoll</summary>
                  {c.rows.map((r) => (
                    <p key={r.id}>
                      {t.players.find((p) => p.id === r.id)?.name} · {quantities(r.take)} →{' '}
                      {quantities(r.give)}
                    </p>
                  ))}
                </details>
              )}
              {c.confirmed && onExchange && !c.locked && (
                <button
                  className="table-action"
                  onClick={() => {
                    if (window.confirm('Wechsel rückgängig machen? ' + reverseText(c.rows)))
                      onExchange(c.index, null);
                  }}
                >
                  Wechsel rückgängig machen
                </button>
              )}
              {onExchange && c.due && !c.locked && !c.confirmed && stackValue(c.give) > 0 && (
                <ExchangeForm key={JSON.stringify(c.before)} t={t} c={c} save={onExchange} />
              )}
              {c.locked && !c.confirmed && <p>Ein späterer Wechsel ist bereits bestätigt.</p>}
            </>
          )}
          {onSkip && !c.confirmed && !c.locked && (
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
