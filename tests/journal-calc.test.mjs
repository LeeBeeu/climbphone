// Testy dziennika (przejścia przy treningach). Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascentsByDate, ascentsSummary } from '../app/js/journal-calc.js';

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
