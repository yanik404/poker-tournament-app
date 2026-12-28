import type { Tournament } from '../types/tournament';

export function Backups({ items, onRestore }: { items: Tournament[]; onRestore: (index: number) => void }) {
  if (!items.length) return null;
  const summary = (t: Tournament) => {
    const date = t.archivedAt
      ? new Date(t.archivedAt).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' }) + ' · '
      : '';
    const names =
      t.players
        .slice(0, 3)
        .map((p) => p.name)
        .join(', ') + (t.players.length > 3 ? ' …' : '');
    const count = t.rounds?.length ?? 0;
    return (
      date +
      names +
      ' · ' +
      (count === 1 ? '1 Runde' : count + ' Runden') +
      (t.page === 'clock' ? ' · pausiert' : '')
    );
  };
  return (
    <div className="backups">
      <button className="back" onClick={() => onRestore(0)}>
        Letztes Turnier wiederherstellen
      </button>
      <p className="hint">{summary(items[0])}</p>
      {items.length > 1 && (
        <details>
          <summary>Weitere Spielstände ({items.length - 1})</summary>
          {items.slice(1).map((t, i) => (
            <div key={i} className="backup-row">
              <span>{summary(t)}</span>
              <button aria-label={'Spielstand ' + (i + 2) + ' laden'} onClick={() => onRestore(i + 1)}>
                Laden
              </button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
