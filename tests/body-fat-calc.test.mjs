import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyFat } from '../app/js/body-fat-calc.js';

test('% tłuszczu zgodny z Fitdays (±0,5 pp)', () => {
  // Porównania z Fitdays: 179 cm, 82,9 kg, 521 Ω → 25,2 %, FFM 62,0; 170 cm, 82,8 kg, ok. 522 Ω → 28,8 %, FFM 59,0.
  const a = bodyFat({ kg: 82.9, ohm: 521, heightCm: 179 });
  assert.ok(Math.abs(a.fatPct - 25.2) <= 0.5, `${a.fatPct}`);
  assert.ok(Math.abs(a.ffm - 62.0) <= 0.4);
  const b = bodyFat({ kg: 82.8, ohm: 522, heightCm: 170 });
  assert.ok(Math.abs(b.fatPct - 28.8) <= 0.5, `${b.fatPct}`);
});

test('większa impedancja = więcej tłuszczu', () => {
  assert.ok(bodyFat({ kg: 80, ohm: 600, heightCm: 179 }).fatPct > bodyFat({ kg: 80, ohm: 500, heightCm: 179 }).fatPct);
});

test('brak wzrostu albo dziwna impedancja → null', () => {
  assert.equal(bodyFat({ kg: 80, ohm: 520, heightCm: null }), null);
  assert.equal(bodyFat({ kg: 80, ohm: 2, heightCm: 179 }), null);
  assert.equal(bodyFat({ kg: 80, ohm: 0xffff, heightCm: 179 }), null);
});
