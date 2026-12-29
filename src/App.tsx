import { useBackGuard } from './hooks/useBackGuard';
import { RoundDialog, type Prompt } from './components/RoundDialog';
import { nextRound as prepareNext, replan } from './logic/nextRound';
import { bookExchange, rewind } from './logic/exchange';
import { Ranking } from './components/Ranking';
import { drawTable, toggleOut } from './logic/table';
import { archiveCurrent, restoreBackup, backups, hasResults, finishWithoutBooking } from './logic/sessions';
import { Backups } from './components/Backups';
import { useCallback, useEffect, useState } from 'react';
import { SetupForm } from './components/SetupForm';
import { TournamentPlan } from './components/TournamentPlan';
import { TournamentClock } from './components/TournamentClock';
import { Results } from './components/Results';
import { FinalSettlement } from './components/FinalSettlement';
import { schedule, switchBlinds } from './logic/blinds';
import { initialFinance } from './logic/finances';
import { useSession } from './hooks/useSession';
import { LegacyBalances } from './components/LegacyBalances';
import { useTournamentTimer } from './hooks/useTournamentTimer';
import type { Player, Settings, Tournament } from './types/tournament';
import {
  advanceClock,
  changeLevel,
  pauseClock,
  startClock,
  extendClock,
  setRemaining,
} from './logic/timer';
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
  const [prompt, ask] = useState<Prompt | null>(null);
  const [resume, setResume] = useState(false);
  const warnBack = useCallback(() => ask('back'), []);
  useBackGuard(!!(active && tournament && tournament.page !== 'setup'), !!prompt, warnBack);
  useEffect(() => {
    if (!active) ask(null);
  }, [active]);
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
    // Let React process the first control activation before updating the audio notice.
    window.addEventListener('click', enable);
    window.addEventListener('keydown', enable);
    return () => {
      window.removeEventListener('click', enable);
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
  useTournamentTimer(
    active ? tournament?.endsAt : undefined,
    tick,
    alarm,
    tournament?.overtimeMs !== undefined,
  );
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tournament?.page, tournament?.editing, !!tournament?.pendingBalances]);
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
          seats: reuse ? previous.seats : undefined,
          dealer: reuse ? previous.dealer : undefined,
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
  function closePrompt(seconds?: number) {
    if (prompt === 'time')
      update((t) => {
        if (t.page !== 'clock') return t;
        const now = Date.now();
        const next = seconds === undefined ? t : setRemaining(t, seconds, now);
        return resume ? startClock(next, now) : next;
      });
    ask(null);
  }
  function confirmPrompt() {
    if (prompt === 'finish' || prompt === 'cancel') update((t) => finishWithoutBooking(t, Date.now()));
    else if (
      prompt === 'archive' ||
      prompt === 'new' ||
      (prompt === 'back' && tournament?.page === 'clock')
    )
      commit((s) => archiveCurrent(s, Date.now()));
    ask(null);
  }
  const restore = (index: number) => {
    if (tournament && !window.confirm('Den neuen Plan verwerfen und den Spielstand laden?')) return;
    commit((s) => restoreBackup(s, index));
  };
  const backupMenu = <Backups items={backups(session)} onRestore={restore} />;
  const cancel =
    tournament && hasResults(tournament) && !tournament.result && tournament.editing === undefined
      ? () => ask('cancel')
      : undefined;
  const toggle = () => {
    const now = Date.now();
    if (soundEnabled && !tournament?.running) void unlockAudio();
    update((t) => (t.running ? pauseClock(t, now) : startClock({ ...t, page: 'clock' }, now)));
  };
  const nextRound = () => update(prepareNext);
  const edit = (editing: number) =>
    update((t) => ({
      ...t,
      editing,
      draft: t.rounds![editing].result,
      draftCash: t.rounds![editing].cash,
    }));
  const mode = (cash: boolean) =>
    update((t) => (t.editing === undefined ? { ...t, cash } : { ...t, draftCash: cash }));
  function screen() {
    if (!tournament || tournament.page === 'setup')
      return (
        <SetupForm
          draft={
            session.setup ??
            (session.previous
              ? { names: session.previous.players.map((p) => p.name), settings: session.previous.settings }
              : undefined)
          }
          onChange={(setup) => commit((s) => ({ ...s, setup }))}
          onCreate={create}
          backups={
            <>
              {backupMenu}
              <Ranking session={session} />
            </>
          }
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
          onSettings={(settings) =>
            commit((s) => {
              if (!s.tournament || s.tournament.page !== 'plan') return s;
              return {
                ...s,
                tournament: replan(s.tournament, settings),
                setup: { settings, names: s.tournament.players.map((p) => p.name) },
              };
            })
          }
          onDraw={() => update(drawTable)}
          backups={!hasResults(tournament) ? backupMenu : null}
          tournament={tournament}
          onMode={mode}
          onChange={(finance, teams, inputs) =>
            update((t) => ({ ...t, finance, teams, inputs: inputs ?? t.inputs }))
          }
          onStart={toggle}
          onBack={() => (hasResults(tournament) ? ask('finish') : update((t) => ({ ...t, page: 'setup' })))}
        />
      );
    if (tournament.page === 'results' || tournament.editing !== undefined)
      return (
        <Results
          onCancel={cancel}
          onMode={mode}
          tournament={editingView(tournament)}
          onBack={() =>
            update((t) =>
              t.editing !== undefined
                ? { ...t, editing: undefined, draft: undefined, draftCash: undefined }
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
        <FinalSettlement
          ranking={<Ranking session={session} />}
          onPaid={(paid) => update((t) => ({ ...t, paid }))}
          tournament={tournament}
          onEdit={edit}
          onNextRound={nextRound}
          onNewTournament={() => ask('new')}
        />
      );
    return (
      <TournamentClock
        onSwitch={() => {
          if (
            window.confirm(
              'Aktuelle Hand beendet? Die Blinds werden ab jetzt auf 25er-Schritte umgestellt. Uhr, verteilte Chips und Ergebnisse bleiben erhalten.',
            )
          )
            update(switchBlinds);
        }}
        active={active}
        onExchange={(index, rows) => update((t) => bookExchange(t, index, rows))}
        onSkip={(index) =>
          update((t) => {
            const skipped = t.skippedExchanges ?? [];
            return {
              ...t,
              skippedExchanges: skipped.includes(index)
                ? skipped.filter((x) => x !== index)
                : [...skipped, index],
            };
          })
        }
        onOut={(id) => update((t) => toggleOut(t, id))}
        onCancel={cancel}
        tournament={tournament}
        onToggle={toggle}
        onPrevious={() => {
          const now = Date.now();
          const current = advanceClock(tournament, now);
          const back = rewind(current, current.currentLevel - 1);
          if (back.message && !window.confirm(back.message)) return;
          update((t) => {
            const previous = changeLevel({ ...t, exchanges: back.exchanges }, -1, now);
            return previous.endsAt ? { ...previous, endsAt: previous.endsAt + Date.now() - now } : previous;
          });
        }}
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
        onArchive={() => ask('archive')}
        onTime={() => {
          setResume(tournament.running);
          update((t) => pauseClock(t, Date.now()));
          ask('time');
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
      {active && prompt && tournament && (
        <RoundDialog
          kind={prompt}
          t={tournament}
          onStay={() => closePrompt()}
          onTime={closePrompt}
          onConfirm={confirmPrompt}
        />
      )}
    </>
  );
}
