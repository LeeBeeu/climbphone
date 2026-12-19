// Dostęp do danych użytkownika w Firestore: users/{uid}/records/{kolekcja~id} – ten sam format co synchronizacja
// aplikacji (app/js/sync.js, app/js/sync-calc.js). Rekord: { col, id, deleted, json, updatedAt, device, server }.

const recordKey = (col, id) => `${col}~${encodeURIComponent(String(id))}`;
const CACHE_MS = 30_000; // krótka pamięć podręczna: kilka wywołań narzędzi w jednej rozmowie czyta raz

export function firestoreStore(db, FieldValue, uid) {
  const records = db.collection('users').doc(uid).collection('records');
  const cache = new Map();

  async function list(col) {
    const hit = cache.get(col);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    const snap = await records.where('col', '==', col).get();
    const data = [];
    snap.forEach((d) => {
      const r = d.data();
      if (r.deleted || !r.json) return;
      try { data.push(JSON.parse(r.json)); } catch { /* uszkodzony rekord – pomijamy */ }
    });
    cache.set(col, { at: Date.now(), data });
    return data;
  }

  // Kolekcja-mapa (np. planChecks: klucz „planId|tydzień” → odhaczenia) jako obiekt.
  async function map(col) {
    const snap = await records.where('col', '==', col).get();
    const out = {};
    snap.forEach((d) => {
      const r = d.data();
      if (!r.deleted && r.json) try { out[r.id] = JSON.parse(r.json); } catch { /* pomijamy */ }
    });
    return out;
  }

  async function single(col) {
    const d = await records.doc(recordKey(col, col)).get();
    const r = d.exists ? d.data() : null;
    return r && !r.deleted && r.json ? JSON.parse(r.json) : null;
  }

  // data === null → usunięcie (znacznik deleted, jak w aplikacji).
  async function put(col, id, data) {
    cache.delete(col);
    await records.doc(recordKey(col, id)).set({
      col,
      id: String(id),
      deleted: data == null,
      json: data == null ? null : JSON.stringify(data),
      updatedAt: Date.now(),
      device: 'claude-connector',
      server: FieldValue.serverTimestamp(),
    });
  }

  return { list, map, single, put };
}

// Magazyn w pamięci – do testów i podglądu lokalnego.
export function memoryStore(state = {}) {
  return {
    state,
    async list(col) { return structuredClone(state[col] || []); },
    async map(col) { return structuredClone(state[col] || {}); },
    async single(col) { return structuredClone(state[col] ?? null); },
    async put(col, id, data) {
      const list = (state[col] ||= []);
      const i = list.findIndex((r) => String(r.id) === String(id));
      if (data == null) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = data; else list.push(data);
    },
  };
}
