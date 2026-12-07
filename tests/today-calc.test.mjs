// Testy ekranu „Dziś”. Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekPlanStatus, planActiveIn } from '../app/js/today-calc.js';

const plan = {
  id: 'p', name: 'Zima', startWeek: '2026-W49', length: 2,
  days: [{ name: 'Sesja A', items: ['Zwisy', 'Bouldering'] }, { name: 'Sesja B', items: ['Kampus'] }, { name: 'Pusta', items: [] }],
  pool: ['2× Bieganie'],
};

test('plan obowiązuje tylko w swoich tygodniach', () => {
  assert.equal(planActiveIn(plan, '2026-W50'), true);
  assert.equal(planActiveIn(plan, '2026-W51'), false);
  assert.equal(planActiveIn({ days: [] }, '2030-W01'), true);
});

test('postęp tygodnia dzień po dniu i pula', () => {
  const checks = { 'p|2026-W50': { '0:Zwisy': true, '0:Bouldering': true, 'pool:2× Bieganie': true } };
  const [s] = weekPlanStatus([plan], checks, '2026-W50');
  assert.deepEqual(s.days, [{ name: 'Sesja A', total: 2, done: 2 }, { name: 'Sesja B', total: 1, done: 0 }]);
  assert.deepEqual(s.pool, { total: 2, done: 1 });
  assert.deepEqual(weekPlanStatus([plan], checks, '2026-W52'), []);
});
