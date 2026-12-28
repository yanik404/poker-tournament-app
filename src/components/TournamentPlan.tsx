import { CHIP_COLOURS, CHIP_STOCK, DENOMINATIONS, stackValue, totalUsage } from '../logic/chips';
import {
  cents,
  createBalancedTeams,
  mainPrizes,
  money,
  playerContribution,
  totalTeamPot,
} from '../logic/finances';
import { levelNumber } from '../logic/blinds';
import { TeamAssignments } from './TeamAssignments';
import type { Tournament, FinanceSettings, Team } from '../types/tournament';

export function TournamentPlan({
  tournament,
  onChange,
  onStart,
  onBack,
}: {
  tournament: Tournament;
  onChange: (finance: FinanceSettings, teams: Team[]) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const { players, settings, finance, teams, stack, levels } = tournament;
  const use = totalUsage(stack, settings.players);
  const headsUp = players.length === 2;
  const places = headsUp ? ([0, 1] as const) : ([0, 1, 2] as const);
  const prizes = mainPrizes(players, finance);
  const prizeTotal = prizes.reduce((sum, p) => sum + p, 0);
  const updateMoney = (field: 'buyIn' | 'teamPot', value: number) =>
    onChange({ ...finance, [field]: Math.min(999999, Math.max(0, value)) }, teams);
  const updatePrize = (index: number, value: number) => {
    const percentages: FinanceSettings['prizePercentages'] = [...finance.prizePercentages];
    percentages[index] = Math.min(100, Math.max(0, value));
    onChange({ ...finance, prizePercentages: percentages }, teams);
  };
  const setTeamMode = (enabled: boolean) =>
    onChange({ ...finance, teamSize: enabled ? 2 : 0 }, enabled ? createBalancedTeams(players) : []);
  const [first, second, third] = finance.prizePercentages;
  const precise = (v: number) => v === cents(v) / 100;
  const prizesValid =
    finance.prizePercentages.every(precise) &&
    cents(first) + cents(second) + cents(third) === 10000 &&
    first > second &&
    (headsUp || second > third);
  const validMoney = precise(finance.buyIn) && (!teams.length || precise(finance.teamPot));
  const depth = stackValue(stack) / levels[0].bigBlind;
  const continuing = Object.keys(tournament.balances ?? {}).length > 0;
  return (
    <main className="screen plan">
      <button className="back" onClick={onBack}>
        {continuing ? 'Turnier abschliessen' : '‹ Zurück'}
      </button>
      <h1>Dein Turnier</h1>
      <section className="panel">
        <h2>Startstack pro Spieler</h2>
        <div className="stack-value">
          {stackValue(stack).toLocaleString('de-CH')} <small>Punkte</small>
        </div>
        <p className="hint">
          Optimiert für {settings.players} Spieler · {Math.round((settings.totalMinutes / 60) * 10) / 10}{' '}
          Std. · {Object.values(stack).reduce((n, c) => n + c, 0)} Chips pro Person.
        </p>
        <div className="chip-grid">
          {DENOMINATIONS.map((chip) => (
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
          {DENOMINATIONS.map((chip) => (
            <span key={chip}>
              <i className={`usage-dot chip-${chip}`} style={{ background: CHIP_COLOURS[chip].hex }} />
              {chip}: <b>{use[chip]}</b>/ {CHIP_STOCK[chip]}
            </span>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Turnierkasse</h2>
        <label className="money-input">
          Buy-in pro Spieler
          <input
            aria-label="Buy-in pro Spieler"
            type="number"
            min="0"
            step="0.01"
            value={finance.buyIn}
            onChange={(event) => updateMoney('buyIn', Number(event.target.value))}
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
                value={finance.teamPot}
                onChange={(event) => updateMoney('teamPot', Number(event.target.value))}
              />
              <b>CHF</b>
            </label>
            <p className="hint">
              Alle zahlen Buy-in und Teambeitrag. Bei ungerader Spielerzahl gibt es neben den Zweierteams
              ein Dreierteam.
            </p>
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
            <h3>Team-Pot gesamt {money(totalTeamPot(players, finance))}</h3>
          </>
        )}
        <h3>Einzahlung diese Runde</h3>
        <div className="payment-list">
          {players.map((player) => (
            <span key={player.id}>
              {player.name}
              <b>{money(playerContribution(player, teams, finance))}</b>
            </span>
          ))}
        </div>
        <h3>Preisgeld · Hauptpot {money(finance.buyIn * players.length)}</h3>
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
                value={finance.prizePercentages[index]}
                onChange={(event) => updatePrize(index, Number(event.target.value))}
              />
              <span>
                {finance.prizePercentages[index]} % = {prizesValid ? money(prizes[index]) : '–'}
              </span>
            </label>
          ))}
        </div>
        <p className="hint">
          Auszahlung gesamt: <b>{prizesValid ? money(prizeTotal) : '–'}</b> von{' '}
          {money(finance.buyIn * players.length)} Hauptpot.
        </p>
        {!prizesValid && (
          <p className="validation">
            Die Anteile müssen genau 100 % ergeben und für jeden Platz kleiner werden. Maximal zwei
            Nachkommastellen.
          </p>
        )}
      </section>
      <section className="panel">
        <h2>Blind-Plan</h2>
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
        <ol className="levels">
          {levels.map((level, index) => (
            <li key={level.id} className={level.isBreak ? 'break' : ''}>
              <span>{level.isBreak ? 'Nach 60 Min.' : 'Level ' + levelNumber(levels, index)}</span>
              <b>{level.isBreak ? 'Pause' : level.smallBlind + ' / ' + level.bigBlind}</b>
              <small>{Math.round(level.durationSeconds / 60)} Min.</small>
            </li>
          ))}
        </ol>
      </section>
      {!validMoney && (
        <p className="validation">Bitte Beträge mit höchstens zwei Nachkommastellen eingeben.</p>
      )}
      <button className="primary" disabled={!prizesValid || !validMoney} onClick={onStart}>
        Turnier starten
      </button>
    </main>
  );
}
