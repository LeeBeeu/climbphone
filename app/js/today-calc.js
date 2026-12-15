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
 * Główny przycisk ekranu Dziś: najbliższy trening wpisany w kalendarz Dziennika – dzisiejszy z pozycjami
 * do odhaczenia albo najwcześniejszy zaplanowany (data w przyszłości). `sessions` – treningi główne.
 * Zwraca { kind: 'today'|'planned', session, date, title, sub } albo { kind: 'none', title, sub }.
 */
export function todayHero(sessions, todayKey, progress) {
  const next = (sessions || [])
    .filter((s) => s.date > todayKey || (s.date === todayKey && progress(s).done < progress(s).total))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created || 0) - (b.created || 0))[0];
  if (!next) return { kind: 'none', title: 'Brak zaplanowanego treningu', sub: 'Dodaj go w kalendarzu Dziennika' };
  const p = progress(next);
  return {
    kind: next.date === todayKey ? 'today' : 'planned', session: next, date: next.date, title: next.type || 'Trening',
    sub: p.total ? (p.done ? `Odhaczone ${p.done} z ${p.total}` : `${p.total} ${p.total === 1 ? 'pozycja' : p.total % 10 >= 2 && p.total % 10 <= 4 && (p.total % 100 < 12 || p.total % 100 > 14) ? 'pozycje' : 'pozycji'}`) : '',
  };
}
