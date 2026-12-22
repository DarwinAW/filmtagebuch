import { $, esc } from './util.js';
import { t, setLang, deviceLang, applyTexts, fmtDate, withText } from './i18n.js';
import * as store from './store.js';
import * as sheet from './sheet.js';
import { testData, isTest } from './testdata.js';

const ui = { loadErr: null, jsErr: null, update: null, install: null, ms: {} };

function render() {
  const { entries, venues, people } = store.data;
  const name = (list, id) => (list.find(x => x.id === id) || {}).name;
  const mine = entries.filter(e => !isTest(e.id) && !e.deletedAt).sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
  $('#listHead').textContent = t('testList', mine.length);
  $('#list').innerHTML = mine.map(e => {
    const parts = [fmtDate(e.date)];
    if (e.isNew) parts.push(t('isNew'));
    if (e.cinema) parts.push(t('inCinema') + (e.venueId ? ': ' + name(venues, e.venueId) : ''), withText(e.personIds.map(id => name(people, id)).filter(Boolean)));
    return `<div class="item"><b>${esc(e.title)}</b><small>${esc(parts.join(', '))}</small>${ui.ms[e.id] ? `<small>${esc(t('savedIn', ui.ms[e.id]))}</small>` : ''}</div>`;
  }).join('') || `<p class="empty">${esc(t('testEmpty'))}</p>`;
  $('#version').textContent = t('version', self.APP_VERSION);
  renderBanners();
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function renderBanners() {
  const b = (text, id, label, err) => `<div class="banner${err ? ' err' : ''}"><span>${esc(text)}</span>${id ? `<button type="button" class="btn" id="${id}">${esc(label)}</button>` : ''}</div>`;
  $('#banners').innerHTML =
    (ui.jsErr ? b(t('errUnexpected', ui.jsErr), '', '', true) : '') +
    (ui.loadErr ? b(t('errLoad', ui.loadErr), 'bRetry', t('retry'), true) : '') +
    (ui.update ? b(t('updateText'), 'bUpdate', t('update')) : '') +
    (standalone() ? '' : ui.install ? b(t('installText'), 'bInstall', t('install')) : isIos() ? b(t('installIos')) : '');
}
$('#banners').addEventListener('click', async e => {
  const id = e.target.id;
  if (id === 'bRetry') start();
  if (id === 'bUpdate' && ui.update) ui.update.postMessage('update');
  if (id === 'bInstall' && ui.install) { const p = ui.install; ui.install = null; p.prompt(); await p.userChoice; renderBanners(); }
});

function showErr(e) { ui.jsErr = String((e && (e.message || e.name)) || e); renderBanners(); const m = $('#fMsg'); m.textContent = t('errUnexpected', ui.jsErr); m.hidden = false; }
addEventListener('error', e => showErr(e.error || e.message));
addEventListener('unhandledrejection', e => showErr(e.reason));

async function start() {
  ui.loadErr = null; $('#status').textContent = t('loading');
  try {
    await store.load();
    if (!store.data.settings.seeded) await store.seed(testData());
    if (store.data.settings.language) { setLang(store.data.settings.language); applyTexts(document); }
    else await store.setSetting('language', deviceLang());
  } catch (e) { ui.loadErr = e.code || e.name; }
  $('#status').textContent = '';
  render();
  // Auch wenn die Datenbank klemmt: ein vorhandener Entwurf kommt immer zurück.
  if (!sheet.isOpen()) { const d = await store.loadDraft(); if (d) sheet.open(d); }
  document.documentElement.dataset.ready = '1';
}

/* ---------- Offline und Updates ---------- */
async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let asked = false;
  $('#banners').addEventListener('click', e => { if (e.target.id === 'bUpdate') asked = true; });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked && !sheet.isOpen()) location.reload(); });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const offer = w => { if (w && navigator.serviceWorker.controller) { ui.update = w; renderBanners(); } };
  offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.install = e; renderBanners(); });
addEventListener('appinstalled', () => { ui.install = null; renderBanners(); });

setLang(deviceLang()); applyTexts(document);
sheet.init((e, ms) => { ui.ms[e.id] = ms; render(); $('#status').textContent = '✓ ' + t('saved') + ': ' + e.title; store.askPersist(); });
sheet.followKeyboard();
$('#fab').addEventListener('click', () => sheet.open());
start();
serviceWorker().catch(() => { /* ohne Offline-Modus weiter */ });
