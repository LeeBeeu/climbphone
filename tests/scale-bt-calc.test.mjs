// Testy wagi Bluetooth. Uruchom: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toHex, fromHex, shortUuid, parseWeightMeasurement, weightCandidates } from '../app/js/scale-bt-calc.js';

test('hex w obie strony i krótkie UUID', () => {
  assert.equal(toHex(fromHex('AC:02 1e')), 'ac 02 1e');
  assert.equal(shortUuid('0000ffb2-0000-1000-8000-00805f9b34fb'), '0xffb2');
  assert.equal(shortUuid('abc'), 'abc');
});

test('standardowa cecha Weight Measurement (0x2a9d)', () => {
  // 72,4 kg / 0,005 = 14480 = 0x3890
  assert.equal(parseWeightMeasurement(fromHex('00 90 38')), 72.4);
  assert.equal(parseWeightMeasurement(fromHex('00 ff ff')), null);
});

test('szukanie masy w pakiecie', () => {
  // 72,4 kg × 100 = 7240 = 0x1c48 (BE na pozycji 3), × 10 = 724 = 0x02d4 (LE na pozycji 6)
  const c = weightCandidates(fromHex('ac 02 00 1c 48 00 d4 02'), 72.4);
  assert.ok(c.some((x) => x.offset === 3 && x.endian === 'BE' && x.div === 100));
  assert.ok(c.some((x) => x.offset === 6 && x.endian === 'LE' && x.div === 10));
  assert.deepEqual(weightCandidates(fromHex('00 00'), 0), []);
});

test('waga AAA002: odkodowanie masy z reklamy (XOR, suma kontrolna, wynik końcowy)', async () => {
  const { decodeAaa, encodeAaa } = await import('../app/js/scale-bt-calc.js');
  assert.deepEqual(decodeAaa(0xa7c1, encodeAaa(0xa7c1, 85.05)), { kind: 'weight', kg: 85.1, final: true });
  assert.deepEqual(decodeAaa(0x3e00, encodeAaa(0x3e00, 84.2, false)), { kind: 'weight', kg: 84.2, final: false });
  const bad = encodeAaa(0xa7c1, 85);
  bad[9] ^= 0x01; // zepsuta masa → zła suma kontrolna
  assert.equal(decodeAaa(0xa7c1, bad), null);
  assert.equal(decodeAaa(0xa7c1, new Uint8Array(5)), null);
});

test('ważenie z obciążeniem: dzisiejsza masa i dociążenie', async () => {
  const { todayWeight, addedFromScale } = await import('../app/js/scale-bt-calc.js');
  const entries = [
    { measured_at: '2026-12-06T07:00:00', weight_kg: 86 },
    { measured_at: '2026-12-07T07:10:00', weight_kg: 85.2 },
    { measured_at: '2026-12-07T18:30:00', weight_kg: 85.6 },
  ];
  assert.equal(todayWeight(entries, '2026-12-07'), 85.6);
  assert.equal(todayWeight(entries, '2026-12-08'), null);
  assert.equal(addedFromScale(98.15, 85.6), 12.6);
  assert.equal(addedFromScale(85.6, 85.6), 0);
});

test('waga AAA002: ramka impedancji – surowe liczby', async () => {
  const { decodeAaa } = await import('../app/js/scale-bt-calc.js');
  const key = 0x77;
  const p = [0x00, 0x00, 0x13, 0x88, 0xa6]; // 5000
  p.push((p.reduce((a, b) => a + b, 0) & 0x1f));
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, ...p.map((b) => b ^ key)]);
  const r = decodeAaa(0x7713, bytes);
  assert.equal(r.kind, 'impedance');
  assert.equal(r.raw, 5000);
  assert.equal(r.low, 5000);
});

test('waga AAA002: impedancja w omach = p0–p1 (ramka z prawdziwej wagi)', async () => {
  const { decodeAaa, fromHex } = await import('../app/js/scale-bt-calc.js');
  const mac = '11 22 33 44 55 66 ';
  const a = decodeAaa(0xa0ac, fromHex(mac + 'a2 ac a0 a2 06 b6')); // p = 02 0c 00 02 a6 16
  assert.equal(a.kind, 'impedance');
  assert.equal(a.ohm, 524);
  assert.equal(decodeAaa(0xa0ac, fromHex(mac + 'a2 a8 a0 a2 06 b2')).ohm, 520);
});
