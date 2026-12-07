// Testy sekcji Fizjo. Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  tickPhysioItem, doseText, buildSteps, estimateMinutes, stepCaption, weekGrid, weekCount, streak, toggleDay, markDone, mondayOf, peopleOf,
} from '../app/js/physio-calc.js';
import { EXERCISES, SETS } from '../app/js/physio-data.js';
import { FIGS, figureSvg } from '../app/js/physio-figs.js';

test('każde ćwiczenie z zestawów istnieje i ma rysunek', () => {
  for (const s of SETS) {
    for (const id of s.exercises) {
      assert.ok(EXERCISES[id], `brak ćwiczenia ${id}`);
      assert.ok(FIGS[id], `brak rysunku ${id}`);
      const svg = figureSvg(FIGS[id], id);
      assert.match(svg, /<svg/);
      assert.doesNotMatch(svg, /NaN|undefined/, `zły rysunek ${id}`);
    }
  }
});

test('dawkowanie słownie', () => {
  assert.equal(doseText(EXERCISES['sciana-proste']), '3 × 30 s · każda noga');
  assert.equal(doseText(EXERCISES['palce-sciana']), '3 × 15 powt.');
  assert.equal(doseText(EXERCISES['chod-pietach']), '1 min + 1 min');
});

test('kroki: serie na obie strony z odpoczynkami', () => {
  const steps = buildSteps(['sciana-proste'], EXERCISES);
  const work = steps.filter((s) => s.kind === 'hold');
  assert.equal(work.length, 6);
  assert.deepEqual(work.slice(0, 2).map(stepCaption), ['Seria 1/3 · lewa noga z tyłu', 'Seria 1/3 · prawa noga z tyłu']);
  assert.deepEqual(steps.slice(0, 4).map((s) => s.kind + (s.label ? `:${s.label}` : '')),
    ['hold', 'rest:Zmień nogę', 'hold', 'rest:Zmień nogę']);
  assert.notEqual(steps.at(-1).kind, 'rest');
});

test('kroki: przerwa przed następnym ćwiczeniem, odcinki czasu bez serii', () => {
  const steps = buildSteps(['palce-sciana', 'chod-pietach'], EXERCISES);
  assert.equal(steps.filter((s) => s.kind === 'reps').length, 3);
  const next = steps.find((s) => s.label === 'Następne ćwiczenie');
  assert.equal(next.exId, 'chod-pietach');
  assert.deepEqual(steps.slice(-2).map((s) => [s.kind, s.secs, s.label]), [['time', 60, 'Chód na piętach'], ['time', 60, 'Pięta → palce']]);
});

test('zestaw łydek trwa ok. 20 minut', () => {
  const min = estimateMinutes(SETS[0].exercises, EXERCISES);
  assert.ok(min >= 15 && min <= 23, `${min} min`);
});

test('tracker: tygodnie od poniedziałku, zliczanie i seria dni', () => {
  assert.equal(mondayOf('2026-12-06'), '2026-11-30'); // niedziela
  const logs = [
    { person: 'p1', setId: 'lydki', date: '2026-12-04' },
    { person: 'p1', setId: 'lydki', date: '2026-12-05' },
    { person: 'p2', setId: 'lydki', date: '2026-12-06' },
    { person: 'p1', setId: 'palce', date: '2026-12-06' },
  ];
  const grid = weekGrid(logs, 'p1', 'lydki', '2026-12-06', 4);
  assert.equal(grid.length, 4);
  assert.equal(grid[3].monday, '2026-11-30');
  assert.deepEqual(grid[3].days.map((d) => d.done), [false, false, false, false, true, true, false]);
  assert.equal(grid[3].days[6].today, true);
  assert.equal(weekCount(logs, 'p1', 'lydki', '2026-12-06'), 2);
  assert.equal(streak(logs, 'p1', 'lydki', '2026-12-06'), 2); // dziś jeszcze nie – liczymy do wczoraj
  assert.equal(streak(logs, 'p2', 'lydki', '2026-12-06'), 1);
});

test('odhaczanie dnia: przełącza; po prowadzeniu tylko dodaje', () => {
  let n = 0;
  const id = () => `x${++n}`;
  const e = { person: 'p1', setId: 'lydki', date: '2026-12-06' };
  let logs = toggleDay([], e, id, 1);
  assert.equal(logs.length, 1);
  assert.equal(markDone(logs, e, id).length, 1);
  logs = toggleDay(logs, e, id);
  assert.equal(logs.length, 0);
  assert.equal(markDone(logs, e, id).length, 1);
});

test('osoby: domyślnie „Ja”', () => {
  assert.deepEqual(peopleOf({}), [{ id: 'p1', name: 'Ja' }]);
  assert.equal(peopleOf({ physioPeople: [{ id: 'a', name: 'X' }] })[0].name, 'X');
});

test('zestaw fizjo zaplanowany w treningu odhacza się po skończeniu', () => {
  const sessions = [
    { date: '2026-12-06', created: 1, type: 'Bouldering', items: [{ text: 'a', done: false, physio: 'lydki' }] },
    { date: '2026-12-06', created: 2, type: 'Inne', items: [{ text: 'b', done: false, physio: 'palce' }] },
    { date: '2026-12-07', created: 3, type: 'X', items: [{ text: 'c', done: false, physio: 'lydki' }] },
  ];
  assert.equal(tickPhysioItem(sessions, 'lydki', '2026-12-06').type, 'Bouldering');
  assert.equal(sessions[0].items[0].done, true);
  assert.equal(sessions[2].items[0].done, false);
  assert.equal(tickPhysioItem(sessions, 'lydki', '2026-12-06'), null);
});

test('przypomnienie: baner od godziny przypomnienia, tylko dla osób, które dziś nie ćwiczyły', async () => {
  const { remindersDue } = await import('../app/js/physio-calc.js');
  const people = [{ id: 'a', name: 'Ja' }, { id: 'b', name: 'Syn' }];
  const logs = [{ person: 'a', setId: 'lydki', date: '2026-12-07' }];
  const rem = { lydki: { time: '20:00' } };
  assert.deepEqual(remindersDue(rem, logs, people, '2026-12-07', '19:59'), []);
  assert.deepEqual(remindersDue(rem, logs, people, '2026-12-07', '20:00').map((x) => x.missing.map((p) => p.name)), [['Syn']]);
  assert.deepEqual(remindersDue(rem, [...logs, { person: 'b', setId: 'lydki', date: '2026-12-07' }], people, '2026-12-07', '21:00'), []);
  assert.deepEqual(remindersDue({}, logs, people, '2026-12-07', '21:00'), []);
});

test('przypomnienie: plik kalendarza – codziennie o 20:00, z powiadomieniem i linkiem', async () => {
  const { reminderIcs, googleCalendarUrl } = await import('../app/js/physio-calc.js');
  const url = 'https://example.org/app/#/fizjo?zestaw=lydki&cw=1';
  const ics = reminderIcs({ setId: 'lydki', title: '🦶 Łydki, ćwiczenia; Ja i Syn', time: '20:00', startDate: '2026-12-07', url, stamp: new Date('2026-12-07T10:00:00Z') });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nDTSTART:20261207T200000\r\n/);
  assert.match(ics, /\r\nRRULE:FREQ=DAILY\r\n/);
  assert.match(ics, /\r\nTRIGGER:PT0M\r\n/);
  assert.match(ics, /SUMMARY:🦶 Łydki\\, ćwiczenia\\; Ja i Syn/);
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const g = new URL(googleCalendarUrl({ title: 'X', time: '23:50', startDate: '2026-12-07', url }));
  assert.equal(g.searchParams.get('dates'), '20261207T235000/20261208T001000');
  assert.equal(g.searchParams.get('recur'), 'RRULE:FREQ=DAILY');
});
