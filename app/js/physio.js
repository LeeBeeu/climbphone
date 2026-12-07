// Ekran „Fizjo” (zakładka Timer): zestawy ćwiczeń fizjo z animowanymi rysunkami, odhaczanie dni dla każdej osoby
// i tryb „Ćwicz ze mną” (odliczanie, zmiana strony, sygnały). Adresy: #/fizjo, #/fizjo?zestaw=ID, #/fizjo?zestaw=ID&cw=1.
// Dane: physio-data.js, rysunki: physio-figs.js, obliczenia: physio-calc.js.
import { getState, update, uid } from './store.js';
import { esc, toast, today, plural } from './ui.js';
import { EXERCISES, SETS, TAGS, setById } from './physio-data.js';
import { FIGS, figureSvg } from './physio-figs.js';
import {
  peopleOf, doseText, buildSteps, estimateMinutes, stepCaption, repsText, weekGrid, weekCount, streak,
  toggleDay, markDone, findLog, tickPhysioItem, reminderIcs, googleCalendarUrl,
} from './physio-calc.js';

const PERSON_KEY = 'climbphone.physioPerson';
const RUN_KEY = 'climbphone.physioRun';
const RUN_MAX_MS = 2 * 60 * 60 * 1000;
const DAY_LETTERS = ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'];
const NEXT_LABELS = ['Przygotuj się', 'Następne ćwiczenie'];

const params = () => new URLSearchParams(location.hash.split('?')[1] || '');

// ---------- Osoby ----------

function people() { return peopleOf(getState().settings); }
function currentPerson() {
  const list = people();
  let id = null;
  try { id = localStorage.getItem(PERSON_KEY); } catch { /* brak pamięci */ }
  return list.find((p) => p.id === id) || list[0];
}
function setPerson(id) { try { localStorage.setItem(PERSON_KEY, id); } catch { /* brak pamięci */ } }

function personChipsHtml() {
  const cur = currentPerson();
  return `<div class="person-row">
    <span class="muted">Kto ćwiczy?</span>
    ${people().map((p) => `<button type="button" class="pchip ${p.id === cur.id ? 'active' : ''}" data-person="${esc(p.id)}">${esc(p.name)}</button>`).join('')}
    <button type="button" class="pchip add" id="peopleEdit" aria-label="Osoby">✏️</button>
  </div>`;
}

function bindPersonChips(view, rerender) {
  view.querySelectorAll('[data-person]').forEach((b) => b.addEventListener('click', () => { setPerson(b.dataset.person); rerender(); }));
  view.querySelector('#peopleEdit')?.addEventListener('click', () => editPeople(rerender));
}

// Proste zarządzanie osobami: zmiana imienia, dodanie, usunięcie (okna przeglądarki – rzadko używane).
function editPeople(rerender) {
  const list = people();
  const menu = list.map((p, i) => `${i + 1} – ${p.name}`).join('\n');
  const ans = prompt(`Osoby:\n${menu}\n\nWpisz numer, żeby zmienić imię albo usunąć,\nalbo nowe imię, żeby dodać osobę.`, '');
  if (ans == null || !ans.trim()) return;
  const n = Number(ans.trim());
  if (Number.isInteger(n) && list[n - 1]) {
    const p = list[n - 1];
    const name = prompt(`Nowe imię dla „${p.name}”.\nZostaw puste, żeby usunąć tę osobę.`, p.name);
    if (name == null) return;
    update((s) => {
      const cur = peopleOf(s.settings).map((x) => ({ ...x }));
      s.settings.physioPeople = name.trim()
        ? cur.map((x) => (x.id === p.id ? { ...x, name: name.trim().slice(0, 30) } : x))
        : (cur.length > 1 ? cur.filter((x) => x.id !== p.id) : cur);
    });
    if (!name.trim() && list.length === 1) toast('Musi zostać co najmniej jedna osoba');
  } else {
    const id = `p${Date.now().toString(36)}`;
    update((s) => { s.settings.physioPeople = [...peopleOf(s.settings), { id, name: ans.trim().slice(0, 30) }]; });
    setPerson(id);
  }
  rerender();
}

// ---------- Prowadzenie (stan zapisany na bieżąco) ----------

function loadRun() {
  try {
    const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
    return r && Date.now() - (r.savedAt || 0) < RUN_MAX_MS ? r : null;
  } catch { return null; }
}
function saveRun(r) { try { localStorage.setItem(RUN_KEY, JSON.stringify({ ...r, savedAt: Date.now() })); } catch { /* brak pamięci */ } }
function clearRun() { try { localStorage.removeItem(RUN_KEY); } catch { /* brak pamięci */ } }

let audioCtx = null;
function beep(freq = 880, dur = 0.2) {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.3, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch { /* brak dźwięku */ }
}

const fig = (exId, cls = '') => (FIGS[exId] ? `<div class="fig-wrap ${cls}">${figureSvg(FIGS[exId], `${exId}${cls ? `-${cls}` : ''}`)}</div>` : '');
const tagHtml = (ex) => `<span class="ptag ptag-${ex.tag}">${esc(TAGS[ex.tag] || '')}</span>`;
const fmtSec = (s) => { const v = Math.max(0, Math.ceil(s)); return v >= 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : String(v); };

// ---------- Widok ----------

export function renderPhysio(view) {
  let interval = null;
  let wakeLock = null;
  const lock = async () => { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; } };
  const unlock = () => { wakeLock?.release().catch(() => {}); wakeLock = null; };
  const onVis = () => { if (document.visibilityState === 'visible' && params().get('cw')) lock(); };
  document.addEventListener('visibilitychange', onVis);

  function render() {
    clearInterval(interval);
    const q = params();
    const set = setById(q.get('zestaw'));
    if (q.get('kto') && people().some((p) => p.id === q.get('kto')) && !loadRun()) setPerson(q.get('kto'));
    if (set && q.get('cw')) return renderRun(set);
    unlock();
    if (set) return renderSet(set);
    return renderList();
  }

  // ----- Lista zestawów -----
  function renderList() {
    const person = currentPerson();
    const { physioLogs } = getState();
    const t = today();
    const run = loadRun();
    const runSet = run && setById(run.setId);
    view.innerHTML = `
      <div class="seg"><a href="#/timer" class="seg-link">⏱ Zwisy</a><a href="#/proby" class="seg-link">🧗 Próby</a><a class="seg-link active">🩺 Fizjo</a></div>
      ${personChipsHtml()}
      ${runSet ? `<section class="card resume-card">
        <strong>⏯ Przerwane ćwiczenia: ${esc(runSet.name)}</strong>
        <p class="muted">${esc(run.personName || '')}</p>
        <div class="row"><a class="btn primary" href="#/fizjo?zestaw=${runSet.id}&cw=1">Wznów</a>
          <button class="btn ghost" id="dropRun">Odrzuć</button></div>
      </section>` : ''}
      ${SETS.map((s) => {
        const week = weekGrid(physioLogs, person.id, s.id, t, 1)[0];
        const st = streak(physioLogs, person.id, s.id, t);
        const doneToday = !!findLog(physioLogs, person.id, s.id, t);
        return `<a class="card set-card" href="#/fizjo?zestaw=${s.id}">
          <div class="set-head"><span class="set-icon">${s.icon}</span>
            <div><h2>${esc(s.name)}</h2><p class="muted">${s.exercises.length} ${plural(s.exercises.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · ok. ${estimateMinutes(s.exercises, EXERCISES)} min${doneToday ? ' · <b class="ok">✓ dziś zrobione</b>' : ''}</p></div>
          </div>
          <div class="week-dots">${week.days.map((d, i) => `<span class="wd ${d.done ? 'done' : ''} ${d.today ? 'today' : ''}">${DAY_LETTERS[i]}</span>`).join('')}
            <small class="muted">${week.count}/${s.goal} dni${st > 1 ? ` · 🔥 ${st} z rzędu` : ''}</small></div>
        </a>`;
      }).join('')}
      <p class="muted center">Ćwiczenia nie zastępują porady lekarza ani fizjoterapeuty.</p>`;
    bindPersonChips(view, render);
    view.querySelector('#dropRun')?.addEventListener('click', () => { if (confirm('Odrzucić przerwane ćwiczenia?')) { clearRun(); render(); } });
  }

  // ----- Zestaw -----
  function renderSet(set) {
    const person = currentPerson();
    const t = today();
    const { physioLogs } = getState();
    const grid = weekGrid(physioLogs, person.id, set.id, t, 4);
    const doneToday = !!findLog(physioLogs, person.id, set.id, t);
    view.innerHTML = `
      <section class="card">
        <div class="set-head"><span class="set-icon">${set.icon}</span>
          <div><h2>${esc(set.name)}</h2><p class="muted">${esc(set.desc)}</p></div></div>
        <p class="muted">${set.exercises.length} ${plural(set.exercises.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · ok. ${estimateMinutes(set.exercises, EXERCISES)} min z przerwami</p>
        ${personChipsHtml()}
        <a class="btn primary big" href="#/fizjo?zestaw=${set.id}&cw=1">▶ Ćwicz ze mną</a>
        <button class="btn ${doneToday ? 'ok-btn' : 'ghost'}" id="today">${doneToday ? `✓ Dziś zrobione – ${esc(person.name)}` : '✓ Zrobione dziś (bez prowadzenia)'}</button>
      </section>

      <section class="card">
        <div class="card-head"><h3>Postęp – ${esc(person.name)}</h3><span class="muted">cel: ${set.goal} dni w tyg.</span></div>
        <div class="tracker">
          <span></span>${DAY_LETTERS.map((d) => `<span class="th">${d}</span>`).join('')}<span class="th">✓</span>
          ${grid.map((w, wi) => `<span class="th">T${wi + 1}</span>${w.days.map((d) => `<button type="button" class="td ${d.done ? 'done' : ''} ${d.today ? 'today' : ''}"
            data-day="${d.key}" ${d.future ? 'disabled' : ''} aria-label="${d.key}">${d.done ? '✓' : ''}</button>`).join('')}<span class="tc ${w.count >= set.goal ? 'ok' : ''}">${w.count}</span>`).join('')}
        </div>
        <p class="muted">Dotknij dnia, żeby go odhaczyć albo cofnąć. Ostatni wiersz to bieżący tydzień.</p>
      </section>

      ${reminderCardHtml(set)}

      ${set.exercises.map((id, i) => {
        const ex = EXERCISES[id];
        return `<section class="card ex-card">
          <div class="ex-head"><span class="ex-no">${i + 1}</span><div><h3>${esc(ex.name)}</h3>
            <div>${tagHtml(ex)} <b>${esc(doseText(ex))}</b></div></div></div>
          ${fig(id)}
          <ol class="ex-steps">${ex.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        </section>`;
      }).join('')}

      <section class="card"><h3>Zasady</h3><ul class="ex-steps">${set.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="legend-row"><span class="lg lg-hl"></span>rozciągany mięsień <span class="lg lg-st"></span>wzmacniany mięsień</p></section>
      ${set.doctor ? `<section class="card warn-card"><h3>Kiedy do lekarza lub fizjoterapeuty?</h3>
        <p>Gdy:</p><ul class="ex-steps">${set.doctor.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>` : ''}`;

    bindPersonChips(view, render);
    bindReminder(set);
    view.querySelector('#today').addEventListener('click', () => {
      update((s) => { s.physioLogs = toggleDay(s.physioLogs, { person: person.id, setId: set.id, date: t }, uid); });
      render();
    });
    view.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
      update((s) => { s.physioLogs = toggleDay(s.physioLogs, { person: person.id, setId: set.id, date: b.dataset.day }, uid); });
      render();
    }));
  }

  // ----- Przypomnienie -----
  function reminderInfo(set) {
    const names = people().map((p) => p.name).join(' i ');
    const base = `${location.origin}${location.pathname}`;
    return { title: `${set.icon} ${set.short} – ćwiczenia (${names})`, url: `${base}#/fizjo?zestaw=${set.id}&cw=1` };
  }

  function reminderCardHtml(set) {
    const r = getState().settings.physioReminders?.[set.id];
    if (!r) {
      return `<section class="card"><h3>⏰ Przypomnienie</h3>
        <p class="muted">Codzienne przypomnienie w kalendarzu telefonu, a wieczorem baner w aplikacji, jeśli ktoś jeszcze nie ćwiczył.</p>
        <div class="add-row"><input type="time" id="remTime" value="20:00" aria-label="Godzina"><button type="button" class="btn primary" id="remOn">Włącz</button></div>
      </section>`;
    }
    return `<section class="card"><div class="card-head"><h3>⏰ Przypomnienie – codziennie ${esc(r.time)}</h3>
        <button type="button" class="icon" id="remOff" aria-label="Wyłącz przypomnienie">✕</button></div>
      <p class="muted">Od ${esc(r.time)} w aplikacji pojawi się baner, jeśli ktoś dziś nie ćwiczył. Powiadomienie na telefonie da kalendarz – dodaj wydarzenie jednym z przycisków (wystarczy raz):</p>
      <div class="row"><button type="button" class="btn" id="remIcs">📅 Kalendarz telefonu</button>
        <a class="btn" id="remGoogle" href="${esc(googleCalendarUrl({ ...reminderInfo(set), time: r.time, startDate: today() }))}" target="_blank" rel="noopener">Kalendarz Google</a></div>
      <p class="muted small-note">Wydarzenie ma link „Ćwicz ze mną”. W dni, gdy ćwiczenia są już zrobione, powiadomienie z kalendarza po prostu zignoruj.</p>
    </section>`;
  }

  function bindReminder(set) {
    view.querySelector('#remOn')?.addEventListener('click', () => {
      const time = view.querySelector('#remTime').value || '20:00';
      update((s) => { s.settings.physioReminders = { ...(s.settings.physioReminders || {}), [set.id]: { time } }; });
      toast(`Przypomnienie o ${time} – dodaj je jeszcze do kalendarza`);
      render();
    });
    view.querySelector('#remOff')?.addEventListener('click', () => {
      if (!confirm('Wyłączyć baner przypomnienia? Wydarzenie w kalendarzu usuń w kalendarzu telefonu.')) return;
      update((s) => {
        const rest = { ...(s.settings.physioReminders || {}) };
        delete rest[set.id];
        s.settings.physioReminders = rest;
      });
      render();
    });
    view.querySelector('#remIcs')?.addEventListener('click', () => {
      const r = getState().settings.physioReminders?.[set.id];
      if (!r) return;
      const ics = reminderIcs({ setId: set.id, ...reminderInfo(set), time: r.time, startDate: today() });
      const name = `przypomnienie-${set.id}.ics`;
      const file = new File([ics], name, { type: 'text/calendar' });
      // Pobranie pliku .ics – po otwarciu telefon proponuje dodanie wydarzenia do kalendarza.
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('Pobrano plik – otwórz go, żeby dodać do kalendarza');
    });
  }

  // ----- Ćwicz ze mną -----
  function renderRun(set) {
    const person = currentPerson();
    const steps = [{ kind: 'rest', secs: 5, label: 'Przygotuj się', exId: set.exercises[0] }, ...buildSteps(set.exercises, EXERCISES)];
    let run = loadRun();
    if (!run || run.setId !== set.id) {
      run = { setId: set.id, person: person.id, personName: person.name, idx: 0, phaseStart: Date.now(), paused: false, startedAt: Date.now() };
      saveRun(run);
    }
    lock();
    const workTotal = steps.filter((s) => s.kind !== 'rest').length;

    function draw() {
      clearInterval(interval);
      if (run.idx >= steps.length) return renderDone(set, run);
      const step = steps[run.idx];
      const ex = EXERCISES[step.exId];
      const workDone = steps.slice(0, run.idx).filter((s) => s.kind !== 'rest').length;
      const isRest = step.kind === 'rest';
      view.innerHTML = `
        <div class="run-top">
          <div class="progress"><div style="width:${(workDone / workTotal) * 100}%"></div></div>
          <span class="muted">${esc(run.personName)} · ${workDone}/${workTotal}</span>
        </div>
        <section class="card run-card ${isRest ? 'is-rest' : ''}">
          <p class="run-label">${esc(isRest ? step.label : stepCaption(step))}</p>
          <h2>${isRest && NEXT_LABELS.includes(step.label) ? `Teraz: ${esc(ex.name)}` : esc(ex.name)}</h2>
          ${fig(step.exId, 'run')}
          ${step.kind === 'reps'
            ? `<div class="run-big">${repsText(step.reps)}</div>
               <button class="btn primary big" id="repsDone">✓ Gotowe</button>`
            : `<div class="run-big" id="clock">${fmtSec(step.secs)}</div>`}
          <div class="row run-ctrl">
            <button class="btn" id="prev" ${run.idx === 0 ? 'disabled' : ''} aria-label="Poprzedni krok">⏮</button>
            ${step.kind === 'reps' ? '' : `<button class="btn" id="pause">${run.paused ? '▶ Dalej' : '⏸ Pauza'}</button>`}
            <button class="btn" id="next" aria-label="Następny krok">⏭</button>
          </div>
          <details ${isRest && NEXT_LABELS.includes(step.label) ? 'open' : ''}><summary>Jak to zrobić?</summary>
            <ol class="ex-steps">${ex.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
        </section>
        <button class="btn ghost danger" id="stop">Zakończ</button>`;

      const go = (i) => {
        run.idx = Math.max(0, i);
        run.phaseStart = Date.now();
        run.paused = false;
        run.pausedLeft = null;
        saveRun(run);
        draw();
        window.scrollTo(0, 0);
      };
      view.querySelector('#prev').addEventListener('click', () => go(run.idx - 1));
      view.querySelector('#next').addEventListener('click', () => go(run.idx + 1));
      view.querySelector('#repsDone')?.addEventListener('click', () => { beep(660, 0.12); go(run.idx + 1); });
      view.querySelector('#stop').addEventListener('click', () => {
        if (!confirm('Zakończyć ćwiczenia? Postęp tego zestawu nie zostanie odhaczony.')) return;
        clearRun();
        unlock();
        history.back();
      });
      view.querySelector('#pause')?.addEventListener('click', () => {
        if (run.paused) {
          run.phaseStart = Date.now() - (step.secs - run.pausedLeft) * 1000;
          run.paused = false;
        } else {
          run.pausedLeft = step.secs - (Date.now() - run.phaseStart) / 1000;
          run.paused = true;
        }
        saveRun(run);
        draw();
      });

      if (step.kind === 'reps') return;
      let lastBeep = null;
      const clock = view.querySelector('#clock');
      const tick = () => {
        const left = run.paused ? run.pausedLeft : step.secs - (Date.now() - run.phaseStart) / 1000;
        clock.textContent = fmtSec(left);
        const whole = Math.ceil(left);
        if (!run.paused && whole <= 3 && whole > 0 && whole !== lastBeep) { lastBeep = whole; beep(isRest ? 660 : 880, 0.1); }
        if (!run.paused && left <= 0) {
          beep(isRest ? 1046 : 523, 0.35);
          navigator.vibrate?.(isRest ? 200 : [120, 60, 120]);
          go(run.idx + 1);
        }
      };
      tick();
      interval = setInterval(tick, 200);
    }
    draw();
  }

  function renderDone(set, run) {
    clearInterval(interval);
    unlock();
    const t = today();
    // Zestaw zaplanowany w dzisiejszym treningu odhacza się sam.
    let ticked = null;
    update((s) => {
      s.physioLogs = markDone(s.physioLogs, { person: run.person, setId: set.id, date: t }, uid);
      ticked = tickPhysioItem(s.sessions, set.id, t)?.type || null;
    });
    const minutes = Math.max(1, Math.round((Date.now() - (run.startedAt || Date.now())) / 60000));
    clearRun();
    const st = streak(getState().physioLogs, run.person, set.id, t);
    const cnt = weekCount(getState().physioLogs, run.person, set.id, t);
    view.innerHTML = `
      <section class="card done-card">
        <div class="done-big">🎉</div>
        <h2>Brawo, ${esc(run.personName)}!</h2>
        <p>Zestaw „${esc(set.name)}” zrobiony i odhaczony.</p>
        <p class="muted">W tym tygodniu: ${cnt}/${set.goal} dni${st > 1 ? ` · 🔥 ${st} dni z rzędu` : ''}</p>
        ${ticked ? `<p class="ok"><b>✓ Odhaczono w dzienniku: ${esc(ticked)}</b></p>`
          : '<button class="btn primary big" id="toJournal">📓 Dopisz do dziennika</button>'}
        <button class="btn ghost" id="back">← Wróć</button>
      </section>`;
    view.querySelector('#back').addEventListener('click', () => history.back());
    view.querySelector('#toJournal')?.addEventListener('click', (e) => {
      const text = `Fizjo: ${set.short} (${run.personName})`;
      let added = 'new';
      update((s) => {
        const todays = s.sessions.filter((x) => x.date === t);
        const target = todays.sort((a, b) => (b.created || 0) - (a.created || 0))[0];
        if (target) {
          target.items = [...(target.items || []), { text, done: true }];
          added = target.type;
        } else {
          s.sessions.push({ id: uid(), created: Date.now(), date: t, type: 'Mobilność / rozciąganie', duration: minutes, rpe: null, notes: '', items: [{ text, done: true }] });
        }
      });
      toast(added === 'new' ? 'Dodano trening w dzienniku' : `Dopisano do treningu: ${added}`);
      e.target.disabled = true;
    });
  }

  render();
  return () => {
    clearInterval(interval);
    unlock();
    document.removeEventListener('visibilitychange', onVis);
  };
}
