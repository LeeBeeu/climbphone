// Ekran „Dziś”: co z planu tygodnia zostało do zrobienia. Czyste funkcje (testy: tests/today-calc.test.mjs).
import { effectiveDays, effectivePool, poolSlots, itemKey, shiftWeek } from './plan-calc.js';

/** Czy plan obowiązuje w tygodniu `week` (plany z datą startu mają określoną długość; pozostałe zawsze). */
export function planActiveIn(plan, week) {
  if (!plan.startWeek || !plan.length) return true;
  for (let n = 0; n < plan.length; n++) if (shiftWeek(plan.startWeek, n) === week) return true;
  return false;
}

/**
 * Postęp planów w tygodniu, dzień po dniu: [{ id, name, days: [{ name, done, total }], pool: { done, total } }].
 * planChecks: { "planId|2026-W50": { "0:Ćwiczenie": true } }.
 */
export function weekPlanStatus(plans, planChecks, week) {
  return (plans || []).filter((p) => planActiveIn(p, week)).map((p) => {
    const checks = planChecks?.[`${p.id}|${week}`] || {};
    const days = effectiveDays(p, week).map((d, i) => ({
      name: d.name,
      total: d.items.length,
      done: d.items.filter((t) => checks[itemKey(i, t)]).length,
    })).filter((d) => d.total);
    const slots = poolSlots(effectivePool(p, week));
    return { id: p.id, name: p.name, days, pool: { total: slots.length, done: slots.filter((s) => checks[s.key]).length } };
  }).filter((p) => p.days.length || p.pool.total);
}

/** Dni planów w tygodniu: ile zrobionych w całości z ilu. */
export function planDaysTotal(status) {
  const days = (status || []).flatMap((p) => p.days);
  return { done: days.filter((d) => d.done >= d.total).length, total: days.length };
}

/**
 * Treningi zrobione od `fromKey` do `todayKey` (bez dołączonych sesji – podaj listę główną, bez zaplanowanych
 * i bez nieodhaczonych): { count, minutes }. `progress(s)` = { done, total } z listy pozycji.
 */
export function weekTotals(sessions, fromKey, todayKey, progress) {
  const list = (sessions || []).filter((s) => s.date >= fromKey && s.date <= todayKey)
    .filter((s) => { const c = progress(s); return !c.total || c.done > 0; });
  return { count: list.length, minutes: list.reduce((t, s) => t + (Number(s.duration) || 0), 0) };
}

/**
 * Główny przycisk ekranu Dziś – co dziś trenować:
 * 1) najbliższy trening (checklista), 2) dzisiejszy trening w dzienniku z pozycjami do odhaczenia,
 * 3) pierwszy niedokończony dzień planu tygodnia, 4) zaproszenie do zaplanowania.
 * Zwraca { kind, label, title, sub, href }.
 */
export function todayHero({ nextSession, sessions, planStatus }, todayKey, progress) {
  if (nextSession) {
    const p = progress(nextSession);
    return {
      kind: 'next', label: nextSession.startedAt ? 'Trening w trakcie' : nextSession.date === todayKey ? 'Dzisiejszy trening' : 'Najbliższy trening',
      title: nextSession.title || 'Trening', sub: `${p.done} z ${p.total} pozycji`, href: '#/trening',
    };
  }
  const open = (sessions || []).find((s) => s.date === todayKey && progress(s).done < progress(s).total);
  if (open) {
    const p = progress(open);
    return { kind: 'journal', label: 'Dziś w dzienniku', title: open.type || 'Trening', sub: `Odhaczone ${p.done} z ${p.total}`, href: '#/dziennik' };
  }
  for (const plan of planStatus || []) {
    const day = plan.days.find((d) => d.done < d.total);
    if (day) return { kind: 'plan', label: 'Następny z planu', title: day.name, sub: `${plan.name} · ${day.total - day.done} do zrobienia`, href: '#/trening' };
  }
  return { kind: 'none', label: 'Trening', title: 'Zaplanuj trening', sub: 'Z planu tygodnia albo biblioteki', href: '#/trening' };
}
