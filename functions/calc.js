// Konektor ClimbPhone dla Claude – czysta logika (bez Firebase i bez MCP), testy: tests/mcp-calc.test.mjs.
// Dane mają ten sam kształt co w aplikacji (app/js/store.js); serwer tylko je czyta i dopisuje zaplanowane treningi.

export const SESSION_TYPES = [
  'Bouldering', 'Wspinanie z liną', 'Skały', 'Chwytotablica', 'Kampus', 'Wytrzymałość / ARC',
  'Siła / ogólnorozwojówka', 'Mobilność / rozciąganie', 'Inne',
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s) => typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(s));

/** Dzisiejsza data (RRRR-MM-DD) w strefie użytkownika. */
export function todayIn(tz = 'Europe/Warsaw', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Data przesunięta o n dni (RRRR-MM-DD). */
export function addDays(key, n) {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const inRange = (date, since, until) => !!date && (!since || date >= since) && (!until || date <= until);

// Usuwa puste pola (null, '', [], 0 w ocenie), żeby odpowiedź była krótka.
function compact(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    out[k] = v;
  }
  return out;
}

/** Stan treningu jak w kalendarzu Dziennika: zaplanowany / zrobiony / częściowo / nieodhaczony. */
export function trainingStatus(s, today) {
  if (s.date > today) return 'zaplanowany';
  const all = [...(s.exercises || []), ...(s.items || [])];
  if (!all.length) return 'zrobiony';
  const done = all.filter((x) => x.done !== false).length;
  if (done === all.length) return 'zrobiony';
  return done ? 'częściowo' : 'nieodhaczony';
}

function itemOut(it) {
  const a = it.asc;
  return compact({
    text: it.text,
    done: it.done !== false,
    ascent: a ? compact({ kind: a.kind, grade: a.grade, grade_system: a.system, style: a.style, name: a.name, crag: a.crag }) : null,
    physio_set: it.physio || null,
  });
}

function exerciseOut(ex) {
  return compact({
    name: ex.name,
    done: ex.done !== false,
    bodyweight: !!ex.bodyweight,
    sets: (ex.sets || []).map((x) => compact({ reps: x.reps, added_kg: x.added_kg || null, effort_1_5: x.effort })),
  });
}

function partOut(p) {
  return compact({
    id: p.id,
    type: p.type,
    duration_min: Number(p.duration) || null,
    preset_name: p.preset_name,
    hang_sets: p.hang_sets,
    notes: p.notes,
  });
}

/** Jeden trening w odpowiedzi (z częściami: sesje timera, próby, MoonBoard dołączone do treningu). */
export function trainingOut(s, sessions, today) {
  const parts = (sessions || []).filter((p) => p.partOf === s.id);
  return compact({
    id: s.id,
    date: s.date,
    type: s.type,
    status: trainingStatus(s, today),
    duration_min: Number(s.duration) || null,
    rpe_1_10: s.rpe,
    notes: s.notes,
    body_weight_kg: s.body_weight_kg,
    source: s.source,
    exercises: (s.exercises || []).map(exerciseOut),
    items: (s.items || []).filter((it) => !it.part).map(itemOut),
    parts: parts.map(partOut),
  });
}

/** Treningi od najnowszych (bez części dołączonych do innych – są w polu parts). */
export function listTrainings(sessions, { since, until, limit = 50, today }) {
  const top = (sessions || []).filter((s) => !s.partOf && inRange(s.date, since, until));
  top.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created || 0) - (a.created || 0));
  return top.slice(0, limit).map((s) => trainingOut(s, sessions, today));
}

/** Przejścia od najnowszych. kind: 'route' | 'boulder' | brak. */
export function listAscents(ascents, { since, until, kind, limit = 200 }) {
  const list = (ascents || []).filter((a) => inRange(a.date, since, until) && (!kind || (a.kind || 'route') === kind));
  list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return list.slice(0, limit).map((a) => compact({
    id: a.id,
    date: a.date,
    kind: a.kind || 'route',
    grade: a.grade,
    grade_system: a.system,
    style: a.style,
    project: a.project || null,
    tries: a.tries,
    name: a.name,
    crag: a.crag,
    sector: a.sector,
    rating: a.rating || null,
    traits: a.traits,
    notes: a.notes,
    from_training: a.session || null,
  }));
}

const entryDay = (e) => String(e.measured_at || '').slice(0, 10);

/** Pomiary wagi w zakresie, od najstarszych. */
export function weightOut(entries, { since, until }) {
  const list = (entries || []).filter((e) => inRange(entryDay(e), since, until) && Number.isFinite(e.weight_kg));
  list.sort((a, b) => String(a.measured_at).localeCompare(String(b.measured_at)));
  return list.map((e) => compact({ measured_at: e.measured_at, weight_kg: e.weight_kg, body_fat_pct: e.body_fat_pct }));
}

/** Lista z polem date w zakresie (testy siły), od najnowszych, bez pól technicznych. */
export function datedList(list, { since, until }) {
  return (list || [])
    .filter((x) => inRange(x.date, since, until))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(({ created, ...rest }) => compact(rest));
}

/** Tygodniowe check-iny (pole week, np. 2026-W50), od najnowszych. Skale 1–5. */
export function checkinsOut(list, { limit = 12 } = {}) {
  return [...(list || [])]
    .sort((a, b) => String(b.week).localeCompare(String(a.week)))
    .slice(0, limit)
    .map(({ created, id, ...rest }) => compact(rest));
}

/**
 * Wpisy planowanego treningu → pozycje i ćwiczenia w kształcie aplikacji.
 * entries: [{ text } | { exercise, sets, reps, added_kg, bodyweight }] – kolejność zostaje (pole ord).
 */
export function buildEntries(entries) {
  const items = [];
  const exercises = [];
  (entries || []).forEach((e, ord) => {
    if (e.exercise && String(e.exercise).trim()) {
      const n = Math.min(Math.max(Math.round(Number(e.sets) || 1), 1), 20);
      const reps = Math.min(Math.max(Math.round(Number(e.reps) || 1), 1), 500);
      const kg = Math.round((Number(e.added_kg) || 0) * 10) / 10;
      exercises.push({
        name: String(e.exercise).trim(),
        bodyweight: e.bodyweight !== false,
        done: false,
        ord,
        sets: Array.from({ length: n }, () => ({ reps, added_kg: kg, effort: null })),
      });
    } else if (e.text && String(e.text).trim()) {
      items.push({ text: String(e.text).trim(), done: false, ord });
    }
  });
  return { items, exercises };
}

/** Sprawdza dane planowanego treningu; zwraca komunikat błędu albo null. */
export function checkPlanInput(input, today) {
  if (!isDate(input.date)) return 'Data musi mieć postać RRRR-MM-DD.';
  if (input.date < today) return `Nie można planować wstecz – dziś jest ${today}.`;
  if (!SESSION_TYPES.includes(input.type)) return `Nieznany rodzaj treningu. Dozwolone: ${SESSION_TYPES.join(', ')}.`;
  const d = Number(input.duration_min);
  if (!(d >= 5 && d <= 600)) return 'Czas trwania: 5–600 minut.';
  if (!(input.entries || []).some((e) => (e.text && String(e.text).trim()) || (e.exercise && String(e.exercise).trim())))
    return 'Trening musi mieć co najmniej jedną pozycję.';
  return null;
}

const notesOf = (title, notes) => [title, notes].map((x) => String(x || '').trim()).filter(Boolean).join('\n');

/** Nowy zaplanowany trening (kształt jak wpis w Dzienniku), oznaczony source: 'claude'. */
export function plannedSession(input, { id, now }) {
  const { items, exercises } = buildEntries(input.entries);
  return {
    id,
    created: now,
    date: input.date,
    type: input.type,
    duration: Math.round(Number(input.duration_min)),
    rpe: null,
    notes: notesOf(input.title, input.notes),
    exercises,
    items,
    body_weight_kg: null,
    source: 'claude',
  };
}

/** Czy trening wolno zmienić lub usunąć przez konektor: tylko przyszły / dzisiejszy, nic nieodhaczone. */
export function editableError(s, today) {
  if (!s) return 'Nie ma treningu o tym id.';
  if (s.partOf) return 'To część innego treningu – zmień ją w aplikacji.';
  if (!s.date || s.date < today) return 'Można zmieniać tylko treningi zaplanowane na dziś lub później.';
  const all = [...(s.exercises || []), ...(s.items || [])];
  if (all.some((x) => x.done !== false)) return 'Ten trening ma już odhaczone pozycje – zmień go w aplikacji.';
  return null;
}

/** Zmiana zaplanowanego treningu: podane pola zastępują stare. Zwraca nowy obiekt. */
export function updatedSession(s, input) {
  const out = { ...s };
  if (input.date != null) out.date = input.date;
  if (input.type != null) out.type = input.type;
  if (input.duration_min != null) out.duration = Math.round(Number(input.duration_min));
  if (input.title != null || input.notes != null) out.notes = notesOf(input.title, input.notes ?? '');
  if (input.entries != null) Object.assign(out, buildEntries(input.entries));
  return out;
}

/** Profil: ustawienia potrzebne do analizy (bez danych innych osób, np. listy osób w fizjo). */
export function profileOut(settings = {}, weightGoals = [], today) {
  const goal = [...(weightGoals || [])].reverse().find((g) => !g.ended_at);
  return compact({
    today,
    timezone: 'Europe/Warsaw',
    height_cm: settings.height_cm,
    route_grade_system: settings.routeSystem,
    boulder_grade_system: settings.boulderSystem,
    weight_goal: goal ? compact({
      target_min_kg: goal.target_min_kg, target_max_kg: goal.target_max_kg,
      pace_min_kg_week: goal.pace_min_kg_week, pace_max_kg_week: goal.pace_max_kg_week, since: goal.start_date,
    }) : null,
    training_types: SESSION_TYPES,
  });
}
