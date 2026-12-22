import { $, esc, norm, clean, uid, today } from './util.js';
import { t, lang, fmtNum, fmtDate } from './i18n.js';
import * as store from './store.js';
import { live, years, exportText, rank, byId } from './model.js';
import { countryName, countryOptions } from './countries.js';
import { findCity, placed } from './cities.js';
import { seg, chips, options, paint, act, say, dialog, dialogMsg, closeDialog, offerUndo, changed, errText } from './ui.js';
import * as backup from './archive.js';
import * as map from './map.js';

const D = store.data, S = { mode: 'all', year: null };
let persist = null;
store.persistState(false).then(p => { persist = p; });

export function render() {
  const all = live(D), now = today().slice(0, 4), ys = years(D, now); if (!ys.includes(S.year)) S.year = now;
  const titles = [...new Set(all.map(e => e.title))].sort((a, b) => a.localeCompare(b, lang()));
  const card = (key, body, id) => `<section class="card"${id ? ` id="${id}"` : ''}><h4>${esc(t(key))}</h4>${body}</section>`;
  const row = (kind, x, small, miss) => `<button type="button" class="vrow" data-act="${kind}" data-v="${esc(x.id)}"><span>${esc(x.name)}${small ? `<small${miss ? ' class="miss"' : ''}>${esc(small)}</small>` : ''}</span><b>›</b></button>`;
  const v = rank(D, 'venues').map(x => { const p = [x.city, countryName(x.country)].filter(Boolean).join(', '); return row('venue', x, (p || t('placeMissing')) + (x.note ? ` (${x.note})` : '') + (x.lat == null ? ' · ' + t('noPin') : ''), x.lat == null); }).join('');
  const p = rank(D, 'people').map(x => row('person', x)).join('');
  paint($('#moreBody'),
    card('language', seg('lang', [['de', 'Deutsch'], ['en', 'English']], lang())) +
    card('colors', `<div class="themes">${self.THEME.LIST.map(id => `<button type="button" class="theme" data-theme="${id}" data-act="theme" data-v="${id}" aria-pressed="${self.THEME.get() === id}"><i aria-hidden="true"></i><span>${esc(t('themes')[id])}</span><b aria-hidden="true"></b></button>`).join('')}</div>`) +
    card('backup', `<p>${esc(backup.lastText())} ${esc(t('nFilmsStored', all.length))}</p><button type="button" class="btn primary block" data-act="backup"${D.entries.length ? '' : ' disabled'}>${esc(t('backupNow'))}</button><button type="button" class="btn block" data-act="restore">${esc(t('restore'))}</button>
      <p class="muted small">${esc(t('backupHint'))}</p><p class="muted small">${esc(t(persist === true ? 'persistYes' : persist === false ? 'persistNo' : 'persistUnknown'))}</p>`) +
    card('textExport', seg('exmode', [['all', t('all')], ['new', t('new')], ['cinema', t('cinema')]], S.mode) + chips('exyear', ys.map(y => [y, y]), S.year) + `<textarea class="txt area" id="exText" readonly aria-label="${esc(t('textExport'))}">${esc(exportText(D, S.mode, S.year))}</textarea><button type="button" class="btn block" data-act="copy">${esc(t('copy'))}</button>`) +
    card('rename', `<p class="muted small">${esc(t('renameHint'))}</p><label class="lab" for="rnFrom">${esc(t('oldTitle'))}</label><input class="txt" id="rnFrom" list="rnList" autocomplete="off"><datalist id="rnList">${titles.map(x => `<option value="${esc(x)}">`).join('')}</datalist><label class="lab" for="rnTo">${esc(t('newTitle'))}</label><input class="txt" id="rnTo" autocomplete="off"><button type="button" class="btn block" data-act="rename">${esc(t('renameDo'))}</button>`) +
    card('venues', (v || `<p class="muted">${esc(t('noneYet'))}</p>`) + `<button type="button" class="btn block" data-act="venue" data-v="">${esc(t('addVenue'))}</button>`, 'venuesCard') +
    card('people', (p || `<p class="muted">${esc(t('noneYet'))}</p>`) + `<button type="button" class="btn block" data-act="person" data-v="">${esc(t('addPerson'))}</button>`) +
    `<p class="muted small">Filmtagebuch · ${esc(t('version', self.APP_VERSION))}</p>`);
}

/* ---------- Kino und Person bearbeiten ---------- */
function removable(kind, id) { return id ? `<button type="button" class="btn danger block" data-act="remove" data-v="${kind}:${esc(id)}">${esc(t('removeFromList'))}</button><p class="muted small">${esc(t(kind === 'venues' ? 'removeHintV' : 'removeHintP'))}</p>` : ''; }
function venue(id, given) {
  const o = id ? byId(D.venues, id) : null, x = given || o || { name: '', city: '', country: '', note: '' };
  const last = rank(D, 'venues')[0];
  const read = () => ({ name: clean($('#veName').value), city: clean($('#veCity').value), country: $('#veCountry').value, note: clean($('#veNote').value) });
  const hint = () => { const v = read(); $('#veHint').textContent = !norm(v.city) || !v.country ? '' : t(findCity(v.city, v.country) ? 'cityKnown' : 'cityUnknown'); };
  const check = () => { const v = read(), twin = D.venues.find(y => y.id !== id && y.active && norm(y.name) === norm(v.name) && norm(y.city) === norm(v.city)); const m = !norm(v.name) ? 'errVenueName' : !norm(v.city) ? 'errCity' : !v.country ? 'errCountry' : twin ? 'errExists' : ''; dialogMsg(m && t(m)); return m ? null : v; };
  const save = async pos => {
    const v = check(); if (!v) return;
    const old = o || D.venues.find(y => !y.active && norm(y.name) === norm(v.name)), rec = placed({ id: uid(), ...old, ...v, active: true }, old);
    if (pos) Object.assign(rec, pos);
    closeDialog(); await act(() => store.commit({ venues: [rec] }), t(pos ? 'placeSaved' : 'saved'));
  };
  dialog({ title: id ? o.name : t('addVenue'), back: t('cancel'), main: t('save'), go: () => save(),
    html: `<label class="lab" for="veName">${esc(t('name'))}</label><input class="txt" id="veName" value="${esc(x.name)}" autocomplete="off">
      <label class="lab" for="veCity">${esc(t('city'))}</label><input class="txt" id="veCity" value="${esc(x.city)}" autocomplete="off">
      <label class="lab" for="veCountry">${esc(t('country'))}</label><select class="txt" id="veCountry">${options([['', t('choose')], ...countryOptions()], x.country || (id ? '' : (last && last.country) || ''))}</select>
      <p class="muted small" id="veHint"></p>
      <label class="lab" for="veNote">${esc(t('note'))}</label><input class="txt" id="veNote" value="${esc(x.note)}" autocomplete="off">
      ${id ? `<button type="button" class="btn block" id="vePick">${esc(t(o.lat == null ? 'pinSet' : 'pinMove'))}</button>` : ''}${removable('venues', id)}` });
  hint(); ['#veCity', '#veCountry'].forEach(s => $(s).addEventListener('input', hint));
  $('#dBody').oninput = () => dialogMsg('');
  if (id) $('#vePick').addEventListener('click', () => {
    const v = check(); if (!v) return; closeDialog();
    map.open({ id, name: v.name, done: pos => { venue(id, v); if (pos) save(pos); } });
  });
}
function person(id) {
  const o = id ? byId(D.people, id) : null;
  dialog({ title: id ? o.name : t('addPerson'), back: t('cancel'), main: t('save'),
    html: `<label class="lab" for="peName">${esc(t('name'))}</label><input class="txt" id="peName" value="${esc(id ? o.name : '')}" autocomplete="off">${removable('people', id)}`,
    go: async () => {
      const name = clean($('#peName').value), same = y => y.id !== id && norm(y.name) === norm(name);
      if (!norm(name)) return dialogMsg(t('errName')); if (D.people.some(y => y.active && same(y))) return dialogMsg(t('errExists'));
      const old = o || D.people.find(same); closeDialog();
      await act(() => store.commit({ people: [{ id: uid(), linkedUserId: null, ...old, name, active: true }] }), t('saved'));
    } });
  $('#dBody').oninput = () => dialogMsg('');
}

/* ---------- Sicherung einspielen ---------- */
async function readBackup(file) {
  let d; try { d = backup.parse(await file.text()); } catch (e) { say(t(e.code === 'format' ? 'errFile' : 'errRead'), { err: true }); return; }
  const l = live(d), last = l[l.length - 1], mine = live(D).length, stat = (n, k) => `<li><span>${esc(t(k))}</span><b>${fmtNum(n)}</b></li>`;
  dialog({ title: t('restore'), back: t('cancel'), main: t('restoreDo'),
    html: `<ul class="toplist">${stat(l.length, 'films')}${stat(l.filter(e => e.isNew).length, 'ofNew')}${stat(l.filter(e => e.cinema).length, 'ofCinema')}${stat(d.venues.filter(v => v.active).length, 'venues')}${stat(d.people.filter(p => p.active).length, 'people')}</ul>
      ${last ? `<p>${esc(t('lastFilm'))}: <b>${esc(last.title)}</b>, ${esc(fmtDate(last.date))}</p>` : ''}${d.exportedAt ? `<p class="muted">${esc(t('fileFrom', fmtDate(d.exportedAt.slice(0, 10))))}</p>` : ''}
      <p class="warnbox">${esc(mine ? t('restoreReplace', mine) : t('restoreEmpty'))}</p>`,
    go: async () => {
      try {
        const undo = await store.replaceAll(d); await store.setSetting('lastBackup', new Date().toISOString());
        closeDialog(); changed(); offerUndo(t('restored', l.length), undo); persist = await store.persistState(true);
      } catch (e) { dialogMsg(errText(e)); }
    } });
}

async function rename() {
  const from = clean($('#rnFrom').value), to = clean($('#rnTo').value); if (!from || !to) return say(t('errBoth'), { err: true });
  const all = live(D), exact = all.filter(e => e.title === from), hits = exact.length ? exact : all.filter(e => norm(e.title) === norm(from));
  if (!hits.length) return say(t('errNoTitle'), { err: true });
  await act(() => store.commit({ entries: hits.map(e => ({ ...e, title: to })) }), t('renamed', hits.length));
}
async function copy() {
  const x = $('#exText'); let ok = false;
  try { await navigator.clipboard.writeText(x.value); ok = true; } catch (e) { x.focus(); x.select(); try { ok = document.execCommand('copy'); } catch (y) { /* unten gemeldet */ } }
  say(t(ok ? 'copied' : 'copyFail'));
}
export const askPersist = async () => { persist = await store.persistState(true); };
export function init() { $('#file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) readBackup(f); }); }
export const acts = {
  exmode: v => { S.mode = v; render(); }, exyear: v => { S.year = v; render(); }, copy, rename, venue, person,
  backup: async () => { try { if (await backup.share()) changed(); } catch (e) { say(errText(e), { err: true }); } },
  restore: () => $('#file').click(),
  remove: v => { const i = v.indexOf(':'), kind = v.slice(0, i), o = byId(D[kind], v.slice(i + 1)); closeDialog(); act(() => store.commit({ [kind]: [{ ...o, active: false }] }), t('removed')); },
};
