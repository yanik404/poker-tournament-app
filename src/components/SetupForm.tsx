import { ledgerKey } from '../logic/finances';
import { Stepper } from './Stepper';
import type { Player, Settings, SetupDraft } from '../types/tournament';
export function SetupForm({
  draft,
  onChange,
  onCreate,
  onRestore,
}: {
  draft?: SetupDraft;
  onChange: (draft: SetupDraft) => void;
  onCreate: (settings: Settings, players: Player[]) => void;
  onRestore?: () => void;
}) {
  const settings = draft?.settings ?? { players: 6, totalMinutes: 180, levelMinutes: 15, breakMinutes: 5 };
  const { players, breakMinutes } = settings;
  const hours = settings.totalMinutes / 60;
  const level = settings.levelMinutes ?? 15;
  const names = Array.from({ length: players }, (_, i) => draft?.names[i] ?? 'Spieler ' + (i + 1));
  const change = (patch: Partial<Settings>) =>
    onChange({ settings: { ...settings, ...patch }, names: draft?.names ?? names });
  const setPlayers = (players: number) => change({ players });
  const setHours = (hours: number) => change({ totalMinutes: hours * 60 });
  const setLevel = (levelMinutes: number) => change({ levelMinutes });
  const setBreakMinutes = (breakMinutes: number) => change({ breakMinutes });
  const rename = (index: number, value: string) => {
    const copy = [...(draft?.names ?? names)];
    copy[index] = value;
    onChange({ settings, names: copy });
  };
  const cleaned = names.map((name, i) => name.trim() || 'Spieler ' + (i + 1));
  const duplicates = new Set(cleaned.map(ledgerKey)).size !== players;
  return (
    <main className="screen setup">
      <div className="brand">
        <span>♠</span>
        <h1>Poker Tournament</h1>
        <p>Private Texas Hold’em Turniere</p>
      </div>
      {onRestore && (
        <button className="back" onClick={onRestore}>
          Letztes Turnier wiederherstellen
        </button>
      )}
      <section className="panel">
        <Stepper label="Spieler" value={players} onChange={setPlayers} min={2} max={25} />
        <Stepper label="Spieldauer" value={hours} onChange={setHours} min={1} max={8} suffix=" Std." />
        <label className="select-label">
          Blind-Level
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            <option value={10}>10 Minuten</option>
            <option value={15}>15 Minuten</option>
            <option value={20}>20 Minuten</option>
          </select>
        </label>
        {hours > 1 && (
          <label className="select-label">
            Pause nach 60 Min.
            <select value={breakMinutes} onChange={(e) => setBreakMinutes(Number(e.target.value))}>
              <option value={0}>Keine Pause</option>
              <option value={5}>5 Minuten</option>
              <option value={10}>10 Minuten</option>
            </select>
          </label>
        )}
      </section>
      <section className="panel">
        <h2>Spielernamen</h2>
        <div className="name-list">
          {names.map((name, index) => (
            <label key={index}>
              <span>{index + 1}</span>
              <input
                aria-label={`Name Spieler ${index + 1}`}
                value={name}
                maxLength={24}
                onChange={(event) => rename(index, event.target.value)}
              />
            </label>
          ))}
        </div>
      </section>
      {duplicates && <p className="validation">Bitte jedem Spieler einen eigenen Namen geben.</p>}
      <button
        className="primary"
        disabled={duplicates}
        onClick={() =>
          onCreate(
            {
              players,
              totalMinutes: hours * 60,
              levelMinutes: level,
              breakMinutes: hours > 1 ? breakMinutes : 0,
            },
            names.map((name, index) => ({
              id: `player-${index + 1}`,
              name: name.trim() || `Spieler ${index + 1}`,
            })),
          )
        }
      >
        Turnier erstellen
      </button>
    </main>
  );
}
