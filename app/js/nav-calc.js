// Przycisk „Wstecz” na Androidzie: historia ma być płytka.
// Na dole zawsze ekran główny (Waga, głębokość 0). Zakładki dolnego paska nie dokładają kroków –
// podmieniają ekran na głębokości 1. Dzięki temu z dowolnej zakładki: Wstecz → Waga, Wstecz → wyjście.
// Podstrony otwierane z ekranu (Biblioteka, Ustawienia, Pomoc…) dokładają krok, więc Wstecz wraca na ekran,
// z którego je otwarto.

export const HOME = 'waga';

/**
 * Co zrobić po dotknięciu zakładki dolnego paska.
 * @param {number} depth – głębokość bieżącego wpisu historii (0 = ekran główny na dole)
 * @param {string} current – bieżący ekran
 * @param {string} target – ekran zakładki
 * @returns {{type:'none'}|{type:'push'}|{type:'replace'}|{type:'back', steps:number}}
 *   back: cofnij o `steps` wpisów, a potem pokaż `target` (podmieniając wpis, jeśli trzeba).
 */
export function tabAction(depth, current, target) {
  if (target === current) return { type: 'none' };
  if (target === HOME) return depth > 0 ? { type: 'back', steps: depth } : { type: 'replace' };
  if (depth <= 0) return { type: 'push' };
  if (depth === 1) return { type: 'replace' };
  return { type: 'back', steps: depth - 1 };
}
