import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearsOf, monthsWithData, monthTrendChange, devLevel, spanText } from '../app/js/weight-list-calc.js';

test('lata i miesiące z pomiarami', () => {
  const keys = ['2026-11-30', '2025-01-02', '2026-10-05', '2026-11-01'];
  assert.deepEqual(yearsOf(keys), ['2025', '2026']);
  assert.deepEqual([...monthsWithData(keys, '2026')].sort(), ['10', '11']);
});

test('zmiana trendu w miesiącu', () => {
  const s = [{ date: '2026-10-29', trend: 81.0 }, { date: '2026-11-03', trend: 81.0 }, { date: '2026-11-30', trend: 83.0 }];
  const c = monthTrendChange(s, '2026-11');
  assert.ok(Math.abs(c.kg - 2) < 1e-9);
  assert.ok(Math.abs(c.pct - 2.469) < 0.01);
  assert.equal(monthTrendChange(s, '2026-12'), null);
  assert.equal(monthTrendChange(s, '2026-10').kg, 0); // pierwszy miesiąc – od pierwszego trendu
});

test('kolor dnia wg odchylenia od trendu', () => {
  assert.equal(devLevel(80.4, 80.8), 'low');
  assert.equal(devLevel(82.9, 83.0), 'near');
  assert.equal(devLevel(83.5, 83.0), 'high');
});

test('czas prowadzenia pomiarów', () => {
  assert.equal(spanText('2018-12-03', '2026-12-11'), '8 lat, 0 miesięcy, 8 dni');
  assert.equal(spanText('2026-01-31', '2026-03-01'), '0 lat, 1 miesiąc, 1 dzień');
  assert.equal(spanText('2024-05-10', '2026-08-12'), '2 lata, 3 miesiące, 2 dni');
});
