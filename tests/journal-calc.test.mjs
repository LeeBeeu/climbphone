// Testy dziennika (przejścia przy treningach). Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascentsByDate, ascentsSummary } from '../app/js/journal-calc.js';
import { autoTarget, attachSession, timerItem } from '../app/js/journal-calc.js';
import { cleanItems } from '../app/js/exercises.js';

test('przejścia dnia: grupowanie i krótki opis od najtrudniejszego', () => {
  const a = [
    { date: '2026-12-05', grade: '6c', style: 'OS', r: 2 },
    { date: '2026-12-05', grade: '7A', style: 'RP', r: 5 },
    { date: '2026-12-05', grade: '6a', style: 'FL', r: 1 },
    { date: '2026-12-05', grade: '5c', style: 'OS', r: 0 },
    { date: '2026-12-06', grade: '6b', style: 'RP', r: 1 },
    { grade: 'bez daty' },
  ];
  const by = ascentsByDate(a);
  assert.deepEqual(Object.keys(by), ['2026-12-05', '2026-12-06']);
  assert.equal(ascentsSummary(by['2026-12-05'], (x) => x.r), '7A RP · 6c OS · 6a FL · +1');
  assert.equal(ascentsSummary(by['2026-12-06']), '6b RP');
});

test('dołączanie sesji z timera do zaplanowanego treningu', async () => {
  const { topSessions, autoTarget, attachSession, detachSession, openItemsFor, itemTool } = await import('../app/js/journal-calc.js');
  const plan = { id: 'p', date: '2026-12-09', type: 'Bouldering', items: [
    { text: 'Rozgrzewka', done: true }, { text: 'Max zwisy – półzaciąg 10 s', done: false }] };
  const hang = { id: 'h', date: '2026-12-09', type: 'Chwytotablica', preset_name: 'Max Hangs', hang_sets: [] };
  const other = { id: 'o', date: '2026-12-08', type: 'Inne' };
  const sessions = [plan, hang, other];
  assert.equal(itemTool(plan.items[1]), 'timer');
  assert.deepEqual(openItemsFor(plan, 'timer'), [{ i: 1, text: 'Max zwisy – półzaciąg 10 s', fits: true }]);
  assert.deepEqual(autoTarget(sessions, hang), { parentId: 'p', index: 1 });
  const r = attachSession(sessions, 'h', 'p', 1);
  assert.equal(r.prev.items[1].done, false);
  assert.equal(plan.items[1].done, true);
  assert.equal(plan.items[1].part, 'h');
  assert.equal(hang.partOf, 'p');
  assert.deepEqual(topSessions(sessions).map((s) => s.id), ['p', 'o']);
  detachSession(sessions, 'h');
  assert.equal(plan.items[1].done, false);
  assert.equal(plan.items[1].part, undefined);
  assert.equal(hang.partOf, undefined);
  assert.equal(topSessions(sessions).length, 3);
});

test('dołączenie bez pozycji – nowa, odhaczona; odłączenie ją usuwa', async () => {
  const { attachSession, detachSession, autoTarget } = await import('../app/js/journal-calc.js');
  const plan = { id: 'p', date: '2026-12-09', items: [{ text: 'Bouldery', done: false }] };
  const hang = { id: 'h', date: '2026-12-09', preset_name: 'Repeatery', hang_sets: [] };
  const s = [plan, hang];
  assert.equal(autoTarget(s, hang), null); // brak pasującej pozycji – bez pytania nic nie dołączamy
  attachSession(s, 'h', 'p', null);
  assert.deepEqual(plan.items[1], { text: '⏱ Repeatery', done: true, part: 'h', added: true, ord: 1 });
  detachSession(s, 'h');
  assert.equal(plan.items.length, 1);
});

test('jawne narzędzie ma pierwszeństwo; dwa dopasowania tekstu – bez zgadywania', async () => {
  const { autoTarget } = await import('../app/js/journal-calc.js');
  const a = { id: 'a', date: 'd', items: [{ text: 'Zwisy A', done: false }] };
  const b = { id: 'b', date: 'd', items: [{ text: 'Zwisy B', done: false }] };
  const h = { id: 'h', date: 'd', hang_sets: [] };
  assert.equal(autoTarget([a, b, h], h), null);
  b.items.push({ text: '⏱ Zwisy (timer)', done: false, tool: 'timer' });
  assert.deepEqual(autoTarget([a, b, h], h), { parentId: 'b', index: 1 });
  const p = { id: 'p', date: 'd', attempt_mode: 'x' };
  assert.equal(autoTarget([a, b, p], p), null);
});

test('cleanItems zachowuje part/added/tool', async () => {
  const { cleanItems } = await import('../app/js/exercises.js');
  assert.deepEqual(cleanItems([{ text: 'x', done: true, part: 'h', added: true }, { text: 'y', done: false, tool: 'timer' }]),
    [{ text: 'x', done: true, part: 'h', added: true }, { text: 'y', done: false, tool: 'timer' }]);
});

test('drogi w treningu: pozycje → Przejścia, odhaczanie, usuwanie, ta sama nazwa kilka razy', async () => {
  const { syncSessionAscents, ascItemText, cleanAsc } = await import('../app/js/journal-calc.js');
  const { cleanItems } = await import('../app/js/exercises.js');
  const a1 = { id: 'a1', kind: 'route', system: 'french', grade: '6b+', style: 'OS', name: '', crag: 'Ściana' };
  const a2 = { ...a1, id: 'a2' };
  assert.equal(ascItemText(a1), '🧗 Droga 6b+ OS');
  assert.equal(ascItemText({ ...a1, kind: 'boulder', grade: '6B', style: 'FL', name: 'Żółty' }), '🪨 Boulder 6B FL – Żółty');
  assert.equal(cleanAsc({ ...a1, kind: 'boulder', style: 'TR' }).style, 'RP');
  assert.equal(cleanAsc({ id: 'x' }), null);
  const items = cleanItems([{ text: ascItemText(a1), asc: a1 }, { text: ascItemText(a2), asc: a2 }, { text: 'Inna', done: false }]);
  assert.equal(items.length, 2 + 1);
  const session = { id: 's1', date: '2026-12-12', items };
  const other = { id: 'z', session: null, grade: '7a' };
  let asc = syncSessionAscents([other], session, 's1', 1000);
  assert.equal(asc.length, 3);
  const n = asc.find((a) => a.id === 'a1');
  assert.deepEqual([n.date, n.session, n.grade, n.style, n.crag, n.tries, n.created], ['2026-12-12', 's1', '6b+', 'OS', 'Ściana', 1, 1000]);
  // Zmiana daty i stylu w treningu poprawia przejście; nieodhaczona pozycja znika z Przejść.
  n.rating = 3; // pole ustawione w Przejściach zostaje
  const edited = { ...session, date: '2026-12-13', items: [{ ...items[0], asc: { ...a1, style: 'RP' } }, { ...items[1], done: false }] };
  asc = syncSessionAscents(asc, edited, 's1');
  assert.deepEqual(asc.map((a) => a.id), ['z', 'a1']);
  assert.deepEqual([asc[1].date, asc[1].style, asc[1].rating], ['2026-12-13', 'RP', 3]);
  // Usunięty trening usuwa swoje przejścia, cudzych nie rusza.
  assert.deepEqual(syncSessionAscents(asc, null, 's1').map((a) => a.id), ['z']);
});

test('kilka bloków zwisów w treningu: odhaczają się po kolei, najpierw ten z tym samym protokołem', () => {
  const day = '2026-12-24';
  const parent = {
    id: 'p', date: day, type: 'Chwytotablica', items: [
      timerItem({ id: 'b-max', name: 'Max hangs 10 s' }, 3),
      { text: 'Bouldery', done: false, ord: 2 },
      timerItem(null, 1),
    ],
  };
  assert.deepEqual(parent.items[0], { text: '⏱ Max hangs 10 s', done: false, tool: 'timer', preset: 'b-max', ord: 3 });
  assert.equal(cleanItems(parent.items)[0].preset, 'b-max', 'protokół zostaje po zapisie');

  // Sesja z innym protokołem → pierwszy blok w kolejności treningu (ord 1).
  const s1 = { id: 'c1', date: day, hang_sets: [{}], preset_id: 'b-repeaters' };
  const sessions = [parent, s1];
  assert.deepEqual(autoTarget(sessions, s1), { parentId: 'p', index: 2 });
  attachSession(sessions, 'c1', 'p', 2);
  // Następna sesja → kolejny otwarty blok.
  const s2 = { id: 'c2', date: day, hang_sets: [{}], preset_id: 'b-repeaters' };
  sessions.push(s2);
  assert.deepEqual(autoTarget(sessions, s2), { parentId: 'p', index: 0 });

  // Blok z tym samym protokołem ma pierwszeństwo przed wcześniejszym.
  const p2 = { id: 'q', date: day, items: [timerItem(null, 0), timerItem({ id: 'b-max', name: 'Max' }, 5)] };
  const s3 = { id: 'c3', date: day, hang_sets: [{}], preset_id: 'b-max' };
  assert.deepEqual(autoTarget([p2, s3], s3), { parentId: 'q', index: 1 });
});
