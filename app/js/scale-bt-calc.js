// Waga Bluetooth: odczyt bajtów z wagi (czyste funkcje, testy: tests/scale-bt-calc.test.mjs).
//
// Wagi z aplikacją Fitdays (producent iComon, sprzedawane m.in. jako Raven) nie mają opisanego protokołu.
// Najpierw tryb testowy zbiera surowe dane (pakiety z wagi), potem na ich podstawie dopisujemy dekoder.

/** Bajty jako tekst szesnastkowy, np. „ac 02 1e”. */
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');

/** Tekst szesnastkowy na bajty (ignoruje spacje i dwukropki). */
export function fromHex(text) {
  const clean = String(text).replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Krótka nazwa usługi/cechy: 16-bitowe UUID standardu Bluetooth skracamy do „0xffb0”. */
export function shortUuid(uuid) {
  const m = /^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/i.exec(uuid);
  return m ? `0x${m[1].toLowerCase()}` : uuid;
}

/**
 * Standardowa cecha „Weight Measurement” (0x2a9d, usługa Weight Scale 0x181d):
 * flagi, masa uint16 LE × 0,005 kg (albo × 0,01 lb). Zwraca kg albo null.
 */
export function parseWeightMeasurement(bytes) {
  if (bytes.length < 3) return null;
  const raw = bytes[1] | (bytes[2] << 8);
  if (raw === 0xffff) return null; // pomiar nieudany
  const kg = bytes[0] & 1 ? raw * 0.01 * 0.45359237 : raw * 0.005;
  return Math.round(kg * 100) / 100;
}

const DIVS = [10, 100, 20, 200];

/**
 * Gdzie w pakiecie może być masa `kg` (pomoc przy rozpoznawaniu protokołu):
 * liczby 16-bitowe (LE i BE) na każdej pozycji podzielone przez 10/100/20/200, z tolerancją 0,05 kg.
 * Zwraca [{ offset, endian: 'LE'|'BE', div }].
 */
export function weightCandidates(bytes, kg, tol = 0.05) {
  const out = [];
  if (!(kg > 0)) return out;
  for (let i = 0; i + 1 < bytes.length; i++) {
    const le = bytes[i] | (bytes[i + 1] << 8);
    const be = (bytes[i] << 8) | bytes[i + 1];
    for (const div of DIVS) {
      if (Math.abs(le / div - kg) <= tol) out.push({ offset: i, endian: 'LE', div });
      if (Math.abs(be / div - kg) <= tol) out.push({ offset: i, endian: 'BE', div });
    }
  }
  return out;
}

export const candidateText = (c) => `bajt ${c.offset}, ${c.endian}, ÷${c.div}`;
