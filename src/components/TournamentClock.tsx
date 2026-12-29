import { LiveTable } from './Table';
import { blindPieces, totalUsage } from '../logic/chips';
import { exchangePlan } from '../logic/exchange';
import { levelNumber, needsSwitch } from '../logic/blinds';
import type { Tournament, ExchangeRow } from '../types/tournament';

const time = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

const SpeakerIcon = ({ muted }: { muted: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 9v6h4l5 4V5L8 9H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    {muted ? (
      <>
        <path d="m17 9 4 4M21 9l-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ) : (
      <>
        <path d="M16 9.5a4 4 0 0 1 0 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M18.5 7a7.2 7.2 0 0 1 0 10"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </>
    )}
  </svg>
);

export function TournamentClock({
  tournament,
  active,
  onSwitch,
  onOut,
  onSkip,
  onExchange,
  onToggle,
  onExtend,
  onNext,
  onPrevious,
  soundEnabled,
  onSoundToggle,
  onArchive,
  onTime,
  onEndRound,
  onCancel,
}: {
  tournament: Tournament;
  onExtend: () => void;
  active: boolean;
  onExchange: (index: number, rows: ExchangeRow[] | null) => void;
  onSkip: (index: number) => void;
  onSwitch: () => void;
  onOut: (id: string) => void;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  soundEnabled: boolean;
  onSoundToggle: () => void;
  onArchive: () => void;
  onTime: () => void;
  onEndRound: () => void;
  onCancel?: () => void;
}) {
  const level = tournament.levels[tournament.currentLevel];
  const next = tournament.levels[tournament.currentLevel + 1];
  const isBreak = level.isBreak;
  const changes = exchangePlan(tournament);
  const inPlay =
    changes[changes.length - 1]?.after ?? totalUsage(tournament.stack, tournament.players.length);

  return (
    <main className="clock">
      <header>
        <div className="clock-head-left">
          <button
            className={`audio-icon ${soundEnabled ? 'sound-on' : 'sound-off'}`}
            aria-label={soundEnabled ? 'Sound ausschalten' : 'Sound einschalten'}
            title={soundEnabled ? 'Sound an' : 'Nur Vibration'}
            onClick={onSoundToggle}
          >
            <SpeakerIcon muted={!soundEnabled} />
          </button>
          <span>♠ POKER TOURNAMENT</span>
        </div>
        <button onClick={onArchive}>Unterbrechen</button>
      </header>

      {needsSwitch(tournament) && (
        <button className="primary" onClick={onSwitch}>
          Auf 25er-Blinds umstellen
        </button>
      )}
      <section className="clock-main">
        <p className="eyebrow" aria-live="polite">
          {!tournament.remainingSeconds
            ? 'VERLÄNGERUNG'
            : isBreak
              ? 'PAUSE'
              : `LEVEL ${levelNumber(tournament.levels, tournament.currentLevel)}`}
        </p>
        <div className={isBreak ? 'blind break-blind' : 'blind'}>
          {isBreak ? (
            'BREAK'
          ) : (
            <>
              {level.smallBlind} <i>/</i> {level.bigBlind}
            </>
          )}
        </div>
        {!isBreak && <p className="blind-chips">{blindPieces(level, inPlay)}</p>}
        <div className="countdown">
          {tournament.remainingSeconds
            ? time(tournament.remainingSeconds)
            : '+' + time(Math.floor((tournament.overtimeMs ?? 0) / 1000))}
        </div>
        <button className="adjust-time" onClick={onTime}>
          Zeit ändern
        </button>
        <p className="elapsed">Vergangen · {time(tournament.elapsedSeconds)}</p>
        <LiveTable onExchange={onExchange} onSkip={onSkip} t={tournament} onOut={onOut} active={active} />
        <div className="next">
          {next ? 'NÄCHSTES' : 'ZEITPLAN'}{' '}
          {next ? (
            <b>{next.isBreak ? 'BREAK' : `${next.smallBlind} / ${next.bigBlind}`}</b>
          ) : (
            <b>{tournament.remainingSeconds ? 'LETZTES LEVEL' : 'Blinds bleiben gleich'}</b>
          )}
        </div>
      </section>
      {!tournament.remainingSeconds && (
        <button className="primary extend" onClick={onExtend}>
          Letztes Level wiederholen · {time(level.durationSeconds)}
        </button>
      )}
      <button className="settle-button" onClick={onEndRound}>
        Runde beenden & Auszahlung
      </button>
      <footer>
        <button onClick={onPrevious} disabled={tournament.currentLevel === 0}>
          ‹ Vorheriges
        </button>
        <button className="primary pause" onClick={onToggle}>
          {tournament.running ? 'Pause' : 'Weiter'}
        </button>
        <button onClick={onNext} disabled={!next}>
          Nächstes ›
        </button>
      </footer>
      {onCancel && (
        <button className="back cancel-round" onClick={onCancel}>
          Runde abbrechen & abrechnen
        </button>
      )}
    </main>
  );
}
