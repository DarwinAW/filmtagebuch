// Einziger Zugang zum Speicher am Gerät. Die Oberfläche greift nie direkt auf die Datenbank zu.
const DB_NAME = 'filmtagebuch', DB_VERSION = 1, DRAFT_KEY = DB_NAME + ':entwurf', WAIT_MS = 8000;
const DATA = ['entries', 'venues', 'people'], STORES = [...DATA, 'settings'];

export const data = { entries: [], venues: [], people: [], settings: {} };
let db = null, opening = null;
const fail = (code, e) => Object.assign(new Error((e && e.message) || code), { code });

function open() {
  if (db) return Promise.resolve(db);
  if (opening) return opening;
  opening = new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(fail('NoIndexedDB'));
    const timer = setTimeout(() => rej(fail('Timeout')), WAIT_MS);
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      for (const s of DATA) r.result.createObjectStore(s, { keyPath: 'id' });
      r.result.createObjectStore('settings', { keyPath: 'key' }).put({ key: 'schemaVersion', value: DB_VERSION });
      r.result.createObjectStore('draft', { keyPath: 'key' });
    };
    r.onerror = () => { clearTimeout(timer); rej(fail((r.error && r.error.name) || 'Open', r.error)); };
    r.onsuccess = () => {
      clearTimeout(timer);
      db = r.result;
      db.onclose = () => { db = null; };                       // vom System geschlossen: beim nächsten Zugriff neu öffnen
      db.onversionchange = () => { db.close(); db = null; };
      res(db);
    };
  });
  const done = () => { opening = null; };
  opening.then(done, done);
  return opening;
}

// Führt fn in einem Vorgang aus und meldet erst Erfolg, wenn er wirklich abgeschlossen ist.
async function run(stores, mode, fn, again) {
  const d = await open();
  try {
    return await new Promise((res, rej) => {
      let out, tx;
      try { tx = d.transaction(stores, mode, { durability: 'strict' }); }
      catch (e) { return rej(fail(e.name, e)); }
      const timer = setTimeout(() => { try { tx.abort(); } catch (e) { /* schon beendet */ } rej(fail('Timeout')); }, WAIT_MS);
      tx.oncomplete = () => { clearTimeout(timer); res(out); };
      tx.onabort = () => { clearTimeout(timer); rej(fail((tx.error && tx.error.name) || 'Abort', tx.error)); };
      try { out = fn(tx); } catch (e) { try { tx.abort(); } catch (x) { /* schon beendet */ } clearTimeout(timer); rej(fail(e.name, e)); }
    });
  } catch (e) {
    // Verbindung verloren (kommt am iPhone nach langem Hintergrund vor): einmal neu öffnen und wiederholen.
    if (!again && ['InvalidStateError', 'UnknownError', 'Timeout'].includes(e.code)) {
      try { d.close(); } catch (x) { /* schon zu */ }
      db = null;
      return run(stores, mode, fn, true);
    }
    throw e;
  }
}

export async function load() {
  const got = await run(STORES, 'readonly', tx => {
    const o = {};
    for (const s of STORES) tx.objectStore(s).getAll().onsuccess = e => { o[s] = e.target.result; };
    return o;
  });
  for (const s of DATA) data[s] = got[s];
  data.settings = Object.fromEntries(got.settings.map(x => [x.key, x.value]));
}

export async function setSetting(key, value) {
  await run(['settings'], 'readwrite', tx => { tx.objectStore('settings').put({ key, value }); });
  data.settings[key] = value;
}

// Schreibt geänderte Datensätze in einem Vorgang, ganz oder gar nicht.
// Ergebnis ist eine Funktion, die alles wieder rückgängig macht.
export async function commit(change, dropDraft) {
  const now = new Date().toISOString(), next = {}, undo = {};
  for (const s of DATA) {
    next[s] = (change[s] || []).map(x => ({ ...x, updatedAt: now }));
    undo[s] = next[s].map(x => data[s].find(o => o.id === x.id) || (s === 'entries' ? { ...x, deletedAt: now } : { ...x, active: false }));
  }
  const used = DATA.filter(s => next[s].length);
  if (!used.length) return async () => {};
  await run(dropDraft ? [...used, 'draft'] : used, 'readwrite', tx => {
    for (const s of used) next[s].forEach(x => tx.objectStore(s).put(x));
    if (dropDraft) tx.objectStore('draft').delete('entry');
  });
  for (const s of used) {
    const m = new Map(next[s].map(x => [x.id, x]));
    data[s] = data[s].map(o => { const n = m.get(o.id); m.delete(o.id); return n || o; }).concat([...m.values()]);
  }
  if (dropDraft) try { localStorage.removeItem(DRAFT_KEY); } catch (x) { /* Entwurf wird über die ID als erledigt erkannt */ }
  return () => commit(undo);
}

// Ersetzt den ganzen Bestand (Sicherung einspielen), ebenfalls ganz oder gar nicht.
export async function replaceAll(d) {
  const before = { entries: data.entries, venues: data.venues, people: data.people };
  await run(DATA, 'readwrite', tx => {
    for (const s of DATA) { const o = tx.objectStore(s); o.clear(); d[s].forEach(x => o.put(x)); }
  });
  for (const s of DATA) data[s] = d[s];
  return () => replaceAll(before);
}

// ---------- Entwurf ----------
// Doppelt gesichert: localStorage schreibt sofort (auch wenn das Handy die App gleich danach beendet),
// die Datenbank dient als zweite Kopie. Beim Laden gilt die neuere.
let rev = 0;
const nextRev = () => rev = Math.max(rev + 1, Date.now());
export async function saveDraft(d) {
  const rec = { key: 'entry', rev: nextRev(), d };
  let ok = false;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(rec)); ok = true; } catch (e) { /* zweite Kopie versuchen */ }
  try { await run(['draft'], 'readwrite', tx => { tx.objectStore('draft').put(rec); }); ok = true; } catch (e) { /* unten gemeldet */ }
  return ok;
}
export async function loadDraft() {
  let a = null, b = null;
  try { a = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { /* unlesbar */ }
  try {
    const o = await run(['draft'], 'readonly', tx => { const x = {}; tx.objectStore('draft').get('entry').onsuccess = e => { x.r = e.target.result; }; return x; });
    b = o.r || null;
  } catch (e) { /* nur die erste Kopie */ }
  const r = a && b ? (a.rev >= b.rev ? a : b) : a || b;
  if (!r || !r.d || !r.d.id) return null;
  const e = data.entries.find(x => x.id === r.d.id);
  const done = r.d.base ? !e || e.deletedAt || e.updatedAt !== r.d.base : !!e;     // schon gespeichert oder inzwischen geändert
  if (done) { await clearDraft(); return null; }
  return r.d;
}
export async function clearDraft() {
  // Sofort als gelöscht vermerken: Die zweite Kopie braucht einen Moment und darf bis dahin nicht zurückkommen.
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ key: 'entry', rev: nextRev(), d: null })); } catch (e) { /* egal */ }
  try { await run(['draft'], 'readwrite', tx => { tx.objectStore('draft').delete('entry'); }); } catch (e) { /* egal */ }
}

export async function persistState(ask) {
  try {
    if (!navigator.storage || !navigator.storage.persisted) return null;
    return await navigator.storage.persisted() || (ask ? await navigator.storage.persist() : false);
  } catch (e) { return null; }
}
// Reste des Mini-Tests entfernen
export function dropTest() {
  try { localStorage.removeItem('filmtagebuch-test:entwurf'); indexedDB.deleteDatabase('filmtagebuch-test'); } catch (e) { /* egal */ }
}
