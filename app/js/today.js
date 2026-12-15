// Ekran „Dziś” (start aplikacji): u góry trzy liczby (waga, tydzień, plan), duży przycisk dzisiejszego treningu
// i kafelki najczęstszych akcji. Szczegóły są w zakładkach (Postępy → Waga, Trening, Dziennik, Plany).
import { getState } from './store.js';
import { esc, today, startOfWeek, fmtMinutes } from './ui.js';
import { buildSeries, trendChange } from './weight-calc.js';
import { btSupported, rememberedInfo } from './scale-bt-read.js';
import { createWeigher, weighMsgHtml } from './scale-weigher.js';
import { checklistStatus } from './exercises.js';
import { weekKeyOf } from './plan-calc.js';
import { weekPlanStatus, planDaysTotal, weekTotals, todayHero } from './today-calc.js';
import { topSessions } from './journal-calc.js';
import { sessionProgress, placeLabel } from './session-calc.js';
import { setById as physioSet } from './physio-data.js';
import { peopleOf, findLog } from './physio-calc.js';
import { openJournalWith } from './journal.js';
import { openAscentForm } from './ascents.js';

const kg = (v) => v.toFixed(1).replace('.', ',');
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateLong = () => new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());

// Postęp listy: najbliższy trening (checklista) albo wpis dziennika.
const progress = (s) => (Array.isArray(s.gear) ? sessionProgress(s) : checklistStatus(s));

// Ikony kafelków (obrys w kolorze tekstu przycisku).
const svg = (body, color = 'var(--accent)') => `<svg class="dz-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  scale: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 10a3.5 3.5 0 0 1 7 0"/><path d="M12 10l1.5-2"/>'),
  timer: svg('<circle cx="12" cy="13" r="7"/><path d="M12 13V9.5M10 3h4"/>'),
  book: svg('<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M9 9h5M9 13h5"/>'),
  peak: svg('<path d="M3 19L10 7l4 6 2-3 5 9z"/>'),
  heart: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>', 'var(--ok)'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', 'var(--fl)'),
};

function statsHtml(st, t) {
  const series = st.weightEntries.length ? buildSeries(st.weightEntries, st.settings) : [];
  const trend = series.at(-1)?.trend;
  const ch = trendChange(series, 7);
  const week = weekTotals(topSessions(st.sessions), dayKey(startOfWeek()), t, checklistStatus);
  const plan = planDaysTotal(weekPlanStatus(st.plans, st.planChecks, weekKeyOf(t)));
  const pct = plan.total ? Math.round((plan.done / plan.total) * 100) : 0;
  return `<div class="dz-stats">
    <a class="dz-stat" href="#/waga"><span>Waga</span><b>${trend ? kg(trend) : '–'}</b>
      <small class="${ch == null ? 'muted' : ch <= 0 ? 'ok-txt' : 'bad-txt'}">${ch == null ? 'trend' : `${ch > 0 ? '+' : '−'}${kg(Math.abs(ch))} kg / 7 dni`}</small></a>
    <a class="dz-stat" href="#/dziennik"><span>Tydzień</span><b>${week.count} tren.</b><small class="muted">${week.minutes ? fmtMinutes(week.minutes) : 'jeszcze nic'}</small></a>
    <a class="dz-stat" href="#/plany"><span>Plan</span><b>${plan.total ? `${plan.done} / ${plan.total}` : '–'}</b>
      ${plan.total ? `<span class="dz-bar"><span style="width:${pct}%"></span></span>` : '<small class="muted">brak planu</small>'}</a>
  </div>`;
}

function heroHtml(st, t) {
  const ns = st.nextSession ? { ...st.nextSession, title: st.nextSession.title || placeLabel(st.nextSession.place) } : null;
  const h = todayHero({ nextSession: ns, sessions: topSessions(st.sessions), planStatus: weekPlanStatus(st.plans, st.planChecks, weekKeyOf(t)) }, t, progress);
  return `<a class="dz-hero" href="${h.href}">
    <span class="dz-hero-txt"><small>${esc(h.label)}</small><strong>${esc(h.title)}</strong><span>${esc(h.sub)}</span></span>
    <span class="dz-play" aria-hidden="true">${h.kind === 'none' ? '＋' : '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>'}</span>
  </a>`;
}

function tilesHtml(st, t) {
  const todays = st.weightEntries.filter((e) => String(e.measured_at).slice(0, 10) === t)
    .sort((a, b) => String(a.measured_at).localeCompare(String(b.measured_at)));
  const w = todays.at(-1);
  const weighSub = w ? `Dziś ${kg(w.weight_kg)} kg${w.body_fat_pct == null ? '' : ` · ${kg(w.body_fat_pct)} %`}` : 'Bez pomiaru dziś';
  const lastHang = [...st.sessions].filter((s) => s.preset_name).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  const lastAsc = [...st.ascents].sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0))[0];
  const todayN = topSessions(st.sessions).filter((s) => s.date === t).length;
  // Fizjo: pierwszy zestaw z przypomnieniem i czy wszyscy już dziś ćwiczyli.
  const remId = Object.keys(st.settings.physioReminders || {}).find((id) => physioSet(id));
  const rem = remId && physioSet(remId);
  const allDone = rem && peopleOf(st.settings).every((p) => findLog(st.physioLogs, p.id, rem.id, t));
  const physioSub = rem ? `${rem.short} o ${st.settings.physioReminders[remId].time}${allDone ? ' ✓' : ''}` : 'Ćwiczenia z prowadzeniem';

  const tile = (tag, attrs, icon, title, sub) => `<${tag} class="dz-tile" ${attrs}>${ICONS[icon]}
    <span><strong>${title}</strong><small>${esc(sub)}</small></span></${tag}>`;
  return `<div class="dz-tiles">
    ${btSupported() ? tile('button', 'type="button" id="btWeigh"', 'scale', 'Zważ się', weighSub) : tile('a', 'href="#/waga"', 'scale', 'Zważ się', weighSub)}
    ${tile('a', 'href="#/timer"', 'timer', 'Timer zwisów', lastHang ? lastHang.preset_name : 'Zwisy na chwytotablicy')}
    ${tile('button', 'type="button" id="addSession"', 'book', 'Dopisz trening', todayN ? `Dziś zapisane: ${todayN}` : 'Dziennik')}
    ${tile('button', 'type="button" id="addAscent"', 'peak', 'Dodaj przejście', lastAsc ? `Ostatnio ${lastAsc.grade} ${lastAsc.style}` : 'Droga albo boulder')}
    ${tile('a', 'href="#/fizjo"', 'heart', 'Fizjo', physioSub)}
    ${tile('a', 'href="#/moonboard"', 'moon', 'MoonBoard', 'Wpisz sesję')}
  </div>`;
}

// Górny pasek ekranu Dziś: logo, nazwa i data zamiast samego napisu „Dziś” (oszczędza miejsce na ekranie).
export const todayTitleHtml = () => `<span class="dz-title"><img src="icons/icon.svg" alt="" width="32" height="32">
  <span><span class="dz-brand">Climb<span>Phone</span></span><small>${esc(dateLong())}</small></span></span>`;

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
    const t = today();
    view.innerHTML = `
      ${statsHtml(st, t)}
      <p class="muted dz-status" id="btStatus" ${msg?.text ? '' : 'hidden'}>${weighMsgHtml(msg, esc)}</p>
      ${heroHtml(st, t)}
      ${tilesHtml(st, t)}
      ${!st.weightEntries.length && btSupported() && !rememberedInfo() ? `<p class="muted small-note">Masz wagę Fitdays/Raven? „Zważ się” połączy ją raz – potem ważenie
        zapisuje się samo, wystarczy stanąć na wadze.</p>` : ''}`;
    view.querySelector('#btWeigh')?.addEventListener('click', () => weigher.start());
    view.querySelector('#btStatus')?.addEventListener('click', (ev) => {
      const u = ev.target.closest('[data-undo]');
      if (u) weigher.undo(u.dataset.undo);
    });
    view.querySelector('#addSession').addEventListener('click', () => { openJournalWith({}); location.hash = '#/dziennik'; });
    view.querySelector('#addAscent').addEventListener('click', () => { openAscentForm(); location.hash = '#/przejscia'; });
  }

  render();
  weigher.auto();
  return () => weigher.destroy();
}
