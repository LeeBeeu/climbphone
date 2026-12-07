// Dziennik: przejścia (logbook) przy treningach z tego samego dnia. Czyste funkcje (testy: tests/journal-calc.test.mjs).

/** Przejścia pogrupowane po dniu: { 'RRRR-MM-DD': [przejście, …] }. */
export function ascentsByDate(ascents) {
  const out = {};
  for (const a of ascents || []) if (a.date) (out[a.date] ||= []).push(a);
  return out;
}

/** Krótki opis przejść dnia, np. „7A RP · 6c OS · +2”: najpierw najtrudniejsze (kolejność wg `rank`). */
export function ascentsSummary(list, rank = () => 0, max = 3) {
  const sorted = [...list].sort((a, b) => rank(b) - rank(a));
  const shown = sorted.slice(0, max).map((a) => [a.grade, a.style].filter(Boolean).join(' '));
  return shown.join(' · ') + (sorted.length > max ? ` · +${sorted.length - max}` : '');
}
