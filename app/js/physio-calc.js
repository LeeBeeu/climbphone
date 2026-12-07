// Fizjo: dawkowanie, kroki trybu „Ćwicz ze mną”, tracker dni. Czyste funkcje (testy: tests/physio-calc.test.mjs).
//
// Wpis w stanie: physioLogs: [{ id, date, person, setId, created }] – jeden na osobę, zestaw i dzień.
// Osoby: settings.physioPeople: [{ id, name }].

import { plural } from './ui.js';

const REST_SIDE = 5;   // zmiana strony
const REST_SET = 10;   // między seriami
const REST_NEXT = 15;  // przed następnym ćwiczeniem
const SEC_PER_REP = 3;

export const DEFAULT_PEOPLE = [{ id: 'p1', name: 'Ja' }];
export const peopleOf = (settings) => (settings?.physioPeople?.length ? settings.physioPeople : DEFAULT_PEOPLE);

const sideWord = (side) => (side === 'ręka' ? 'rękę' : 'nogę');

/** Dawkowanie słownie, np. „3 × 30 s · każda noga”, „3 × 15 powt.”, „1 min + 1 min”. */
export function doseText(ex) {
  const d = ex.dose;
  const each = ex.side ? ` · każda ${ex.side}` : '';
  if (d.hold) return `${d.sets} × ${d.hold} s${each}`;
  if (d.reps) return `${d.sets} × ${d.reps} powt.${each}`;
  if (d.parts) return d.parts.map((p) => fmtShort(p.secs)).join(' + ');
  return '';
}

const fmtShort = (s) => (s % 60 === 0 ? `${s / 60} min` : `${s} s`);

/**
 * Kroki prowadzenia. Krok: { kind: 'hold'|'reps'|'time'|'rest', exId, secs?, reps?, set?, sets?, side?, label? }.
 * Odpoczynek ('rest') ma exId następnego ćwiczenia (podgląd) i etykietę.
 */
export function buildSteps(exIds, EX) {
  const steps = [];
  const rest = (secs, label, exId) => steps.push({ kind: 'rest', secs, label, exId });
  exIds.forEach((id, ei) => {
    const ex = EX[id];
    if (!ex) return;
    if (ei > 0) rest(REST_NEXT, 'Następne ćwiczenie', id);
    const d = ex.dose;
    if (d.parts) {
      d.parts.forEach((p) => steps.push({ kind: 'time', exId: id, secs: p.secs, label: p.label }));
      return;
    }
    const note = ex.sideNote ? ` ${ex.sideNote}` : '';
    const sides = ex.side ? [`lewa ${ex.side}${note}`, `prawa ${ex.side}${note}`] : [null];
    for (let set = 1; set <= d.sets; set++) {
      sides.forEach((side, si) => {
        // Na każdą stronę: zmiana strony jest odpoczynkiem drugiej strony – wystarczy krótka przerwa.
        if (ex.side && (si > 0 || set > 1)) rest(REST_SIDE, `Zmień ${sideWord(ex.side)}`, id);
        else if (set > 1) rest(REST_SET, 'Odpocznij', id);
        steps.push(d.hold
          ? { kind: 'hold', exId: id, secs: d.hold, set, sets: d.sets, side }
          : { kind: 'reps', exId: id, reps: d.reps, set, sets: d.sets, side });
      });
    }
  });
  return steps;
}

/** Szacowany czas zestawu w minutach (zaokrąglony w górę). */
export function estimateMinutes(exIds, EX) {
  const secs = buildSteps(exIds, EX).reduce((t, s) => t + (s.secs || 0) + (s.reps ? s.reps * SEC_PER_REP : 0), 0);
  return Math.max(1, Math.ceil(secs / 60));
}

/** Opis kroku dla ekranu prowadzenia, np. „Seria 2/3 · prawa noga”. */
export function stepCaption(step) {
  if (step.kind === 'time' || step.kind === 'rest') return step.label || '';
  return [`Seria ${step.set}/${step.sets}`, step.side].filter(Boolean).join(' · ');
}

export const repsText = (n) => `${n} ${plural(n, 'powtórzenie', 'powtórzenia', 'powtórzeń')}`;

// ---------- Daty i tracker ----------

const toDate = (key) => new Date(`${key}T12:00:00Z`);
const toKey = (d) => d.toISOString().slice(0, 10);
export const addDays = (key, n) => { const d = toDate(key); d.setUTCDate(d.getUTCDate() + n); return toKey(d); };
/** Poniedziałek tygodnia, w którym jest dzień `key`. */
export const mondayOf = (key) => addDays(key, -((toDate(key).getUTCDay() + 6) % 7));

const doneSet = (logs, person, setId) =>
  new Set(logs.filter((l) => l.person === person && l.setId === setId).map((l) => l.date));

/** Siatka ostatnich `weeks` tygodni (pon–nd), ostatni = bieżący: [{ monday, days: [{ key, done, future, today }] }]. */
export function weekGrid(logs, person, setId, todayKey, weeks = 4) {
  const done = doneSet(logs, person, setId);
  const lastMon = mondayOf(todayKey);
  return Array.from({ length: weeks }, (_, w) => {
    const monday = addDays(lastMon, -7 * (weeks - 1 - w));
    const days = Array.from({ length: 7 }, (__, i) => {
      const key = addDays(monday, i);
      return { key, done: done.has(key), future: key > todayKey, today: key === todayKey };
    });
    return { monday, days, count: days.filter((d) => d.done).length };
  });
}

/** Ile dni w bieżącym tygodniu zrobione. */
export const weekCount = (logs, person, setId, todayKey) => weekGrid(logs, person, setId, todayKey, 1)[0].count;

/** Seria dni pod rząd (do dziś albo do wczoraj, jeśli dziś jeszcze nie zrobione). */
export function streak(logs, person, setId, todayKey) {
  const done = doneSet(logs, person, setId);
  let key = done.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let n = 0;
  while (done.has(key)) { n++; key = addDays(key, -1); }
  return n;
}

export const findLog = (logs, person, setId, date) =>
  logs.find((l) => l.person === person && l.setId === setId && l.date === date) || null;

/** Dzień zrobiony / niezrobiony: zwraca nową listę wpisów. */
export function toggleDay(logs, { person, setId, date }, idFn, now = Date.now()) {
  const hit = findLog(logs, person, setId, date);
  if (hit) return logs.filter((l) => l !== hit);
  return [...logs, { id: idFn(), date, person, setId, created: now }];
}

/** Oznacz jako zrobione (bez cofania – po ukończeniu prowadzenia). */
export function markDone(logs, entry, idFn, now = Date.now()) {
  return findLog(logs, entry.person, entry.setId, entry.date) ? logs : toggleDay(logs, entry, idFn, now);
}

/**
 * Zestaw fizjo zaplanowany jako punkt treningu (pozycja { physio: setId, done: false }) w treningu z dnia `date`:
 * odhacza go (najnowszy trening). Zmienia listę w miejscu; zwraca odhaczony trening albo null.
 */
export function tickPhysioItem(sessions, setId, date) {
  const target = sessions
    .filter((x) => x.date === date && (x.items || []).some((it) => it.physio === setId && it.done === false))
    .sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  if (!target) return null;
  target.items.find((it) => it.physio === setId && it.done === false).done = true;
  return target;
}

// ---------- Przypomnienia ----------
// settings.physioReminders: { [setId]: { time: 'HH:MM' } } – baner w aplikacji od tej godziny do północy,
// gdy któraś osoba nie zrobiła dziś zestawu. Powiadomienie daje wydarzenie w kalendarzu telefonu (plik .ics albo link).

/** Zestawy z przypomnieniem, którego czas już minął, i osoby, które dziś ich nie zrobiły: [{ setId, time, missing: [osoba] }]. */
export function remindersDue(reminders, logs, people, todayKey, nowHHMM) {
  return Object.entries(reminders || {})
    .filter(([, r]) => r?.time && nowHHMM >= r.time)
    .map(([setId, r]) => ({ setId, time: r.time, missing: people.filter((p) => !findLog(logs, p.id, setId, todayKey)) }))
    .filter((x) => x.missing.length);
}

const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

// Zawijanie linii .ics co 75 bajtów (UTF-8), kontynuacja od spacji.
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ''; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * Codzienne wydarzenie kalendarza (iCalendar) z powiadomieniem o czasie rozpoczęcia.
 * Czas „pływający” (bez strefy) = czas lokalny telefonu.
 */
export function reminderIcs({ setId, title, time, startDate, url, minutes = 20, stamp = new Date() }) {
  const dt = `${startDate.replaceAll('-', '')}T${time.replace(':', '')}00`;
  const st = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClimbPhone//Fizjo//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:climbphone-fizjo-${setId}@climbphone`,
    `DTSTAMP:${st}`,
    `DTSTART:${dt}`,
    `DURATION:PT${minutes}M`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${icsText(title)}`,
    `DESCRIPTION:${icsText(`Ćwicz ze mną: ${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Link „dodaj wydarzenie” do Kalendarza Google (codziennie, od startDate o time). */
export function googleCalendarUrl({ title, time, startDate, url, minutes = 20 }) {
  const start = `${startDate.replaceAll('-', '')}T${time.replace(':', '')}00`;
  const endMin = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes;
  const endDate = endMin >= 24 * 60 ? addDays(startDate, 1) : startDate;
  const end = `${endDate.replaceAll('-', '')}T${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}${String(endMin % 60).padStart(2, '0')}00`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${start}/${end}`, details: `Ćwicz ze mną: ${url}`, recur: 'RRULE:FREQ=DAILY' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
