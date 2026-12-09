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
 * Nasłuch reklam wagi: onReading({ kg, final }) dla każdej nowej wartości, onImpedance({ ohm }) dla ramki impedancji,
 * onRaw(companyId, bytes) dla każdego pakietu danych producenta. Zwraca funkcję zatrzymującą. Rzuca błąd 'NO_WATCH', gdy przeglądarka nie ma nasłuchu.
 */
export async function watchScale(device, { onReading, onRaw, onImpedance }) {
  if (!device.watchAdvertisements) throw Object.assign(new Error('NO_WATCH'), { name: 'NO_WATCH' });
  const abort = new AbortController();
  let last = '';
  const handler = (ev) => {
    ev.manufacturerData.forEach((dv, company) => {
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      onRaw?.(company, bytes);
      const r = decodeAaa(company, bytes);
      if (r?.kind === 'impedance') { onImpedance?.(r); return; } // przychodzi 1–2 s po wyniku końcowym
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

// Zapamiętana waga: Chrome trzyma zgodę na urządzenie, a navigator.bluetooth.getDevices() zwraca je bez okna wyboru
// (na Androidzie może wymagać flagi chrome://flags „Web Bluetooth new permissions backend”). Id trzymamy u siebie.
const SCALE_KEY = 'climbphone.scaleDevice';
export const rememberDevice = (device) => {
  try { localStorage.setItem(SCALE_KEY, JSON.stringify({ id: device.id, name: device.name || '' })); } catch { /* brak pamięci */ }
};
export const forgetDevice = () => { try { localStorage.removeItem(SCALE_KEY); } catch { /* brak pamięci */ } };
export function rememberedInfo() {
  try { return JSON.parse(localStorage.getItem(SCALE_KEY) || 'null'); } catch { return null; }
}
/** Zapamiętana waga bez okna wyboru albo null (brak zgody, brak getDevices, nic nie zapamiętano). */
export async function rememberedDevice() {
  const info = rememberedInfo();
  if (!info || !navigator.bluetooth?.getDevices) return null;
  try {
    const list = await navigator.bluetooth.getDevices();
    return list.find((d) => d.id === info.id) || null;
  } catch { return null; }
}

/**
 * Waga do nasłuchu: zapamiętana (bez okna wyboru), a gdy jej brak i `allowPick` – okno wyboru (wymaga dotknięcia
 * przycisku). Zwraca urządzenie albo null; anulowanie wyboru rzuca NotFoundError.
 */
export async function getScale({ allowPick = true } = {}) {
  const known = await rememberedDevice();
  if (known || !allowPick) return known;
  const device = await chooseDevice({ filters: [{ namePrefix: 'AAA' }] });
  rememberDevice(device);
  return device;
}

export const NO_WATCH_TEXT = 'Chrome nie nasłuchuje wag Bluetooth. Wpisz w pasku adresu chrome://flags, włącz „Experimental Web Platform features” i uruchom Chrome ponownie.';
