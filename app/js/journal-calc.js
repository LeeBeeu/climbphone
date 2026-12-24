// Dziennik: przejścia (logbook) przy treningach z tego samego dnia. Czyste funkcje (testy: tests/journal-calc.test.mjs).
import { syncPlanChecks } from './exercises.js';

/** Przejścia pogrupowane po dniu: { 'RRRR-MM-DD': [przejście, …] }. */
export function ascentsByDate(ascents) {
  const out = {};
  for (const a of ascents || []) if (a.date) (out[a.date] ||= []).push(a);
  return out;
}

/** Krótki opis przejść dnia, np. „7A RP · 6c OS · +2”: najpierw najtrudniejsze (kolejność wg `rank`). */
export function ascentsSummary(list, rank = () => 0, max = 3) {
  const sorted = [...list].sort((a, b) => rank(b) - rank(a));
  const shown = sorted.slice(0, max).map((a) => [a.grade, a.style].filter(Boolean).join(' '));
  return shown.join(' · ') + (sorted.length > max ? ` · +${sorted.length - max}` : '');
}

// ---------- Trening jako część innego treningu ----------
// Sesja zapisana osobno (timer, próby, MoonBoard…) może zostać dołączona do treningu z tego samego dnia:
// zostaje osobnym wpisem (dane zwisów zostają na wykresach siły), ale ma `partOf: idTreningu`, a w treningu
// pozycja `{ text, done: true, part: idSesji }` ją odhacza. Statystyki i lista liczą tylko treningi główne.

/** Treningi główne: bez sesji dołączonych do istniejącego treningu. */
export function topSessions(sessions) {
  const ids = new Set((sessions || []).map((s) => s.id));
  return (sessions || []).filter((s) => !s.partOf || !ids.has(s.partOf));
}

/** Sesje dołączone do treningu `parentId`. */
export const partsOf = (sessions, parentId) => (sessions || []).filter((s) => s.partOf === parentId);

// Narzędzia, które zapisują osobne sesje; pozycja planu z `tool` (albo pasującym tekstem) czeka na nie.
export const TOOLS = {
  timer: { label: '⏱ Zwisy (timer)', href: '#/timer', button: '▶ Timer', match: /zwis|chwytotabl|repeater|hang/i },
  proby: { label: '🔁 Próby (sesja prób)', href: '#/proby', button: '▶ Próby', match: null },
  moonboard: { label: '🌙 Sesja MoonBoard', href: '#/moonboard', button: '▶ MoonBoard', match: /moon ?board/i },
};

/** Narzędzie dla pozycji treningu: jawne `tool` albo dopasowanie tekstu (np. „Max zwisy” → timer). */
export function itemTool(item) {
  if (!item || item.part) return null;
  if (TOOLS[item.tool]) return item.tool;
  return Object.keys(TOOLS).find((k) => TOOLS[k].match?.test(item.text || '')) || null;
}

/** Narzędzie, z którego pochodzi sesja. */
export function sessionTool(s) {
  if (s.hang_sets || s.preset_id) return 'timer';
  if (s.attempt_mode) return 'proby';
  if (/moon ?board/i.test(s.notes || '')) return 'moonboard';
  return null;
}

/** Treningi, do których można dołączyć sesję: główne z tego samego dnia, bez niej samej i jej części. */
export function attachTargets(sessions, child) {
  return topSessions(sessions).filter((s) => s.id !== child.id && s.date === child.date && !s.partOf);
}

/** Otwarte pozycje treningu, które sesja może odhaczyć: [{ i, text, fits }] – `fits` = pasuje do narzędzia. */
export function openItemsFor(parent, tool) {
  return (parent.items || []).map((x, i) => ({ i, text: x.text, done: x.done, part: x.part, fits: !!tool && itemTool(x) === tool }))
    .filter((x) => x.done === false && !x.part)
    .map(({ i, text, fits }) => ({ i, text, fits }));
}

/**
 * Gdzie dołączyć świeżo zapisaną sesję bez pytania: trening z tego dnia z otwartą pozycją dla tego narzędzia.
 * Pozycje z jawnym `tool` mają pierwszeństwo: najpierw ta z tym samym protokołem timera (`preset` = `preset_id`
 * sesji), potem pierwsza w kolejności treningu (kilka bloków zwisów odhacza się po kolei). Dopasowanie
 * samego tekstu (np. „Max zwisy”) tylko gdy jednoznaczne. { parentId, index } albo null.
 */
export function autoTarget(sessions, child, tool = sessionTool(child)) {
  if (!tool) return null;
  const hits = [];
  for (const p of attachTargets(sessions, child)) {
    (p.items || []).forEach((x, i) => {
      if (x.done === false && !x.part && itemTool(x) === tool) {
        hits.push({
          parentId: p.id, index: i, explicit: x.tool === tool,
          same: !!x.preset && x.preset === child.preset_id,
          ord: Number.isFinite(x.ord) ? x.ord : 1000 + i,
        });
      }
    });
  }
  const explicit = hits.filter((h) => h.explicit)
    .sort((a, b) => Number(b.same) - Number(a.same) || a.ord - b.ord);
  const pick = explicit[0] || (hits.length === 1 ? hits[0] : null);
  return pick ? { parentId: pick.parentId, index: pick.index } : null;
}

/** Pozycja treningu „blok zwisów” z wybranym protokołem timera (albo bez – dowolny protokół). */
export function timerItem(preset, ord) {
  return preset
    ? { text: `⏱ ${preset.name}`, done: false, tool: 'timer', preset: preset.id, ord }
    : { text: TOOLS.timer.label, done: false, tool: 'timer', ord };
}

/** Krótki opis sesji jako pozycji treningu. */
export function partLabel(s) {
  if (s.preset_name) return `⏱ ${s.preset_name}`;
  return `${s.type || 'Trening'}`;
}

/**
 * Dołącz sesję `childId` do `parentId`; `index` = pozycja do odhaczenia albo null (dopisz nową, już odhaczoną).
 * Zmienia `sessions` w miejscu. Zwraca { parent, prev } (prev – kopia treningu przed zmianą, do odhaczeń planu) albo null.
 */
export function attachSession(sessions, childId, parentId, index = null) {
  const child = sessions.find((s) => s.id === childId);
  const parent = sessions.find((s) => s.id === parentId);
  if (!child || !parent || child === parent || parent.partOf) return null;
  const prev = structuredClone(parent);
  parent.items ||= [];
  const target = index != null ? parent.items[index] : null;
  if (target && target.done === false && !target.part) {
    target.done = true;
    target.part = childId;
  } else {
    const ords = [...(parent.exercises || []), ...parent.items].map((x, n) => (Number.isFinite(x.ord) ? x.ord : n));
    parent.items.push({ text: partLabel(child), done: true, part: childId, added: true, ord: ords.length ? Math.max(...ords) + 1 : 0 });
  }
  child.partOf = parentId;
  // Sesje dołączone wcześniej do dołączanej sesji przechodzą do treningu głównego.
  for (const s of sessions) if (s.partOf === childId) s.partOf = parentId;
  return { parent, prev };
}

/**
 * Odłącz sesję od treningu: pozycja dopisana przy dołączaniu znika, wskazana wcześniej wraca do nieodhaczonej.
 * Zwraca { parent, prev } albo null.
 */
export function detachSession(sessions, childId) {
  const child = sessions.find((s) => s.id === childId);
  if (!child?.partOf) return null;
  const parent = sessions.find((s) => s.id === child.partOf);
  delete child.partOf;
  if (!parent) return null;
  const prev = structuredClone(parent);
  parent.items = (parent.items || []).filter((x) => !(x.part === childId && x.added));
  for (const x of parent.items) if (x.part === childId) { delete x.part; x.done = false; }
  return { parent, prev };
}

/**
 * Po zapisie sesji z narzędzia (timer, próby, MoonBoard): dołącz ją sama do treningu z tego dnia, który na nią czeka.
 * `state` – stan aplikacji (w `update`). Zwraca trening, do którego dołączono, albo null.
 */
export function autoAttach(state, childId, tool) {
  const child = state.sessions.find((s) => s.id === childId);
  const t = child && autoTarget(state.sessions, child, tool || sessionTool(child));
  if (!t) return null;
  const r = attachSession(state.sessions, childId, t.parentId, t.index);
  if (!r) return null;
  syncPlanChecks(state.planChecks, r.prev, r.parent);
  return r.parent;
}

// ---------- Drogi i bouldery wpisane w treningu ----------
// Pozycja treningu z `asc: { id, kind, system, grade, style, name, crag }` = przejście. Po zapisie treningu
// trafia do Przejść (ten sam id, `session: idTreningu`, data treningu); usunięta albo nieodhaczona – znika stamtąd.

const ASC_STYLES = ['OS', 'FL', 'RP', 'TR', 'GO'];

/** Poprawne dane przejścia z pozycji albo null. */
export function cleanAsc(a) {
  if (!a || typeof a.id !== 'string' || !a.id || !a.grade) return null;
  const kind = a.kind === 'boulder' ? 'boulder' : 'route';
  return {
    id: a.id, kind, system: String(a.system || (kind === 'route' ? 'french' : 'font')), grade: String(a.grade),
    style: ASC_STYLES.includes(a.style) && !(kind === 'boulder' && a.style === 'TR') ? a.style : 'RP',
    name: String(a.name || '').trim().slice(0, 100), crag: String(a.crag || '').trim().slice(0, 100),
  };
}

/** Tekst pozycji, np. „🧗 Droga 6b+ OS – Rysa”. */
export function ascItemText(a) {
  return `${a.kind === 'boulder' ? '🪨 Boulder' : '🧗 Droga'} ${a.grade} ${a.style}${a.name ? ` – ${a.name}` : ''}`;
}

/**
 * Przejścia po zapisie (albo usunięciu: `session` = null) treningu `sessionId`. Zwraca nową tablicę przejść:
 * pozycje odhaczone – dopisane albo poprawione, pozostałe przejścia z tego treningu – usunięte.
 */
export function syncSessionAscents(ascents, session, sessionId, now = Date.now()) {
  const wanted = (session?.items || []).filter((x) => x.done !== false).map((x) => cleanAsc(x.asc)).filter(Boolean);
  const ids = new Set(wanted.map((a) => a.id));
  const out = (ascents || []).filter((a) => !(a.session === sessionId && !ids.has(a.id)));
  wanted.forEach((a, i) => {
    const { id, ...fields } = a;
    const base = { ...fields, date: session.date, session: sessionId, project: a.style === 'GO' };
    const existing = out.find((x) => x.id === id);
    if (existing) Object.assign(existing, base);
    else {
      out.push({ id, created: now + i, sector: '', area: '', country: '', tries: a.style === 'FL' || a.style === 'OS' ? 1 : null,
        rating: 0, gradeFeel: '', repeat: false, secondGo: false, firstAscent: false, recommended: false,
        traditional: false, traits: [], notes: '', ...base });
    }
  });
  return out;
}
