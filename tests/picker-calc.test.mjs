import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickerEntries, filterEntries, topEntries, toggleFav } from '../app/js/picker-calc.js';

const TOOLS = { timer: { label: '⏱ Zwisy' }, proby: { label: '🔁 Próby' } };
const presets = [{ id: 'b-max', name: 'Max hangs 10 s' }];
const physio = [{ id: 'palce', name: 'Palce', icon: '✋' }];

test('panel wyboru: szukanie no-hang bez myślnika i polskich znaków, filtry', () => {
  const entries = pickerEntries({ sessions: [], timerPresets: presets, tools: TOOLS, physio });
  for (const q of ['no-hang', 'nohang', 'no hang', 'NO HANG obie']) {
    const found = filterEntries(entries, { q });
    assert.ok(found.some((e) => e.value === 'lib:noHang_two'), q);
  }
  assert.ok(filterEntries(entries, { q: 'podciaganie' }).length > 0);
  const timer = filterEntries(entries, { chip: 'timer' });
  assert.deepEqual(timer.map((e) => e.value), ['tool:timer', 'tool:timer:b-max', 'tool:proby']);
  assert.deepEqual(filterEntries(entries, { chip: 'physio' }).map((e) => e.value), ['physio:palce']);
  assert.deepEqual(filterEntries(entries, { chip: 'fav', favs: ['physio:palce'] }).map((e) => e.value), ['physio:palce']);
  assert.ok(filterEntries(entries, { chip: 'fingers' }).every((e) => e.chip === 'fingers'));
});

test('najczęściej: liczy treningi z ostatnich miesięcy, bez ulubionych i nieistniejących', () => {
  const s = (date, names, items = []) => ({ id: date, date, exercises: names.map((name) => ({ name, sets: [] })), items });
  const sessions = [
    s('2026-12-01', ['No-hang – podnoszenie z listwy (obie ręce)', 'Martwy ciąg'], [{ text: '⏱ Max', tool: 'timer', preset: 'b-max' }]),
    s('2026-12-05', ['Martwy ciąg', 'Moje dziwne'], [{ text: 'Palce', physio: 'palce' }, { text: '⏱', tool: 'timer', preset: 'b-gone' }]),
    s('2026-12-08', ['Martwy ciąg'], [{ text: '⏱ Max', tool: 'timer', preset: 'b-max' }]),
    s('2025-01-01', ['Pompki', 'Pompki']),
    { ...s('2026-12-09', ['Martwy ciąg']), partOf: 'x' },
    s('2026-12-30', ['Dipy']),
  ];
  const entries = pickerEntries({ sessions, timerPresets: presets, tools: TOOLS, physio });
  const top = topEntries(entries, sessions, { today: '2026-12-24' });
  const deadlift = entries.find((e) => e.label === 'Martwy ciąg').value;
  assert.equal(top[0].value, deadlift);
  assert.equal(top[1].value, 'tool:timer:b-max');
  assert.ok(top.some((e) => e.value === 'lib:noHang_two'));
  assert.ok(top.some((e) => e.value === 'name:Moje dziwne'));
  assert.ok(!top.some((e) => /Pompki|Dipy/.test(e.label)));
  assert.ok(!top.some((e) => e.value.includes('b-gone')));
  const noFav = topEntries(entries, sessions, { today: '2026-12-24', favs: [deadlift], n: 2 });
  assert.equal(noFav.length, 2);
  assert.equal(noFav[0].value, 'tool:timer:b-max');
  assert.deepEqual(toggleFav(toggleFav([], 'a'), 'b'), ['a', 'b']);
  assert.deepEqual(toggleFav(['a', 'b'], 'a'), ['b']);
});
