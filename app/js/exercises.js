// Ćwiczenia poza timerem (podciąganie z obciążeniem, dipy, martwy ciąg…). Czyste funkcje, bez DOM
// (testy: tests/exercises.test.mjs).
//
// Ćwiczenie w sesji dziennika: { name, bodyweight, sets: [{ reps, added_kg, effort }] } (effort 1–5 albo null)
//   bodyweight = true  → added_kg to dociążenie do masy ciała (ujemne = guma / odciążenie), liczymy % MC
//   bodyweight = false → added_kg to ciężar sztangi / hantli w kg
// Sesja z ćwiczeniem z masą ciała zapisuje body_weight_kg = trend wagi z dnia treningu (MC-50).
import { exKey, bestExSet, fmtAdded, effortSuffix } from './load-calc.js';
import { LIBRARY, CATEGORIES } from './library-data.js';

export { exKey, bestExSet };

export const EXERCISES = [
  { name: 'Podciąganie', bodyweight: true },
  { name: 'Podciąganie na jednej ręce', bodyweight: true },
  { name: 'Dipy', bodyweight: true },
  { name: 'Pompki', bodyweight: true },
  { name: 'Martwy ciąg', bodyweight: false },
  { name: 'Przysiad', bodyweight: false },
  { name: 'Wyciskanie nad głowę', bodyweight: false },
];

const kgText = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

// Katalog: wbudowane + własne nazwy z dziennika (bez duplikatów, bez względu na wielkość liter).
export function exerciseCatalog(sessions, custom = []) {
  const map = new Map(EXERCISES.map((e) => [exKey(e.name), { ...e }]));
  // Ćwiczenia „serie × powtórzenia” z biblioteki (app/js/library-data.js) i własne (state.customExercises).
  for (const e of [...LIBRARY, ...custom]) {
    if (e.kind === 'sets' && !map.has(exKey(e.name))) map.set(exKey(e.name), { name: e.name, bodyweight: e.sets.bodyweight });
  }
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    for (const ex of s.exercises || []) {
      const k = exKey(ex.name);
      if (!map.has(k)) map.set(k, { name: ex.name, bodyweight: !!ex.bodyweight });
    }
  }
  return [...map.values()];
}

// ---------- Treningi zaplanowane i odhaczanie ----------
// Trening z datą w przyszłości jest zaplanowany. Ćwiczenie z done === false (i pozycja items[] z done === false)
// czeka na odhaczenie; brak pola = zrobione (starsze wpisy).
// items: [{ text, done }] – ćwiczenia bez serii (na ścianie, timer, czas) jako lista do odhaczenia.

export const isPlanned = (s, todayKey) => s.date > todayKey;

// Ile pozycji treningu jest odhaczonych: ćwiczenia z seriami + pozycje bez serii.
export function checklistStatus(s) {
  const all = [...(s.exercises || []), ...(s.items || [])];
  const done = all.filter((x) => x.done !== false).length;
  return { done, total: all.length, open: all.length - done };
}

/**
 * Stan treningu do kalendarza: 'planned' – data w przyszłości; 'done' – wszystko odhaczone (albo wpis bez
 * listy); 'partial' – część odhaczona; 'todo' – minął, a nic nie odhaczone.
 */
export function sessionStatus(s, todayKey) {
  if (s.date > todayKey) return 'planned';
  const c = checklistStatus(s);
  if (!c.open) return 'done';
  return c.done ? 'partial' : 'todo';
}

// Treningi do statystyk: bez zaplanowanych (data w przyszłości) i bez nieodhaczonych ćwiczeń.
export function performedSessions(sessions, todayKey) {
  return sessions
    .filter((s) => s.date <= todayKey)
    .map((s) => ((s.exercises || []).some((e) => e.done === false) ? { ...s, exercises: s.exercises.filter((e) => e.done !== false) } : s));
}

// Pozycje bez serii z formularza: niepuste teksty (powtórzenia nazw dozwolone).
export function cleanItems(list) {
  return (list || [])
    .map((x) => ({ text: String(x.text || '').trim(), done: x.done !== false, ...srcOf(x), ...ordOf(x),
      ...(typeof x.physio === 'string' && x.physio ? { physio: x.physio } : {}),
      // Sesja dołączona (timer, próby…) i narzędzie, na które pozycja czeka – zob. journal-calc.js.
      ...(typeof x.part === 'string' && x.part ? { part: x.part, ...(x.added ? { added: true } : {}) } : {}),
      ...(typeof x.tool === 'string' && x.tool ? { tool: x.tool } : {}),
      ...(typeof x.preset === 'string' && x.preset ? { preset: x.preset } : {}), // protokół timera dla bloku zwisów
      // Droga / boulder wpisany w treningu (trafia do Przejść – syncSessionAscents w journal-calc.js).
      ...(x.asc && typeof x.asc.id === 'string' && x.asc.grade ? { asc: { ...x.asc } } : {}) }))
    // Pozycje o tej samej nazwie są dozwolone (np. kilka dróg 6b+ OS).
    .filter((x) => x.text);
}

// Kolejność pozycji wpisu: ćwiczenia z seriami i pozycje bez serii tworzą jedną listę (pole ord).
// Bez ord – stary układ: najpierw ćwiczenia, potem pozycje bez serii.
const ordOf = (x) => (Number.isFinite(x?.ord) ? { ord: x.ord } : {});
const effOrd = (x, kind, i) => (Number.isFinite(x?.ord) ? x.ord : (kind === 'ex' ? i : 1000 + i));

/** Pozycje wpisu w kolejności wyświetlania: [{ kind: 'ex'|'it', i }]. */
export function entryOrder(exercises = [], items = []) {
  return [
    ...(exercises || []).map((x, i) => ({ kind: 'ex', i, o: effOrd(x, 'ex', i) })),
    ...(items || []).map((x, i) => ({ kind: 'it', i, o: effOrd(x, 'it', i) })),
  ].sort((a, b) => a.o - b.o || (a.kind === b.kind ? a.i - b.i : a.kind === 'ex' ? -1 : 1))
    .map(({ kind, i }) => ({ kind, i }));
}

/** ord dla nowej pozycji – na końcu listy. */
export function nextOrd(exercises = [], items = []) {
  const all = [...(exercises || []).map((x, i) => effOrd(x, 'ex', i)), ...(items || []).map((x, i) => effOrd(x, 'it', i))];
  return all.length ? Math.max(...all) + 1 : 0;
}

/** Przesunięcie pozycji o jedno miejsce (dir −1 w górę, +1 w dół); numeruje ord od nowa. Zwraca, czy się udało. */
export function moveEntry(exercises, items, kind, i, dir) {
  const order = entryOrder(exercises, items);
  const p = order.findIndex((e) => e.kind === kind && e.i === i);
  const q = p + dir;
  if (p < 0 || q < 0 || q >= order.length) return false;
  [order[p], order[q]] = [order[q], order[p]];
  order.forEach((e, n) => { (e.kind === 'ex' ? exercises : items)[e.i].ord = n; });
  return true;
}

// Źródło pozycji w planie tygodnia: { planId, week, key } – tylko poprawne, inaczej nic.
const srcOf = (x) => (x?.src && typeof x.src.planId === 'string' && typeof x.src.week === 'string' && typeof x.src.key === 'string'
  ? { src: { planId: x.src.planId, week: x.src.week, key: x.src.key } } : {});

const srcEntries = (s) => (s ? [...(s.exercises || []), ...(s.items || [])].filter((x) => srcOf(x).src) : []);

/**
 * Odhaczenia planu tygodnia zgodne z wpisem w dzienniku. Pozycje wpisu ze źródłem w planie (`src`):
 * zrobione → odhaczone w planie, niezrobione → odznaczone. `prev` – wpis przed zmianą (albo usunięty wpis
 * przy `next` = null): jego pozycje, których już nie ma, też są odznaczane. Zmienia `planChecks` w miejscu.
 */
export function syncPlanChecks(planChecks, prev, next) {
  const k = (src) => `${src.planId}|${src.week}`;
  const keep = new Set(srcEntries(next).map((x) => `${k(x.src)}#${x.src.key}`));
  for (const x of srcEntries(prev)) {
    if (keep.has(`${k(x.src)}#${x.src.key}`)) continue;
    if (planChecks[k(x.src)]) delete planChecks[k(x.src)][x.src.key];
  }
  for (const x of srcEntries(next)) {
    const checks = (planChecks[k(x.src)] ||= {});
    if (x.done !== false) checks[x.src.key] = true; else delete checks[x.src.key];
  }
  return planChecks;
}

// Lista „+ Dodaj ćwiczenie” w dzienniku: cała biblioteka (z własnymi) w kategoriach, a na początku
// nazwy spoza biblioteki, które już są w dzienniku. Ćwiczenia bez serii (timer, czas, na ścianie) trafiają do listy items.
// Zwraca [{ label, options: [{ value, label }] }]; value: „lib:<id>” albo „name:<nazwa>”.
export function journalPickerGroups(sessions, custom = []) {
  const all = [...LIBRARY, ...custom];
  const known = new Set(all.map((e) => exKey(e.name)));
  const own = [];
  const seen = new Set();
  for (const s of [...sessions].sort((a, b) => b.date.localeCompare(a.date))) {
    for (const ex of s.exercises || []) {
      const k = exKey(ex.name);
      if (!known.has(k) && !seen.has(k)) { seen.add(k); own.push(ex.name); }
    }
  }
  for (const e of EXERCISES) if (!known.has(exKey(e.name)) && !seen.has(exKey(e.name))) { seen.add(exKey(e.name)); own.push(e.name); }
  const groups = own.length ? [{ label: 'Z dziennika i inne', options: own.map((n) => ({ value: `name:${n}`, label: n })) }] : [];
  for (const c of CATEGORIES) {
    const list = all.filter((e) => e.cat === c.id);
    if (!list.length) continue;
    groups.push({
      label: c.label,
      options: list.map((e) => ({
        value: `lib:${e.id}`,
        label: `${e.name}${e.kind === 'sets' ? (e.sets.bodyweight ? '' : ' (ciężar)') : ' · bez serii'}`,
      })),
    });
  }
  return groups;
}

// Ostatnie wykonanie ćwiczenia (opcjonalnie z pominięciem edytowanej sesji): { date, exercise } albo null.
export function lastExercise(sessions, name, skipId = null) {
  const k = exKey(name);
  let found = null;
  for (const s of sessions) {
    if (s.id === skipId) continue;
    const ex = (s.exercises || []).find((e) => exKey(e.name) === k && e.sets?.length && e.done !== false);
    if (!ex) continue;
    if (!found || s.date > found.date || (s.date === found.date && (s.created || 0) > (found.created || 0))) {
      found = { date: s.date, created: s.created, exercise: ex };
    }
  }
  return found;
}

// Liczby z formularza: serie z co najmniej 1 powtórzeniem; ćwiczenia bez serii odpadają.
export function cleanExercises(list) {
  return (list || [])
    .map((ex) => ({
      name: String(ex.name).trim(),
      bodyweight: !!ex.bodyweight,
      done: ex.done !== false,
      ...srcOf(ex),
      ...ordOf(ex),
      sets: (ex.sets || [])
        .map((s) => ({
          reps: Math.round(Number(s.reps)),
          added_kg: Math.round((Number(s.added_kg) || 0) * 10) / 10,
          effort: s.effort >= 1 && s.effort <= 5 ? Math.round(s.effort) : null,
        }))
        .filter((s) => Number.isFinite(s.reps) && s.reps > 0),
    }))
    .filter((ex) => ex.name && ex.sets.length);
}

// % masy ciała dla serii ćwiczenia z masą ciała.
export function exPct(bodyKg, addedKg) {
  return bodyKg > 0 ? Math.round(((bodyKg + (Number(addedKg) || 0)) / bodyKg) * 100) : null;
}

// „2×5 +20 kg, 1×4 +20 kg” (sąsiednie identyczne serie łączone), dla ciężaru: „3×5 100 kg”.
export function fmtExSets(ex) {
  const groups = [];
  for (const s of ex.sets || []) {
    const g = groups.at(-1);
    if (g && g.reps === s.reps && g.added_kg === s.added_kg) g.n++;
    else groups.push({ n: 1, reps: s.reps, added_kg: s.added_kg });
  }
  const kg = (a) => (ex.bodyweight ? (a ? ` ${fmtAdded(a)}` : '') : ` ${kgText(a)} kg`);
  return groups.map((g) => `${g.n}×${g.reps}${kg(g.added_kg)}`).join(', ') + effortSuffix(ex.sets);
}
