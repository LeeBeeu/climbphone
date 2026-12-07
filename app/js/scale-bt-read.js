// Odczyt masy z wagi Bluetooth „AAA002” (Fitdays / iComon, m.in. Raven) przez Web Bluetooth.
// Waga tylko rozgłasza wynik w reklamie, więc potrzebny jest nasłuch reklam (device.watchAdvertisements).
// W Chrome na Androidzie wymaga to włączenia: chrome://flags → „Experimental Web Platform features”.
import { decodeAaa } from './scale-bt-calc.js';

// Dane producenta są widoczne tylko dla identyfikatorów firm podanych przy wyborze urządzenia,
// a waga AAA zmienia identyfikator (to klucz XOR) – prosimy więc o wszystkie.
let ALL_IDS = null;
const allCompanyIds = () => (ALL_IDS ||= Array.from({ length: 0x10000 }, (_, i) => i).filter((i) => i !== 0x004c));

export const btSupported = () => !!navigator.bluetooth;

/** Okno wyboru urządzenia Bluetooth z dostępem do danych producenta. */
export async function chooseDevice({ filters, optionalServices = [] } = {}) {
  const base = filters ? { filters, optionalServices } : { acceptAllDevices: true, optionalServices };
  try {
    return await navigator.bluetooth.requestDevice({ ...base, optionalManufacturerData: allCompanyIds() });
  } catch (e) {
    if (e.name !== 'TypeError' && e.name !== 'SecurityError') throw e;
    return navigator.bluetooth.requestDevice(base); // przeglądarka nie przyjęła listy firm
  }
}

/**
 * Nasłuch reklam wagi: onReading({ kg, final }) dla każdej nowej wartości, onRaw(companyId, bytes) dla każdego
 * pakietu danych producenta. Zwraca funkcję zatrzymującą. Rzuca błąd 'NO_WATCH', gdy przeglądarka nie ma nasłuchu.
 */
export async function watchScale(device, { onReading, onRaw }) {
  if (!device.watchAdvertisements) throw Object.assign(new Error('NO_WATCH'), { name: 'NO_WATCH' });
  const abort = new AbortController();
  let last = '';
  const handler = (ev) => {
    ev.manufacturerData.forEach((dv, company) => {
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      onRaw?.(company, bytes);
      const r = decodeAaa(company, bytes);
      if (r?.kind !== 'weight' || !r.kg) return;
      const key = `${r.kg}|${r.final}`;
      if (key === last) return;
      last = key;
      onReading?.(r);
    });
  };
  device.addEventListener('advertisementreceived', handler);
  await device.watchAdvertisements({ signal: abort.signal });
  return () => {
    abort.abort();
    device.removeEventListener('advertisementreceived', handler);
  };
}

export const NO_WATCH_TEXT = 'Chrome nie nasłuchuje wag Bluetooth. Wpisz w pasku adresu chrome://flags, włącz „Experimental Web Platform features” i uruchom Chrome ponownie.';
