import { exchangePlan } from '../logic/exchange';
import { ChipGuide, TableDraw } from './Table';
import { RoundSettings } from './RoundSettings';
import { drawTeams } from '../logic/nextRound';
import { hasResults } from '../logic/sessions';
import {
  blindPieces,
  CHIP_COLOURS,
  CHIP_STOCK,
  DENOMINATIONS,
  stackValue,
  totalUsage,
} from '../logic/chips';
import {
  cents,
  createBalancedTeams,
  mainPrizes,
  money,
  playerContribution,
  totalTeamPot,
} from '../logic/finances';
import { levelNumber } from '../logic/blinds';
import { PaymentMode } from './PaymentMode';
import { TeamAssignments } from './TeamAssignments';
import type { Tournament, FinanceSettings, Team } from '../types/tournament';

export function TournamentPlan({
  tournament,
  onChange,
  onStart,
  onDraw,
  onSettings,
  onMode,
  onBack,
  backups,
}: {
  tournament: Tournament;
  onChange: (finance: FinanceSettings, teams: Team[], inputs?: Record<string, string>) => void;
  onSettings: (settings: Tournament['settings']) => void;
  onDraw: () => void;
  onStart: () => void;
  onMode: (cash: boolean) => void;
  onBack: () => void;
  backups?: React.ReactNode;
}) {
  const { players, settings, finance, teams, stack, levels } = tournament;
  const use = totalUsage(stack, settings.players);
  const chips = DENOMINATIONS.filter((d) => stack[d] > 0);
  const changes = exchangePlan(tournament);
  const stockAt = (index: number) =>
    changes.reduce((stock, c) => (c.index <= index ? c.after : stock), use);
  const headsUp = players.length === 2;
  const places = headsUp ? ([0, 1] as const) : ([0, 1, 2] as const);
  const prizes =
    finance.prizePercentages.every((v) => v >= 0 && v <= 100) &&
    finance.buyIn >= 0 &&
    finance.buyIn <= 999999
      ? mainPrizes(players, finance)
      : [0, 0, 0];
  const prizeTotal = prizes.reduce((sum, p) => sum + p, 0);
  const inputs = tournament.inputs ?? {};
  const input = (key: string, n: number) => inputs[key] ?? String(n);
  const updateMoney = (field: 'buyIn' | 'teamPot', raw: string) =>
    onChange({ ...finance, [field]: Number(raw) }, teams, { ...inputs, [field]: raw });
  const updatePrize = (index: number, raw: string) => {
    const percentages: FinanceSettings['prizePercentages'] = [...finance.prizePercentages];
    percentages[index] = Number(raw);
    onChange({ ...finance, prizePercentages: percentages }, teams, { ...inputs, [index]: raw });
  };
  const setTeamMode = (enabled: boolean) =>
    onChange({ ...finance, teamSize: enabled ? 2 : 0 }, enabled ? createBalancedTeams(players) : []);
  const [first, second, third] = finance.prizePercentages;
  const valid = (key: string, n: number, max: number) =>
    input(key, n).trim() !== '' && n >= 0 && n <= max && n === cents(n) / 100;
  const prizesValid =
    finance.prizePercentages.every((v, i) => valid(String(i), v, 100)) &&
    cents(first) + cents(second) + cents(third) === 10000 &&
    first > second &&
    (second > third || (second === 0 && third === 0));
  const validMoney =
    valid('buyIn', finance.buyIn, 999999) && (!teams.length || valid('teamPot', finance.teamPot, 999999));
  const minutes = levels[0].durationSeconds / 60;
  const depth = stackValue(stack) / levels[0].bigBlind;
  const continuing = hasResults(tournament);
  return (
    <main className="screen plan">
      <button className="back" onClick={onBack}>
        {continuing ? 'Zur Abrechnung' : '‹ Spieler bearbeiten'}
      </button>
      <h1>
        {continuing ? 'Runde ' + ((tournament.rounds?.length ?? 0) + 1) + ' vorbereiten' : 'Dein Turnier'}
      </h1>
      <section className="panel round-options">
        <h2>Rundenzeit</h2>
        <RoundSettings settings={settings} onChange={onSettings} />
        <p className="hint">
          Die Dauer bestimmt Startstack und Blinds. Nach Ablauf läuft die Uhr mit den letzten Blinds weiter.
        </p>
        {continuing && (
          <>
            <h3>{players.length} Spieler · Bisherige Ergebnisse gespeichert</h3>
            <p className="hint">{players.map((p) => p.name).join(' · ')}</p>
            {teams.length > 0 && (
              <>
                <h3>Teams für diese Runde</h3>
                <div className="team-list">
                  {teams.map((team) => (
                    <div key={team.id}>
                      <b>{team.name}</b>
                      <span>
                        {team.memberIds.map((id) => players.find((p) => p.id === id)?.name).join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
                <button className="table-action" onClick={() => onChange(finance, drawTeams(tournament))}>
                  Teams neu auslosen
                </button>
              </>
            )}
          </>
        )}
      </section>
      {backups}
      <TableDraw t={tournament} onDraw={onDraw} />
      <section className="panel">
        <h2>Startstack pro Spieler</h2>
        <div className="stack-value">
          {stackValue(stack).toLocaleString('de-CH')} <small>Punkte</small>
        </div>
        <p className="hint">
          Optimiert für {settings.players} Spieler · {Math.round((settings.totalMinutes / 60) * 10) / 10}{' '}
          Std. · {Object.values(stack).reduce((n, c) => n + c, 0)} Chips pro Person.
        </p>
        <p>
          Startblinds ·{' '}
          <b>
            {levels[0].smallBlind} / {levels[0].bigBlind}
          </b>{' '}
          · 5er bleiben im Koffer.
        </p>
        <div className="chip-grid">
          {chips.map((chip) => (
            <div key={chip}>
              <b
                className={`chip chip-${chip}`}
                style={{ background: CHIP_COLOURS[chip].hex, color: CHIP_COLOURS[chip].text }}
              >
                {chip}
              </b>
              <span>
                × {stack[chip]}
                <small>{CHIP_COLOURS[chip].name}</small>
              </span>
            </div>
          ))}
        </div>
        <h3>Gesamtverbrauch · {settings.players} Spieler</h3>
        <div className="usage">
          {chips.map((chip) => (
            <span key={chip}>
              <i className={`usage-dot chip-${chip}`} style={{ background: CHIP_COLOURS[chip].hex }} />
              {chip}: <b>{use[chip]}</b>/ {CHIP_STOCK[chip]}
            </span>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Turnierkasse</h2>
        <PaymentMode tournament={tournament} onMode={onMode} />
        <label className="money-input">
          Buy-in pro Spieler
          <input
            aria-label="Buy-in pro Spieler"
            type="number"
            min="0"
            step="0.01"
            value={input('buyIn', finance.buyIn)}
            onChange={(event) => updateMoney('buyIn', event.target.value)}
          />
          <b>CHF</b>
        </label>
        {players.length >= 4 && (
          <label className="select-label">
            Team-Pot
            <select
              aria-label="Team-Modus"
              value={finance.teamSize ? 'on' : 'off'}
              onChange={(event) => setTeamMode(event.target.value === 'on')}
            >
              <option value="off">Kein Team-Pot</option>
              <option value="on">Mit Teams</option>
            </select>
          </label>
        )}
        {finance.teamSize > 0 && (
          <>
            <label className="money-input">
              Team-Pot pro Spieler
              <input
                aria-label="Team-Pot pro Spieler"
                type="number"
                min="0"
                step="0.01"
                value={input('teamPot', finance.teamPot)}
                onChange={(event) => updateMoney('teamPot', event.target.value)}
              />
              <b>CHF</b>
            </label>
            <p className="hint">
              Alle zahlen Buy-in und Teambeitrag. Bei ungerader Spielerzahl gibt es neben den Zweierteams
              ein Dreierteam.
            </p>
            <button className="table-action" onClick={() => onChange(finance, drawTeams(tournament))}>
              Teams auslosen
            </button>
            <TeamAssignments
              players={players}
              teams={teams}
              onChange={(newTeams) => onChange(finance, newTeams)}
            />
            <div className="team-list">
              {teams.map((team) => (
                <div key={team.id}>
                  <b>{team.name}</b>
                  <span>
                    {team.memberIds
                      .map((id) => players.find((player) => player.id === id)?.name)
                      .join(' · ')}
                  </span>
                  <small>{team.memberIds.length} Personen</small>
                </div>
              ))}
            </div>
            {validMoney && <h3>Team-Pot gesamt {money(totalTeamPot(players, finance))}</h3>}
          </>
        )}
        {validMoney && (
          <>
            <h3>Einsatz pro Person</h3>
            <div className="payment-list">
              {players.map((player) => (
                <span key={player.id}>
                  {player.name}
                  <b>{money(playerContribution(player, teams, finance))}</b>
                </span>
              ))}
            </div>
            <h3>Preisgeld · Hauptpot {money(finance.buyIn * players.length)}</h3>
          </>
        )}
        <div className="splits">
          {(headsUp
            ? [
                [100, 0, 0],
                [70, 30, 0],
              ]
            : [
                [50, 30, 20],
                [70, 30, 0],
                [100, 0, 0],
              ]
          ).map(([a, b, c]) => (
            <button
              key={a}
              aria-pressed={first === a && second === b && third === c}
              onClick={() =>
                onChange({ ...finance, prizePercentages: [a, b, c] }, teams, {
                  ...inputs,
                  0: String(a),
                  1: String(b),
                  2: String(c),
                })
              }
            >
              {a === 100 ? 'Alles an Platz 1' : a === 70 ? '70 / 30' : '50 / 30 / 20'}
            </button>
          ))}
        </div>
        <div className="prize-editor">
          {places.map((index) => (
            <label key={index}>
              {index + 1}. Platz · Anteil
              <input
                aria-label={`${index + 1}. Platz Prozent`}
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={input(String(index), finance.prizePercentages[index])}
                onChange={(event) => updatePrize(index, event.target.value)}
              />
              <span>
                {finance.prizePercentages[index]} % ={' '}
                {prizesValid && validMoney ? money(prizes[index]) : '–'}
              </span>
            </label>
          ))}
        </div>
        <p className="hint">
          Auszahlung gesamt: <b>{prizesValid && validMoney ? money(prizeTotal) : '–'}</b> von{' '}
          {validMoney ? money(finance.buyIn * players.length) : '–'} Hauptpot.
        </p>
        {!prizesValid && (
          <p className="validation">
            Insgesamt 100 % eingeben. Bezahlte Plätze erhalten absteigende Anteile. Auch 100/0/0 ist
            möglich. Maximal zwei Nachkommastellen.
          </p>
        )}
      </section>
      <section className="panel">
        <h2>Blind-Plan</h2>
        {minutes !== (settings.levelMinutes ?? 15) && (
          <p className="notice">
            {minutes > (settings.levelMinutes ?? 15)
              ? 'Für passende 25er-Schritte'
              : 'Für mindestens 20 Big Blinds zum Start'}{' '}
            dauern die Levels {minutes} statt {settings.levelMinutes ?? 15} Minuten. Die Gesamtdauer bleibt
            gleich.
          </p>
        )}
        <p className="hint">
          {settings.totalMinutes} Minuten{' '}
          {settings.breakMinutes ? 'inkl. ' + settings.breakMinutes + ' Minuten Pause' : 'ohne Pause'} ·{' '}
          {(players.length * stackValue(stack)).toLocaleString('de-CH')} Punkte im Spiel. Start mit{' '}
          {depth.toLocaleString('de-CH', { maximumFractionDigits: 1 })} Big Blinds pro Person. Im letzten
          Level bleiben bei zwei gleich grossen Stacks je{' '}
          {((stackValue(stack) * players.length) / (2 * levels[levels.length - 1].bigBlind)).toLocaleString(
            'de-CH',
            { maximumFractionDigits: 1 },
          )}{' '}
          Big Blinds. Das Spiel kann früher oder später enden.
        </p>
        {depth < 20 && (
          <p className="validation">
            Sehr schneller Start. Für mehr Spielraum kürzere Levels oder eine längere Spieldauer wählen.
          </p>
        )}
        <p className="hint">
          So könnt ihr beide Blinds mit den Chips am Tisch legen. SB ist der Small Blind, BB der Big Blind.
        </p>
        <ol className="levels">
          {levels.map((level, index) => (
            <li key={level.id} className={level.isBreak ? 'break' : ''}>
              <span>{level.isBreak ? 'Nach 60 Min.' : 'Level ' + levelNumber(levels, index)}</span>
              <b>{level.isBreak ? 'Pause' : level.smallBlind + ' / ' + level.bigBlind}</b>
              <small>{Math.round(level.durationSeconds / 60)} Min.</small>
              {!level.isBreak && (
                <small className="level-chips">{blindPieces(level, stockAt(index))}</small>
              )}
            </li>
          ))}
        </ol>
        <ChipGuide t={tournament} />
      </section>
      {!validMoney && (
        <p className="validation">Bitte 0 bis 999’999 CHF mit höchstens zwei Nachkommastellen eingeben.</p>
      )}
      <button className="primary" disabled={!prizesValid || !validMoney} onClick={onStart}>
        {continuing ? 'Runde starten' : 'Turnier starten'}
      </button>
    </main>
  );
}
