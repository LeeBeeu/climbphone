// Lista pomiarów wagi w stylu Libry: lata i miesiące do skakania, zmiana trendu w miesiącu, kolor dnia
// wg odchylenia od trendu, czas prowadzenia pomiarów. Czyste funkcje (testy: tests/weight-list-calc.test.mjs).

// Polska odmiana (jak `plural` w ui.js – tu bez DOM, żeby dało się testować).
function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10;
  const dd = n % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}

/** Lata z pomiarami, od najstarszego: ['2019', …]. `keys` – dni 'RRRR-MM-DD'. */
export const yearsOf = (keys) => [...new Set(keys.map((k) => k.slice(0, 4)))].sort();

/** Miesiące roku z pomiarami: Set('01'…'12'). */
export const monthsWithData = (keys, year) => new Set(keys.filter((k) => k.startsWith(year)).map((k) => k.slice(5, 7)));

/**
 * Zmiana trendu w miesiącu 'RRRR-MM': ostatni trend miesiąca − ostatni trend przed miesiącem (albo pierwszy
 * w miesiącu, gdy wcześniej nic nie ma). { kg, pct } albo null. `series` – [{ date, trend }] rosnąco.
 */
export function monthTrendChange(series, month) {
  const inMonth = series.filter((p) => p.date.startsWith(month));
  if (!inMonth.length) return null;
  const before = series.filter((p) => p.date < `${month}-01`).at(-1) || inMonth[0];
  const kg = inMonth.at(-1).trend - before.trend;
  return { kg, pct: before.trend ? (kg / before.trend) * 100 : 0 };
}

/**
 * Kolor dnia wg odchylenia pomiaru od trendu (jak kółka z datą w Librze):
 * 'low' wyraźnie pod trendem, 'near' blisko, 'high' wyraźnie ponad.
 */
export function devLevel(value, trend, tol = 0.3) {
  if (!(trend > 0)) return 'near';
  const d = value - trend;
  return d <= -tol ? 'low' : d >= tol ? 'high' : 'near';
}

/** Czas od pierwszego do ostatniego dnia: „8 lat, 0 miesięcy, 8 dni”. */
export function spanText(fromKey, toKey) {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  let total = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) total -= 1;
  // Data „od” przesunięta o pełne miesiące (dzień przycięty do długości miesiąca), reszta to dni.
  const am = m1 - 1 + total;
  const ay = y1 + Math.floor(am / 12);
  const amon = ((am % 12) + 12) % 12;
  const anchor = Date.UTC(ay, amon, Math.min(d1, new Date(Date.UTC(ay, amon + 1, 0)).getUTCDate()));
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - anchor) / 86400000);
  const years = Math.floor(total / 12);
  const months = total % 12;
  return `${years} ${plural(years, 'rok', 'lata', 'lat')}, ${months} ${plural(months, 'miesiąc', 'miesiące', 'miesięcy')}, ${days} ${plural(days, 'dzień', 'dni', 'dni')}`;
}
