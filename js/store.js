// Einziger Zugang zum Speicher am Gerät. Die Oberfläche greift nie direkt auf die Datenbank zu.
// Mini-Test: eigene Datenbank, damit Testfilme nie in die echte „filmtagebuch“ geraten.
const DB_NAME = 'filmtagebuch-test', DB_VERSION = 1, DRAFT_KEY = DB_NAME + ':entwurf', WAIT_MS = 8000;
const STORES = ['entries', 'venues', 'people', 'settings'];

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
      for (const s of ['entries', 'venues', 'people']) r.result.createObjectStore(s, { keyPath: 'id' });
      r.result.createObjectStore('settings', { keyPath: 'key' });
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

// Führt fn in einem Schreib- oder Lesevorgang aus und meldet erst Erfolg, wenn er wirklich abgeschlossen ist.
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
  data.entries = got.entries; data.venues = got.venues; data.people = got.people;
  data.settings = Object.fromEntries(got.settings.map(x => [x.key, x.value]));
}

export async function setSetting(key, value) {
  await run(['settings'], 'readwrite', tx => { tx.objectStore('settings').put({ key, value }); });
  data.settings[key] = value;
}

export async function seed(d) {
  await run(STORES, 'readwrite', tx => {
    for (const s of ['entries', 'venues', 'people']) d[s].forEach(x => tx.objectStore(s).put(x));
    tx.objectStore('settings').put({ key: 'seeded', value: true });
    tx.objectStore('settings').put({ key: 'schemaVersion', value: DB_VERSION });
  });
  await load();
}

function upsert(list, x) {
  const i = list.findIndex(o => o.id === x.id);
  if (i < 0) list.push(x); else list[i] = x;
}

// Film, neue Kinos und neue Personen speichern und den Entwurf löschen: alles in einem Vorgang, ganz oder gar nicht.
export async function saveEntry(entry, venues, people) {
  const now = new Date().toISOString(), month = entry.date.slice(0, 7);
  const old = data.entries.find(e => e.id === entry.id);
  const seq = old ? old.seq : 1 + data.entries.reduce((m, e) => e.date.startsWith(month) ? Math.max(m, e.seq) : m, 0);
  const e = { ...entry, seq, createdAt: old ? old.createdAt : now, updatedAt: now, deletedAt: null };
  const vs = venues.map(v => ({ id: v.id, name: v.name, city: v.city, country: v.country, note: '', lat: null, lon: null, active: true, updatedAt: now }));
  const ps = people.map(p => ({ id: p.id, name: p.name, active: true, linkedUserId: null, updatedAt: now }));
  await run(['entries', 'venues', 'people', 'draft'], 'readwrite', tx => {
    tx.objectStore('entries').put(e);
    vs.forEach(v => tx.objectStore('venues').put(v));
    ps.forEach(p => tx.objectStore('people').put(p));
    tx.objectStore('draft').delete('entry');
  });
  upsert(data.entries, e); vs.forEach(v => upsert(data.venues, v)); ps.forEach(p => upsert(data.people, p));
  try { localStorage.removeItem(DRAFT_KEY); } catch (x) { /* Entwurf wird über die ID als erledigt erkannt */ }
  return e;
}

// ---------- Entwurf ----------
// Doppelt gesichert: localStorage schreibt sofort (auch wenn das Handy die App gleich danach beendet),
// die Datenbank dient als zweite Kopie. Beim Laden gilt die neuere.
let rev = 0;
export async function saveDraft(d) {
  const rec = { key: 'entry', rev: rev = Math.max(rev + 1, Date.now()), d };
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
  if (data.entries.some(e => e.id === r.d.id)) { await clearDraft(); return null; }   // schon gespeichert
  return r.d;
}
export async function clearDraft() {
  // Sofort als gelöscht vermerken: Die zweite Kopie braucht einen Moment und darf bis dahin nicht zurückkommen.
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ key: 'entry', rev: rev = Math.max(rev + 1, Date.now()), d: null })); } catch (e) { /* egal */ }
  try { await run(['draft'], 'readwrite', tx => { tx.objectStore('draft').delete('entry'); }); } catch (e) { /* egal */ }
}

export async function askPersist() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return false;
    return await navigator.storage.persisted() || await navigator.storage.persist();
  } catch (e) { return false; }
}
