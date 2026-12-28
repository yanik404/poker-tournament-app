import { useState } from 'react';
export function Share({ text }: { text: string }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Abrechnung kopiert.');
    } catch {
      setStatus('Bitte den Text unten markieren und kopieren.');
    }
  }
  return (
    <section className="panel share">
      <h2>Abrechnung teilen</h2>
      <p className="hint">Enthält Namen, Beträge und Ergebnisse. Den Chat wählst du in WhatsApp selbst.</p>
      <button className="table-action" onClick={copy}>
        Abrechnung kopieren
      </button>
      <a
        className="table-action"
        href={'https://wa.me/?' + new URLSearchParams({ text })}
        target="_blank"
        rel="noopener noreferrer"
      >
        In WhatsApp öffnen ↗
      </a>
      {status && <p role="status">{status}</p>}
      <details open={status.startsWith('Bitte') || undefined}>
        <summary>Text ansehen</summary>
        <textarea
          aria-label="Abrechnung als Text"
          readOnly
          rows={10}
          onFocus={(e) => e.currentTarget.select()}
          value={text}
        />
      </details>
    </section>
  );
}
