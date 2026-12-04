// Testy szybkiego wpisu sesji MoonBoard. Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ascentsFromSession, sessionFromDraft, summaryText, triesOf } from '../app/js/moonboard-calc.js';
import { SYSTEMS } from '../app/js/grades.js';

const FONT = SYSTEMS.font.grades;
const draft = {
  date: '2026-12-04', setup: '2016', angle: 40, system: 'font',
  problems: [
    { name: 'Alpha', grade: '6B+', result: 'flash', tries: 3 },
    { name: 'Beta', grade: '7A', result: 'top', tries: 4 },
    { name: 'Gamma', grade: '7B', result: 'project', tries: 6 },
  ],
};

test('wynik → styl przejścia, flash zawsze 1 próba, projekt jako próba (GO)', () => {
  const a = ascentsFromSession(draft);
  assert.deepEqual(a.map((x) => [x.style, x.tries, x.project]), [['FL', 1, false], ['RP', 4, false], ['GO', 6, true]]);
  assert.equal(a[0].crag, 'MoonBoard');
  assert.equal(a[0].sector, '2016 40°');
  assert.equal(a[0].kind, 'boulder');
  assert.equal(a[0].date, '2026-12-04');
});

test('liczba prób: brak albo zero = null', () => {
  assert.equal(triesOf({ result: 'top', tries: '' }), null);
  assert.equal(triesOf({ result: 'top', tries: 0 }), null);
  assert.equal(triesOf({ result: 'project', tries: '2' }), 2);
});

test('ten sam problem przechodzony wcześniej = powtórzenie; projekt i inne ustawienie nie', () => {
  const existing = [
    { crag: 'MoonBoard', sector: '2016 40°', name: 'beta', kind: 'boulder', style: 'RP' },
    { crag: 'MoonBoard', sector: '2016 40°', name: 'Gamma', kind: 'boulder', style: 'GO' },
    { crag: 'MoonBoard', sector: '2019 40°', name: 'Alpha', kind: 'boulder', style: 'FL' },
  ];
  assert.deepEqual(ascentsFromSession(draft, existing).map((x) => x.repeat), [false, true, false]);
});

test('podsumowanie i trening w dzienniku', () => {
  assert.equal(summaryText(draft, FONT), 'MoonBoard 2016 40°: 3 problemy, 2 przejścia (1 flash), najtrudniejsze 7A, 11 prób');
  const s = sessionFromDraft(draft, { duration: '75', rpe: '8', note: ' dobra forma ', gradeOrder: FONT });
  assert.equal(s.type, 'Bouldering');
  assert.equal(s.duration, 75);
  assert.equal(s.rpe, 8);
  assert.deepEqual(s.moonboard, { setup: '2016', angle: 40 });
  assert.equal(s.notes.split('\n').slice(1).join('\n'),
    '• Alpha 6B+ – flash\n• Beta 7A – przejście, 4 próby\n• Gamma 7B – projekt, 6 prób\ndobra forma');
});
