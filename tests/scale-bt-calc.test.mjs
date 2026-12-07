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
