import { getState, update, uid } from './store.js';
import { esc, toast, today, fmtDate, fmtDateLong, monthLabel, fmtMinutes, startOfWeek, parseDate } from './ui.js';
import {
  monthGrid, weekDays, shiftMonth, sessionsByDate, weekStatus, planWeekPct, STATUS_LABELS,
} from './calendar-calc.js';
import { weekKeyOf, shiftWeek } from './plan-calc.js';
import { fmtAdded, fmtSets, bodyWeightOn, effortOptions } from './load-calc.js';
import {
  exerciseCatalog, lastExercise, cleanExercises, exPct, fmtExSets, bestExSet, exKey, journalPickerGroups,
  checklistStatus, performedSessions, cleanItems, isPlanned, syncPlanChecks, sessionStatus, entryOrder, nextOrd, moveEntry,
} from './exercises.js';

const STATUS_TEXT = { planned: 'zaplanowany', done: 'zrobiony', partial: 'częściowo odhaczony', todo: 'nieodhaczony' };
import { findExercise, journalExerciseFrom, allExercises, timerPresetFrom } from './library-calc.js';
import { BUILTIN as TIMER_BUILTIN, selectTimerPreset } from './timer.js';
import { planSources, journalFromPlan } from './session-calc.js';
import { SETS as PHYSIO_SETS, setById as physioSet } from './physio-data.js';
import {
  ascentsByDate, ascentsSummary, topSessions, partsOf, TOOLS, itemTool, sessionTool, attachTargets, openItemsFor,
  attachSession, detachSession, ascItemText, syncSessionAscents, timerItem,
} from './journal-calc.js';

// Protokoły timera do wyboru przy bloku zwisów (wbudowane i własne).
const timerPresets = () => [...TIMER_BUILTIN, ...getState().timerPresets.filter((p) => !TIMER_BUILTIN.some((b) => b.id === p.id))];

// ▶ Timer przy bloku zwisów: wybiera zapisany protokół (z biblioteki – tworzy go, jak „Uruchom w timerze”).
function runTimerFor(item) {
  const id = item?.preset;
  if (id && !timerPresets().some((p) => p.id === id) && id.startsWith('lib-')) {
    const st = getState();
    const preset = timerPresetFrom(findExercise(id.slice(4), st.customExercises) || {});
    if (preset) update((s) => { s.timerPresets.push(preset); });
  }
  if (id) selectTimerPreset(id);
  location.hash = '#/timer';
}
import { gradeIndex, SYSTEMS, STYLES } from './grades.js';

// Przejścia z logbooka przy treningu z tego samego dnia (jedna linia na dzień, przy najnowszym treningu).
const ascentRank = (a) => gradeIndex(a.system, a.grade);
// Przejścia wpisane jako pozycje treningu widać już na jego liście – tu tylko pozostałe.
function ascentsLine(all) {
  const list = (all || []).filter((a) => !a.session);
  return list.length
    ? `<div class="item-sub">🧗 Przejścia (${list.length}): <a href="#/przejscia">${esc(ascentsSummary(list, ascentRank))}</a></div>` : '';
}

// Obciążenie zapisane z timera: „+5 kg · 106% MC (MC 80,8 kg)”.
function hangLoadHtml(l) {
  if (!l) return '';
  const pct = l.pct_bw ? ` · <strong>${l.pct_bw}% MC</strong> <small>(MC ${String(l.body_weight_kg).replace('.', ',')} kg)</small>` : '';
  return `<div class="item-sub">🏋️ ${fmtAdded(l.added_kg)}${pct}</div>`;
}

// Ćwiczenia poza timerem: „💪 Podciąganie: 2×5 +20 kg, 1×4 +20 kg · 125% MC”.
// Ćwiczenia i pozycje bez serii we wpisie. Gdy coś czeka na odhaczenie (albo trening jest zaplanowany),
// każda linia ma pole do odhaczenia prosto z listy.
function exercisesHtml(s, checkable, parts = []) {
  const box = (kind, i, done) => (checkable
    ? `<input type="checkbox" class="jl-check" data-tick="${s.id}|${kind}|${i}" ${done ? 'checked' : ''} aria-label="Zrobione">` : '');
  const exLine = (x, i) => {
    const best = x.bodyweight ? bestExSet(x.sets) : null;
    const pct = best && s.body_weight_kg && x.done !== false ? ` · <strong>${exPct(s.body_weight_kg, best.added_kg)}% MC</strong>` : '';
    return `<label class="item-sub jl-line ${x.done === false ? 'open' : ''}">${box('ex', i, x.done !== false)}<span>💪 ${esc(x.name)}: ${esc(fmtExSets(x))}${pct}</span></label>`;
  };
  const itLine = (x, i) => {
    const line = `<label class="item-sub jl-line ${x.done === false ? 'open' : ''}">${box('it', i, x.done !== false)}<span>${checkable ? '' : (x.done === false ? '○ ' : '✓ ')}${esc(x.text)}</span></label>`;
    // Zestaw fizjo do zrobienia: od razu „Ćwicz ze mną” (po skończeniu odhaczy się sam).
    if (x.physio && x.done === false && physioSet(x.physio)) {
      return `<div class="jl-row">${line}<a class="btn small" href="#/fizjo?zestaw=${esc(x.physio)}&cw=1">▶ Ćwicz</a></div>`;
    }
    // Sesja dołączona (timer, próby…) pod swoją pozycją.
    const part = x.part && parts.find((c) => c.id === x.part);
    if (part) return line + partHtml(part);
    // Pozycja czeka na sesję z narzędzia (dziś): od razu przycisk, zapis z timera odhaczy ją sam.
    const tool = x.done === false && s.date === today() ? itemTool(x) : null;
    if (tool === 'timer') return `<div class="jl-row">${line}<button type="button" class="btn small" data-runtimer="${s.id}|${i}">${TOOLS.timer.button}</button></div>`;
    return tool ? `<div class="jl-row">${line}<a class="btn small" href="${TOOLS[tool].href}">${TOOLS[tool].button}</a></div>` : line;
  };
  const linked = new Set((s.items || []).map((x) => x.part).filter(Boolean));
  return entryOrder(s.exercises, s.items)
    .map((e) => (e.kind === 'ex' ? exLine(s.exercises[e.i], e.i) : itLine(s.items[e.i], e.i))).join('')
    + parts.filter((c) => !linked.has(c.id)).map(partHtml).join('');
}

const kgText = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

// Sesja dołączona do treningu: „↳ Chwytotablica · 14 min – Max Hangs: 5×1 +10 kg … Odłącz”.
function partHtml(c) {
  const detail = c.hang_sets?.length ? `${c.preset_name ? `${c.preset_name}: ` : ''}${fmtSets(c.hang_sets)}` : (c.notes || '').split('\n')[0];
  return `<div class="item-sub part-sub">↳ ${esc(c.type || 'Trening')} · ${fmtMinutes(Number(c.duration) || 0)}${detail ? ` – ${esc(detail)}` : ''}
    <button type="button" class="link" data-detach="${esc(c.id)}">Odłącz</button></div>${hangLoadHtml(c.hang_load)}`;
}

// Masa ciała w dniu treningu (MC-50): trend z zakładki Waga, a bez pomiarów – masa wpisana w timerze.
function bodyWeightAt(date) {
  const st = getState();
  return bodyWeightOn(st.weightEntries, st.settings, date, st.settings.hang_body_weight_kg);
}

export const SESSION_TYPES = [
  'Bouldering',
  'Wspinanie z liną',
  'Skały',
  'Chwytotablica',
  'Kampus',
  'Wytrzymałość / ARC',
  'Siła / ogólnorozwojówka',
  'Mobilność / rozciąganie',
  'Inne',
];

let formOpen = false;
let editingId = null;
let draftEx = []; // ćwiczenia w otwartym formularzu: [{ name, bodyweight, done, sets: [{ reps, added_kg }] }]
let draftItems = []; // pozycje bez serii (na ścianie, timer, czas): [{ text, done }]
let pendingType = null;  // rodzaj treningu podpowiedziany z biblioteki
let pendingNotes = '';   // notatka podpowiedziana z biblioteki (np. lista ćwiczeń treningu bez serii)
let draftFields = null;  // pola formularza zapisane w szkicu (data, rodzaj, czas, RPE, notatki)

// Widok: lista albo kalendarz (miesiąc / tydzień).
let jmode = 'list';
let calScope = 'month';
let cal = { year: Number(today().slice(0, 4)), month: Number(today().slice(5, 7)) };
let calWeek = weekKeyOf(today());
let selDay = null;
let attachFor = null;    // id sesji, dla której otwarto „Dołącz do treningu”
let attachTarget = null; // wybrany trening docelowy
let ascDraft = null; // otwarty panel „Dodaj drogę / boulder”: { kind, grade, style, name, crag }
let physioCta = null; // id treningu zapisanego przed chwilą – pod nim propozycja ćwiczeń fizjo

// Kolor rodzaju treningu w kalendarzu (kolejność jak SESSION_TYPES; własne rodzaje – szary).
const TYPE_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#e11d48', '#a855f7', '#14b8a6', '#eab308', '#ec4899', '#94a3b8'];
const typeColor = (type) => TYPE_COLORS[SESSION_TYPES.indexOf(type)] || '#94a3b8';

// Szkic niezapisanego treningu (NF-05): przywracany po ponownym otwarciu aplikacji, do doby.
const DRAFT_KEY = 'climbphone.draft';
const DRAFT_MAX_MS = 24 * 60 * 60 * 1000;
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* brak pamięci */ } };

// Otwiera formularz nowego treningu z ćwiczeniami (np. „Dodaj do dziennika” w bibliotece) – przed przejściem do #/dziennik.
// Serie każdego ćwiczenia z ostatniego wykonania, a gdy go nie było – domyślne z biblioteki.
export function openJournalWith({ exercises = [], type = null, notes = '', fields = null, items = [] } = {}) {
  const sessions = getState().sessions;
  formOpen = true;
  editingId = null;
  draftFields = fields; // np. data i czas z „Najbliższego treningu”
  pendingType = type;
  pendingNotes = notes;
  // Bez jawnego „done” pozycje czekają na odhaczenie.
  draftItems = items.map((x) => ({ text: x.text ?? x, done: x.done ?? false, ...(x.src ? { src: x.src } : {}) }));
  draftEx = exercises.map((exercise) => {
    const last = lastExercise(sessions, exercise.name);
    return last
      ? { name: exercise.name, bodyweight: !!last.exercise.bodyweight, done: exercise.done ?? false, sets: structuredClone(last.exercise.sets), ...(exercise.src ? { src: exercise.src } : {}) }
      : { done: false, ...structuredClone(exercise) };
  });
}

export const openJournalWithExercise = (exercise, type = null) => openJournalWith({ exercises: [exercise], type });

const byNewest = (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0);
const sumMinutes = (list) => list.reduce((t, s) => t + (Number(s.duration) || 0), 0);

function formHtml(s) {
  const types = SESSION_TYPES.includes(s.type) ? SESSION_TYPES : [...SESSION_TYPES, s.type];
  const pickerGroups = journalPickerGroups(getState().sessions, getState().customExercises);
  return `
    <form class="card" id="form">
      <h2>${editingId ? 'Edytuj trening' : 'Nowy trening'}</h2>
      <div class="grid2">
        <label class="field"><span>Data</span><input type="date" name="date" value="${s.date}" required></label>
        <label class="field"><span>Czas (min)</span>
          <input type="number" name="duration" min="1" max="1440" inputmode="numeric" value="${s.duration ?? ''}" required>
        </label>
      </div>
      <div class="grid2">
        <label class="field"><span>Rodzaj</span>
          <select name="type">${types.map((t) => `<option ${t === s.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        </label>
        <label class="field"><span>Intensywność (RPE)</span>
          <select name="rpe">
            <option value="">–</option>
            ${Array.from({ length: 10 }, (_, i) => i + 1)
              .map((n) => `<option ${n === s.rpe ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="card-head"><h3 class="sub-title">Ćwiczenia <small class="muted">(serie: powtórzenia × kg)</small></h3>
        <a class="btn ghost small" href="#/biblioteka">📚 Opisy</a></div>
      <p class="hint" id="planHint" hidden>📅 Data w przyszłości – trening zaplanowany. Po wykonaniu odhacz ćwiczenia (tu albo prosto na liście), a jeśli treningu nie było – usuń wpis.</p>
      <div id="exList"></div>
      <label class="field"><span class="sr-only">Dodaj ćwiczenie</span>
        <select id="exPick">
          <option value="">+ Dodaj ćwiczenie…</option>
          ${pickerGroups.map((g) => `<optgroup label="${esc(g.label)}">${g.options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</optgroup>`).join('')}
          <option value="__new">Inne ćwiczenie…</option>
          <optgroup label="⏱ Zwisy z timerem (blok odhaczy się po zapisie w timerze)">
            <option value="tool:timer">⏱ Zwisy – dowolny protokół</option>
            ${timerPresets().map((p) => `<option value="tool:timer:${esc(p.id)}">⏱ ${esc(p.name)}</option>`).join('')}</optgroup>
          <optgroup label="⏱ Zapisze się samo (sesja dołączy się do treningu)">${Object.entries(TOOLS).filter(([k]) => k !== 'timer').map(([k, t]) => `<option value="tool:${k}">${esc(t.label)}</option>`).join('')}</optgroup>
          <optgroup label="🩺 Fizjo (zestaw jako punkt treningu)">${PHYSIO_SETS.map((p) => `<option value="physio:${p.id}">${p.icon} ${esc(p.name)}</option>`).join('')}</optgroup>
        </select>
      </label>
      <label class="field" id="planPickBox" hidden><span class="sr-only">Dodaj dzień z planu</span>
        <select id="planPick"></select>
      </label>
      <div class="add-row"><input id="itemText" maxlength="120" placeholder="Pozycja bez serii, np. 3 drogi 6c+ OS"><button type="button" class="btn small" id="itemAdd">＋</button></div>
      <button type="button" class="btn ghost small" id="ascOpen">🧗 Dodaj drogę / boulder</button>
      <div id="ascBox"></div>
      <label class="field"><span>Notatki</span>
        <textarea name="notes" rows="3" placeholder="Co było w planie, samopoczucie, kontuzje…">${esc(s.notes)}</textarea>
      </label>
      <div class="row">
        <button type="button" class="btn ghost" id="cancel">Anuluj</button>
        <button class="btn primary">Zapisz</button>
      </div>
    </form>`;
}

// Lista ćwiczeń w formularzu; rysowana osobno, żeby nie gubić wpisanych pól formularza.
function exListHtml(date, planned) {
  const order = entryOrder(draftEx, draftItems);
  if (!order.length) return '';
  const bw = bodyWeightAt(date);
  const sessions = getState().sessions;
  const mv = (attr, n) => `<button type="button" class="icon mv" data-${attr}="up" ${n === 0 ? 'disabled' : ''} aria-label="Wyżej">↑</button>`
    + `<button type="button" class="icon mv" data-${attr}="down" ${n === order.length - 1 ? 'disabled' : ''} aria-label="Niżej">↓</button>`;
  const open = order.some((e) => (e.kind === 'ex' ? draftEx[e.i] : draftItems[e.i]).done === false);
  const tickAll = !planned && open ? '<button type="button" class="btn ghost small" id="tickAll">✓ Odhacz wszystko</button>' : '';
  return tickAll + order.map((e, n) => (e.kind === 'it' ? itemRowHtml(draftItems[e.i], e.i, mv('b', n)) : exCardHtml(draftEx[e.i], e.i, mv('a', n), bw, sessions))).join('');
}

function exCardHtml(ex, i, moves, bw, sessions) {
  const last = lastExercise(sessions, ex.name, editingId);
  const unit = ex.bodyweight ? 'dociążenie kg' : 'ciężar kg';
  return `
    <div class="ex-card" data-i="${i}">
      <div class="card-head"><label class="check ex-done"><input type="checkbox" data-a="done" ${ex.done !== false ? 'checked' : ''}><strong>${esc(ex.name)}</strong></label>
        <span class="mv-group">${moves}<button type="button" class="icon" data-a="delEx" aria-label="Usuń ćwiczenie">🗑️</button></span></div>
      ${last ? `<p class="muted">Ostatnio (${fmtDate(last.date)}): ${esc(fmtExSets(last.exercise))}</p>` : ''}
      <div class="ex-row ex-head"><span>Seria</span><span>Powt.</span><span>${unit}</span><span>${ex.bodyweight ? '% MC' : ''}</span><span title="Wysiłek 1–5">Wys.</span><span></span></div>
      ${ex.sets.map((s, j) => `
        <div class="ex-row" data-j="${j}">
          <span>${j + 1}</span>
          <input type="number" inputmode="numeric" min="0" max="999" value="${s.reps ?? ''}" data-f="reps" aria-label="Powtórzenia w serii ${j + 1}">
          <input type="number" inputmode="decimal" step="0.5" min="-200" max="500" value="${s.added_kg ?? 0}" data-f="added_kg" aria-label="Kilogramy w serii ${j + 1}">
          <span class="muted" data-pct>${ex.bodyweight && bw ? `${exPct(bw, s.added_kg)}%` : ''}</span>
          <select data-f="effort" aria-label="Wysiłek w serii ${j + 1}">${effortOptions(s.effort ?? null)}</select>
          <button type="button" class="icon" data-a="delSet" aria-label="Usuń serię ${j + 1}">✕</button>
        </div>`).join('')}
      <button type="button" class="btn ghost small" data-a="addSet">+ Seria</button>
      ${ex.bodyweight && !bw ? '<p class="muted">Brak masy ciała z tego dnia – % MC pojawi się po dodaniu pomiaru (Dziś albo Postępy → Waga).</p>' : ''}
      ${ex.bodyweight && bw ? `<p class="muted">Masa ciała ${kgText(bw)} kg (trend z dnia treningu). Ujemne kg = odciążenie gumą.</p>` : ''}
    </div>`;
}

// Pozycja bez serii w formularzu: odhaczanie, kolejność, usuwanie.
function itemRowHtml(x, i, moves) {
  return `<div class="ex-card ns-card" data-k="${i}"><div class="ns-row">
    <label class="check ${x.done ? 'done' : ''}"><input type="checkbox" data-b="tick" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span></label>
    <span class="mv-group">${moves}<button type="button" class="icon" data-b="del" aria-label="Usuń pozycję">✕</button></span>
  </div></div>`;
}

// Panel „Dołącz do treningu” pod sesją zapisaną osobno (np. z timera).
function attachPanelHtml(s, all) {
  // Najpierw treningi z pozycją pasującą do sesji (np. „Max zwisy” dla timera), potem z dowolną listą.
  const tool = sessionTool(s);
  const rank = (x) => openItemsFor(x, tool).filter((o) => o.fits).length * 100 + (x.items?.length || 0);
  const targets = attachTargets(all, s).sort((a, b) => rank(b) - rank(a));
  const t =targets.find((x) => x.id === attachTarget) || targets[0];
  if (!t) return '';
  const items = openItemsFor(t, sessionTool(s));
  const pre = items.find((x) => x.fits)?.i;
  return `<div class="attach-box">
    <p><strong>🔗 Dołącz do treningu</strong> <span class="muted">– będzie jego częścią, a pozycja się odhaczy</span></p>
    ${targets.length > 1 ? `<label class="field"><span>Trening</span><select data-att="target">${targets.map((x) => `<option value="${esc(x.id)}" ${x.id === t.id ? 'selected' : ''}>${esc(x.type)} · ${fmtMinutes(Number(x.duration) || 0)}</option>`).join('')}</select></label>`
      : `<p class="muted">${esc(t.type)} · ${fmtDate(t.date)}</p>`}
    <label class="field"><span>Odhacz pozycję</span><select data-att="item">
      ${items.map((o) => `<option value="${o.i}" ${o.i === pre ? 'selected' : ''}>${esc(o.text)}</option>`).join('')}
      <option value="" ${pre == null ? 'selected' : ''}>＋ Dopisz jako nową pozycję</option></select></label>
    <div class="row"><button type="button" class="btn small primary" data-att="ok" data-target="${esc(t.id)}">Dołącz</button>
      <button type="button" class="btn small ghost" data-att="cancel">Anuluj</button></div>
  </div>`;
}

function listHtml(all) {
  const sessions = topSessions(all).sort(byNewest);
  const todayKey = today();
  if (!sessions.length) {
    return '<div class="empty">Brak zapisanych treningów.<br>Dodaj pierwszy albo zapisz sesję z timera.</div>';
  }
  let html = '';
  let month = '';
  const byDay = ascentsByDate(getState().ascents);
  const shownDays = new Set();
  for (const s of sessions) {
    const asc = shownDays.has(s.date) ? null : byDay[s.date];
    shownDays.add(s.date);
    const m = s.date.slice(0, 7);
    if (m !== month) {
      if (month) html += '</ul>';
      month = m;
      html += `<h3 class="group-title">${monthLabel(s.date)}</h3><ul class="list">`;
    }
    const planned = isPlanned(s, todayKey);
    const st = checklistStatus(s);
    const checkable = planned || st.open > 0;
    const badge = planned ? '<span class="badge plan">📅 zaplanowany</span>'
      : st.open ? `<span class="badge todo">do odhaczenia ${st.done}/${st.total}</span>` : '';
    html += `
      <li class="item jl-item ${planned ? 'planned' : ''}" style="--acts:${2 + (attachTargets(all, s).length ? 1 : 0) + (!planned && s.date === todayKey ? 1 : 0)}">
        <div class="item-main">
          <div class="item-title">${esc(s.type)} ${badge}</div>
          <div class="item-sub">${fmtDate(s.date)} · ${fmtMinutes(Number(s.duration) || 0)}${s.rpe ? ` · RPE ${s.rpe}` : ''}${s.source === 'claude' ? ' · 🤖\u00a0Claude' : ''}</div>
          ${hangLoadHtml(s.hang_load)}
          ${s.hang_sets?.length ? `<div class="item-sub">Serie: ${esc(fmtSets(s.hang_sets))}</div>` : ''}
          ${exercisesHtml(s, checkable, partsOf(all, s.id))}
          ${ascentsLine(asc)}
          ${s.notes ? `<div class="item-notes">${esc(s.notes)}</div>` : ''}
        </div>
        <div class="item-actions">
          ${attachTargets(all, s).length ? `<button class="icon" data-attach="${s.id}" aria-label="Dołącz do innego treningu" title="Dołącz do innego treningu">🔗</button>` : ''}
          ${!planned && s.date === todayKey ? '<a class="icon" href="#/fizjo" aria-label="Fizjo po treningu" title="Fizjo po treningu">🩺</a>' : ''}
          <button class="icon" data-edit="${s.id}" aria-label="Edytuj">✏️</button>
          <button class="icon" data-del="${s.id}" aria-label="Usuń">🗑️</button>
        </div>
        ${attachFor === s.id ? attachPanelHtml(s, all) : ''}
      </li>`;
  }
  return `${html}</ul>`;
}

// Karta „Fizjo po treningu”: każdy zestaw od razu w trybie „Ćwicz ze mną”.
function physioCtaHtml() {
  return `<section class="card physio-cta">
    <div class="card-head"><h3>🩺 Fizjo po treningu</h3><button class="icon" id="ctaClose" aria-label="Zamknij">✕</button></div>
    <p class="muted">Kilka minut ćwiczeń. Po skończeniu dopiszesz je do tego treningu.</p>
    <div class="cta-sets">${PHYSIO_SETS.map((s) => `<a class="btn small" href="#/fizjo?zestaw=${s.id}&cw=1">${s.icon} ${esc(s.short)}</a>`).join('')}</div>
  </section>`;
}

export function renderJournal(view) {
  function render() {
    const { sessions } = getState();
    const done = performedSessions(topSessions(sessions), today()); // bez zaplanowanych i dołączonych
    const weekStart = startOfWeek();
    const week = done.filter((s) => parseDate(s.date) >= weekStart);
    const month = done.filter((s) => s.date.startsWith(today().slice(0, 7)));
    const editing = sessions.find((s) => s.id === editingId);
    const base = editing || { date: today(), type: pendingType || SESSION_TYPES[0], duration: 90, rpe: null, notes: pendingNotes };
    const draft = draftFields ? { ...base, ...draftFields } : base;

    view.innerHTML = `
      <div class="stats">
        <div class="stat"><b>${week.length}</b><span>sesje w tym tygodniu</span></div>
        <div class="stat"><b>${fmtMinutes(sumMinutes(week))}</b><span>czas w tym tygodniu</span></div>
        <div class="stat"><b>${month.length}</b><span>sesje w tym miesiącu</span></div>
      </div>
      ${formOpen ? formHtml(draft) : '<button class="btn primary big" id="add">+ Nowy trening</button>'}
      ${!formOpen && physioCta && sessions.some((s) => s.id === physioCta && s.date === today()) ? physioCtaHtml() : ''}
      <div class="seg" id="jmode">
        <button data-m="list" class="${jmode === 'list' ? 'active' : ''}">📋 Lista</button>
        <button data-m="calendar" class="${jmode === 'calendar' ? 'active' : ''}">📅 Kalendarz</button>
      </div>
      ${jmode === 'calendar' ? calendarHtml(sessions) : listHtml(sessions)}`;

    view.querySelectorAll('#jmode button').forEach((b) => b.addEventListener('click', () => { jmode = b.dataset.m; render(); }));
    bindCalendar();
    view.querySelector('#add')?.addEventListener('click', () => openForm(null));
    view.querySelector('#ctaClose')?.addEventListener('click', () => { physioCta = null; render(); });
    view.querySelector('#cancel')?.addEventListener('click', closeForm);
    if (formOpen) {
      bindExercises();
      const form = view.querySelector('#form');
      // NF-05: szkic formularza zapisywany przy każdej zmianie (także serii ćwiczeń).
      form.addEventListener('input', () => persistDraft(form));
      form.addEventListener('change', () => persistDraft(form));
      form.addEventListener('click', () => setTimeout(() => persistDraft(form)));
    }
    view.querySelector('#form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const exercises = cleanExercises(draftEx);
      const date = f.get('date');
      const data = {
        date,
        type: f.get('type'),
        duration: Number(f.get('duration')),
        rpe: f.get('rpe') ? Number(f.get('rpe')) : null,
        notes: f.get('notes').trim(),
        exercises,
        items: cleanItems(draftItems),
        // Masa ciała „zamrożona” w dniu treningu, żeby % MC w historii się nie zmieniał.
        body_weight_kg: exercises.some((x) => x.bodyweight) ? bodyWeightAt(date) : null,
      };
      const newId = editingId ? null : uid();
      update((s) => {
        const existing = s.sessions.find((x) => x.id === editingId);
        const prev = existing ? structuredClone(existing) : null;
        if (existing) Object.assign(existing, data);
        else s.sessions.push({ id: newId, created: Date.now(), ...data });
        syncPlanChecks(s.planChecks, prev, data); // pozycje z planu tygodnia odhaczane razem z wpisem
        s.ascents = syncSessionAscents(s.ascents, data, editingId || newId); // drogi z treningu → Przejścia
      });
      toast(editingId ? 'Zapisano zmiany' : date > today() ? 'Zaplanowano trening' : 'Dodano trening');
      // Dzisiejszy trening zapisany – proponujemy ćwiczenia fizjo (dopiszą się potem do tego wpisu).
      if (newId && date === today()) physioCta = newId;
      closeForm();
    });

    // Odhaczanie prosto z listy (bez otwierania edycji).
    view.querySelectorAll('[data-tick]').forEach((cb) => cb.addEventListener('change', () => {
      const [id, kind, i] = cb.dataset.tick.split('|');
      update((s) => {
        const x = s.sessions.find((y) => y.id === id);
        const el = (kind === 'ex' ? x?.exercises : x?.items)?.[Number(i)];
        if (!el) return;
        const prev = structuredClone(x);
        el.done = cb.checked;
        syncPlanChecks(s.planChecks, prev, x);
        // Pierwsze odhaczone ćwiczenie z masą ciała: zamrażamy masę z dnia treningu (do % MC).
        if (kind === 'ex' && cb.checked && el.bodyweight && x.body_weight_kg == null) x.body_weight_kg = bodyWeightAt(x.date);
        if (el.asc) s.ascents = syncSessionAscents(s.ascents, x, x.id);
      });
      render();
    }));
    // Dołączanie sesji zapisanej osobno (timer, próby…) do treningu z tego dnia.
    view.querySelectorAll('[data-attach]').forEach((b) => b.addEventListener('click', () => {
      attachFor = attachFor === b.dataset.attach ? null : b.dataset.attach;
      attachTarget = null;
      render();
    }));
    view.querySelector('[data-att="target"]')?.addEventListener('change', (e) => { attachTarget = e.target.value; render(); });
    view.querySelector('[data-att="cancel"]')?.addEventListener('click', () => { attachFor = null; render(); });
    view.querySelector('[data-att="ok"]')?.addEventListener('click', (e) => {
      const idx = view.querySelector('[data-att="item"]').value;
      const childId = attachFor;
      update((s) => {
        const r = attachSession(s.sessions, childId, e.target.dataset.target, idx === '' ? null : Number(idx));
        if (r) syncPlanChecks(s.planChecks, r.prev, r.parent);
      });
      attachFor = null;
      toast('Dołączono do treningu');
      render();
    });
    view.querySelectorAll('[data-runtimer]').forEach((b) => b.addEventListener('click', () => {
      const [id, i] = b.dataset.runtimer.split('|');
      runTimerFor(getState().sessions.find((x) => x.id === id)?.items?.[Number(i)]);
    }));
    view.querySelectorAll('[data-detach]').forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault();
      update((s) => {
        const r = detachSession(s.sessions, b.dataset.detach);
        if (r) syncPlanChecks(s.planChecks, r.prev, r.parent);
      });
      toast('Odłączono – sesja wróciła na listę jako osobny trening');
      render();
    }));
    view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      openForm(b.dataset.edit);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const linked = getState().ascents.filter((a) => a.session === b.dataset.del).length;
      if (!confirm(linked ? `Usunąć ten trening? Usuniesz też ${linked} ${linked === 1 ? 'przejście' : 'przejścia'} wpisane w nim.` : 'Usunąć ten trening?')) return;
      update((s) => {
        s.ascents = syncSessionAscents(s.ascents, null, b.dataset.del);
        // Usunięty wpis odznacza swoje pozycje w planie tygodnia (np. trening, którego nie było).
        syncPlanChecks(s.planChecks, s.sessions.find((x) => x.id === b.dataset.del), null);
        s.sessions = s.sessions.filter((x) => x.id !== b.dataset.del);
        for (const x of s.sessions) if (x.partOf === b.dataset.del) delete x.partOf; // dołączone wracają na listę
      });
      render();
    }));
  }

  function bindExercises() {
    const list = view.querySelector('#exList');
    const dateInput = view.querySelector('#form [name="date"]');
    const itemsEl = list; // ćwiczenia i pozycje bez serii w jednej liście (kolejność: pole ord)
    const planned = () => (dateInput.value || today()) > today();
    const planPick = view.querySelector('#planPick');
    // Dni planu z tygodnia, w którym wypada data treningu.
    const drawPlanPick = () => {
      const week = weekKeyOf(dateInput.value || today());
      const sources = planSources(getState().plans, week);
      view.querySelector('#planPickBox').hidden = !sources.length;
      planPick.innerHTML = `<option value="">📋 Dodaj dzień z planu (tydz. ${week.split('-W')[1]})…</option>${sources.map((x) => `<option value="${esc(x.value)}">${esc(x.label)} (${x.count})</option>`).join('')}`;
    };
    const draw = () => {
      list.innerHTML = exListHtml(dateInput.value || today(), planned());
      view.querySelector('#planHint').hidden = !planned();
    };
    draw();
    drawPlanPick();
    dateInput.addEventListener('change', () => { draw(); drawPlanPick(); });

    planPick.addEventListener('change', () => {
      const val = planPick.value;
      planPick.value = '';
      if (!val) return;
      const label = planPick.querySelector(`option[value="${CSS.escape(val)}"]`)?.textContent.replace(/ \(\d+\)$/, '') || '';
      const st = getState();
      const [planId, part] = val.split('|');
      const plan = st.plans.find((p) => p.id === planId);
      if (!plan) return;
      const week = weekKeyOf(dateInput.value || today());
      const wasEmpty = !draftEx.length && !draftItems.length;
      const got = journalFromPlan(plan, week, part, { checks: st.planChecks[`${planId}|${week}`] || {}, all: allExercises(st.customExercises) });
      let added = 0;
      for (const { setsFromPlan, ...ex } of got.exercises) {
        if (draftEx.some((x) => exKey(x.name) === exKey(ex.name))) continue;
        // Serie z planu („3 × 8”), a bez nich – z ostatniego wykonania (z ciężarem) albo domyślne z biblioteki.
        const last = setsFromPlan ? null : lastExercise(st.sessions, ex.name, editingId);
        draftEx.push({ ...ex, sets: last ? last.exercise.sets.map((s) => ({ ...s })) : ex.sets, done: false, ord: nextOrd(draftEx, draftItems) });
        added++;
      }
      for (const { text, src } of got.items) {
        if (draftItems.some((x) => x.text.toLowerCase() === text.toLowerCase())) continue;
        draftItems.push({ text, src, done: false, ord: nextOrd(draftEx, draftItems) });
        added++;
      }
      const typeSel = view.querySelector('#form [name="type"]');
      if (wasEmpty && [...typeSel.options].some((o) => o.value === got.type)) typeSel.value = got.type;
      const notes = view.querySelector('#form [name="notes"]');
      if (!notes.value.trim() && label) notes.value = `Z planu: ${label}`;
      draw();
      persistDraft(view.querySelector('#form'));
      toast(added ? `Dodano ${added} poz. z planu` : 'Te pozycje już są na liście');
    });

    view.querySelector('#exPick').addEventListener('change', (e) => {
      const val = e.target.value;
      e.target.value = '';
      if (!val) return;
      let name;
      let bodyweight;
      let libSets = null; // domyślne serie z biblioteki, gdy ćwiczenia nie było jeszcze w dzienniku
      if (val.startsWith('tool:')) {
        // Pozycja czekająca na sesję z timera / prób / MoonBoard – po zapisie tam odhaczy się sama.
        // Kilka bloków zwisów można przeplatać z innymi ćwiczeniami – każdy jest osobną pozycją.
        const [tool, presetId] = val.slice(5).split(':');
        if (!TOOLS[tool]) return;
        const ord = nextOrd(draftEx, draftItems);
        draftItems.push(tool === 'timer'
          ? timerItem(presetId ? timerPresets().find((p) => p.id === presetId) : null, ord)
          : { text: TOOLS[tool].label, done: false, tool, ord });
        return draw();
      }
      if (val.startsWith('physio:')) {
        // Zestaw fizjo jako punkt treningu: pozycja do odhaczenia z linkiem „Ćwicz ze mną” na liście.
        const set = physioSet(val.slice(7));
        if (!set) return;
        const text = `🩺 Fizjo: ${set.name}`;
        if (draftItems.some((x) => x.physio === set.id)) return toast('Ten zestaw jest już na liście');
        draftItems.push({ text, done: false, physio: set.id, ord: nextOrd(draftEx, draftItems) });
        return draw();
      }
      if (val === '__new') {
        name = prompt('Nazwa ćwiczenia:')?.trim();
        if (!name) return;
        bodyweight = confirm('Ćwiczenie z masą ciała (kg to dociążenie, liczymy % masy ciała)?\nAnuluj = ćwiczenie z ciężarem (kg to ciężar sztangi/hantli).');
      } else if (val.startsWith('lib:')) {
        const lib = findExercise(val.slice(4), getState().customExercises);
        if (!lib) return;
        if (lib.kind !== 'sets') {
          // Bez serii (timer, czas, na ścianie): dopisujemy linię do notatki.
          const text = `${lib.name} – ${lib.dose}`;
          draftItems.push({ text, done: false, ...(lib.kind === 'timer' ? { tool: 'timer', preset: `lib-${lib.id}` } : {}), ord: nextOrd(draftEx, draftItems) });
          return draw();
        }
        name = lib.name;
        bodyweight = !!lib.sets.bodyweight;
        libSets = journalExerciseFrom(lib).sets;
      } else {
        name = val.replace(/^name:/, '');
        bodyweight = exerciseCatalog(getState().sessions, getState().customExercises).find((x) => exKey(x.name) === exKey(name))?.bodyweight ?? true;
      }
      // Wstępne wypełnienie seriami z ostatniego wykonania tego ćwiczenia (albo domyślnymi z biblioteki).
      const last = lastExercise(getState().sessions, name, editingId);
      const sets = last ? last.exercise.sets.map((s) => ({ ...s })) : libSets || [{ reps: 5, added_kg: 0 }];
      draftEx.push({ name, bodyweight: last ? !!last.exercise.bodyweight : bodyweight, done: false, sets, ord: nextOrd(draftEx, draftItems) });
      draw();
    });

    // ---------- Droga / boulder jako pozycja treningu ----------
    const ascBox = view.querySelector('#ascBox');
    const ascOpenBtn = view.querySelector('#ascOpen');
    const sysOf = (kind) => (kind === 'boulder' ? getState().settings.boulderSystem : getState().settings.routeSystem) || (kind === 'boulder' ? 'font' : 'french');
    const lastGrade = (system) => [...getState().ascents].sort((a, b) => (b.created || 0) - (a.created || 0)).find((a) => a.system === system)?.grade;
    const drawAsc = () => {
      ascOpenBtn.hidden = !!ascDraft;
      if (!ascDraft) { ascBox.innerHTML = ''; return; }
      const d = ascDraft;
      const system = sysOf(d.kind);
      const grades = SYSTEMS[system]?.grades || [];
      const crags = [...new Set(getState().ascents.map((a) => a.crag).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'pl'));
      ascBox.innerHTML = `<div class="asc-box">
        <p><strong>🧗 Droga albo boulder</strong> <span class="muted">– trafi też do Przejść</span></p>
        <div class="seg" id="ascKind"><button type="button" data-k="route" class="${d.kind === 'route' ? 'active' : ''}">Droga</button>
          <button type="button" data-k="boulder" class="${d.kind === 'boulder' ? 'active' : ''}">Boulder</button></div>
        <div class="grid2">
          <label class="field"><span>Trudność <small class="muted">(${esc(SYSTEMS[system]?.label || '')})</small></span>
            <select id="ascGrade">${grades.map((g) => `<option ${g === d.grade ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
          <label class="field"><span>Styl</span>
            <select id="ascStyle">${STYLES[d.kind].map(([c, l]) => `<option value="${c}" ${c === d.style ? 'selected' : ''}>${c} – ${esc(l)}</option>`).join('')}</select></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Nazwa <small class="muted">(opcjonalnie)</small></span><input id="ascName" maxlength="100" value="${esc(d.name)}" placeholder="np. żółta 3."></label>
          <label class="field"><span>Miejsce <small class="muted">(opcjonalnie)</small></span><input id="ascCrag" maxlength="100" list="ascCrags" value="${esc(d.crag)}" placeholder="np. ściana">
            <datalist id="ascCrags">${crags.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        </div>
        <div class="row"><button type="button" class="btn small ghost" id="ascClose">Zamknij</button>
          <button type="button" class="btn small primary" id="ascAdd">＋ Dodaj</button></div>
      </div>`;
    };
    const ascDefaults = (kind, prev = {}) => {
      const system = sysOf(kind);
      const grades = SYSTEMS[system]?.grades || [];
      const grade = lastGrade(system) ?? grades[Math.floor(grades.length / 3)];
      const fromSession = [...getState().ascents].filter((a) => a.session).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
      return { kind, grade, style: 'RP', name: '', crag: prev.crag ?? fromSession?.crag ?? '' };
    };
    ascOpenBtn.addEventListener('click', () => { ascDraft = ascDefaults('route'); drawAsc(); });
    ascBox.addEventListener('click', (e) => {
      const k = e.target.closest('#ascKind [data-k]')?.dataset.k;
      if (k && k !== ascDraft.kind) { ascDraft = ascDefaults(k, ascDraft); drawAsc(); return; }
      if (e.target.id === 'ascClose') { ascDraft = null; drawAsc(); return; }
      if (e.target.id !== 'ascAdd') return;
      const v = (id) => ascBox.querySelector(id).value.trim();
      Object.assign(ascDraft, { grade: v('#ascGrade'), style: v('#ascStyle'), name: v('#ascName'), crag: v('#ascCrag') });
      const asc = { id: uid(), kind: ascDraft.kind, system: sysOf(ascDraft.kind), grade: ascDraft.grade, style: ascDraft.style, name: ascDraft.name, crag: ascDraft.crag };
      // Zaplanowany trening: droga czeka na odhaczenie; zrobiony – od razu odhaczona.
      draftItems.push({ text: ascItemText(asc), done: !planned(), asc, ord: nextOrd(draftEx, draftItems) });
      ascDraft.name = ''; // trudność, styl i miejsce zostają – łatwo dopisać kolejną drogę
      draw();
      drawAsc();
      persistDraft(view.querySelector('#form'));
      toast(`Dodano: ${ascItemText(asc)}`);
    });
    // Enter w polu nazwy dodaje drogę (zamiast zapisywać cały trening).
    ascBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ascBox.querySelector('#ascAdd')?.click(); } });
    drawAsc();

    list.addEventListener('input', (e) => {
      const f = e.target.dataset.f;
      const card = e.target.closest('[data-i]');
      const row = e.target.closest('[data-j]');
      if (!f || !card || !row) return;
      const ex = draftEx[card.dataset.i];
      const set = ex.sets[row.dataset.j];
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      if (f === 'effort') { set.effort = Number.isFinite(v) ? v : null; return; }
      set[f] = Number.isFinite(v) ? v : (f === 'reps' ? null : 0);
      if (f === 'added_kg' && ex.bodyweight) {
        const bw = bodyWeightAt(dateInput.value || today());
        row.querySelector('[data-pct]').textContent = bw ? `${exPct(bw, set.added_kg)}%` : '';
      }
    });

    itemsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-b]')?.dataset.b;
      const row = e.target.closest('[data-k]');
      if (!b || !row || e.target.tagName === 'SPAN') return;
      if (b === 'tick') draftItems[row.dataset.k].done = e.target.checked;
      if (b === 'del') draftItems.splice(row.dataset.k, 1);
      if (b === 'up' || b === 'down') moveEntry(draftEx, draftItems, 'it', Number(row.dataset.k), b === 'up' ? -1 : 1);
      draw();
    });
    const addItem = () => {
      const inp = view.querySelector('#itemText');
      const text = inp.value.trim();
      if (!text) return;
      draftItems.push({ text, done: false, ord: nextOrd(draftEx, draftItems) }); // ta sama nazwa może być kilka razy
      inp.value = '';
      draw();
    };
    view.querySelector('#itemAdd').addEventListener('click', addItem);
    view.querySelector('#itemText').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } });

    list.addEventListener('click', (e) => {
      if (e.target.id === 'tickAll') {
        draftEx.forEach((x) => { x.done = true; });
        draftItems.forEach((x) => { x.done = true; });
        return draw();
      }
      const a = e.target.closest('[data-a]')?.dataset.a;
      const card = e.target.closest('[data-i]');
      if (!a || !card) return;
      const ex = draftEx[card.dataset.i];
      if (a === 'done') { ex.done = e.target.checked; return; }
      if (a === 'up' || a === 'down') moveEntry(draftEx, draftItems, 'ex', Number(card.dataset.i), a === 'up' ? -1 : 1);
      if (a === 'delEx') draftEx.splice(card.dataset.i, 1);
      if (a === 'addSet') ex.sets.push({ ...(ex.sets.at(-1) || { reps: 5, added_kg: 0 }) }); // kopia ostatniej serii
      if (a === 'delSet') ex.sets.splice(e.target.closest('[data-j]').dataset.j, 1);
      draw();
    });
  }

  function openForm(id) {
    formOpen = true;
    editingId = id;
    draftFields = null;
    const s = id ? getState().sessions.find((x) => x.id === id) : null;
    draftEx = structuredClone(s?.exercises || []);
    draftItems = structuredClone(s?.items || []);
    ascDraft = null;
    render();
  }

  function closeForm() {
    formOpen = false;
    editingId = null;
    draftEx = [];
    draftItems = [];
    pendingType = null;
    pendingNotes = '';
    draftFields = null;
    ascDraft = null;
    clearDraft();
    render();
  }

  // ---------- Kalendarz ----------

  function calendarHtml(sessions) {
    const st = getState();
    const byDate = sessionsByDate(topSessions(sessions));
    const todayKey = today();
    const statusOf = (week) => weekStatus(planWeekPct(st.plans, st.planChecks, week), week, todayKey);
    const statusDot = (week) => {
      const s = statusOf(week);
      return s ? `<span class="wk-status ${s}" title="Plan: ${STATUS_LABELS[s]}"></span>` : '';
    };
    // Kropka w kolorze rodzaju: pełna – zrobiony, połówka – częściowo, pusta – zaplanowany albo nieodhaczony.
    // Dzień z minionym, nie w pełni odhaczonym treningiem dostaje żółty znacznik w rogu (jak „do odhaczenia” na liście).
    const dots = (list) => list.slice(0, 3).map((s) => `<i class="st-${sessionStatus(s, todayKey)}" style="--c:${typeColor(s.type)}"></i>`).join('')
      + (list.length > 3 ? '<b>+</b>' : '');
    const hasTodo = (list) => list.some((s) => ['todo', 'partial'].includes(sessionStatus(s, todayKey)));
    const dayStatusText = (list) => list.map((s) => STATUS_TEXT[sessionStatus(s, todayKey)]).join(', ');
    // Tydzień: stan obok rodzaju, np. „✓”, „◐ 2/5”, „📅”.
    const tagStatus = (s) => {
      const st = sessionStatus(s, todayKey);
      const c = checklistStatus(s);
      if (st === 'planned') return '📅 ';
      if (st === 'done') return c.total ? '✓ ' : '';
      return `<span class="cal-todo">${st === 'partial' ? '◐' : '○'} ${c.done}/${c.total}</span> `;
    };
    let body;
    if (calScope === 'month') {
      const grid = monthGrid(cal.year, cal.month);
      const ym = `${cal.year}-${String(cal.month).padStart(2, '0')}`;
      const title = parseDate(`${ym}-01`).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
      body = `
        <div class="cal-head"><button class="btn small" data-cal="-1" aria-label="Poprzedni miesiąc">‹</button>
          <strong>${title}</strong><button class="btn small" data-cal="1" aria-label="Następny miesiąc">›</button></div>
        <div class="cal-grid">
          <span class="cal-h">T.</span>${['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map((d) => `<span class="cal-h">${d}</span>`).join('')}
          ${grid.map((w) => `<span class="cal-wk">${Number(w.week.split('-W')[1])}${statusDot(w.week)}</span>
            ${w.days.map((d) => {
              const list = byDate[d] || [];
              return `<button class="cal-day ${d.startsWith(ym) ? '' : 'other'} ${d === todayKey ? 'today' : ''} ${d === selDay ? 'sel' : ''} ${hasTodo(list) ? 'has-todo' : ''}"
                data-day="${d}" aria-label="${fmtDate(d)}: ${list.length} ${list.length === 1 ? 'trening' : 'treningów'}${list.length ? ` (${dayStatusText(list)})` : ''}">
                <span>${Number(d.slice(8))}</span><span class="cal-dots">${dots(list)}</span></button>`;
            }).join('')}`).join('')}
        </div>`;
    } else {
      const days = weekDays(calWeek);
      body = `
        <div class="cal-head"><button class="btn small" data-calw="-1" aria-label="Poprzedni tydzień">‹</button>
          <strong>Tydzień ${Number(calWeek.split('-W')[1])} ${statusDot(calWeek)}</strong>
          <button class="btn small" data-calw="1" aria-label="Następny tydzień">›</button></div>
        <ul class="list cal-week">${days.map((d) => {
          const list = byDate[d] || [];
          return `<li><button class="item cal-wrow ${d === todayKey ? 'today' : ''}" data-day="${d}">
            <span class="cal-wd">${parseDate(d).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <span>${list.length ? list.map((s) => `<span class="cal-tag" style="border-color:${typeColor(s.type)}">${tagStatus(s)}${esc(s.type)} · ${fmtMinutes(Number(s.duration) || 0)}</span>`).join(' ')
              : '<small class="muted">odpoczynek</small>'}</span></button></li>`;
        }).join('')}</ul>`;
    }
    // Legenda: rodzaje treningów widoczne w pokazanym okresie.
    const shown = calScope === 'month' ? monthGrid(cal.year, cal.month).flatMap((w) => w.days) : weekDays(calWeek);
    const used = [...new Set(shown.flatMap((d) => (byDate[d] || []).map((s) => s.type)))];
    const selList = selDay ? (byDate[selDay] || []) : [];
    return `
      <section class="card cal">
        <div class="seg" id="calScope">
          <button data-s="month" class="${calScope === 'month' ? 'active' : ''}">Miesiąc</button>
          <button data-s="week" class="${calScope === 'week' ? 'active' : ''}">Tydzień</button>
        </div>
        ${body}
        <p class="muted legend">${used.slice(0, 9).map((t) => `<span class="lg-type" style="background:${typeColor(t)}"></span>${esc(t)}`).join(' ')}</p>
        <p class="muted legend cal-legend"><i class="st-done"></i>zrobiony <i class="st-partial"></i>częściowo
          <i class="st-planned"></i>zaplanowany <span class="lg-todo"></span>do odhaczenia</p>
        <p class="muted legend"><span class="wk-status done"></span>plan wykonany <span class="wk-status partial"></span>częściowo
          <span class="wk-status missed"></span>pominięty</p>
      </section>
      ${selDay ? `<h3 class="group-title">${fmtDateLong(selDay)}</h3>
        ${selList.length ? listHtml([...selList].sort(byNewest)).replace(/<h3 class="group-title">[^<]*<\/h3>/, '')
          : `<p class="muted">Brak treningów tego dnia.</p>${ascentsLine(ascentsByDate(st.ascents)[selDay])}`}
        <button class="btn" id="addOnDay">+ Trening tego dnia</button>` : ''}`;
  }

  function bindCalendar() {
    view.querySelectorAll('#calScope button').forEach((b) => b.addEventListener('click', () => {
      calScope = b.dataset.s;
      if (calScope === 'week') calWeek = weekKeyOf(selDay || today());
      render();
    }));
    view.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
      cal = shiftMonth(cal.year, cal.month, Number(b.dataset.cal));
      render();
    }));
    view.querySelectorAll('[data-calw]').forEach((b) => b.addEventListener('click', () => {
      calWeek = shiftWeek(calWeek, Number(b.dataset.calw));
      render();
    }));
    view.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
      selDay = selDay === b.dataset.day ? null : b.dataset.day;
      render();
    }));
    view.querySelector('#addOnDay')?.addEventListener('click', () => {
      openForm(null);
      draftFields = { date: selDay };
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function persistDraft(form) {
    if (!formOpen || !form.isConnected) return;
    const f = new FormData(form);
    draftFields = {
      date: f.get('date'), type: f.get('type'), duration: f.get('duration'),
      rpe: f.get('rpe') ? Number(f.get('rpe')) : null, notes: f.get('notes'),
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), editingId, fields: draftFields, draftEx, draftItems }));
    } catch { /* brak pamięci */ }
  }

  // Po ponownym otwarciu aplikacji: przywróć niezapisany formularz (do doby).
  if (!formOpen) {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (saved && Date.now() - saved.at < DRAFT_MAX_MS) {
        formOpen = true;
        editingId = saved.editingId && getState().sessions.some((s) => s.id === saved.editingId) ? saved.editingId : null;
        draftFields = saved.fields;
        draftEx = saved.draftEx || [];
        draftItems = saved.draftItems || [];
        setTimeout(() => toast('Przywrócono niezapisany wpis'), 0);
      }
    } catch { /* uszkodzony szkic – pomijamy */ }
  }

  render();
}
