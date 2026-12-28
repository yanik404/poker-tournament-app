import { useCallback, useEffect, useState } from 'react';
import { SetupForm } from './components/SetupForm';
import { TournamentPlan } from './components/TournamentPlan';
import { TournamentClock } from './components/TournamentClock';
import { Results } from './components/Results';
import { FinalSettlement } from './components/FinalSettlement';
import { buildBlindStructure } from './logic/blinds';
import { calculateStartingStack, stackValue } from './logic/chips';
import { initialFinance } from './logic/finances';
import { useSession } from './hooks/useSession';
import { LegacyBalances } from './components/LegacyBalances';
import { useTournamentTimer } from './hooks/useTournamentTimer';
import type { Player, Settings, Tournament } from './types/tournament';
import { advanceClock, changeLevel, pauseClock, startClock, extendClock } from './logic/timer';
import { acceptBalances, editingView, book } from './logic/ledger';

const SOUND_KEY = 'poker-timer-sound-v1';
let sharedAudioContext: AudioContext | null = null;

const unlockAudio = async () => {
  try {
    sharedAudioContext ??= new AudioContext();
    if (sharedAudioContext.state === 'suspended') await sharedAudioContext.resume();
  } catch {
    sharedAudioContext = null;
  }
};

const playBell = async () => {
  await unlockAudio();
  if (!sharedAudioContext) return;
  try {
    const context = sharedAudioContext;
    const now = context.currentTime;
    const ringOffsets = [0, 0.7, 1.4, 2.1];

    ringOffsets.forEach((offset) => {
      const start = now + offset;
      [880, 1320, 1760].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = index === 0 ? 'triangle' : 'sine';
        oscillator.frequency.value = frequency;
        const volume = index === 0 ? 0.26 : index === 1 ? 0.12 : 0.07;
        gain.gain.setValueAtTime(volume, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.62);
      });
    });
  } catch {
    // Vibration still alerts the players if WebAudio is unavailable.
  }
};

export default function App() {
  const { session, active, ready, error, commit, takeover } = useSession();
  const tournament = session.tournament;
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [gesture, setGesture] = useState(false);
  useEffect(() => {
    if (!active || gesture) return;
    const enable = () => {
      if (soundEnabled) void unlockAudio();
      setGesture(true);
    };
    window.addEventListener('pointerdown', enable);
    window.addEventListener('keydown', enable);
    return () => {
      window.removeEventListener('pointerdown', enable);
      window.removeEventListener('keydown', enable);
    };
  }, [active, gesture, soundEnabled]);
  const update = useCallback(
    (action: (t: Tournament) => Tournament) => {
      commit((s) => {
        if (!s.tournament) return s;
        const next = action(s.tournament);
        return next === s.tournament ? s : { ...s, tournament: next };
      });
    },
    [commit],
  );
  const tick = useCallback((now: number) => update((old) => advanceClock(old, now)), [update]);
  const alarm = useCallback(() => {
    if (!gesture) return;
    navigator.vibrate?.([450, 180, 450, 180, 450]);
    if (soundEnabled) void playBell();
  }, [gesture, soundEnabled]);
  useTournamentTimer(active ? tournament?.endsAt : undefined, tick, alarm);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tournament?.page, tournament?.editing, !!tournament?.pendingBalances]);
  function schedule(settings: Settings) {
    const stack = calculateStartingStack(settings.players, settings.totalMinutes);
    const levels = buildBlindStructure(
      settings.totalMinutes,
      stackValue(stack),
      settings.players,
      settings.levelMinutes,
      settings.breakMinutes,
    );
    return {
      settings,
      stack,
      levels,
      currentLevel: 0,
      remainingSeconds: levels[0].durationSeconds,
      elapsedSeconds: 0,
      running: false,
      endsAt: undefined,
    };
  }
  function create(settings: Settings, players: Player[]) {
    const plan = schedule(settings);
    commit((s) => {
      const previous = s.tournament;
      const reuse = previous?.players.length === players.length;
      return {
        ...s,
        setup: { settings, names: players.map((p) => p.name) },
        tournament: {
          ...plan,
          players,
          balances: {},
          rounds: [],
          page: 'plan',
          teams: reuse ? previous.teams : [],
          finance: reuse ? previous.finance : initialFinance(players.length),
          cash: previous?.cash,
          inputs: reuse ? previous.inputs : undefined,
        },
      };
    });
  }
  const reset = () =>
    commit((s) => ({
      ...s,
      previous: s.tournament ? pauseClock(s.tournament, Date.now()) : undefined,
      setup: undefined,
      tournament: null,
    }));
  const restore = () =>
    commit((s) =>
      s.previous ? { ...s, tournament: s.previous, previous: undefined, setup: undefined } : s,
    );
  const toggle = () => {
    const now = Date.now();
    if (soundEnabled && !tournament?.running) void unlockAudio();
    update((t) => (t.running ? pauseClock(t, now) : startClock({ ...t, page: 'clock' }, now)));
  };
  const nextRound = () =>
    update((t) => ({ ...t, ...schedule(t.settings), page: 'plan', result: undefined, draft: undefined }));
  const edit = (editing: number) => update((t) => ({ ...t, editing, draft: t.rounds![editing].result }));
  const mode = (cash: boolean) => update((t) => ({ ...t, cash }));
  function screen() {
    if (!tournament || tournament.page === 'setup')
      return (
        <SetupForm
          draft={session.setup}
          onChange={(setup) => commit((s) => ({ ...s, setup }))}
          onCreate={create}
          onRestore={!tournament && session.previous ? restore : undefined}
        />
      );
    if (tournament.pendingBalances && tournament.page !== 'clock')
      return (
        <LegacyBalances
          tournament={tournament}
          onDecide={(include) => update((t) => acceptBalances(t, include))}
        />
      );
    if (tournament.page === 'plan')
      return (
        <TournamentPlan
          tournament={tournament}
          onMode={mode}
          onChange={(finance, teams, inputs) =>
            update((t) => ({ ...t, finance, teams, inputs: inputs ?? t.inputs }))
          }
          onStart={toggle}
          onBack={() =>
            update((t) => ({ ...t, page: t.rounds?.length || t.legacyBalances ? 'final' : 'setup' }))
          }
        />
      );
    if (tournament.page === 'results' || tournament.editing !== undefined)
      return (
        <Results
          tournament={editingView(tournament)}
          onBack={() =>
            update((t) =>
              t.editing !== undefined
                ? { ...t, editing: undefined, draft: undefined }
                : { ...t, page: 'clock' },
            )
          }
          onSaved={(result) => commit((s) => book(s, result))}
          onDraft={(draft) => update((t) => ({ ...t, draft }))}
          onEdit={() => edit(tournament.rounds!.length - 1)}
          onNextRound={nextRound}
          onFinish={() => update((t) => ({ ...t, page: 'final' }))}
        />
      );
    if (tournament.page === 'final')
      return (
        <FinalSettlement tournament={tournament} onMode={mode} onEdit={edit} onNewTournament={reset} />
      );
    return (
      <TournamentClock
        tournament={tournament}
        onToggle={toggle}
        onPrevious={() => update((t) => changeLevel(t, -1, Date.now()))}
        onNext={() => update((t) => changeLevel(t, 1, Date.now()))}
        onExtend={() => {
          if (soundEnabled) void unlockAudio();
          update((t) => extendClock(t, Date.now()));
        }}
        soundEnabled={soundEnabled}
        onSoundToggle={() => {
          if (!soundEnabled) void unlockAudio();
          setSoundEnabled(!soundEnabled);
          try {
            localStorage.setItem(SOUND_KEY, soundEnabled ? 'off' : 'on');
          } catch {
            /* Sound still works for this tab. */
          }
        }}
        onReset={() => {
          if (window.confirm('Turnier zurücksetzen? Du kannst es auf der Startseite wiederherstellen.'))
            reset();
        }}
        onEndRound={() => update((t) => ({ ...pauseClock(t, Date.now()), page: 'results' }))}
      />
    );
  }
  if (!ready) return null;
  return (
    <>
      {error && (
        <p className="validation notice" role="alert">
          {error}
        </p>
      )}
      {!active ? (
        <p className="notice viewer" role="status">
          Nur Anzeige · Das Turnier ist in einem anderen Fenster geöffnet.{' '}
          <button onClick={takeover}>Hier übernehmen</button>
        </p>
      ) : (
        !gesture &&
        tournament?.running && <p className="notice">Einmal tippen, um Levelsignale zu aktivieren.</p>
      )}
      <div inert={!active}>{screen()}</div>
    </>
  );
}
