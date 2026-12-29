import type { Settings } from '../types/tournament';

export function RoundSettings({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
}) {
  const change = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const { totalMinutes, levelMinutes, breakMinutes } = settings;
  return (
    <>
      <label className="select-label">
        Spieldauer
        <select
          aria-label="Spieldauer"
          value={totalMinutes}
          onChange={(e) => {
            const minutes = Number(e.target.value);
            change({ totalMinutes: minutes, breakMinutes: minutes <= 60 ? 0 : breakMinutes });
          }}
        >
          {Array.from({ length: 15 }, (_, i) => 60 + i * 30).map((m) => (
            <option key={m} value={m}>
              {Math.floor(m / 60)} Std.{m % 60 ? ' 30 Min.' : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="select-label">
        Blind-Level
        <select
          aria-label="Blind-Level"
          value={levelMinutes ?? 15}
          onChange={(e) => change({ levelMinutes: Number(e.target.value) })}
        >
          {[10, 15, 20].map((m) => (
            <option key={m} value={m}>
              {m} Minuten
            </option>
          ))}
        </select>
      </label>
      {totalMinutes > 60 && (
        <label className="select-label">
          Pause nach 60 Min.
          <select
            aria-label="Pause nach 60 Min."
            value={breakMinutes}
            onChange={(e) => change({ breakMinutes: Number(e.target.value) })}
          >
            <option value={0}>Keine Pause</option>
            <option value={5}>5 Minuten</option>
            <option value={10}>10 Minuten</option>
          </select>
        </label>
      )}
    </>
  );
}
