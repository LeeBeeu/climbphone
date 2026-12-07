// Postępy → Rekordy: najlepsze wyceny z logbooka (drogi, bouldery; ogółem i z 12 miesięcy) i historia rekordów.
import { getState } from './store.js';
import { esc, fmtDate } from './ui.js';
import { bestGrade, gradeMilestones, systemLabel } from './profile-calc.js';

export function renderRecords(view) {
  const st = getState();
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const cell = (kind, group) => {
    const all = bestGrade(st.ascents, kind, group);
    const recent = bestGrade(st.ascents, kind, group, since);
    return `<td>${all ? `<strong>${esc(all.grade)}</strong>` : '–'}${recent && recent.grade !== all?.grade ? `<br><small class="muted">12 mies.: ${esc(recent.grade)}</small>` : ''}</td>`;
  };
  const kinds = [['route', 'Drogi'], ['boulder', 'Bouldery']].filter(([k]) => st.ascents.some((a) => a.kind === k));
  const history = kinds.map(([k, label]) => {
    const m = gradeMilestones(st.ascents, k);
    return m.length ? `<section class="card"><h2>${label} <small class="muted">(${esc(systemLabel(st.ascents, k))})</small></h2>
      <ol class="plain-ol">${m.slice().reverse().map((x) => `<li>${esc(x.grade)} ${esc(x.style)} – ${esc(x.name || 'bez nazwy')} <small class="muted">${fmtDate(x.date)}</small></li>`).join('')}</ol></section>` : '';
  }).join('');
  view.innerHTML = kinds.length ? `
    <section class="card">
      <h2>🏆 Najlepsze wyceny</h2>
      <table class="tbl"><thead><tr><th></th><th>Najlepsze</th><th>Flash</th><th>On-sight</th></tr></thead>
        <tbody>${kinds.map(([k, label]) => `<tr><td>${label}</td>${cell(k, 'max')}${cell(k, 'flash')}${cell(k, 'os')}</tr>`).join('')}</tbody></table>
      <p class="muted">Liczone automatycznie z logbooka (Dziennik → Przejścia). „Najlepsze” obejmuje OS, flash i RP.</p>
    </section>
    ${history}` : `
    <section class="card"><h2>🏆 Rekordy wycen</h2>
      <p class="muted">Najlepsze wyceny pojawią się po dodaniu przejść (Dziennik → Przejścia albo import z 8a.nu w Ustawieniach).</p></section>`;
}
