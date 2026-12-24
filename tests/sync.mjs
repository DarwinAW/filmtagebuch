// Zwei Geräte mit nachgebautem Online-Speicher und erfundenen Daten: node tests/sync.mjs [Ordner für Bilder]
// Gegen das echte Firebase: ECHT=1 MAIL=… PASS=… node tests/sync.mjs (nur mit einem Testkonto)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2], real = !!process.env.ECHT;
const MAIL = process.env.MAIL || 'probe@example.com', PASS = process.env.PASS || 'geheim-erfunden';
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer(async (q, a) => { try { const p = new URL(q.url, 'http://x').pathname; const f = p.endsWith('/') ? p + 'index.html' : p; const d = await readFile(join(root, f)); a.setHeader('content-type', TYPE[extname(f)] || 'text/plain'); a.end(d); } catch (e) { a.statusCode = 404; a.end(); } }).listen(0);
await new Promise(r => srv.on('listening', r));
const URL0 = `http://localhost:${srv.address().port}/`;
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + n, c ? '' : i); };

/* Nachbau: Anmeldung, commit und runQuery mit Serverzeit */
const DB = new Map(); let clock = Date.now(), revoked = false, deny = false, writes = 0;
async function fake(route) {
  const q = route.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const send = (o, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(o) }), err = (code, message, status) => send({ error: { code, message, status } }, code);
  if (u.host.startsWith('identity')) { const b = q.postDataJSON(); return b.email === MAIL && b.password === PASS ? send({ idToken: 'id', localId: 'u1', email: MAIL, refreshToken: 'r', expiresIn: '3600' }) : err(400, 'INVALID_LOGIN_CREDENTIALS'); }
  if (u.host.startsWith('securetoken')) return revoked ? err(400, 'TOKEN_EXPIRED', 'INVALID_ARGUMENT') : send({ id_token: 'id', refresh_token: 'r', user_id: 'u1', expires_in: '3600' });
  if (q.headers().authorization !== 'Bearer id') return err(401, 'Missing auth.', 'UNAUTHENTICATED');
  if (deny) return err(429, 'Quota exceeded.', 'RESOURCE_EXHAUSTED');
  const b = q.postDataJSON(); clock = Math.max(clock + 1, Date.now());
  if (u.pathname.endsWith(':commit')) { for (const w of b.writes) { writes++; DB.set(w.update.name, { name: w.update.name, fields: { ...w.update.fields, at: { timestampValue: new Date(clock).toISOString() } } }); } return send({}); }
  const w = b.structuredQuery.where, from = w ? w.fieldFilter.value.timestampValue : '';
  const rows = [...DB.values()].filter(d => d.fields.at.timestampValue >= from).sort((x, y) => x.fields.at.timestampValue < y.fields.at.timestampValue ? -1 : 1);
  return send(rows.length ? rows.map(document => ({ document })) : [{ readTime: 'x' }]);
}
const browser = await chromium.launch(real && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {});
async function device(name, viewport, mobile = true) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: true, locale: 'de-AT', serviceWorkers: 'block', ignoreHTTPSErrors: real });
  if (!real) await c.route(/googleapis\.com/, fake);
  const g = await c.newPage(); g.errs = []; g.setDefaultTimeout(real ? 25000 : 8000);
  g.on('pageerror', e => g.errs.push(String(e))); g.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && g.errs.push(m.text()));
  await g.goto(URL0); await g.waitForSelector('html[data-ready]'); g.name = name; g.ctx = c; return g;
}
const seed = (g, list) => g.evaluate(async l => { const s = await import('./js/store.js'); await s.commit(l); }, list);
const films = g => g.evaluate(async () => (await import('./js/store.js')).data.entries.filter(e => !e.deletedAt).map(e => e.title).sort());
const state = g => g.evaluate(async () => (await import('./js/sync.js')).state.status);
const sync = g => g.evaluate(async () => { const s = await import('./js/sync.js'); await s.run(); return s.state.status; });
const settle = async g => { for (let i = 0; i < 100; i++) { await g.waitForTimeout(100); if (await state(g) !== 'busy' && !(await g.evaluate(async () => (await import('./js/sync.js')).pending()))) return; } };
const film = (id, title, o = {}) => ({ id, title, date: '2026-01-05', seq: 1, isNew: true, cinema: false, venueId: null, personIds: [], createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '', deletedAt: null, ...o });
const shot = async (g, n) => { if (shots) { await g.waitForTimeout(250); await g.screenshot({ path: `${shots}/${g.name}-${n}.png` }); } };
async function login(g, pass = PASS) {
  await g.locator('#tabs [data-v="more"]').tap(); await g.locator('[data-act="page"][data-v="account"]').last().tap();
  await g.fill('#acMail', MAIL); await g.fill('#acPass', pass); await g.locator('[data-act="login"]').tap();
}
async function add(g, title) { await g.locator('#fab').tap(); await g.fill('#fTitle', title); await g.locator('#fYes').tap(); await g.locator('#fSave').tap(); await g.locator('#sheet').waitFor({ state: 'hidden' }); }
const list = g => g.locator('#tabs [data-v="lists"]').tap();

const A = await device('handy', { width: 360, height: 740 }), B = await device('tablet', { width: 820, height: 1180 }), tag = Date.now().toString(36);
const T = x => real ? `${x} ${tag}` : x;
await seed(A, { venues: [{ id: 'v1' + tag, name: 'Lichtspiele', city: 'Teststadt', country: 'AT', note: '', lat: 48, lon: 16, active: true }], entries: [film('a' + tag, T('Der stille Koffer')), film('b' + tag, T('Die rote Lampe'), { seq: 2, cinema: true, venueId: 'v1' + tag })] });
await A.reload(); await A.waitForSelector('html[data-ready]');
if (shots) { await A.locator('#tabs [data-v="more"]').tap(); await shot(A, 'mehr'); await A.locator('[data-act="page"][data-v="account"]').last().tap(); await shot(A, 'konto'); await A.locator('#dBack').tap(); }
await login(A, 'falsches-passwort'); await A.locator('#dMsg').waitFor(); ok('Falsches Passwort wird erklärt', /stimmt nicht/.test(await A.locator('#dMsg').innerText()));
await A.locator('#dBack').tap(); await login(A); await A.locator('#dHead', { hasText: 'zusammenführen' }).waitFor(); await shot(A, 'zusammenfuehren'); await A.locator('#dMain').tap();
await A.locator('#dialog').waitFor({ state: 'hidden' }); await settle(A); ok('Handy angemeldet', await state(A) === 'ok', await state(A)); await shot(A, 'angemeldet');

await login(B); await B.locator('#dialog').waitFor({ state: 'hidden' }); await settle(B);
const has = async (g, ...t) => { const f = await films(g); return t.every(x => f.includes(T(x))); };
ok('Leeres iPad bekommt alles ohne Rückfrage', await has(B, 'Der stille Koffer', 'Die rote Lampe'), await films(B));
await list(B); await shot(B, 'liste');
await add(B, T('Zirkus am Fluss')); await settle(B); await sync(A); ok('Am iPad eingetragen, am Handy da', await has(A, 'Zirkus am Fluss'), await films(A));
await list(A); ok('Handy zeigt den Film auch an', (await A.locator('#listBody').innerText()).includes(T('Zirkus am Fluss')) || (await A.locator('#listBody').textContent()).includes(T('Zirkus am Fluss')));

await A.ctx.setOffline(true); if (!real) await A.ctx.route(/googleapis\.com/, r => r.abort()); await add(A, T('Funkloch')); await sync(A);
ok('Ohne Internet: gespeichert, Status offline', await has(A, 'Funkloch') && await state(A) === 'offline', await state(A)); await A.waitForTimeout(100);
if (!real) { await A.ctx.unroute(/googleapis\.com/); await A.ctx.route(/googleapis\.com/, fake); } await A.ctx.setOffline(false); await sync(A); await settle(A); await sync(B);
ok('Danach nachgeholt', await has(B, 'Funkloch'));

const change = (g, id, o) => g.evaluate(async ([i, x]) => { const s = await import('./js/store.js'), e = s.data.entries.find(y => y.id === i); await s.commit({ entries: [{ ...e, ...x }] }); }, [id, o]);
await A.ctx.setOffline(true); await B.ctx.setOffline(true);
await change(B, 'a' + tag, { title: T('Vom iPad') }); await A.waitForTimeout(30); await change(A, 'a' + tag, { title: T('Vom Handy') });
await A.ctx.setOffline(false); await B.ctx.setOffline(false); await sync(A); await sync(B); await sync(A); await sync(B);
ok('Gleicher Film auf beiden geändert: neuere Änderung gilt überall', await has(A, 'Vom Handy') && await has(B, 'Vom Handy') && !(await has(B, 'Vom iPad')), [await films(A), await films(B)]);
await change(A, 'b' + tag, { deletedAt: new Date().toISOString() }); await sync(A); await sync(B); ok('Löschen kommt an', !(await has(B, 'Die rote Lampe')));

const undo = await B.evaluateHandle(async () => { const s = await import('./js/store.js'); return s.replaceAll({ entries: [], venues: [], people: [] }); });
await sync(B); await sync(A); ok('„Alles ersetzen“ gilt auch am anderen Gerät', !(await has(A, 'Funkloch')), await films(A));
await B.evaluate(f => f(), undo); await sync(B); await sync(A); ok('Rückgängig ebenso', await has(A, 'Funkloch') && !(await has(A, 'Die rote Lampe')), await films(A));

if (!real) {
  const w = writes; await sync(A); await sync(B); await sync(A); ok('Ohne Änderung wird nichts geschrieben', writes === w, writes - w);
  deny = true; await sync(A); ok('Grenze erreicht: sichtbar gemeldet', /RESOURCE_EXHAUSTED/.test(await A.locator('#banners').innerText())); await shot(A, 'fehler'); deny = false;
  await sync(A); ok('Meldung verschwindet wieder', !/RESOURCE/.test(await A.locator('#banners').innerText()));
  revoked = true; await A.reload(); await A.waitForSelector('html[data-ready]'); await sync(A); ok('Abgelaufene Anmeldung: Hinweis', /neu anmelden/.test(await A.locator('#banners').innerText())); revoked = false;
  await sync(A);
  await B.locator('#tabs [data-v="more"]').tap(); await B.locator('[data-act="page"][data-v="account"]').last().tap(); await B.locator('[data-act="logout"]').tap(); await B.locator('#dMain').tap(); await B.locator('#dialog').waitFor({ state: 'hidden' });
  const n = writes; await list(B); await add(B, 'Nur hier'); await B.waitForTimeout(1200); await sync(A);
  ok('Nach dem Abmelden bleibt alles am Gerät, nichts geht mehr hinaus', writes === n && await has(B, 'Funkloch', 'Nur hier') && !(await has(A, 'Nur hier')));
  await login(B); await B.locator('#dMain').tap(); await B.locator('#dialog').waitFor({ state: 'hidden' }); await settle(B); await sync(A);
  ok('Wieder angemeldet: nichts doppelt, Neues kommt dazu', JSON.stringify(await films(A)) === JSON.stringify(await films(B)) && await has(A, 'Nur hier'), [await films(A), await films(B)]);
} else {
  for (const id of await A.evaluate(async () => (await import('./js/store.js')).data.entries.filter(e => !e.deletedAt).map(e => e.id))) await change(A, id, { deletedAt: new Date().toISOString() });
  await sync(A);
}
ok('Keine Fehler in der App', !A.errs.length && !B.errs.length, [A.errs, B.errs]);
await browser.close(); srv.close(); console.log(bad ? bad + ' Fehler' : '✓ Abgleich in Ordnung'); process.exit(bad ? 1 : 0);
