// Ekran „Waga” – moduł masy ciała wzorem Libry (Etap 1 w docs/specyfikacja.md).
import { getState, update, uid } from './store.js';
import { esc, toast, plural, parseDate, monthLabel, today as todayKey } from './ui.js';
import * as W from './weight-calc.js';
import { parseWeightCsv, splitDuplicates, toWeightCsv } from './weight-csv.js';
import { strengthProtocols, strengthSeries, fmtAdded } from './load-calc.js';
import { testStrengthEntries } from './tests-calc.js';
import {
  changeStats, monthlyChanges, periodsInWindow, periodNames, validatePeriod, periodChange, maintenance,
} from './weight-stats.js';
import { bmi } from './profile-calc.js';
import { btSupported, rememberedInfo, forgetDevice } from './scale-bt-read.js';
import { createWeigher, weighMsgHtml } from './scale-weigher.js';
import { METRICS, metricEntries, hasFat, nearestPoint, rangeSummary } from './weight-chart-calc.js';
import { yearsOf, monthsWithData, monthTrendChange, devLevel, spanText } from './weight-list-calc.js';

const RANGES = [['14', '2 tyg.'], ['30', 'Mies.'], ['90', '3 mies.'], ['365', 'Rok'], ['all', 'Całość']];
const STATUS = {
  on_pace: ['w zakresie', 'ok'],
  too_fast: ['za szybko', 'warn'],
  too_slow: ['za wolno', 'warn'],
  flat: ['stoi', 'warn'],
  wrong_way: ['w przeciwną stronę', 'bad'],
  in_goal: ['w celu', 'ok'],
};
export const DEFAULT_HINT = 'Więcej spacerów, nie mniej kalorii.';
const STALE_DAYS = 7;

// Stan widoku zapamiętany między przełączeniami zakładek.
let range = '90';
let zoomWin = null;        // okno wykresu {start, end} po przesunięciu albo zbliżeniu palcami; null = zakres z przycisków
let listYear = null;       // rok pokazany na liście pomiarów (null = ostatni z pomiarami)
let editingId = null;
let goalFormOpen = false;
let pendingImport = null;
let strengthPreset = null; // protokół na wykresie siły względnej
let metric = 'weight';     // wskaźnik na wykresie (METRICS)
let selDay = null;         // dzień wskazany palcem na wykresie
let full = false;          // wykres na cały ekran (jak w Librze)
let geo = null;            // geometria ostatnio narysowanego wykresu – do przeliczenia dotknięcia na dzień

const kg = (v, digits = 1) => (v === null || v === undefined ? '–' : v.toFixed(digits).replace('.', ','));
const signedKg = (v, digits = 1) =>
  (v === null || v === undefined ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${kg(Math.abs(v), digits)}`);
const fmtDay = (key, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  parseDate(key).toLocaleDateString('pl-PL', opts);
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const toInput = (date) => W.toLocalISO(date).slice(0, 16);
const num = (s) => (String(s ?? '').trim() === '' ? null : parseFloat(String(s).replace(',', '.')));
const byTime = (a, b) => Date.parse(a.measured_at) - Date.parse(b.measured_at);

export const activeGoal = (st = getState()) => [...st.weightGoals].reverse().find((g) => !g.ended_at) || null;

function computeModel() {
  const st = getState();
  const entries = st.weightEntries;
  const series = W.buildSeries(entries, st.settings);
  const goal = activeGoal(st);
  const last = series.at(-1) || null;
  const today = todayKey();
  const v = W.pace(series);
  const status = last ? W.paceStatus(v, last.trend, goal) : null;
  return {
    entries,
    series,
    goal,
    last,
    today,
    v,
    status,
    lastEntry: [...entries].sort(byTime).at(-1) || null,
    todayCount: entries.filter((e) => W.dayKey(e.measured_at) === today).length,
    paceN: last ? series.filter((p) => p.day > last.day - W.PACE_WINDOW_DAYS).length : 0,
    week: W.trendChange(series, 7),
    forecast: last ? W.forecast(series, v, goal, today) : null,
    plateau: !!goal && status !== 'in_goal' && W.isPlateau(series),
    stale: last ? W.dayNumber(today) - last.day > STALE_DAYS : false,
    ...strengthModel(st.sessions, series, testStrengthEntries(st.strengthTests)),
    stats: changeStats(series),
    months: monthlyChanges(series, 12),
    periods: st.weightPeriods,
    maint: goal ? maintenance(series, goal) : null,
    bmi: st.settings.show_bmi && last ? bmi(last.trend, st.settings.height_cm) : null,
    hasFat: hasFat(entries),
    // Serie wskaźników tłuszczu – liczone tylko, gdy są pomiary z % tłuszczu (trend tą samą metodą co waga).
    metrics: hasFat(entries)
      ? Object.fromEntries(Object.keys(METRICS).map((k) => [k, k === 'weight' ? series : W.buildSeries(metricEntries(entries, k), st.settings)]))
      : { weight: series },
  };
}

// Siła względna (MC-52): sesje z timera z zapisanym obciążeniem, wybrany protokół.
function strengthModel(sessions, series, extra) {
  const protocols = strengthProtocols(sessions, extra);
  if (!protocols.some((p) => p.id === strengthPreset)) strengthPreset = protocols[0]?.id ?? null;
  return { protocols, strength: strengthPreset ? strengthSeries(sessions, strengthPreset, series, extra) : [] };
}

// ---------- Wpis pomiaru (MC-01…MC-05) ----------

function entryHtml(m) {
  const e = editingId ? m.entries.find((x) => x.id === editingId) : null;
  const base = e ? e.weight_kg : m.lastEntry?.weight_kg;
  return `
    <section class="card entry">
      <div class="card-head">
        <h2>${e ? 'Edytuj pomiar' : 'Waga'}</h2>
        ${!e && m.todayCount ? `<span class="muted">dziś zapisano ${m.todayCount}×</span>` : ''}
      </div>
      <div class="stepper">
        <button type="button" class="btn step" data-step="-0.1" aria-label="Mniej o 0,1 kg">−</button>
        <label class="kg-input">
          <input id="kg" type="text" inputmode="decimal" autocomplete="off" aria-label="Waga w kg"
            value="${base === undefined ? '' : kg(base)}" placeholder="np. 78,5">
          <span>kg</span>
        </label>
        <button type="button" class="btn step" data-step="0.1" aria-label="Więcej o 0,1 kg">+</button>
      </div>
      ${!e && btSupported() ? `<div class="row bt-weigh"><button type="button" class="btn ghost" id="btWeigh">📶 Odczytaj z wagi</button></div>
        ${rememberedInfo() ? `<p class="muted small-note">Waga: ${esc(rememberedInfo().name || 'zapamiętana')} · <button type="button" class="link" id="btForget">wybierz inną</button>
          ${navigator.bluetooth.getDevices ? '' : '<br>Żeby nie wybierać wagi z listy, włącz w chrome://flags „Web Bluetooth new permissions backend”.'}</p>` : ''}
        <p class="muted" id="btStatus" hidden></p>` : ''}
      <details ${e ? 'open' : ''}>
        <summary>Data i godzina, % tłuszczu, notatka</summary>
        <div class="grid2">
          <label class="field"><span>Data i godzina</span>
            <input type="datetime-local" id="when" value="${toInput(e ? new Date(e.measured_at) : new Date())}">
          </label>
          <label class="field"><span>% tkanki tłuszczowej</span>
            <input type="text" inputmode="decimal" id="fat" value="${e?.body_fat_pct == null ? '' : kg(e.body_fat_pct)}" placeholder="opcjonalnie">
          </label>
        </div>
        <label class="field"><span>Notatka</span>
          <input id="note" maxlength="200" value="${esc(e?.note)}" placeholder="np. po wyjeździe, przeziębienie">
        </label>
      </details>
      <div class="row">
        ${e ? '<button type="button" class="btn ghost danger" id="delete">Usuń</button><button type="button" class="btn ghost" id="cancel">Anuluj</button>' : ''}
        <button type="button" class="btn primary big" id="save">${e ? 'Zapisz zmiany' : 'Zapisz wagę'}</button>
      </div>
    </section>`;
}

// ---------- Kafel: trend, zmiana od tygodnia, tempo, cel (MC-32, MC-13, MC-21…MC-23) ----------

function goalTile(m) {
  if (!m.goal) return ['brak', 'ustaw cel poniżej'];
  const f = m.forecast;
  if (!f) return ['–', ''];
  if (f.status === 'in_goal') return ['w celu ✓', `${kg(m.goal.target_min_kg)}–${kg(m.goal.target_max_kg)} kg`];
  if (f.status === 'unreachable') return ['–', 'przy obecnym tempie cel nie jest osiągany'];
  if (f.status === 'stale') return ['–', 'zważ się, by odświeżyć prognozę'];
  const n = f.daysFromToday;
  return [n === 0 ? 'dziś' : `za ${n} ${plural(n, 'dzień', 'dni', 'dni')}`, fmtDay(f.date)];
}

function formulasHtml(m) {
  const s = getState().settings;
  const dec = (v) => String(v).replace('.', ',');
  const prev = m.series.at(-2);
  const f = m.forecast;
  const trend = s.weight_trend_method === 'ema'
    ? `<p><b>Trend</b> (The Hacker's Diet): T = T<sub>poprz.</sub> + α · (W − T<sub>poprz.</sub>), α = ${dec(s.weight_trend_alpha)}.
        ${prev
          ? `Ostatnio: ${kg(prev.trend, 2)} + ${dec(s.weight_trend_alpha)} · (${kg(m.last.value, 2)} − ${kg(prev.trend, 2)}) = <b>${kg(m.last.trend, 2)} kg</b>.`
          : 'Pierwszy pomiar jest trendem startowym.'}</p>
       <p><b>Wartość dnia</b>: ${s.weight_daily_mode === 'mean' ? 'średnia z pomiarów dnia' : 'pierwszy pomiar dnia'}.
        Dni bez pomiaru nie zmieniają trendu.</p>`
    : `<p><b>Trend</b> (jak w Librze): T = W + (T<sub>poprz.</sub> − W) · e<sup>−Δt / τ</sup>, τ = ${dec(s.weight_trend_tau_days)} dni,
        Δt = czas od poprzedniego pomiaru. Liczy się każdy pomiar; po dniu przerwy nowy pomiar waży ok. 13%,
        a po długiej przerwie trend szybko zbliża się do nowego pomiaru. Teraz: <b>${kg(m.last.trend, 2)} kg</b>.</p>`;
  return `
    ${trend}
    <p class="muted">Metodę trendu zmienisz w Ustawieniach.</p>
    <p><b>Tempo</b>: 7 × nachylenie prostej dopasowanej metodą najmniejszych kwadratów do trendu z ostatnich
      ${W.PACE_WINDOW_DAYS} dni (${m.paceN} ${plural(m.paceN, 'pomiar', 'pomiary', 'pomiarów')})
      = <b>${m.v === null ? 'za mało danych' : `${signedKg(m.v, 2)} kg/tydz.`}</b>
      Poniżej ±${kg(W.MIN_PACE, 2)} kg/tydz. trend uznajemy za stojący.</p>
    <p><b>Prognoza</b>: dni do celu = |trend − granica celu| / (|tempo| / 7)${f?.status === 'date'
      ? ` = |${kg(f.from.trend, 2)} − ${kg(f.target)}| / (${kg(Math.abs(m.v), 2)} / 7) = ${f.days} dni od ostatniego pomiaru → ${fmtDay(f.date)}`
      : ''}. Liczona tylko, gdy tempo prowadzi do celu i wynosi co najmniej ${kg(W.MIN_PACE, 2)} kg/tydz.</p>
    <p><b>Zastój</b>: trend zmienił się w ostatnich ${W.PLATEAU_DAYS} dniach o mniej niż ${kg(W.PLATEAU_KG)} kg.</p>`;
}

function summaryHtml(m) {
  if (!m.last) {
    return `<section class="card"><p class="muted">Dodaj pierwszy pomiar, a pojawi się trend, tempo i prognoza celu.
      Historię z Libry wczytasz na dole ekranu (Import CSV).</p></section>`;
  }
  const st = m.status && STATUS[m.status];
  const [goalBig, goalSmall] = goalTile(m);
  return `
    <section class="card">
      <div class="tiles">
        <div class="tile"><span>Trend</span><b>${kg(m.last.trend)} kg</b>
          <small>ostatni pomiar ${kg(m.lastEntry.weight_kg)} kg</small></div>
        <div class="tile"><span>Od tygodnia</span><b>${m.week === null ? '–' : `${signedKg(m.week)} kg`}</b>
          <small>zmiana trendu</small></div>
        <div class="tile"><span>Tempo</span><b>${m.v === null ? '–' : signedKg(m.v, 2)}</b>
          <small>kg/tydz. ${st ? `<span class="badge ${st[1]}">${st[0]}</span>` : ''}</small></div>
        <div class="tile"><span>Cel</span><b>${goalBig}</b><small>${goalSmall}</small></div>
      </div>
      ${m.stale ? `<div class="hint">Ostatni pomiar był ${fmtDay(m.last.date)}. Trend i tempo dotyczą tamtego dnia.</div>` : ''}
      ${m.plateau ? `<div class="hint">💡 Trend stoi od ${W.PLATEAU_DAYS} dni (zmiana poniżej ${kg(W.PLATEAU_KG)} kg). ${esc(m.goal.plateau_hint || DEFAULT_HINT)}</div>` : ''}
      ${m.maint?.inGoal ? `<div class="hint maint ${m.maint.warn ? 'warn' : ''}">🎯 Utrzymanie: trend w celu od ${m.maint.days} ${m.maint.days === 1 ? 'dnia' : 'dni'}
        (od ${fmtDay(m.maint.since)}).${m.maint.drift !== null ? ` Zmiana w 14 dni: ${signedKg(m.maint.drift)} kg.` : ''}
        ${m.maint.warn ? ' Trend szybko się przesuwa – pilnuj, żeby nie wyjść z przedziału.' : ''}</div>` : ''}
      <details class="info"><summary>ⓘ Jak to liczymy?</summary>${formulasHtml(m)}</details>
    </section>`;
}

// ---------- Statystyki i zmiany miesięczne (MC-33, MC-34) ----------

function statsHtml(m) {
  if (!m.last) return '';
  const tile = (label, c) => `<div class="tile"><span>${label}</span><b>${c ? `${signedKg(c.kg)} kg` : '–'}</b>
    <small>${c ? `${c.pct > 0 ? '+' : c.pct < 0 ? '−' : '±'}${kg(Math.abs(c.pct), 1)}%` : 'za krótka historia'}</small></div>`;
  const max = Math.max(0.1, ...m.months.map((x) => Math.abs(x.change)));
  const bars = m.months.length ? `
    <h3 class="sub-title">Zmiany miesięczne <small class="muted">(trend na koniec miesiąca)</small></h3>
    <div class="mbars" style="grid-template-columns: repeat(${m.months.length}, minmax(0, 1fr))" role="img" aria-label="Zmiany trendu wagi miesiąc do miesiąca">
      ${m.months.map((x) => `<div class="mbar" title="${monthLabel(`${x.month}-01`)}: ${signedKg(x.change)} kg">
        <div class="mbar-up">${x.change > 0 ? `<span class="pos" style="height:${Math.round((x.change / max) * 100)}%"></span>` : ''}</div>
        <div class="mbar-down">${x.change < 0 ? `<span class="neg" style="height:${Math.round((-x.change / max) * 100)}%"></span>` : ''}</div>
        <small>${parseDate(`${x.month}-01`).toLocaleDateString('pl-PL', { month: 'short' })}</small>
        <small class="mval">${signedKg(x.change)}</small></div>`).join('')}
    </div>` : '';
  return `
    <section class="card">
      <h2>Statystyki</h2>
      <div class="tiles">
        ${tile('Tydzień', m.stats.week)}${tile('Miesiąc', m.stats.month)}${tile('Rok', m.stats.year)}${tile('Od początku', m.stats.all)}
      </div>
      ${m.bmi ? `<p class="muted">BMI: <strong>${kg(m.bmi)}</strong> (wzrost z profilu w Ustawieniach; u wspinaczy mało miarodajne).</p>` : ''}
      ${bars}
    </section>`;
}

// ---------- Okresy (MC-40, MC-41) ----------

let periodFormOpen = false;

function periodsHtml(m) {
  const list = [...m.periods].sort((a, b) => b.start.localeCompare(a.start));
  return `
    <section class="card">
      <div class="card-head"><h2>Okresy</h2>
        <button class="btn ghost small" id="addPeriod">${periodFormOpen ? 'Zwiń' : '+ Okres'}</button></div>
      <p class="muted">Np. „redukcja” albo „blok Chulilla” – widoczne jako pasy na wykresach wagi, siły względnej, testów i w analityce.</p>
      ${periodFormOpen ? `
      <form id="periodForm">
        <label class="field"><span>Nazwa</span><input name="name" maxlength="40" list="periodNames" required placeholder="np. redukcja"></label>
        <datalist id="periodNames">${periodNames(m.periods).map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="grid2">
          <label class="field"><span>Od</span><input type="date" name="start" value="${m.today}" required></label>
          <label class="field"><span>Do <small>(puste = trwa)</small></span><input type="date" name="end"></label>
        </div>
        <button class="btn primary">Zapisz okres</button>
      </form>` : ''}
      ${list.length ? `<ul class="plain">${list.map((p) => {
        const ch = periodChange(m.series, p, m.today);
        return `<li><strong>${esc(p.name)}</strong> <small class="muted">${fmtDay(p.start)} – ${p.end ? fmtDay(p.end) : 'trwa'}</small>
          ${ch !== null ? ` · trend ${signedKg(ch)} kg` : ''}
          <button class="icon" data-delp="${p.id}" aria-label="Usuń okres ${esc(p.name)}">🗑️</button></li>`;
      }).join('')}</ul>` : ''}
    </section>`;
}

// ---------- Wykres (MC-30, MC-31) ----------

const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20];

function chartWindow(m) {
  if (zoomWin) return zoomWin;
  const today = W.dayNumber(m.today);
  if (range === 'all') {
    const fEnd = m.forecast?.status === 'date' ? Math.min(W.dayNumber(m.forecast.date), today + 365) : today;
    const end = Math.max(today, fEnd);
    const start = Math.min(m.series[0]?.day ?? end - 14, end - 14);
    return { start, end };
  }
  return { start: today - Number(range), end: today };
}

function xTicks(start, end, maxTicks) {
  const span = end - start;
  if (span <= 120) {
    const step = [1, 2, 3, 7, 14, 21, 28].find((s) => span / s <= maxTicks) || 28;
    const ticks = [];
    for (let d = Math.ceil(start / step) * step; d <= end; d += step) ticks.push(d);
    return ticks.map((d) => [d, fmtDay(W.keyFromDayNumber(d), { day: 'numeric', month: 'short' })]);
  }
  const every = [1, 2, 3, 6, 12, 24, 36].find((k) => span / (30.4 * k) <= maxTicks) || 36;
  const ticks = [];
  const s = parseDate(W.keyFromDayNumber(start));
  const cur = new Date(s.getFullYear(), s.getMonth() + 1, 1);
  while (W.dayNumber(W.dayKey(cur)) <= end) {
    const month = cur.getMonth();
    const show = every >= 12 ? month === 0 && cur.getFullYear() % (every / 12) === 0 : month % every === 0;
    if (show) {
      const label = every >= 12 ? String(cur.getFullYear())
        : cur.toLocaleDateString('pl-PL', span > 400 ? { month: 'short', year: '2-digit' } : { month: 'short' });
      ticks.push([W.dayNumber(W.dayKey(cur)), label]);
    }
    cur.setMonth(cur.getMonth() + 1);
  }
  return ticks;
}

function drawChart(el, m) {
  const width = Math.max(260, el.clientWidth);
  // Na pełnym ekranie wykres zajmuje całą wolną wysokość (w pionie i w poziomie).
  const height = full ? Math.max(160, el.clientHeight) : 260;
  const pad = { l: 40, r: 12, t: 14, b: 24 };
  const isW = metric === 'weight';
  const unit = METRICS[metric].unit;
  const series = m.metrics[metric] || [];
  if (!series.length) {
    el.innerHTML = `<div class="empty">${isW ? 'Brak pomiarów do pokazania.' : 'Brak pomiarów z % tłuszczu.'}</div>`;
    geo = null;
    return null;
  }

  const { start, end } = chartWindow(m);
  // Ładujemy tylko widoczne dane (MC-31) plus po jednym punkcie za krawędziami, żeby linia trendu była ciągła.
  let first = series.findIndex((p) => p.day >= start);
  if (first === -1) first = series.length;
  let after = series.findIndex((p) => p.day > end);
  after = after === -1 ? series.length : after + 1;
  const trendPts = series.slice(Math.max(0, first - 1), after);
  const dots = trendPts.filter((p) => p.day >= start && p.day <= end);
  const f = isW && m.forecast?.status === 'date' ? m.forecast : null;
  const goal = isW ? m.goal : null;

  const ys = [...dots.map((p) => p.value), ...trendPts.map((p) => p.trend)];
  if (goal) ys.push(goal.target_min_kg, goal.target_max_kg);
  if (!ys.length) ys.push(series.at(-1).trend);
  let lo = Math.min(...ys) - 0.3;
  let hi = Math.max(...ys) + 0.3;
  const step = NICE.find((x) => (hi - lo) / x <= 5) || 20;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;

  const X = (d) => pad.l + ((d - start) / (end - start)) * (width - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const today = W.dayNumber(m.today);
  const bottom = height - pad.b;

  let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"
    aria-label="Wykres: ${esc(METRICS[metric].label)} i trend"><defs><clipPath id="plot"><rect x="${pad.l}" y="0" width="${width - pad.l - pad.r}" height="${height}"/></clipPath>
    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ch-fill-top"/><stop offset="1" class="ch-fill-bottom"/></linearGradient></defs>`;
  for (let v = lo; v <= hi + 1e-9; v += step) {
    svg += `<line class="ch-grid" x1="${pad.l}" x2="${width - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/>
      <text class="ch-label" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${kg(v, step < 1 ? 1 : 0)}</text>`;
  }
  for (const [d, label] of xTicks(start, end, Math.max(2, Math.floor((width - pad.l - pad.r) / 62)))) {
    svg += `<text class="ch-label" x="${X(d)}" y="${height - 6}" text-anchor="middle">${label}</text>`;
  }
  svg += '<g clip-path="url(#plot)">';
  if (goal) {
    svg += `<rect class="ch-goal" x="${pad.l}" width="${width - pad.l - pad.r}"
      y="${Y(goal.target_max_kg)}" height="${Y(goal.target_min_kg) - Y(goal.target_max_kg)}"/>`;
  }
  // Okresy (MC-41): pasy na całą wysokość z nazwą u góry.
  for (const p of periodsInWindow(m.periods, start, end, m.today)) {
    const x1 = X(Math.max(p.s, start));
    const x2 = X(Math.min(p.e + 1, end));
    svg += `<rect class="ch-period" x="${x1}" y="${pad.t}" width="${Math.max(2, x2 - x1)}" height="${height - pad.t - pad.b}"><title>${esc(p.name)}</title></rect>
      <text class="ch-period-label" x="${x1 + 3}" y="${pad.t + 10}">${esc(p.name)}</text>`;
  }
  if (today >= start && today <= end) {
    svg += `<line class="ch-today" x1="${X(today)}" x2="${X(today)}" y1="${pad.t}" y2="${bottom}"/>`;
  }
  // Pole pod linią trendu (jak w Fitdays) – łatwiej zobaczyć kierunek.
  if (trendPts.length > 1) {
    svg += `<path class="ch-area" d="M${X(trendPts[0].day)},${bottom} ${trendPts.map((p) => `L${X(p.day)},${Y(p.trend)}`).join(' ')} L${X(trendPts.at(-1).day)},${bottom} Z"/>`;
  }
  // Pomiary z kreską do trendu (jak w Librze): ponad trendem / pod trendem w innym kolorze.
  // Przy masie beztłuszczowej „więcej” jest dobre – kolory odwrotnie.
  const good = (p) => (metric === 'lean' ? p.value >= p.trend : p.value <= p.trend);
  svg += dots.map((p) => `<line class="ch-stem" x1="${X(p.day)}" x2="${X(p.day)}" y1="${Y(p.value)}" y2="${Y(p.trend)}"/>`).join('');
  svg += `<polyline class="ch-trend" points="${trendPts.map((p) => `${X(p.day)},${Y(p.trend)}`).join(' ')}"/>`;
  svg += dots.map((p) => `<circle class="ch-dot ${good(p) ? 'down' : 'up'}" cx="${X(p.day)}" cy="${Y(p.value)}" r="${dots.length > 120 ? 2.2 : 3.4}"/>`).join('');
  if (f) {
    svg += `<line class="ch-forecast" x1="${X(f.from.day)}" y1="${Y(f.from.trend)}"
      x2="${X(W.dayNumber(f.date))}" y2="${Y(f.target)}"/>`;
  }
  const sel = selDay !== null ? nearestPoint(series, selDay, start, end) : null;
  if (sel) {
    svg += `<line class="ch-sel" x1="${X(sel.day)}" x2="${X(sel.day)}" y1="${pad.t}" y2="${bottom}"/>
      <circle class="ch-selring" cx="${X(sel.day)}" cy="${Y(sel.value)}" r="6"/>
      <circle class="ch-seltrend" cx="${X(sel.day)}" cy="${Y(sel.trend)}" r="3.5"/>`;
  }
  svg += '</g></svg>';
  geo = { start, end, l: pad.l, w: width - pad.l - pad.r };
  el.innerHTML = svg;
  return { series, sel, start, end, unit };
}

// Pod wykresem: wskazany dzień (wartości z pomiarów tego dnia) albo podsumowanie widocznego zakresu.
function chartInfoHtml(m, info) {
  if (!info) return '';
  const { series, sel, start, end, unit } = info;
  const v = (x) => `${kg(x)}${unit === '%' ? ' %' : ' kg'}`;
  if (sel) {
    const day = m.entries.filter((e) => W.dayKey(e.measured_at) === sel.date).sort(byTime);
    const list = day.map((e) => `${fmtTime(e.measured_at)} <strong>${kg(e.weight_kg)} kg</strong>${
      e.body_fat_pct == null ? '' : ` · ${kg(e.body_fat_pct)} % tł.`}`).join('<br>');
    return `<div class="ci-head"><strong>${esc(fmtDay(sel.date, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }))}</strong>
      <button type="button" class="link" id="selClear">✕</button></div>
      <div>${esc(METRICS[metric].label)}: <strong>${v(sel.value)}</strong> · trend ${v(sel.trend)}
        <span class="muted">(${signedKg(sel.value - sel.trend)} od trendu)</span></div>
      ${list ? `<div class="muted">${list}</div>` : ''}`;
  }
  const r = rangeSummary(series, start, end);
  if (!r) return '<span class="muted">Brak pomiarów w tym zakresie.</span>';
  return `<div class="ci-stats">
      <div><span>Zmiana</span><strong class="${r.change === null ? '' : (metric === 'lean' ? r.change >= 0 : r.change <= 0) ? 'ok-txt' : 'bad-txt'}">${r.change === null ? '–' : `${signedKg(r.change)} ${unit === '%' ? 'pp' : 'kg'}`}</strong></div>
      <div><span>Najmniej</span><strong>${v(r.min)}</strong></div>
      <div><span>Najwięcej</span><strong>${v(r.max)}</strong></div>
      <div><span>Pomiary</span><strong>${r.n}</strong></div>
    </div>
    <p class="muted small-note">Dotknij wykresu – dzień. Przesuń palcem – przewijanie. Rozsuń dwa palce – zbliżenie. „Dziś” wraca do zakresu.</p>`;
}

// Wykres siły względnej (MC-52): ta sama oś czasu co wykres wagi, żeby oba czytać razem.
const PCT_STEPS = [1, 2, 5, 10, 20, 25, 50];

function drawStrength(el, m) {
  if (!el) return;
  const width = Math.max(260, el.clientWidth);
  const height = 150;
  const pad = { l: 40, r: 12, t: 10, b: 24 };
  const { start, end } = chartWindow(m);
  const pts = m.strength;
  const inside = pts.filter((p) => p.day >= start && p.day <= end);
  // Linia łączy też punkty tuż za krawędziami, żeby nie urywała się na brzegu wykresu.
  const first = pts.findIndex((p) => p.day >= start);
  const lastIn = pts.findLastIndex((p) => p.day <= end);
  const linePts = pts.slice(Math.max(0, (first === -1 ? pts.length : first) - 1), lastIn + 2);

  const ys = (inside.length ? inside : linePts).map((p) => p.pct_bw);
  if (!ys.length) ys.push(100);
  let lo = Math.min(...ys) - 2;
  let hi = Math.max(...ys) + 2;
  const step = PCT_STEPS.find((s) => (hi - lo) / s <= 4) || 50;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;

  const X = (d) => pad.l + ((d - start) / (end - start)) * (width - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const today = W.dayNumber(m.today);

  let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"
    aria-label="Wykres siły względnej w procentach masy ciała"><defs><clipPath id="plotS"><rect x="${pad.l}" y="0" width="${width - pad.l - pad.r}" height="${height}"/></clipPath></defs>`;
  for (let v = lo; v <= hi + 1e-9; v += step) {
    svg += `<line class="ch-grid" x1="${pad.l}" x2="${width - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/>
      <text class="ch-label" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}%</text>`;
  }
  for (const [d, label] of xTicks(start, end, Math.max(2, Math.floor((width - pad.l - pad.r) / 62)))) {
    svg += `<text class="ch-label" x="${X(d)}" y="${height - 6}" text-anchor="middle">${label}</text>`;
  }
  svg += '<g clip-path="url(#plotS)">';
  // Okresy (MC-41) także na wykresie siły względnej.
  for (const p of periodsInWindow(m.periods, start, end, m.today)) {
    const x1 = X(Math.max(p.s, start));
    const x2 = X(Math.min(p.e + 1, end));
    svg += `<rect class="ch-period" x="${x1}" y="${pad.t}" width="${Math.max(2, x2 - x1)}" height="${height - pad.t - pad.b}"><title>${esc(p.name)}</title></rect>`;
  }
  if (100 >= lo && 100 <= hi) {
    svg += `<line class="ch-bw" x1="${pad.l}" x2="${width - pad.r}" y1="${Y(100)}" y2="${Y(100)}"/>`;
  }
  if (today >= start && today <= end) {
    svg += `<line class="ch-today" x1="${X(today)}" x2="${X(today)}" y1="${pad.t}" y2="${height - pad.b}"/>`;
  }
  if (linePts.length > 1) {
    svg += `<polyline class="ch-strength" points="${linePts.map((p) => `${X(p.day)},${Y(p.pct_bw)}`).join(' ')}"/>`;
  }
  svg += inside.map((p) => `<circle class="ch-sdot" cx="${X(p.day)}" cy="${Y(p.pct_bw)}" r="3.5">
    <title>${fmtDay(p.date)}: ${Math.round(p.pct_bw)}% MC · ${fmtAdded(p.added_kg)} przy ${kg(p.body_weight_kg)} kg${p.reps ? ` · ${p.reps} powt.` : ''}</title></circle>`).join('');
  svg += '</g>';
  if (!inside.length) {
    svg += `<text class="ch-label" x="${(pad.l + width - pad.r) / 2}" y="${height / 2}" text-anchor="middle">Brak treningów w tym zakresie</text>`;
  }
  el.innerHTML = `${svg}</svg>`;
}

function strengthHtml(m) {
  if (!m.protocols.length) {
    return `<h3 class="sub-title">Siła względna</h3>
      <p class="muted">Zapisz trening z timera z obciążeniem, ćwiczenie z masą ciała w dzienniku (np. podciąganie) albo test siły, a tutaj zobaczysz obciążenie w % masy ciała obok trendu wagi.</p>`;
  }
  const last = m.strength.at(-1);
  const best = m.strength.reduce((b, p) => (!b || p.pct_bw > b.pct_bw ? p : b), null);
  const pct = (v) => `${Math.round(v)}%`;
  return `
    <div class="card-head"><h3 class="sub-title">Siła względna <small class="muted">(% masy ciała)</small></h3>
      <select id="sPreset" aria-label="Protokół albo ćwiczenie">
        ${m.protocols.map((p) => `<option value="${esc(p.id)}" ${p.id === strengthPreset ? 'selected' : ''}>${esc(p.name)} (${p.count})</option>`).join('')}
      </select>
    </div>
    <div class="chart" id="schart"></div>
    ${last ? `<p class="muted">Ostatnio ${fmtDay(last.date)}: <strong>${pct(last.pct_bw)}</strong> (${fmtAdded(last.added_kg)} przy ${kg(last.body_weight_kg)} kg)
      · najlepiej ${pct(best.pct_bw)} (${fmtDay(best.date)})</p>` : ''}
    <p class="muted legend"><span class="lg-sdot"></span>trening (najwyższy % dnia) <span class="lg-bw"></span>100% = sama masa ciała</p>`;
}

// Przewijanie wykresu palcem lub myszą (MC-30), zbliżanie dwoma palcami (jak w Librze), krótkie dotknięcie wskazuje
// dzień (onTap). Okno wykresu (zoomWin) jest wspólne dla wykresu wagi i siły względnej.
const MIN_SPAN = 5;         // najmniejsze zbliżenie [dni]
const MAX_SPAN = 365 * 12;  // największe oddalenie [dni]

function bindPan(el, redraw, onTap, bounds) {
  const pts = new Map();     // palce na wykresie: pointerId → clientX
  let drag = null;           // { x0, win0 } – przesuwanie jednym palcem
  let pinch = null;          // { d0, win0, dayMid } – zbliżanie dwoma palcami
  let moved = false;
  let frame = 0;
  const draw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(redraw); };
  const win = () => ({ start: geo.start, end: geo.end });
  const dayAt = (x, w) => w.start + ((x - el.getBoundingClientRect().left - geo.l) / geo.w) * (w.end - w.start);
  // Okno w granicach danych (z zapasem), w pełnych dniach.
  const clamp = (start, span) => {
    const { lo, hi } = bounds();
    span = Math.max(MIN_SPAN, Math.min(MAX_SPAN, span));
    start = Math.min(Math.max(start, lo - span * 0.5), hi - span * 0.5);
    return { start: Math.round(start), end: Math.round(start + span) };
  };

  el.addEventListener('pointerdown', (e) => {
    if (!geo) return;
    pts.set(e.pointerId, e.clientX);
    el.setPointerCapture(e.pointerId);
    if (pts.size === 1) { drag = { x0: e.clientX, win0: win() }; moved = false; }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const w = win();
      pinch = { d0: Math.max(20, Math.abs(a - b)), win0: w, dayMid: dayAt((a + b) / 2, w) };
      drag = null;
      moved = true;
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !geo) return;
    pts.set(e.pointerId, e.clientX);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const span = (pinch.win0.end - pinch.win0.start) * (pinch.d0 / Math.max(20, Math.abs(a - b)));
      const frac = ((a + b) / 2 - el.getBoundingClientRect().left - geo.l) / geo.w;
      zoomWin = clamp(pinch.dayMid - frac * Math.max(MIN_SPAN, Math.min(MAX_SPAN, span)), span);
      return draw();
    }
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x0) > 6) moved = true;
    if (!moved) return;
    const span = drag.win0.end - drag.win0.start;
    zoomWin = clamp(drag.win0.start - ((e.clientX - drag.x0) / geo.w) * span, span);
    draw();
  });
  const up = (e, cancel) => {
    if (!pts.has(e.pointerId)) return;
    if (!cancel && pts.size === 1 && !moved && !pinch && geo) onTap?.(dayAt(e.clientX, win()));
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    // Po zbliżeniu jeden palec zostaje – dalej przesuwa.
    if (pts.size === 1) { const [x] = pts.values(); drag = { x0: x, win0: win() }; } else drag = null;
  };
  el.addEventListener('pointerup', (e) => up(e, false));
  el.addEventListener('pointercancel', (e) => up(e, true));
  // Kółko myszy na komputerze: zbliżenie wokół kursora.
  el.addEventListener('wheel', (e) => {
    if (!geo) return;
    e.preventDefault();
    const w = win();
    const span = (w.end - w.start) * (e.deltaY > 0 ? 1.2 : 1 / 1.2);
    const mid = dayAt(e.clientX, w);
    const frac = (e.clientX - el.getBoundingClientRect().left - geo.l) / geo.w;
    zoomWin = clamp(mid - frac * span, span);
    draw();
  }, { passive: false });
}

// ---------- Cel (MC-20) ----------

function goalHtml(m) {
  const g = m.goal;
  if (goalFormOpen) {
    return `
      <form class="card" id="goalForm">
        <h2>${g ? 'Zmień cel' : 'Ustaw cel'}</h2>
        <div class="grid2">
          <label class="field"><span>Masa od (kg)</span><input name="min" inputmode="decimal" value="${g ? kg(g.target_min_kg) : ''}" placeholder="np. 74" required></label>
          <label class="field"><span>Masa do (kg)</span><input name="max" inputmode="decimal" value="${g ? kg(g.target_max_kg) : ''}" placeholder="np. 76" required></label>
          <label class="field"><span>Tempo od (kg/tydz.)</span><input name="pmin" inputmode="decimal" value="${g ? kg(g.pace_min_kg_week) : '-0,3'}" required></label>
          <label class="field"><span>Tempo do (kg/tydz.)</span><input name="pmax" inputmode="decimal" value="${g ? kg(g.pace_max_kg_week) : '-0,5'}" required></label>
        </div>
        <label class="field"><span>Podpowiedź przy zastoju (14 dni bez zmian)</span>
          <textarea name="hint" rows="2">${esc(g?.plateau_hint ?? DEFAULT_HINT)}</textarea>
        </label>
        <p class="muted">Tempo ujemne = chudnięcie. Zmiana celu zapisuje poprzedni w historii.</p>
        <div class="row">
          ${g ? '<button type="button" class="btn ghost danger" id="endGoal">Zakończ cel</button>' : ''}
          <button type="button" class="btn ghost" id="cancelGoal">Anuluj</button>
          <button class="btn primary">Zapisz cel</button>
        </div>
      </form>`;
  }
  return `
    <section class="card">
      <div class="card-head"><h2>Cel</h2><button class="btn ghost small" id="editGoal">${g ? 'Zmień' : 'Ustaw cel'}</button></div>
      ${g
        ? `<p>Przedział <b>${kg(g.target_min_kg)}–${kg(g.target_max_kg)} kg</b>, tempo
             <b>${signedKg(g.pace_min_kg_week)} do ${signedKg(g.pace_max_kg_week)} kg/tydz.</b></p>
           <p class="muted">Podpowiedź przy zastoju: „${esc(g.plateau_hint || DEFAULT_HINT)}” · od ${fmtDay(g.start_date)}</p>`
        : '<p class="muted">Ustaw przedział masy i docelowe tempo, a aplikacja oceni tempo i policzy, kiedy dojdziesz do celu.</p>'}
    </section>`;
}

// ---------- Lista wpisów (MC-35) ----------

// Lista pomiarów w stylu Libry: lata i miesiące do skakania, miesiąc ze zmianą trendu, kółko z dniem
// w kolorze odchylenia od trendu, duża liczba, „Trend 83,0 (−0,1)”, godzina; dotknięcie wiersza = edycja.
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

function listHtml(m) {
  if (!m.entries.length) return '';
  const trendByDay = new Map(m.series.map((p) => [p.date, p.trend]));
  const sorted = [...m.entries].sort((a, b) => byTime(b, a));
  const keys = sorted.map((e) => W.dayKey(e.measured_at));
  const years = yearsOf(keys);
  if (!years.includes(listYear)) listYear = years.at(-1);
  const months = monthsWithData(keys, listYear);
  const inYear = sorted.filter((e, i) => keys[i].startsWith(listYear));

  let html = `<section class="card wl-card"><h2>Pomiary</h2>
    <div class="wl-years" id="wlYears">${years.map((y) => `<button type="button" data-year="${y}" class="${y === listYear ? 'active' : ''}">${y}</button>`).join('')}</div>
    <div class="wl-months">${MONTHS.map((n, i) => {
      const mm = String(i + 1).padStart(2, '0');
      return `<button type="button" data-month="${listYear}-${mm}" ${months.has(mm) ? '' : 'disabled'}>${n}</button>`;
    }).join('')}</div>`;
  let month = '';
  for (const e of inYear) {
    const day = W.dayKey(e.measured_at);
    if (day.slice(0, 7) !== month) {
      if (month) html += '</ul>';
      month = day.slice(0, 7);
      const c = monthTrendChange(m.series, month);
      const cls = !c || Math.abs(c.kg) < 0.05 ? '' : c.kg > 0 ? 'bad-txt' : 'ok-txt';
      html += `<h3 class="wl-month" id="wm-${month}"><span>${monthLabel(day)}</span>${c ? `<span class="${cls}">${signedKg(c.kg)} kg (${kg(Math.abs(c.pct))}%)</span>` : ''}</h3><ul class="wl-list">`;
    }
    const trend = trendByDay.get(day);
    const diff = trend != null ? Math.round((e.weight_kg - trend) * 10) / 10 : null; // bez „−0,0”
    const wd = fmtDay(day, { weekday: 'short' }).replace('.', '').toUpperCase();
    html += `
      <li><button type="button" class="wl-row" data-edit="${e.id}" aria-label="Edytuj pomiar z ${fmtDay(day)}">
        <span class="wl-day lvl-${devLevel(e.weight_kg, trend, 0.2)}"><b>${Number(day.slice(8))}</b><small>${esc(wd)}</small></span>
        <span class="wl-main">
          <span class="wl-kg">${kg(e.weight_kg)}<small> kg</small></span>
          ${trend != null ? `<span class="wl-trend">Trend ${kg(trend)} (<span class="${diff > 0.05 ? 'bad-txt' : diff < -0.05 ? 'ok-txt' : ''}">${signedKg(diff)}</span>)</span>` : ''}
          ${e.body_fat_pct != null || e.note ? `<span class="wl-note">${e.body_fat_pct == null ? '' : `<span class="tag">${kg(e.body_fat_pct)} % tł.</span> `}${esc(e.note || '')}</span>` : ''}
        </span>
        <span class="wl-time">${fmtTime(e.measured_at)}${e.source === 'bluetooth' ? '<small>📶</small>' : ''}</span>
      </button></li>`;
  }
  html += '</ul>';
  const first = keys.at(-1);
  html += `<p class="wl-foot"><strong>${sorted.length} ${plural(sorted.length, 'pomiar', 'pomiary', 'pomiarów')}</strong><br>
    <span class="muted">${spanText(first, m.today > keys[0] ? m.today : keys[0])}</span></p>`;
  return `${html}</section>`;
}

// ---------- Import i eksport CSV (MC-60, MC-61) ----------

function dataHtml() {
  const p = pendingImport;
  const preview = p ? `
    <div class="preview">
      <b>${esc(p.fileName)}</b>
      <p>Pomiarów w pliku: ${p.rows.length} · nowych: <b>${p.fresh.length}</b> · duplikatów: ${p.duplicates} · błędów: ${p.errors.length}</p>
      ${p.rows.length ? `<p class="muted">Zakres: ${fmtDay(W.dayKey(p.first))} – ${fmtDay(W.dayKey(p.lastAt))} · jednostka w pliku: ${p.unit}</p>` : ''}
      ${p.errors.length ? `<p class="muted">Pominięte wiersze: ${p.errors.slice(0, 5).map((e) => `${e.line} (${esc(e.message)})`).join(', ')}${p.errors.length > 5 ? '…' : ''}</p>` : ''}
      ${p.fresh.length ? `<ul class="list mini">${p.fresh.slice(0, 5).map((r) =>
        `<li>${fmtDay(W.dayKey(r.measured_at))} ${fmtTime(r.measured_at)} · <b>${kg(r.weight_kg)} kg</b>${r.note ? ` · ${esc(r.note)}` : ''}</li>`).join('')}
        ${p.fresh.length > 5 ? `<li class="muted">… i ${p.fresh.length - 5} więcej</li>` : ''}</ul>` : ''}
      <div class="row">
        <button class="btn ghost" id="cancelImport">Anuluj</button>
        <button class="btn primary" id="confirmImport" ${p.fresh.length ? '' : 'disabled'}>Importuj ${p.fresh.length}</button>
      </div>
    </div>` : '';
  return `
    <section class="card">
      <h2>Import i eksport</h2>
      <p class="muted">Import historii z pliku CSV wyeksportowanego z Libry albo z ClimbPhone. Przed zapisem zobaczysz podgląd, a duplikaty zostaną pominięte.</p>
      ${preview}
      <div class="row">
        <button class="btn" id="importCsv">⬆️ Import CSV</button>
        <button class="btn" id="exportCsv">⬇️ Eksport CSV</button>
      </div>
      <input type="file" id="csvFile" accept=".csv,text/csv,text/plain" hidden>
    </section>`;
}

// ---------- Widok ----------

export function renderWeight(view) {
  let model = null;

  function render() {
    model = computeModel();
    view.innerHTML = `
      ${entryHtml(model)}
      ${summaryHtml(model)}
      <section class="card chart-card ${full ? 'chart-full' : ''}" id="chartCard">
        <div class="card-head"><h2>Wykres</h2><span class="chart-tools">
          <button class="btn ghost small" id="today">Dziś</button>
          <button class="btn ghost small chart-hide-full" id="chartFull" aria-label="Wykres na cały ekran" title="Cały ekran">⛶</button>
          <button class="btn ghost small chart-only-full" id="chartRotate" aria-label="Obróć ekran" title="Poziomo / pionowo">↻</button>
          <button class="btn small chart-only-full" id="chartClose" aria-label="Zamknij pełny ekran">✕</button></span></div>
        ${model.hasFat ? `<div class="seg seg-metric seg-nowrap" id="metric">
          ${Object.entries(METRICS).map(([k, x]) => `<button data-mt="${k}" class="${metric === k ? 'active' : ''}">${x.short}</button>`).join('')}
        </div>` : ''}
        <div class="seg seg-nowrap" id="range">
          ${RANGES.map(([k, label]) => `<button data-r="${k}" class="${range === k ? 'active' : ''}">${label}</button>`).join('')}
        </div>
        <div class="chart" id="chart"></div>
        <div class="chart-info" id="chartInfo"></div>
        <p class="muted legend"><span class="lg-dot down"></span>${metric === 'lean' ? 'ponad' : 'pod'} trendem
          <span class="lg-dot up"></span>${metric === 'lean' ? 'pod' : 'ponad'} trendem <span class="lg-trend"></span>trend
          ${model.goal && metric === 'weight' ? '<span class="lg-goal"></span>cel <span class="lg-fc"></span>prognoza' : ''}</p>
        <div class="chart-hide-full">${strengthHtml(model)}</div>
      </section>
      ${statsHtml(model)}
      ${periodsHtml(model)}
      ${goalHtml(model)}
      ${listHtml(model)}
      ${dataHtml()}`;
    bind();
    drawAll();
    const tap = (day) => { selDay = day; drawAll(); };
    // Granice przesuwania: od pierwszego pomiaru do dziś (albo daty prognozy).
    const bounds = () => {
      const today = W.dayNumber(model.today);
      const f = model.forecast?.status === 'date' ? Math.min(W.dayNumber(model.forecast.date), today + 365) : today;
      return { lo: model.series[0]?.day ?? today - 14, hi: Math.max(today, f) };
    };
    bindPan(view.querySelector('#chart'), drawAll, tap, bounds);
    const schart = view.querySelector('#schart');
    if (schart) bindPan(schart, drawAll, tap, bounds);
  }

  function drawAll() {
    if (!model) return;
    if (metric !== 'weight' && !model.hasFat) metric = 'weight';
    const info = drawChart(view.querySelector('#chart'), model);
    const box = view.querySelector('#chartInfo');
    if (box) {
      box.innerHTML = chartInfoHtml(model, info);
      box.querySelector('#selClear')?.addEventListener('click', () => { selDay = null; drawAll(); });
    }
    drawStrength(view.querySelector('#schart'), model);
  }

  function bind() {
    const $ = (sel) => view.querySelector(sel);
    $('#addPeriod').addEventListener('click', () => { periodFormOpen = !periodFormOpen; render(); });
    $('#periodForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const p = { id: uid(), name: String(f.get('name')).trim(), start: f.get('start'), end: f.get('end') || null };
      const err = validatePeriod(p);
      if (err) return toast(err);
      update((s) => s.weightPeriods.push(p));
      periodFormOpen = false;
      toast('Dodano okres');
      render();
    });
    view.querySelectorAll('[data-delp]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('Usunąć ten okres?')) return;
      update((s) => { s.weightPeriods = s.weightPeriods.filter((x) => x.id !== b.dataset.delp); });
      render();
    }));
    let whenTouched = false;
    $('#when').addEventListener('input', () => { whenTouched = true; });

    view.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
      const current = num($('#kg').value) ?? model.last?.trend ?? 70;
      $('#kg').value = kg(Math.round((current + Number(b.dataset.step)) * 10) / 10);
    }));

    $('#btWeigh')?.addEventListener('click', () => weigher.start());
    $('#btForget')?.addEventListener('click', () => { forgetDevice(); btMsg = null; render(); });
    $('#btStatus')?.addEventListener('click', (ev) => { const u = ev.target.closest('[data-undo]'); if (u) weigher.undo(u.dataset.undo); });
    showBtStatus();

    $('#save').addEventListener('click', () => {
      const editing = editingId ? model.entries.find((x) => x.id === editingId) : null;
      const value = num($('#kg').value);
      const check = W.validateWeight(value, editing ? null : model.last?.trend);
      if (check.error) return toast(check.error);
      if (check.warning && !confirm(`To ${kg(check.warning)} kg różnicy wobec trendu (${kg(model.last.trend)} kg). Na pewno?`)) return;
      const when = editing || whenTouched ? new Date($('#when').value) : new Date();
      if (Number.isNaN(when.getTime())) return toast('Nieprawidłowa data');
      const fat = num($('#fat').value);
      if (fat !== null && !(fat > 0 && fat < 80)) return toast('% tkanki tłuszczowej poza zakresem');
      const now = W.toLocalISO(new Date());
      const data = {
        measured_at: W.toLocalISO(when),
        weight_kg: Math.round(value * 100) / 100,
        body_fat_pct: fat,
        note: $('#note').value.trim(),
        updated_at: now,
      };
      update((s) => {
        const target = s.weightEntries.find((x) => x.id === editingId);
        if (target) Object.assign(target, data);
        else s.weightEntries.push({ id: uid(), ...data, source: 'manual', created_at: now });
      });
      toast(editing ? 'Zapisano zmiany' : `Zapisano ${kg(value)} kg`);
      editingId = null;
      render();
    });
    $('#cancel')?.addEventListener('click', () => { editingId = null; render(); });
    $('#delete')?.addEventListener('click', () => {
      if (!confirm('Usunąć ten pomiar?')) return;
      update((s) => { s.weightEntries = s.weightEntries.filter((x) => x.id !== editingId); });
      editingId = null;
      toast('Usunięto pomiar');
      render();
    });

    view.querySelectorAll('#range button').forEach((b) => b.addEventListener('click', () => {
      range = b.dataset.r;
      zoomWin = null;
      selDay = null;
      render();
    }));
    view.querySelectorAll('#metric button').forEach((b) => b.addEventListener('click', () => {
      metric = b.dataset.mt;
      selDay = null;
      render();
    }));
    $('#chartFull').addEventListener('click', enterFull);
    $('#chartClose').addEventListener('click', () => exitFull());
    $('#chartRotate').addEventListener('click', rotate);
    $('#today').addEventListener('click', () => {
      zoomWin = null;
      selDay = null;
      drawAll();
    });
    $('#sPreset')?.addEventListener('change', (e) => {
      strengthPreset = e.target.value;
      render();
    });

    $('#editGoal')?.addEventListener('click', () => { goalFormOpen = true; render(); });
    $('#cancelGoal')?.addEventListener('click', () => { goalFormOpen = false; render(); });
    $('#endGoal')?.addEventListener('click', () => {
      if (!confirm('Zakończyć obecny cel? Zostanie w historii.')) return;
      update((s) => { const g = activeGoal(s); if (g) g.ended_at = todayKey(); });
      goalFormOpen = false;
      render();
    });
    $('#goalForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const goal = {
        target_min_kg: num(f.get('min')),
        target_max_kg: num(f.get('max')),
        pace_min_kg_week: num(f.get('pmin')),
        pace_max_kg_week: num(f.get('pmax')),
        plateau_hint: String(f.get('hint')).trim() || DEFAULT_HINT,
      };
      if (Object.values(goal).some((v) => v === null || Number.isNaN(v))) return toast('Uzupełnij wszystkie pola liczbami');
      if (goal.target_min_kg >= goal.target_max_kg) return toast('„Masa od” musi być mniejsza niż „Masa do”');
      if (goal.target_min_kg < W.WEIGHT_MIN || goal.target_max_kg > W.WEIGHT_MAX) return toast('Cel poza zakresem 30–200 kg');
      if (goal.pace_min_kg_week === 0 && goal.pace_max_kg_week === 0) return toast('Tempo nie może być zerowe');
      update((s) => {
        const prev = activeGoal(s);
        if (prev) prev.ended_at = todayKey();
        s.weightGoals.push({ id: uid(), ...goal, start_date: todayKey(), ended_at: null });
      });
      goalFormOpen = false;
      toast('Zapisano cel');
      render();
    });

    view.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editingId = b.dataset.edit;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    view.querySelectorAll('[data-year]').forEach((b) => b.addEventListener('click', () => {
      listYear = b.dataset.year;
      render();
      view.querySelector('.wl-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    view.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => {
      view.querySelector(`#wm-${b.dataset.month}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    // Paski lat i miesięcy przewinięte tak, żeby było widać wybrany rok i ostatni miesiąc z pomiarami
    // (scrollLeft, nie scrollIntoView – to przewijałoby też całą stronę).
    const showRight = (row, btn) => { if (row && btn) row.scrollLeft = Math.max(0, btn.offsetLeft + btn.offsetWidth - row.clientWidth + 8); };
    showRight($('#wlYears'), $('#wlYears .active'));
    showRight($('.wl-months'), [...view.querySelectorAll('.wl-months button:not(:disabled)')].at(-1));

    const file = $('#csvFile');
    $('#importCsv').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      const { rows, errors, unit } = parseWeightCsv(await f.text());
      const { fresh, duplicates } = splitDuplicates(getState().weightEntries, rows);
      const times = rows.map((r) => r.measured_at).sort((a, b) => Date.parse(a) - Date.parse(b));
      pendingImport = { fileName: f.name, rows, errors, unit, fresh, duplicates, first: times[0], lastAt: times.at(-1) };
      render();
      view.querySelector('.preview')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    $('#cancelImport')?.addEventListener('click', () => { pendingImport = null; render(); });
    $('#confirmImport')?.addEventListener('click', () => {
      const now = W.toLocalISO(new Date());
      const count = pendingImport.fresh.length;
      update((s) => {
        for (const r of pendingImport.fresh) {
          s.weightEntries.push({ id: uid(), ...r, source: 'import', created_at: now, updated_at: now });
        }
      });
      pendingImport = null;
      toast(`Zaimportowano ${count} ${plural(count, 'pomiar', 'pomiary', 'pomiarów')}`);
      render();
    });
    $('#exportCsv').addEventListener('click', () => {
      const entries = getState().weightEntries;
      if (!entries.length) return toast('Brak pomiarów do eksportu');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([toWeightCsv(entries)], { type: 'text/csv' }));
      a.download = `waga-${todayKey()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  // Waga Bluetooth (scale-weigher.js): nasłuch bez dotykania, zapis wyniku z „Cofnij”; przy edycji pomiaru tylko do pola.
  let btMsg = null; // komunikat przeżywa przerysowanie ekranu
  function showBtStatus() {
    const el = view.querySelector('#btStatus');
    if (!el) return;
    el.hidden = !btMsg?.text;
    el.innerHTML = weighMsgHtml(btMsg, esc);
  }
  const weigher = createWeigher({
    onStatus: (msg) => { btMsg = msg; showBtStatus(); },
    onValue: (v) => { const input = view.querySelector('#kg'); if (input) input.value = kg(v); },
    canSave: () => !editingId,
    onChange: () => render(),
  });

  // ---------- Wykres na cały ekran ----------
  // Pełny ekran przeglądarki + obrót do poziomu (Chrome na Androidzie pozwala obrócić tylko na pełnym ekranie;
  // aplikacja jest zablokowana w pionie). Bez tych możliwości – wykres i tak zajmuje całe okno.
  async function enterFull() {
    full = true;
    view.querySelector('#chartCard').classList.add('chart-full');
    document.body.classList.add('no-scroll');
    drawAll();
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* bez pełnego ekranu albo obrotu – zostaje okno aplikacji */ }
    setTimeout(drawAll, 300);
  }
  async function exitFull(fromEvent = false) {
    if (!full) return;
    full = false;
    view.querySelector('#chartCard')?.classList.remove('chart-full');
    document.body.classList.remove('no-scroll');
    try { screen.orientation?.unlock?.(); } catch { /* brak */ }
    if (!fromEvent && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    drawAll();
  }
  async function rotate() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      const landscape = (screen.orientation?.type || '').startsWith('landscape');
      await screen.orientation.lock(landscape ? 'portrait' : 'landscape');
    } catch {
      toast('Ten telefon nie pozwala obrócić ekranu z aplikacji');
    }
    setTimeout(drawAll, 300);
  }
  // Wstecz na Androidzie albo gest zamykają pełny ekran przeglądarki – wtedy wychodzimy też z widoku wykresu.
  const onFs = () => { if (!document.fullscreenElement) exitFull(true); };
  document.addEventListener('fullscreenchange', onFs);

  const onResize = () => drawAll();
  window.addEventListener('resize', onResize);
  render();
  if (!editingId) weigher.auto();
  return () => {
    weigher.destroy();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onFs);
    exitFull();
  };
}
