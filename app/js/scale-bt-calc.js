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

// ---------- Wagi „AAA002” (Fitdays / iComon, m.in. Raven) ----------
// Waga nie przyjmuje połączeń – wynik rozgłasza w reklamie Bluetooth (dane producenta).
// Bajty (bez 2 bajtów identyfikatora firmy): 0–5 adres wagi odwrotnie, 6–11 dane XOR starszy bajt identyfikatora.
// Po odkodowaniu p[0..5]: p[0..3] liczba 32-bit BE (bit 31 = wynik końcowy, bity 0–17 = gramy), p[4] typ
// (0xAD masa, 0xA6 impedancja), p[5] suma kontrolna: (p0+…+p4) & 0x1f. Opis wg openScale (AAAxHandler).

export const AAA_NAMES = ['AAA002', 'AAA007', 'AAA013', 'AAA07A'];

/**
 * Odkoduj dane producenta wagi AAA: { kind: 'weight', kg, final } | { kind: 'impedance', raw, low, bytes } | null.
 * Układ ramki impedancji nie jest opisany – zwracamy surowe liczby (raw = p0..p3 BE, low = 18 młodszych bitów),
 * żeby rozpoznać go z pomiarów porównanych z Fitdays.
 */
export function decodeAaa(companyId, bytes) {
  if (!bytes || bytes.length < 12) return null;
  const key = (companyId >> 8) & 0xff;
  const p = Array.from({ length: 6 }, (_, i) => bytes[6 + i] ^ key);
  const sum = p[0] + p[1] + p[2] + p[3] + p[4];
  if ((sum & 0x1f) !== (p[5] & 0x1f)) return null;
  if (p[4] === 0xa6) {
    const raw = ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
    // Pomiary z wagi: p0–p1 = 0x020c / 0x0208 → 524 / 520 Ω (typowy zakres stopa–stopa), p2–p3 = 00 02.
    return { kind: 'impedance', ohm: (p[0] << 8) | p[1], raw, low: raw & 0x3ffff, bytes: p.slice(0, 4) };
  }
  if (p[4] !== 0xad) return null;
  const grams = ((p[1] & 0x03) << 16) | (p[2] << 8) | p[3];
  return { kind: 'weight', kg: Math.round(grams / 100) / 10, final: (p[0] & 0x80) !== 0 };
}

/** Pakiet wagi AAA o podanej masie – do testów. */
export function encodeAaa(companyId, kg, final = true) {
  const key = (companyId >> 8) & 0xff;
  const g = Math.round(kg * 1000);
  const p = [(final ? 0x80 : 0) | 0x11, (g >> 16) & 0x03, (g >> 8) & 0xff, g & 0xff, 0xad];
  p.push((p.reduce((a, b) => a + b, 0) & 0x1f) | 0x40);
  return new Uint8Array([0x11, 0x22, 0x33, 0x44, 0x55, 0x66, ...p.map((b) => b ^ key)]);
}

// ---------- Ważenie z obciążeniem (chwytotablica) ----------

/** Ostatni dzisiejszy pomiar wagi [kg] albo null (`measured_at` w czasie lokalnym 'RRRR-MM-DDTHH:MM…'). */
export function todayWeight(entries, todayKey) {
  const today = (entries || []).filter((e) => String(e.measured_at).slice(0, 10) === todayKey && e.weight_kg > 0);
  if (!today.length) return null;
  return today.reduce((a, b) => (String(b.measured_at) > String(a.measured_at) ? b : a)).weight_kg;
}

/** Dociążenie [kg] z ważenia: masa z obciążeniem − masa ciała, zaokrąglone do 0,1 kg. */
export const addedFromScale = (totalKg, bodyKg) => Math.round((totalKg - bodyKg) * 10) / 10;
