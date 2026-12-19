import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../functions/calc.js';

const T = '2026-12-19';

test('konektor: data dziś w strefie Warszawy i przesuwanie dni', () => {
  assert.equal(C.todayIn('Europe/Warsaw', new Date('2026-12-18T23:30:00Z')), '2026-12-19');
  assert.equal(C.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(C.addDays('2026-03-01', -1), '2026-02-28');
});

test('konektor: lista treningów – zakres, kolejność, części, stan', () => {
  const sessions = [
    { id: 'a', date: '2026-12-10', type: 'Bouldering', duration: 90, rpe: 7, items: [{ text: 'Rozgrzewka', done: true }, { text: '🧗', done: false, asc: { kind: 'boulder', grade: '6B', system: 'font', style: 'FL' } }], exercises: [] },
    { id: 'b', date: '2026-12-15', type: 'Chwytotablica', duration: 40, items: [{ text: '⏱ Zwisy', done: true, part: 'c' }], exercises: [{ name: 'Podciąganie', bodyweight: true, done: true, sets: [{ reps: 5, added_kg: 10, effort: 4 }] }] },
    { id: 'c', date: '2026-12-15', type: 'Chwytotablica', duration: 15, partOf: 'b', preset_name: 'Max', hang_sets: [{ edge: 20 }] },
    { id: 'd', date: '2026-12-22', type: 'Kampus', duration: 60, items: [{ text: 'Kampus', done: false }] },
    { id: 'e', date: '2026-09-01', type: 'Inne', duration: 30 },
  ];
  const out = C.listTrainings(sessions, { since: '2026-12-01', today: T });
  assert.deepEqual(out.map((s) => s.id), ['d', 'b', 'a']);
  assert.equal(out[0].status, 'zaplanowany');
  assert.equal(out[1].status, 'zrobiony');
  assert.equal(out[2].status, 'częściowo');
  assert.equal(out[1].parts[0].preset_name, 'Max');
  assert.equal(out[1].items, undefined, 'pozycja-odnośnik do części nie dubluje części');
  assert.deepEqual(out[1].exercises[0].sets, [{ reps: 5, added_kg: 10, effort_1_5: 4 }]);
  assert.deepEqual(out[2].items[1].ascent, { kind: 'boulder', grade: '6B', grade_system: 'font', style: 'FL' });
  assert.equal(C.listTrainings(sessions, { limit: 1, today: T }).length, 1);
});

test('konektor: przejścia, waga, check-iny, profil', () => {
  const asc = [
    { id: 1, date: '2026-12-01', kind: 'boulder', grade: '6B', system: 'font', style: 'FL', rating: 0, traits: [], notes: '' },
    { id: 2, date: '2026-11-01', grade: '6c', system: 'french', style: 'RP', tries: 3, session: 'x' },
  ];
  assert.deepEqual(C.listAscents(asc, { kind: 'route' }).map((a) => a.id), [2]);
  assert.deepEqual(C.listAscents(asc, {})[0], { id: 1, date: '2026-12-01', kind: 'boulder', grade: '6B', grade_system: 'font', style: 'FL' });
  assert.equal(C.listAscents(asc, {})[1].from_training, 'x');

  const w = [{ measured_at: '2026-12-02T07:00:00Z', weight_kg: 74.1 }, { measured_at: '2026-11-01T07:00:00Z', weight_kg: 75, body_fat_pct: 15 }];
  assert.deepEqual(C.weightOut(w, { since: '2026-11-01' }).map((e) => e.weight_kg), [75, 74.1]);
  assert.equal(C.weightOut(w, { since: '2026-12-01' }).length, 1);

  const ci = [{ id: 1, week: '2026-W49', load: 4, created: 1 }, { id: 2, week: '2026-W50', load: 2, note: '' }];
  assert.deepEqual(C.checkinsOut(ci), [{ week: '2026-W50', load: 2 }, { week: '2026-W49', load: 4 }]);

  const p = C.profileOut({ height_cm: 178, routeSystem: 'french', boulderSystem: 'font', physioPeople: ['x'] },
    [{ target_min_kg: 70, target_max_kg: 72, ended_at: null, start_date: '2026-10-01' }], T);
  assert.equal(p.today, T);
  assert.equal(p.weight_goal.target_max_kg, 72);
  assert.equal(p.physioPeople, undefined, 'osoby z fizjo nie wychodzą poza aplikację');
});

test('konektor: planowanie treningu – sprawdzenie, kształt wpisu, zmiany tylko w przyszłych', () => {
  const input = {
    date: '2026-12-21', type: 'Bouldering', duration_min: 90, title: 'Moc', notes: 'Uważaj na palec',
    entries: [{ text: 'Rozgrzewka 15 min' }, { exercise: 'Podciąganie', sets: 3, reps: 5, added_kg: 10 }, { text: '' }, { text: 'Rozciąganie' }],
  };
  assert.equal(C.checkPlanInput(input, T), null);
  assert.match(C.checkPlanInput({ ...input, date: '2026-12-18' }, T), /wstecz/);
  assert.match(C.checkPlanInput({ ...input, type: 'Joga' }, T), /rodzaj/);
  assert.match(C.checkPlanInput({ ...input, entries: [{ text: ' ' }] }, T), /pozycję/);

  const s = C.plannedSession(input, { id: 'p1', now: 5 });
  assert.equal(s.notes, 'Moc\nUważaj na palec');
  assert.equal(s.source, 'claude');
  assert.deepEqual(s.items, [{ text: 'Rozgrzewka 15 min', done: false, ord: 0 }, { text: 'Rozciąganie', done: false, ord: 3 }]);
  assert.equal(s.exercises[0].sets.length, 3);
  assert.deepEqual(s.exercises[0].sets[0], { reps: 5, added_kg: 10, effort: null });
  assert.equal(s.exercises[0].done, false);
  assert.equal(C.trainingStatus(s, T), 'zaplanowany');

  assert.equal(C.editableError(s, T), null);
  assert.match(C.editableError({ ...s, date: '2026-12-01' }, T), /dziś lub później/);
  assert.match(C.editableError({ ...s, items: [{ text: 'x', done: true }] }, T), /odhaczone/);
  assert.match(C.editableError(undefined, T), /Nie ma/);

  const u = C.updatedSession(s, { date: '2026-12-23', entries: [{ text: 'Tylko to' }] });
  assert.equal(u.date, '2026-12-23');
  assert.deepEqual(u.exercises, []);
  assert.equal(u.notes, s.notes, 'notatki bez zmian, gdy ich nie podano');
});
