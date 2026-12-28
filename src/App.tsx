import { useCallback, useEffect, useState } from 'react';
import { SetupForm } from './components/SetupForm';
import { TournamentPlan } from './components/TournamentPlan';
import { TournamentClock } from './components/TournamentClock';
import { Results } from './components/Results';
import { FinalSettlement } from './components/FinalSettlement';
import { buildBlindStructure } from './logic/blinds';
import { calculateStartingStack, stackValue } from './logic/chips';
import { initialFinance } from './logic/finances';
import { clearTournament, loadTournament, saveTournament } from './logic/storage';
import { useTournamentTimer } from './hooks/useTournamentTimer';
import type { Page, FinanceResult, Player, Settings, Tournament } from './types/tournament';
import { advanceClock, changeLevel, pauseClock, startClock } from './logic/timer';
import { recordRound, addToHistory } from './logic/ledger';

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
  const [tournament, setTournament] = useState<Tournament | null>(loadTournament);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [needsGesture, setNeedsGesture] = useState(() => !!tournament?.running);
  useEffect(() => {
    if (!needsGesture) return;
    function enable() {
      if (soundEnabled) void unlockAudio();
      setNeedsGesture(false);
    }
    window.addEventListener('pointerdown', enable, { once: true });
    window.addEventListener('keydown', enable, { once: true });
    return () => {
      window.removeEventListener('pointerdown', enable);
      window.removeEventListener('keydown', enable);
    };
  }, [needsGesture, soundEnabled]);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      if (tournament) saveTournament(tournament);
    } catch {
      setStorageError(true);
    }
  }, [tournament]);
  useEffect(() => {
    try {
      localStorage.setItem(SOUND_KEY, soundEnabled ? 'on' : 'off');
    } catch {
      setStorageError(true);
    }
  }, [soundEnabled]);
  const update = useCallback(
    (change: (old: Tournament) => Tournament) => setTournament((old) => (old ? change(old) : old)),
    [],
  );
  const onTick = useCallback((now: number) => update((old) => advanceClock(old, now)), [update]);
  const onEnd = useCallback(() => {
    navigator.vibrate?.([450, 180, 450, 180, 450]);
    if (soundEnabled) void playBell();
  }, [soundEnabled]);
  useTournamentTimer(tournament?.endsAt, onTick, onEnd);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tournament?.page]);
  const create = (settings: Settings, players: Player[]) => {
    const stack = calculateStartingStack(settings.players, settings.totalMinutes);
    const levels = buildBlindStructure(
      settings.totalMinutes,
      stackValue(stack),
      settings.players,
      settings.levelMinutes,
      settings.breakMinutes,
    );
    const samePlayers = tournament?.players.length === players.length;
    setTournament({
      settings,
      players,
      stack,
      levels,
      balances: {},
      page: 'plan',
      teams: samePlayers ? tournament.teams : [],
      finance: samePlayers ? tournament.finance : initialFinance(players.length),
      currentLevel: 0,
      remainingSeconds: levels[0].durationSeconds,
      elapsedSeconds: 0,
      running: false,
    });
  };
  const reset = () => {
    try {
      clearTournament();
    } catch {
      setStorageError(true);
    }
    setTournament(null);
  };
  const go = (page: Page) => update((old) => ({ ...old, page }));
  const toggle = () => {
    if (!tournament?.running && soundEnabled) void unlockAudio();
    const now = Date.now();
    update((old) => (old.running ? pauseClock(old, now) : startClock({ ...old, page: 'clock' }, now)));
  };
  const switchLevel = (direction: 1 | -1) => {
    const now = Date.now();
    update((old) => changeLevel(old, direction, now));
  };
  const nextRound = () =>
    update((old) => {
      const { settings } = old;
      const stack = calculateStartingStack(settings.players, settings.totalMinutes);
      const levels = buildBlindStructure(
        settings.totalMinutes,
        stackValue(stack),
        settings.players,
        settings.levelMinutes,
        settings.breakMinutes,
      );
      return {
        ...old,
        page: 'plan',
        stack,
        levels,
        result: undefined,
        currentLevel: 0,
        remainingSeconds: levels[0].durationSeconds,
        elapsedSeconds: 0,
        running: false,
        endsAt: undefined,
      };
    });
  const save = (result: FinanceResult) => {
    if (!tournament || tournament.result) return;
    const next = recordRound(tournament, result);
    try {
      saveTournament(next);
      addToHistory(tournament, result);
    } catch {
      setStorageError(true);
    }
    setTournament(next);
  };
  function screen() {
    if (!tournament || tournament.page === 'setup')
      return <SetupForm initial={tournament ?? undefined} onCreate={create} />;
    if (tournament.page === 'plan')
      return (
        <TournamentPlan
          tournament={tournament}
          onChange={(finance, teams) => update((old) => ({ ...old, finance, teams }))}
          onStart={toggle}
          onBack={() => go(Object.keys(tournament.balances ?? {}).length ? 'final' : 'setup')}
        />
      );
    if (tournament.page === 'final')
      return <FinalSettlement tournament={tournament} onNewTournament={reset} />;
    if (tournament.page === 'results')
      return (
        <Results
          tournament={tournament}
          onBack={() => go('clock')}
          onSaved={save}
          onNextRound={nextRound}
          onFinish={() => go('final')}
        />
      );
    return (
      <TournamentClock
        tournament={tournament}
        onToggle={toggle}
        onNext={() => switchLevel(1)}
        onPrevious={() => switchLevel(-1)}
        soundEnabled={soundEnabled}
        onSoundToggle={() => {
          if (!soundEnabled) void unlockAudio();
          setSoundEnabled(!soundEnabled);
        }}
        onReset={() => {
          if (window.confirm('Turnier und aktuelle Salden zurücksetzen?')) reset();
        }}
        onEndRound={() => {
          const now = Date.now();
          update((old) => ({ ...pauseClock(old, now), page: 'results' }));
        }}
      />
    );
  }
  return (
    <>
      {needsGesture && tournament?.running && (
        <p className="hint" style={{ textAlign: 'center' }}>
          Einmal tippen, um Levelsignale zu aktivieren.
        </p>
      )}
      {storageError && (
        <p role="alert" className="validation">
          Speichern auf diesem Gerät fehlgeschlagen. Bitte die Seite offen lassen.
        </p>
      )}
      {screen()}
    </>
  );
}
