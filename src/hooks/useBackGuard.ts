import { useEffect } from 'react';

// One extra history entry protects a game from an accidental swipe. The next
// Back can still leave the site. Re-arm only when the player chooses to stay.
export function useBackGuard(active: boolean, promptOpen: boolean, onBack: () => void) {
  useEffect(() => {
    if (!active || promptOpen) return;
    function guard() {
      if (!history.state?.pokerGuard) history.pushState({ pokerGuard: true }, '');
    }
    function back() {
      if (history.state?.pokerGuard) return;
      const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (dialog) {
        dialog.close();
        guard();
        return;
      }
      onBack();
    }
    guard();
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [active, promptOpen, onBack]);
}
