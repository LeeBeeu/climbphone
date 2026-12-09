// Ekran „Dziś” (start aplikacji): ważenie, dzisiejszy trening i plan tygodnia, Fizjo. Kopia zapasowa – w Ustawieniach.
// Zbiera w jednym miejscu to, co robi się codziennie; szczegóły są w zakładkach (Postępy → Waga, Trening, Dziennik).
import { getState } from './store.js';
import { esc, today } from './ui.js';
import { buildSeries } from './weight-calc.js';
import { btSupported, rememberedInfo } from './scale-bt-read.js';
import { createWeigher, weighMsgHtml } from './scale-weigher.js';
import { sessionCardHtml } from './session.js';
import { sessionStatus, checklistStatus } from './exercises.js';
import { weekKeyOf } from './plan-calc.js';
import { weekPlanStatus } from './today-calc.js';
import { topSessions } from './journal-calc.js';
import { setById as physioSet } from './physio-data.js';
import { peopleOf, findLog } from './physio-calc.js';

const kg = (v) => v.toFixed(1).replace('.', ',');

function weightCardHtml(st, msg) {
  const t = today();
  const todays = st.weightEntries.filter((e) => String(e.measured_at).slice(0, 10) === t)
    .sort((a, b) => String(a.measured_at).localeCompare(String(b.measured_at)));
  const last = todays.at(-1);
  const trend = st.weightEntries.length ? buildSeries(st.weightEntries, st.settings).at(-1)?.trend : null;
  const line = last
    ? `<span class="today-big">${kg(last.weight_kg)} kg</span>${
      last.body_fat_pct == null ? '' : ` <span class="tag">${kg(last.body_fat_pct)} % tł.</span>`} <span class="muted">dziś o ${String(last.measured_at).slice(11, 16)}${
      todays.length > 1 ? ` · ${todays.length} pomiary` : ''}</span>`
    : `<span class="muted">Dziś jeszcze bez pomiaru${trend ? ` · trend ${kg(trend)} kg` : ''}</span>`;
  return `
    <section class="card">
      <div class="card-head"><h2>⚖️ Waga</h2><a class="btn ghost small" href="#/waga">📈 Wykres</a></div>
      <p class="today-line">${line}</p>
      <div class="row">
        ${btSupported() ? '<button type="button" class="btn" id="btWeigh">📶 Odczytaj z wagi</button>' : ''}
        <a class="btn ghost" href="#/waga">✏️ Wpisz ręcznie</a>
      </div>
      <p class="muted" id="btStatus" ${msg?.text ? '' : 'hidden'}>${weighMsgHtml(msg, esc)}</p>
    </section>`;
}

function trainingCardHtml(st) {
  const t = today();
  const week = weekKeyOf(t);
  const done = topSessions(st.sessions).filter((s) => s.date === t); // bez sesji dołączonych do treningu
  const plans = weekPlanStatus(st.plans, st.planChecks, week);
  const mark = (s) => {
    const c = checklistStatus(s);
    return sessionStatus(s, t) === 'done' ? '✓' : `<span class="muted">${c.done}/${c.total}</span>`;
  };
  const doneHtml = done.length ? `<ul class="plain today-list">${done.map((s) => `<li>${mark(s)} ${esc(s.type || 'Trening')}${
    s.duration ? ` <span class="muted">· ${s.duration} min</span>` : ''}</li>`).join('')}</ul>` : '';
  const planHtml = plans.map((p) => `
    <p class="today-plan"><strong>${esc(p.name)}</strong> <span class="muted">– ten tydzień</span></p>
    <div class="today-chips">${p.days.map((d) => `<span class="chip ${d.done >= d.total ? 'chip-done' : ''}">${esc(d.name)} ${
      d.done >= d.total ? '✓' : `${d.done}/${d.total}`}</span>`).join('')}${
      p.pool.total ? `<span class="chip ${p.pool.done >= p.pool.total ? 'chip-done' : ''}">Pula ${p.pool.done}/${p.pool.total}</span>` : ''}</div>`).join('');
  return `
    <section class="card">
      <div class="card-head"><h2>🧗 Trening</h2><a class="btn ghost small" href="#/dziennik">📓 Dziennik</a></div>
      ${done.length ? `<p class="muted">Zapisane dziś:</p>${doneHtml}` : '<p class="muted">Dziś jeszcze bez treningu w dzienniku.</p>'}
      ${planHtml || '<p class="muted">Brak planu na ten tydzień – ułożysz go w zakładce Plany.</p>'}
      ${st.nextSession ? '' : '<a class="btn primary" href="#/trening">＋ Zaplanuj trening</a>'}
    </section>`;
}

// Zestawy z przypomnieniem (Fizjo): kto dziś już ćwiczył.
function physioCardHtml(st) {
  const t = today();
  const sets = Object.keys(st.settings.physioReminders || {}).map(physioSet).filter(Boolean);
  if (!sets.length) return '';
  const people = peopleOf(st.settings);
  return `
    <section class="card">
      <div class="card-head"><h2>🩺 Fizjo</h2><a class="btn ghost small" href="#/fizjo">Wszystkie</a></div>
      ${sets.map((set) => `
        <p>${set.icon} <strong>${esc(set.short)}</strong> <span class="muted">· codziennie ${esc(st.settings.physioReminders[set.id].time)}</span></p>
        <div class="row">${people.map((p) => (findLog(st.physioLogs, p.id, set.id, t)
          ? `<span class="chip chip-done">✓ ${esc(p.name)}</span>`
          : `<a class="btn small primary" href="#/fizjo?zestaw=${set.id}&cw=1&kto=${encodeURIComponent(p.id)}">▶ ${esc(p.name)}</a>`)).join('')}</div>`).join('')}
    </section>`;
}

export function renderToday(view) {
  let msg = null;
  const weigher = createWeigher({
    onStatus: (m) => {
      msg = m;
      const el = view.querySelector('#btStatus');
      if (el) { el.hidden = !m?.text; el.innerHTML = weighMsgHtml(m, esc); }
    },
    onChange: () => render(),
  });

  function render() {
    const st = getState();
    const n = st.weightEntries.length;
    view.innerHTML = `
      ${weightCardHtml(st, msg)}
      ${st.nextSession ? sessionCardHtml() : ''}
      ${trainingCardHtml(st)}
      ${physioCardHtml(st)}
      ${!n && btSupported() && !rememberedInfo() ? `<p class="muted small-note">Masz wagę Fitdays/Raven? „📶 Odczytaj z wagi” połączy ją raz – potem ważenie
        zapisuje się samo, wystarczy stanąć na wadze.</p>` : ''}`;
    view.querySelector('#btWeigh')?.addEventListener('click', () => weigher.start());
    view.querySelector('#btStatus')?.addEventListener('click', (ev) => {
      const u = ev.target.closest('[data-undo]');
      if (u) weigher.undo(u.dataset.undo);
    });
  }

  render();
  weigher.auto();
  return () => weigher.destroy();
}
