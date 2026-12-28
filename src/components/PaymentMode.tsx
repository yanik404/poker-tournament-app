import type { Tournament } from '../types/tournament';
export function PaymentMode({
  tournament: t,
  onMode,
}: {
  tournament: Tournament;
  onMode: (cash: boolean) => void;
}) {
  if (t.legacyBalances)
    return (
      <p className="notice">
        Offene Salden wurden übernommen. Für diese Beträge ist nur eine direkte Abrechnung möglich.
      </p>
    );
  return (
    <>
      <label className="select-label">
        Abrechnung
        <select
          aria-label="Abrechnung"
          value={t.cash ? 'cash' : 'net'}
          onChange={(e) => onMode(e.target.value === 'cash')}
        >
          <option value="net">Am Ende verrechnen</option>
          <option value="cash">Einsätze in der Kasse</option>
        </select>
      </label>
      <p className="hint">
        {t.cash
          ? 'Alle Einsätze liegen in der Kasse. Die Kasse zahlt am Ende die Gewinne aller Runden aus.'
          : 'Alle Einsätze bleiben offen. Am Ende zahlt ihr die Differenzen direkt untereinander.'}{' '}
        Die Wahl gilt für das ganze Turnier.
      </p>
    </>
  );
}
