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

test('ekran Dziś: liczby tygodnia i główny przycisk', async () => {
  const { planDaysTotal, weekTotals, todayHero } = await import('../app/js/today-calc.js');
  const prog = (s) => ({ done: (s.items || []).filter((x) => x.done).length, total: (s.items || []).length });
  assert.deepEqual(planDaysTotal([{ days: [{ done: 2, total: 2 }, { done: 1, total: 3 }] }, { days: [{ done: 1, total: 1 }] }]), { done: 2, total: 3 });
  const sessions = [
    { date: '2026-12-14', duration: 90 },
    { date: '2026-12-15', duration: 60, items: [{ done: false }, { done: true }] },
    { date: '2026-12-15', duration: 30, items: [{ done: false }] }, // nic nie odhaczone – nie liczy się
    { date: '2026-12-13', duration: 45 }, // poprzedni tydzień
    { date: '2026-12-16', duration: 45 }, // zaplanowany
  ];
  assert.deepEqual(weekTotals(sessions, '2026-12-14', '2026-12-15', prog), { count: 2, minutes: 150 });
  const planStatus = [{ name: 'Zima', days: [{ name: 'Sesja A', done: 2, total: 2 }, { name: 'Sesja B', done: 0, total: 3 }] }];
  assert.equal(todayHero({ nextSession: { title: 'Ścianka', date: '2026-12-15', items: [{ done: true }, { done: false }] } }, '2026-12-15', prog).sub, '1 z 2 pozycji');
  assert.equal(todayHero({ sessions, planStatus }, '2026-12-15', prog).kind, 'journal');
  const h = todayHero({ sessions: [], planStatus }, '2026-12-15', prog);
  assert.deepEqual([h.kind, h.title, h.sub], ['plan', 'Sesja B', 'Zima · 3 do zrobienia']);
  assert.equal(todayHero({ sessions: [], planStatus: [] }, '2026-12-15', prog).kind, 'none');
});
