import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metricValue, metricEntries, hasFat, nearestPoint, rangeSummary } from '../app/js/weight-chart-calc.js';

test('wskaźniki z pomiaru', () => {
  const e = { weight_kg: 80, body_fat_pct: 25 };
  assert.equal(metricValue(e, 'weight'), 80);
  assert.equal(metricValue(e, 'fat'), 25);
  assert.equal(metricValue(e, 'fatkg'), 20);
  assert.equal(metricValue(e, 'lean'), 60);
  assert.equal(metricValue({ weight_kg: 80, body_fat_pct: null }, 'fat'), null);
});

test('pomiary wskaźnika – tylko te z wartością', () => {
  const list = [
    { measured_at: '2026-12-08T07:00', weight_kg: 82, body_fat_pct: null },
    { measured_at: '2026-12-09T07:00', weight_kg: 82.9, body_fat_pct: 25.2 },
  ];
  assert.deepEqual(metricEntries(list, 'fat'), [{ measured_at: '2026-12-09T07:00', weight_kg: 25.2 }]);
  assert.equal(metricEntries(list, 'weight').length, 2);
  assert.equal(hasFat(list), true);
  assert.equal(hasFat([list[0]]), false);
});

test('najbliższy punkt i podsumowanie zakresu', () => {
  const s = [{ day: 1, value: 83, trend: 83 }, { day: 5, value: 82, trend: 82.6 }, { day: 9, value: 82.4, trend: 82.4 }];
  assert.equal(nearestPoint(s, 6).day, 5);
  assert.equal(nearestPoint(s, 6, 8, 10).day, 9);
  assert.equal(nearestPoint(s, 6, 20, 30), null);
  const r = rangeSummary(s, 2, 10);
  assert.equal(r.n, 2);
  assert.equal(r.min, 82);
  assert.equal(r.max, 82.4);
  assert.ok(Math.abs(r.change - -0.2) < 1e-9);
  assert.equal(rangeSummary(s, 20, 30), null);
});
