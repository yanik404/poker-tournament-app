import type { Tournament } from '../types/tournament';
export function PaymentMode({
  tournament: t,
  onMode,
}: {
  tournament: Tournament;
  onMode: (cash: boolean) => void;
}) {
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
          ? 'Die Kasse zahlt am Ende die Gewinne dieser Runde aus.'
          : 'Die Einsätze dieser Runde bleiben offen. Am Ende zahlt ihr die Differenzen untereinander.'}{' '}
        Die Wahl gilt nur für diese Runde.
      </p>
    </>
  );
}
