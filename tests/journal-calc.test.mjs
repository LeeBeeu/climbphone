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
