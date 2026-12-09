// Ekran „Sesja MoonBoard”: po sesji wpisujesz po kolei problemy (nazwa, wycena, flash / przejście / projekt, próby),
// a „Zapisz sesję” dodaje je do Przejść i jeden trening do Dziennika. Szkic zapisuje się na bieżąco.
// Obliczenia: moonboard-calc.js.
import { autoAttach } from './journal-calc.js';
import { getState, update, uid } from './store.js';
import { esc, toast, today, plural } from './ui.js';
import { SYSTEMS } from './grades.js';
import {
  SETUPS, ANGLES, RESULTS, MB_CRAG, ascentsFromSession, sessionFromDraft, summaryText, problemLine,
} from './moonboard-calc.js';

const KEY = 'climbphone.moonboard';

function loadDraft() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; }
}
function saveDraft(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* brak pamięci */ }
}
const clearDraft = () => { try { localStorage.removeItem(KEY); } catch { /* brak pamięci */ } };

function newDraft() {
  const { settings, ascents } = getState();
  const system = settings.boulderSystem || 'font';
  const lastMb = [...ascents].filter((a) => a.crag === MB_CRAG && a.system === system)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0))[0];
  return {
    date: today(),
    setup: settings.mbSetup || '2016',
    angle: settings.mbAngle || 40,
    system,
    problems: [],
    next: { grade: lastMb?.grade || (system === 'font' ? '6B+' : 'V4'), result: 'top', tries: 1 },
  };
}

export function renderMoonboard(view) {
  let d = loadDraft() || newDraft();
  let saved = null; // { ascents, session } po zapisie

  function render() {
    if (saved) return renderSaved();
    const grades = SYSTEMS[d.system]?.grades || SYSTEMS.font.grades;
    const n = d.next;
    view.innerHTML = `
      <section class="card">
        <h2>🌙 Sesja MoonBoard</h2>
        <p class="muted">Po sesji wpisz problemy z aplikacji MoonBoard. „Zapisz sesję” doda je do Przejść, a trening do Dziennika.</p>
        <div class="grid2">
          <label class="field"><span>Data</span><input type="date" id="mbDate" value="${esc(d.date)}"></label>
          <label class="field"><span>Ustawienie</span>
            <select id="mbSetup">${SETUPS.map((s) => `<option ${s === d.setup ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
          </label>
        </div>
        <div class="seg" id="mbAngle">${ANGLES.map((a) => `<button type="button" data-a="${a}" class="${a === d.angle ? 'active' : ''}">${a}°</button>`).join('')}</div>
      </section>

      <form class="card" id="mbAdd">
        <h3>Dodaj problem</h3>
        <div class="grid2">
          <label class="field"><span>Nazwa</span><input name="name" maxlength="100" autocomplete="off" placeholder="z aplikacji MoonBoard"></label>
          <label class="field"><span>Wycena</span>
            <select name="grade">${grades.map((g) => `<option ${g === n.grade ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
          </label>
        </div>
        <div class="seg" id="mbResult">${RESULTS.map(([k, label]) => `<button type="button" data-r="${k}" class="${k === n.result ? 'active' : ''}">${label}</button>`).join('')}</div>
        <div class="stepper" id="mbTries" ${n.result === 'flash' ? 'hidden' : ''}>
          <button type="button" class="btn" data-t="-1" aria-label="Mniej prób">−</button>
          <div class="center"><b id="mbTriesN">${n.tries}</b> <span class="muted" id="mbTriesL">${plural(n.tries, 'próba', 'próby', 'prób')}</span></div>
          <button type="button" class="btn" data-t="1" aria-label="Więcej prób">+</button>
        </div>
        <button class="btn primary big">+ Dodaj problem</button>
      </form>

      ${d.problems.length ? `
      <section class="card">
        <h3>Problemy (${d.problems.length})</h3>
        <p class="muted" id="mbSum">${esc(summaryText(d, grades))}</p>
        <ul class="list">${d.problems.map((p, i) => `
          <li class="item">
            <div class="item-main"><div class="item-title">${p.result === 'project' ? '○' : '✓'} ${esc(problemLine(p))}</div></div>
            <div class="item-actions"><button class="icon" data-del="${i}" aria-label="Usuń">✕</button></div>
          </li>`).join('')}
        </ul>
      </section>
      <section class="card">
        <div class="grid2">
          <label class="field"><span>Czas sesji (min)</span>
            <input type="number" id="mbDur" min="1" max="600" inputmode="numeric" value="${defaultMinutes()}"></label>
          <label class="field"><span>Intensywność (RPE)</span>
            <select id="mbRpe"><option value="">–</option>${Array.from({ length: 10 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>Notatka</span><textarea id="mbNote" rows="2" placeholder="samopoczucie, skóra, co poprawić"></textarea></label>
        <button class="btn primary big" id="mbSave">💾 Zapisz sesję</button>
        <button class="btn ghost" id="mbDrop">Odrzuć szkic</button>
      </section>` : ''}`;
    bind(grades);
  }

  // Czas od pierwszego wpisanego problemu – gdy wpisujesz na bieżąco; przy wpisie po sesji domyślnie 60 min.
  function defaultMinutes() {
    const min = d.startedAt ? Math.round((Date.now() - d.startedAt) / 60000) : 0;
    return min >= 15 && min <= 300 ? min : 60;
  }

  function bind(grades) {
    const $ = (q) => view.querySelector(q);
    const keep = () => saveDraft(d);
    $('#mbDate').addEventListener('change', (e) => { d.date = e.target.value || today(); keep(); });
    $('#mbSetup').addEventListener('change', (e) => { d.setup = e.target.value; keep(); rememberSetup(); refreshSummary(grades); });
    view.querySelectorAll('#mbAngle button').forEach((b) => b.addEventListener('click', () => {
      d.angle = Number(b.dataset.a);
      view.querySelectorAll('#mbAngle button').forEach((x) => x.classList.toggle('active', x === b));
      keep();
      rememberSetup();
      refreshSummary(grades);
    }));

    const form = $('#mbAdd');
    form.elements.grade.addEventListener('change', (e) => { d.next.grade = e.target.value; keep(); });
    view.querySelectorAll('#mbResult button').forEach((b) => b.addEventListener('click', () => {
      d.next.result = b.dataset.r;
      view.querySelectorAll('#mbResult button').forEach((x) => x.classList.toggle('active', x === b));
      $('#mbTries').hidden = d.next.result === 'flash';
      if (d.next.result === 'top' && d.next.tries < 2) setTries(2);
      keep();
    }));
    const setTries = (t) => {
      d.next.tries = Math.max(1, Math.min(99, t));
      $('#mbTriesN').textContent = d.next.tries;
      $('#mbTriesL').textContent = plural(d.next.tries, 'próba', 'próby', 'prób');
      keep();
    };
    view.querySelectorAll('#mbTries [data-t]').forEach((b) => b.addEventListener('click', () => setTries(d.next.tries + Number(b.dataset.t))));

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      d.problems.push({ name, grade: form.elements.grade.value, result: d.next.result, tries: d.next.tries });
      d.startedAt ||= Date.now();
      d.next = { grade: form.elements.grade.value, result: d.next.result, tries: d.next.result === 'top' ? 2 : 1 };
      keep();
      toast(`Dodano: ${name || form.elements.grade.value}`);
      render();
      view.querySelector('#mbAdd [name="name"]').focus();
    });

    view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      d.problems.splice(Number(b.dataset.del), 1);
      keep();
      render();
    }));

    $('#mbSave')?.addEventListener('click', () => {
      const dur = Number($('#mbDur').value);
      if (!(dur > 0)) { toast('Podaj czas sesji'); $('#mbDur').focus(); return; }
      const session = sessionFromDraft(d, { duration: dur, rpe: $('#mbRpe').value, note: $('#mbNote').value, gradeOrder: grades });
      const now = Date.now();
      const ascents = ascentsFromSession(d, getState().ascents);
      let joined = null;
      update((s) => {
        ascents.forEach((a, i) => s.ascents.push({ id: uid(), created: now + i, ...a }));
        const id = uid();
        s.sessions.push({ id, created: now, ...session });
        joined = autoAttach(s, id, 'moonboard'); // zaplanowany trening z pozycją MoonBoard – odhacza się sam
      });
      clearDraft();
      saved = { ascents, session };
      toast(joined ? `Zapisano i odhaczono w treningu „${joined.type}”` : 'Zapisano sesję');
      render();
    });
    $('#mbDrop')?.addEventListener('click', () => {
      if (!confirm('Odrzucić szkic? Wpisane problemy znikną.')) return;
      clearDraft();
      d = newDraft();
      render();
    });
  }

  function refreshSummary(grades) {
    const p = view.querySelector('#mbSum');
    if (p) p.textContent = summaryText(d, grades);
  }

  function rememberSetup() {
    update((s) => { s.settings.mbSetup = d.setup; s.settings.mbAngle = d.angle; });
  }

  function renderSaved() {
    const sends = saved.ascents.filter((a) => a.style !== 'GO').length;
    view.innerHTML = `
      <section class="card">
        <h2>✅ Zapisano</h2>
        <p>${saved.ascents.length} ${plural(saved.ascents.length, 'problem', 'problemy', 'problemów')} w Przejściach
          (${sends} ${plural(sends, 'przejście', 'przejścia', 'przejść')}${saved.ascents.length - sends ? `, ${saved.ascents.length - sends} jako próby` : ''})
          i trening „Bouldering” w Dzienniku.</p>
        <p class="muted">${esc(saved.session.notes.split('\n')[0])}</p>
        <div class="row">
          <a class="btn" href="#/przejscia">🧗 Przejścia</a>
          <a class="btn" href="#/dziennik">📓 Dziennik</a>
        </div>
        <button class="btn ghost" id="mbNew">Nowa sesja</button>
      </section>`;
    view.querySelector('#mbNew').addEventListener('click', () => { saved = null; d = newDraft(); render(); });
  }

  render();
}
