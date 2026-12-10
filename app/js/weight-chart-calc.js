// Wykres masy ciała: wskaźniki do wyboru (waga, % tłuszczu, masa tłuszczu, masa beztłuszczowa), podsumowanie
// widocznego zakresu i punkt pod palcem. Czyste funkcje (testy: tests/weight-chart-calc.test.mjs).

export const METRICS = {
  weight: { label: 'Waga', short: 'Waga', unit: 'kg' },
  fat: { label: '% tłuszczu', short: '% tł.', unit: '%' },
  fatkg: { label: 'Masa tłuszczu', short: 'Tł. kg', unit: 'kg' },
  lean: { label: 'Masa beztłuszczowa', short: 'Beztł. kg', unit: 'kg' },
};

/** Wartość wskaźnika z pomiaru albo null (wskaźniki tłuszczu tylko z pomiarów z % tłuszczu). */
export function metricValue(e, metric) {
  const w = e.weight_kg;
  const f = e.body_fat_pct;
  if (metric === 'weight') return w > 0 ? w : null;
  if (!(f > 0 && f < 80) || !(w > 0)) return null;
  if (metric === 'fat') return f;
  if (metric === 'fatkg') return (w * f) / 100;
  if (metric === 'lean') return w - (w * f) / 100;
  return null;
}

/**
 * Pomiary przeliczone na wskaźnik w kształcie pomiarów wagi (`weight_kg` = wartość), żeby policzyć trend
 * tą samą funkcją co dla wagi (buildSeries).
 */
export function metricEntries(entries, metric) {
  return (entries || [])
    .map((e) => ({ measured_at: e.measured_at, weight_kg: metricValue(e, metric) }))
    .filter((e) => e.weight_kg !== null);
}

/** Czy są pomiary z % tłuszczu (wtedy pokazujemy wybór wskaźnika). */
export const hasFat = (entries) => (entries || []).some((e) => metricValue(e, 'fat') !== null);

/** Punkt serii najbliższy dniu `day` (w zakresie start–end) albo null. */
export function nearestPoint(series, day, start = -Infinity, end = Infinity) {
  let best = null;
  for (const p of series) {
    if (p.day < start || p.day > end) continue;
    if (!best || Math.abs(p.day - day) < Math.abs(best.day - day)) best = p;
  }
  return best;
}

/**
 * Podsumowanie widocznego zakresu: { n, min, max, from, to, change } – min/max z pomiarów,
 * zmiana z trendu (pierwszy → ostatni punkt w zakresie). null, gdy brak punktów.
 */
export function rangeSummary(series, start, end) {
  const pts = series.filter((p) => p.day >= start && p.day <= end);
  if (!pts.length) return null;
  const values = pts.map((p) => p.value);
  const from = pts[0];
  const to = pts.at(-1);
  return {
    n: pts.length,
    min: Math.min(...values),
    max: Math.max(...values),
    from,
    to,
    change: pts.length > 1 ? to.trend - from.trend : null,
  };
}
