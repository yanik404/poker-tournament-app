import { ledgerKey } from '../logic/finances';
import { useEffect, useState } from 'react';
import { Stepper } from './Stepper';
import type { Player, Settings } from '../types/tournament';
export function SetupForm({
  onCreate,
  initial,
}: {
  initial?: { settings: Settings; players: Player[] };
  onCreate: (settings: Settings, players: Player[]) => void;
}) {
  const [players, setPlayers] = useState(initial?.settings.players ?? 6);
  const [hours, setHours] = useState(initial ? initial.settings.totalMinutes / 60 : 3);
  const [level, setLevel] = useState(initial?.settings.levelMinutes ?? 15);
  const [breakMinutes, setBreakMinutes] = useState(initial?.settings.breakMinutes ?? 5);
  const [names, setNames] = useState<string[]>(
    initial?.players.map((p) => p.name) ??
      Array.from({ length: players }, (_, index) => `Spieler ${index + 1}`),
  );
  useEffect(
    () =>
      setNames((previous) =>
        Array.from({ length: players }, (_, index) => previous[index] || `Spieler ${index + 1}`),
      ),
    [players],
  );
  const cleaned = names.map((name, i) => name.trim() || 'Spieler ' + (i + 1));
  const duplicates = new Set(cleaned.map(ledgerKey)).size !== players;
  return (
    <main className="screen setup">
      <div className="brand">
        <span>♠</span>
        <h1>Poker Tournament</h1>
        <p>Private Texas Hold’em Turniere</p>
      </div>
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
                onChange={(event) =>
                  setNames((old) =>
                    old.map((value, itemIndex) => (itemIndex === index ? event.target.value : value)),
                  )
                }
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
