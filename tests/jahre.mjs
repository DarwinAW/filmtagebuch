// Jahresauswahl mit erfundenen Daten: Jahreswechsel, wenige und viele Jahre, Monatsbalken. node tests/jahre.mjs [Ordner für Bilder]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer(async (q, a) => { try { const p = new URL(q.url, 'http://x').pathname, f = p.endsWith('/') ? p + 'index.html' : p, d = await readFile(join(root, f)); a.setHeader('content-type', TYPE[extname(f)] || 'text/plain'); a.end(d); } catch (e) { a.statusCode = 404; a.end(); } }).listen(0);
await new Promise(r => srv.on('listening', r));
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + n, c ? '' : i); };
const browser = await chromium.launch();

async function open(now, from, to, width = 412) {
  const at = '2023-01-01T10:00:00.000Z', entries = []; let i = 0;
  for (let y = from; y <= to; y++) for (let m = 1; m <= 12; m++) if (m !== 4) for (let k = 0; k < 1 + (y + m * 5) % 9; k++) entries.push({ id: 'e' + i, title: `Erfundener Film ${i % 400}`, date: `${y}-${String(m).padStart(2, '0')}-${String(k + 1).padStart(2, '0')}`, seq: ++i, isNew: i <= 400, cinema: false, venueId: null, personIds: [], createdAt: at, updatedAt: at, deletedAt: null });
  const c = await browser.newContext({ viewport: { width, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-AT', timezoneId: 'Europe/Vienna', serviceWorkers: 'block' }), g = await c.newPage();
  g.errs = []; g.setDefaultTimeout(8000); g.on('pageerror', e => g.errs.push(String(e))); g.on('console', m => m.type() === 'error' && g.errs.push(m.text()));
  await g.clock.install({ time: new Date(now) });
  await g.goto(`http://localhost:${srv.address().port}/`); await g.waitForSelector('html[data-ready]');
  await g.setInputFiles('#file', { name: 'probe.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify({ app: 'Filmtagebuch', format: 2, exportedAt: at, entries, venues: [], people: [] })) });
  await g.locator('#dMain').tap(); await g.locator('#dialog').waitFor({ state: 'hidden' });
  g.tab = v => g.locator(`#tabs [data-v="${v}"]`).tap();
  g.sel = () => g.locator('.frame:visible[aria-pressed=true]').getAttribute('data-v').catch(() => null);
  g.wide = () => g.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  // Das gewählte Jahr ist ganz zu sehen und nicht von der Filmdose verdeckt
  g.free = () => g.evaluate(() => { const f = [...document.querySelectorAll('.frame[aria-pressed=true]')].find(e => e.offsetParent), r = f.getBoundingClientRect(); return [r.left + 5, r.right - 5].every(x => { const h = document.elementFromPoint(x, r.top + 40); return h && f.contains(h); }); });
  g.shot = async n => { if (shots) { await g.clock.runFor(8000); await g.screenshot({ path: `${shots}/jahre-${n}.png` }); } };
  return g;
}
const add = async (g, title) => { await g.locator('#fab').tap(); await g.locator('#fTitle').fill(title); await g.locator('#fYes').tap(); await g.locator('#fSave').tap(); await g.locator('#sheet').waitFor({ state: 'hidden' }); };
const shown = async (g, title) => (await g.locator('#listBody').innerText()).includes(title);

{ // Vier Jahre, App bleibt über Silvester offen
  const g = await open('2026-12-31T22:50:00Z', 2023, 2026);
  ok('Vier Jahre, 2026 gewählt', await g.locator('#listCtl .frame').count() === 4 && await g.sel() === '2026'); await g.shot('listen-4');
  const end = () => g.evaluate(() => { const s = [...document.querySelectorAll('.strip')].find(e => e.offsetParent), r = s.lastElementChild.getBoundingClientRect(); return s.getBoundingClientRect().right - r.right; });
  ok('Streifen endet nach dem letzten Jahr', await end() <= 13, await end());
  await g.locator('#listCtl [data-v="cinema"]').tap(); ok('Zahl im Streifen passt zur Liste', (await g.locator('#listCtl .frame').first().innerText()).includes('0 Filme')); await g.locator('#listCtl [data-v="all"]').tap();
  await g.tab('review'); await g.shot('rueckblick-4');
  const year = await g.locator('.hero .num').innerText();
  await g.locator('.cols [data-v="3"]').tap(); ok('Balken wählt den Monat', /März 2026/i.test(await g.locator('.hero h4').innerText())); await g.shot('monat');
  await g.locator('.cols [data-v="3"]').tap(); ok('Zweiter Tipp: ganzes Jahr', await g.locator('.hero .num').innerText() === year);
  await g.locator('.cols [data-v="5"]').tap(); await g.locator('.mhead button').tap(); ok('Knopf „Ganzes Jahr“', await g.locator('.hero .num').innerText() === year);
  ok('Monat ohne Filme nicht wählbar', await g.locator('.cols [data-v="4"]').isDisabled());
  await g.locator('.can').tap(); ok('Alle Jahre', /2023–2026/.test(await g.locator('.hero h4').innerText()) && await g.locator('.months').count() === 0); await g.shot('alle');
  await g.locator('#revCtl [data-v="2026"]').tap(); await g.locator('.cols [data-v="12"]').tap();
  await g.clock.fastForward('20:00'); await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok('Über Silvester offen: Rückblick springt auf 2027', await g.sel() === '2027' && await g.locator('.frame:visible').count() === 5 && await g.locator('.mhead button').count() === 0); await g.shot('neujahr');
  await g.locator('#revBody [data-act="ryear"]').tap(); ok('Leeres Jahr führt zu 2026', await g.sel() === '2026');
  await g.tab('lists'); ok('Listen stehen auf 2027', await g.sel() === '2027');
  await add(g, 'Erfundener Neujahrsfilm'); ok('Neuer Film sofort zu sehen', await shown(g, 'Erfundener Neujahrsfilm'));
  await g.locator('#listCtl [data-v="2025"]').tap(); await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); ok('Selbst gewähltes Jahr bleibt', await g.sel() === '2025');
  await g.tab('review'); await g.locator('#revCtl [data-v="2027"]').tap(); await g.locator('.cols [data-v="1"]').tap(); await g.tab('lists'); await g.locator('#listCtl [data-v="2027"]').tap();
  await g.locator('.film').first().tap(); await g.locator('#fDelete').tap(); await g.locator('#sheet').waitFor({ state: 'hidden' }); await g.tab('review');
  ok('Letzter Film im Monat gelöscht: ganzes Jahr', /^2027$/.test(await g.locator('.hero h4').innerText()));
  ok('Keine Fehler', !g.errs.length, g.errs);
}
{ // Eintrag über Mitternacht, ohne die App zu verlassen
  const g = await open('2026-12-31T22:50:00Z', 2026, 2026); await g.shot('listen-1'); await g.clock.fastForward('20:00');
  await add(g, 'Erfundener Mitternachtsfilm'); ok('Ohne Verlassen: neuer Film sofort zu sehen', await g.sel() === '2027' && await shown(g, 'Erfundener Mitternachtsfilm'));
}
for (const w of [320, 412, 820]) { // Zwölf Jahre
  const g = await open('2034-06-15T10:00:00Z', 2023, 2034, w);
  ok(`${w} px: passt in die Breite`, await g.wide()); await g.tab('review'); ok(`${w} px: Rückblick passt`, await g.wide()); let free = true;
  for (const y of [2030, 2023, 2027, 2034, 2025]) { await g.locator(`#revCtl [data-v="${y}"]`).tap(); free &&= await g.free(); }
  ok(`${w} px: gewähltes Jahr immer ganz zu sehen`, free);
  const x = () => g.evaluate(() => document.querySelector('#revCtl .strip').scrollLeft), a = await x(); await g.locator('.cols [data-v="2"]').tap(); ok(`${w} px: Streifen bleibt beim Tippen stehen`, Math.abs(await x() - a) < 1, [a, await x()]);
  await g.shot('zwoelf-' + w); await g.locator('.mhead button').tap(); await g.locator('.card', { hasText: 'Jahresvergleich' }).scrollIntoViewIfNeeded(); await g.shot('vergleich-' + w); ok(`${w} px: keine Fehler`, !g.errs.length, g.errs);
}
if (shots) { const g = await open('2027-06-15T10:00:00Z', 2023, 2027); await g.tab('review'); for (const n of ['kinorot', 'mitternacht', 'programmkino', 'samtvorhang', 'stummfilm']) { await g.evaluate(n => self.THEME.set(n), n); await g.locator('.cols [data-v="2"]').tap(); await g.shot('farbe-' + n); } }
await browser.close(); srv.close(); console.log(bad ? bad + ' Fehler' : 'alles in Ordnung'); process.exit(bad ? 1 : 0);
