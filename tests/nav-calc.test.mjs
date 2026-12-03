// Testy nawigacji zakładek (przycisk Wstecz). Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabAction } from '../app/js/nav-calc.js';

test('ta sama zakładka – nic się nie dzieje', () => {
  assert.deepEqual(tabAction(1, 'dziennik', 'dziennik'), { type: 'none' });
  assert.deepEqual(tabAction(0, 'waga', 'waga'), { type: 'none' });
});

test('z ekranu głównego zakładka dokłada jeden krok', () => {
  assert.deepEqual(tabAction(0, 'waga', 'timer'), { type: 'push' });
});

test('między zakładkami – podmiana, bez nowych kroków', () => {
  assert.deepEqual(tabAction(1, 'timer', 'dziennik'), { type: 'replace' });
});

test('z podstrony – cofnięcie do poziomu zakładek', () => {
  assert.deepEqual(tabAction(2, 'biblioteka', 'plany'), { type: 'back', steps: 1 });
  assert.deepEqual(tabAction(3, 'ustawienia', 'timer'), { type: 'back', steps: 2 });
});

test('Waga – powrót na sam dół historii', () => {
  assert.deepEqual(tabAction(1, 'timer', 'waga'), { type: 'back', steps: 1 });
  assert.deepEqual(tabAction(3, 'pomoc', 'waga'), { type: 'back', steps: 3 });
});
