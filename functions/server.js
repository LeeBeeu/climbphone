// Serwer MCP konektora ClimbPhone: narzędzia dla Claude (odczyt danych treningowych i planowanie treningów).
// Bez stanu: każde zapytanie HTTP tworzy własny serwer i transport (Streamable HTTP, odpowiedzi JSON).
import { timingSafeEqual, randomBytes } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as z from 'zod';
import * as C from './calc.js';

const json = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
const fail = (message) => ({ content: [{ type: 'text', text: message }], isError: true });
const newId = () => Date.now().toString(36) + randomBytes(4).toString('hex');

const dateArg = (what) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe(`${what} (RRRR-MM-DD, włącznie)`);
const READ = { readOnlyHint: true, openWorldHint: false };

const entrySchema = z.object({
  text: z.string().max(300).optional().describe('Pozycja do odhaczenia, np. „Rozgrzewka 15 min” albo „6 boulderów 6A–6B, maks. 3 próby”'),
  exercise: z.string().max(100).optional().describe('Zamiast text: ćwiczenie z seriami, np. „Podciąganie”'),
  sets: z.number().int().min(1).max(20).optional().describe('Liczba serii (ćwiczenie)'),
  reps: z.number().int().min(1).max(500).optional().describe('Powtórzenia w serii (ćwiczenie)'),
  added_kg: z.number().min(-100).max(300).optional().describe('Obciążenie w kg; przy ćwiczeniu z masą ciała – dociążenie (ujemne = odciążenie)'),
  bodyweight: z.boolean().optional().describe('Ćwiczenie z masą ciała (domyślnie tak)'),
});

const planFields = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Dzień treningu, RRRR-MM-DD (dziś lub później)'),
  type: z.enum(C.SESSION_TYPES).describe('Rodzaj treningu'),
  duration_min: z.number().int().min(5).max(600).describe('Planowany czas w minutach'),
  title: z.string().max(120).optional().describe('Krótki tytuł, trafia do pierwszej linii notatek'),
  notes: z.string().max(2000).optional().describe('Cel treningu, uwagi (np. o kontuzji)'),
  entries: z.array(entrySchema).min(1).max(40).describe('Pozycje treningu w kolejności: rozgrzewka, część główna, schłodzenie'),
};

export function createServer(store, { now = () => new Date() } = {}) {
  const server = new McpServer({ name: 'climbphone', version: '1.0.0' }, {
    instructions:
      'ClimbPhone to dziennik treningów wspinaczkowych użytkownika (po polsku). Najpierw get_profile (dzisiejsza data, skale wycen). '
      + 'Do analizy: list_trainings, list_ascents, get_weight, list_strength_tests, list_checkins, get_plans. '
      + 'Zaplanowany trening (plan_training) pojawia się w kalendarzu Dziennika w aplikacji po synchronizacji. '
      + 'Przed zapisem treningu pokaż użytkownikowi propozycję i zapytaj o zgodę.',
  });
  const today = () => C.todayIn('Europe/Warsaw', now());

  server.registerTool('get_profile', {
    title: 'Profil i ustawienia',
    description: 'Dzisiejsza data, wzrost, skale wycen (dróg i boulderów), aktywny cel wagi i dozwolone rodzaje treningu.',
    annotations: READ,
  }, async () => json(C.profileOut((await store.single('settings')) || {}, await store.list('weightGoals'), today())));

  server.registerTool('list_trainings', {
    title: 'Treningi z Dziennika',
    description: 'Treningi od najnowszych: data, rodzaj, stan (zrobiony / częściowo / nieodhaczony / zaplanowany), czas, RPE 1–10, notatki, '
      + 'ćwiczenia z seriami (powtórzenia, dociążenie kg, odczucie 1–5), pozycje do odhaczenia (także drogi/bouldery z wyceną i stylem) '
      + 'oraz części (sesje timera ze zwisami, MoonBoard). Domyślnie ostatnie 60 dni.',
    inputSchema: { since: dateArg('Od dnia'), until: dateArg('Do dnia'), limit: z.number().int().min(1).max(200).optional() },
    annotations: READ,
  }, async ({ since, until, limit }) => {
    const t = today();
    return json(C.listTrainings(await store.list('sessions'), { since: since || C.addDays(t, -60), until, limit: limit || 50, today: t }));
  });

  server.registerTool('list_ascents', {
    title: 'Przejścia dróg i boulderów',
    description: 'Przejścia od najnowszych: wycena i skala, styl (OS, FL, RP, TR, GO = próba/projekt), liczba prób, nazwa, rejon. '
      + 'Zawiera też przejścia wpisane w treningu (from_training = id treningu). Domyślnie ostatni rok.',
    inputSchema: {
      since: dateArg('Od dnia'), until: dateArg('Do dnia'),
      kind: z.enum(['route', 'boulder']).optional().describe('route = droga, boulder = boulder'),
      limit: z.number().int().min(1).max(1000).optional(),
    },
    annotations: READ,
  }, async ({ since, until, kind, limit }) => json(C.listAscents(await store.list('ascents'),
    { since: since || C.addDays(today(), -365), until, kind, limit: limit || 200 })));

  server.registerTool('get_weight', {
    title: 'Masa ciała',
    description: 'Pomiary wagi (kg) i % tkanki tłuszczowej, od najstarszych. Domyślnie ostatnie 90 dni.',
    inputSchema: { since: dateArg('Od dnia'), until: dateArg('Do dnia') },
    annotations: READ,
  }, async ({ since, until }) => json(C.weightOut(await store.list('weightEntries'), { since: since || C.addDays(today(), -90), until })));

  server.registerTool('list_strength_tests', {
    title: 'Testy siły',
    description: 'Wyniki testów siły (np. maksymalny zwis, podciąganie) z datą, masą ciała, krawądką i chwytem.',
    inputSchema: { since: dateArg('Od dnia'), until: dateArg('Do dnia') },
    annotations: READ,
  }, async ({ since, until }) => json(C.datedList(await store.list('strengthTests'), { since, until })));

  server.registerTool('list_checkins', {
    title: 'Tygodniowe check-iny',
    description: 'Ocena tygodnia w skali 1–5: load (jak ciężki), wellbeing (samopoczucie, sen, bóle), motivation; '
      + 'readiness: normal / deload / rest / injury; note. Od najnowszych.',
    inputSchema: { limit: z.number().int().min(1).max(104).optional() },
    annotations: READ,
  }, async ({ limit }) => json(C.checkinsOut(await store.list('checkins'), { limit: limit || 12 })));

  server.registerTool('get_plans', {
    title: 'Plany treningowe',
    description: 'Plany z zakładki Plany (dni, ćwiczenia, tygodnie) oraz odhaczenia ćwiczeń planu w poszczególnych tygodniach.',
    annotations: READ,
  }, async () => {
    const plans = await store.list('plans');
    const checks = await store.map('planChecks');
    return json({ plans, checks });
  });

  server.registerTool('plan_training', {
    title: 'Zaplanuj trening',
    description: 'Zapisuje zaplanowany trening w kalendarzu Dziennika (dziś lub później). Pozycje są nieodhaczone; '
      + 'użytkownik odhacza je w aplikacji. Zwraca id treningu.',
    inputSchema: planFields,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, async (input) => {
    const t = today();
    const err = C.checkPlanInput(input, t);
    if (err) return fail(err);
    const s = C.plannedSession(input, { id: newId(), now: now().getTime() });
    await store.put('sessions', s.id, s);
    return json({ ok: true, id: s.id, date: s.date, message: 'Trening zapisany. Pojawi się w Dzienniku po otwarciu aplikacji.' });
  });

  server.registerTool('update_planned_training', {
    title: 'Zmień zaplanowany trening',
    description: 'Zmienia trening zaplanowany na dziś lub później, który nie ma jeszcze odhaczonych pozycji. '
      + 'Podane pola zastępują stare (entries – cała lista).',
    inputSchema: {
      id: z.string().describe('Id treningu z list_trainings albo plan_training'),
      date: planFields.date.optional(), type: planFields.type.optional(), duration_min: planFields.duration_min.optional(),
      title: planFields.title, notes: planFields.notes, entries: planFields.entries.optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async (input) => {
    const t = today();
    const s = (await store.list('sessions')).find((x) => x.id === input.id);
    const err = C.editableError(s, t);
    if (err) return fail(err);
    const next = C.updatedSession(s, input);
    const check = C.checkPlanInput({ ...next, duration_min: next.duration, entries: [...next.items, ...next.exercises.map((e) => ({ exercise: e.name }))] }, t);
    if (check) return fail(check);
    await store.put('sessions', s.id, next);
    return json({ ok: true, id: s.id, date: next.date });
  });

  server.registerTool('delete_planned_training', {
    title: 'Usuń zaplanowany trening',
    description: 'Usuwa trening zaplanowany na dziś lub później, który nie ma odhaczonych pozycji.',
    inputSchema: { id: z.string() },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async ({ id }) => {
    const s = (await store.list('sessions')).find((x) => x.id === id);
    const err = C.editableError(s, today());
    if (err) return fail(err);
    await store.put('sessions', id, null);
    return json({ ok: true, id });
  });

  return server;
}

/** Porównanie tokenu odporne na pomiar czasu. */
export function tokenOk(header, token) {
  if (!token || typeof header !== 'string') return false;
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Obsługa jednego zapytania HTTP (Express / Cloud Functions / node:http z req.body). */
export async function handle(req, res, { store, token, now }) {
  if (!tokenOk(req.headers.authorization, token)) {
    res.statusCode = 401;
    res.setHeader('WWW-Authenticate', 'Bearer');
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'unauthorized' }));
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'POST');
    return res.end();
  }
  const server = createServer(store, { now });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
