// Szybki wpis sesji na MoonBoardzie: lista problemów → przejścia (bouldery) + jeden trening w dzienniku.
// Czyste funkcje, bez DOM (testy: tests/moonboard-calc.test.mjs). Ekran: moonboard.js.
//
// Szkic sesji: { date, setup, angle, system, problems: [{ name, grade, result: 'flash'|'top'|'project', tries }] }

export const MB_CRAG = 'MoonBoard';
export const SETUPS = ['2016', '2017', '2019', '2024', 'Mini 2020', 'Mini 2025'];
export const ANGLES = [25, 40];
export const RESULTS = [['flash', 'Flash'], ['top', 'Przejście'], ['project', 'Projekt']];

// Styl jak w Przejściach (8a.nu): flash = FL, przejście = RP, projekt = GO (próba, nie liczy się do statystyk).
const STYLE = { flash: 'FL', top: 'RP', project: 'GO' };

export const sectorOf = (setup, angle) => `${setup} ${angle}°`;

// Liczba prób: flash to zawsze 1; brak wpisu = null.
export function triesOf(p) {
  if (p.result === 'flash') return 1;
  const n = Math.round(Number(p.tries));
  return n > 0 ? n : null;
}

const norm = (s) => String(s || '').trim().toLowerCase();

/**
 * Przejścia do dopisania. Ten sam problem przechodzony wcześniej (ta sama nazwa i ustawienie) = powtórzenie.
 * @param {object} draft – szkic sesji
 * @param {object[]} existing – dotychczasowe przejścia
 */
export function ascentsFromSession(draft, existing = []) {
  const sector = sectorOf(draft.setup, draft.angle);
  const sentBefore = new Set(existing
    .filter((a) => a.crag === MB_CRAG && a.kind === 'boulder' && a.style !== 'GO')
    .map((a) => `${norm(a.sector)}|${norm(a.name)}`));
  return draft.problems.map((p) => {
    const style = STYLE[p.result] || 'RP';
    const key = `${norm(sector)}|${norm(p.name)}`;
    const repeat = style !== 'GO' && !!p.name && sentBefore.has(key);
    if (style !== 'GO' && p.name) sentBefore.add(key); // drugi raz w tej samej sesji też jest powtórzeniem
    return {
      date: draft.date,
      kind: 'boulder',
      name: String(p.name || '').trim(),
      crag: MB_CRAG,
      sector,
      area: '',
      country: '',
      system: draft.system,
      grade: p.grade,
      style,
      tries: triesOf(p),
      rating: 0,
      gradeFeel: '',
      repeat,
      secondGo: false,
      firstAscent: false,
      recommended: false,
      project: style === 'GO',
      traditional: false,
      traits: ['overhang'],
      notes: '',
    };
  });
}

/** Podsumowanie do notatki w dzienniku, np. „MoonBoard 2016 40°: 5 problemów, 3 przejścia (1 flash), najtrudniejsze 7A, 14 prób”. */
export function summaryText(draft, gradeOrder = []) {
  const ps = draft.problems;
  const sends = ps.filter((p) => p.result !== 'project');
  const flashes = ps.filter((p) => p.result === 'flash').length;
  const tries = ps.reduce((t, p) => t + (triesOf(p) || 0), 0);
  const best = sends.reduce((b, p) => (gradeOrder.indexOf(p.grade) > gradeOrder.indexOf(b ?? '') ? p.grade : b), null);
  const parts = [
    `${ps.length} ${plural(ps.length, 'problem', 'problemy', 'problemów')}`,
    `${sends.length} ${plural(sends.length, 'przejście', 'przejścia', 'przejść')}${flashes ? ` (${flashes} flash)` : ''}`,
    best && `najtrudniejsze ${best}`,
    tries && `${tries} ${plural(tries, 'próba', 'próby', 'prób')}`,
  ].filter(Boolean);
  return `${MB_CRAG} ${sectorOf(draft.setup, draft.angle)}: ${parts.join(', ')}`;
}

/** Jedna linia na problem, do notatki w dzienniku. */
export function problemLine(p) {
  const label = RESULTS.find(([k]) => k === p.result)?.[1] || '';
  const t = triesOf(p);
  return `${p.name ? `${p.name} ` : ''}${p.grade} – ${label.toLowerCase()}${t && p.result !== 'flash' ? `, ${t} ${plural(t, 'próba', 'próby', 'prób')}` : ''}`;
}

/** Trening do dziennika. */
export function sessionFromDraft(draft, { duration, rpe, note, gradeOrder } = {}) {
  return {
    date: draft.date,
    type: 'Bouldering',
    duration: Number(duration) || 0,
    rpe: Number(rpe) || null,
    notes: [summaryText(draft, gradeOrder), ...draft.problems.map((p) => `• ${problemLine(p)}`), String(note || '').trim()]
      .filter(Boolean).join('\n'),
    moonboard: { setup: draft.setup, angle: draft.angle },
  };
}

function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}
