// Serwer konektora od strony HTTP: token, lista narzędzi, odczyt i planowanie treningu (dane w pamięci).
// Wymaga zależności z functions/ (cd functions && npm ci) – bez nich test jest pomijany.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

let mods = null;
try {
  mods = {
    server: await import('../functions/server.js'),
    store: await import('../functions/store.js'),
    client: await import('../functions/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),
    transport: await import('../functions/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js'),
  };
} catch { /* brak functions/node_modules */ }

const TOKEN = 'test-token-123';

async function startServer(store) {
  const srv = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    req.body = body ? JSON.parse(body) : undefined;
    await mods.server.handle(req, res, { store, token: TOKEN, now: () => new Date('2026-12-19T10:00:00Z') });
  });
  await new Promise((r) => srv.listen(0, r));
  return { srv, url: new URL(`http://127.0.0.1:${srv.address().port}/mcp`) };
}

test('serwer konektora: token, narzędzia, odczyt i zapis', { skip: !mods && 'brak functions/node_modules' }, async () => {
  const store = mods.store.memoryStore({
    settings: { height_cm: 178, routeSystem: 'french', boulderSystem: 'font' },
    sessions: [
      { id: 'old', date: '2026-12-10', type: 'Bouldering', duration: 90, items: [{ text: 'x', done: true }] },
      { id: 'fut', date: '2026-12-24', type: 'Kampus', duration: 60, items: [{ text: 'Kampus', done: false }] },
    ],
  });
  const { srv, url } = await startServer(store);
  try {
    // Bez tokenu: 401.
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 401);
    const bad = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer zly' }, body: '{}' });
    assert.equal(bad.status, 401);

    const client = new mods.client.Client({ name: 'test', version: '1' });
    await client.connect(new mods.transport.StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }));
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['delete_planned_training', 'get_plans', 'get_profile', 'get_weight', 'list_ascents',
      'list_checkins', 'list_strength_tests', 'list_trainings', 'plan_training', 'update_planned_training']);

    const call = async (name, args = {}) => {
      const res = await client.callTool({ name, arguments: args });
      const text = res.content[0].text;
      return res.isError ? { error: text } : JSON.parse(text);
    };
    assert.equal((await call('get_profile')).today, '2026-12-19');
    assert.deepEqual((await call('list_trainings')).map((s) => s.id), ['fut', 'old']);

    const plan = await call('plan_training', { date: '2026-12-21', type: 'Bouldering', duration_min: 90, entries: [{ text: 'Rozgrzewka' }, { exercise: 'Podciąganie', sets: 3, reps: 5 }] });
    assert.equal(plan.ok, true);
    const saved = store.state.sessions.find((s) => s.id === plan.id);
    assert.equal(saved.source, 'claude');
    assert.equal(saved.items[0].done, false);

    assert.match((await call('plan_training', { date: '2026-12-01', type: 'Bouldering', duration_min: 90, entries: [{ text: 'x' }] })).error, /wstecz/);
    assert.match((await call('delete_planned_training', { id: 'old' })).error, /dziś lub później/);
    assert.equal((await call('update_planned_training', { id: plan.id, duration_min: 75 })).ok, true);
    assert.equal(store.state.sessions.find((s) => s.id === plan.id).duration, 75);
    assert.equal((await call('delete_planned_training', { id: 'fut' })).ok, true);
    assert.equal(store.state.sessions.some((s) => s.id === 'fut'), false);
    await client.close();
  } finally {
    srv.close();
  }
});
