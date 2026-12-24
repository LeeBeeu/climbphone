// Panel wyboru ćwiczeń do treningu: płaska lista pozycji, szukanie, filtry, najczęstsze i ulubione.
// Wartości (`value`) są te same co w dawnej liście rozwijanej Dziennika: lib:id, name:Nazwa, tool:timer[:preset],
// tool:proby, physio:id, __new – obsługuje je journal.js.
import { CATEGORIES } from './library-data.js';
import { fold, allExercises } from './library-calc.js';
import { journalPickerGroups } from './exercises.js';
import { exKey } from './load-calc.js';

// Filtry nad listą (★ i „Najczęstsze” są osobno, nad wynikami).
export const CHIPS = [
  { id: '', label: 'Wszystkie' },
  { id: 'fav', label: '★ Ulubione' },
  { id: 'timer', label: '⏱ Timer' },
  // Najczęściej potrzebne kategorie na początku paska (reszta po przewinięciu w bok).
  ...['fingers', 'strength', 'core', 'warmup', 'antagonist'].map((id) => CATEGORIES.find((c) => c.id === id)),
  ...CATEGORIES.filter((c) => !['fingers', 'strength', 'core', 'warmup', 'antagonist'].includes(c.id)),
].filter(Boolean).map((c) => (c.icon ? { id: c.id, label: `${c.icon} ${c.label}` } : c)).concat([
  { id: 'physio', label: '🩺 Fizjo' },
  { id: 'own', label: '✏️ Inne' },
]);

const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || '';

function libSub(e) {
  const how = e.kind !== 'sets' ? (e.kind === 'timer' ? 'z timerem' : 'bez serii')
    : e.sets.bodyweight ? 'masa ciała' : 'ciężar w kg';
  return [catLabel(e.cat), how, e.unilateral ? 'na rękę' : ''].filter(Boolean).join(' · ');
}

// Wszystkie pozycje: { value, label, sub, chip }. tools = TOOLS z journal-calc, physio = zestawy fizjo.
export function pickerEntries({ sessions = [], custom = [], timerPresets = [], tools = {}, physio = [] } = {}) {
  const out = [];
  const own = journalPickerGroups(sessions, custom)[0];
  if (own && own.label.startsWith('Z dziennika')) {
    for (const o of own.options) out.push({ value: o.value, label: o.label, sub: 'spoza biblioteki', chip: 'own' });
  }
  for (const e of allExercises(custom)) {
    out.push({ value: `lib:${e.id}`, label: e.name, sub: libSub(e), chip: e.cat, ...(e.id.startsWith('own-') ? { mine: true } : {}) });
  }
  out.push({ value: 'tool:timer', label: '⏱ Zwisy – dowolny protokół', sub: 'blok z timerem, odhaczy się po zapisie', chip: 'timer' });
  for (const p of timerPresets) {
    out.push({ value: `tool:timer:${p.id}`, label: `⏱ ${p.name}`, sub: 'blok z timerem, odhaczy się po zapisie', chip: 'timer' });
  }
  for (const [k, t] of Object.entries(tools)) {
    if (k !== 'timer') out.push({ value: `tool:${k}`, label: t.label, sub: 'zapisze się samo', chip: 'timer' });
  }
  for (const p of physio) out.push({ value: `physio:${p.id}`, label: `${p.icon} Fizjo: ${p.name}`, sub: 'zestaw ćwiczeń z prowadzeniem', chip: 'physio' });
  return out;
}

const squash = (s) => s.replace(/[^a-z0-9]/g, '');

// Szukanie bez polskich znaków i myślników („nohang”, „no hang” i „no-hang” znajdą to samo) + filtr.
export function filterEntries(entries, { q = '', chip = '', favs = [] } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if (chip === 'fav' ? !favs.includes(e.value) : chip && e.chip !== chip) return false;
    if (!words.length) return true;
    const key = fold(`${e.label} ${e.sub}`);
    const flat = squash(key);
    return words.every((w) => key.includes(w) || (squash(w) && flat.includes(squash(w))));
  });
}

// Wartość pozycji w wybieraku dla tego, co jest w treningu (do liczenia „najczęściej”).
function valuesOfSession(s, libByName) {
  const out = [];
  for (const ex of s.exercises || []) {
    const lib = libByName.get(exKey(ex.name));
    out.push(lib ? `lib:${lib.id}` : `name:${ex.name}`);
  }
  for (const it of s.items || []) {
    if (it.physio) out.push(`physio:${it.physio}`);
    else if (it.tool === 'timer' && it.preset) out.push(it.preset.startsWith('lib-') ? `lib:${it.preset.slice(4)}` : `tool:timer:${it.preset}`);
    else if (it.tool) out.push(`tool:${it.tool}`);
  }
  return out;
}

// Najczęściej wybierane w ostatnich `days` dniach (bez ulubionych – te są wyżej), tylko istniejące pozycje.
export function topEntries(entries, sessions, { today, days = 120, n = 5, favs = [] } = {}) {
  const from = today ? addDaysKey(today, -days) : '';
  const libByName = new Map();
  for (const e of entries) if (e.value.startsWith('lib:')) libByName.set(exKey(e.label), { id: e.value.slice(4) });
  const count = new Map();
  const last = new Map();
  for (const s of sessions) {
    if (s.partOf || (from && s.date < from) || (today && s.date > today)) continue;
    for (const v of new Set(valuesOfSession(s, libByName))) {
      count.set(v, (count.get(v) || 0) + 1);
      if (!last.has(v) || s.date > last.get(v)) last.set(v, s.date);
    }
  }
  const byValue = new Map(entries.map((e) => [e.value, e]));
  return [...count.keys()]
    .filter((v) => byValue.has(v) && !favs.includes(v))
    .sort((a, b) => count.get(b) - count.get(a) || last.get(b).localeCompare(last.get(a)))
    .slice(0, n)
    .map((v) => byValue.get(v));
}

function addDaysKey(key, d) {
  const t = new Date(`${key}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
}

// Gwiazdka: dodaje albo usuwa z ulubionych (kolejność dodania).
export const toggleFav = (favs = [], value) => (favs.includes(value) ? favs.filter((v) => v !== value) : [...favs, value]);
