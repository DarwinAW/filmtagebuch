import { $, esc } from './util.js';
import { t } from './i18n.js';

/* ---------- Darstellung ---------- */
// Maße und Positionen über data-css setzen, weil die Sicherheitsregeln der Seite style-Attribute sperren
export function paint(el, html) {
  el.innerHTML = html;
  el.querySelectorAll('[data-css]').forEach(x => { x.style.cssText = x.dataset.css; });
}
export const options = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
export const seg = (act, list, sel) => `<div class="seg">${list.map(([v, l]) => `<button type="button" aria-pressed="${v === sel}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
export const chips = (act, list, sel) => `<div class="chips">${list.map(([v, l]) => `<button type="button" class="pill" aria-pressed="${v === sel}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;

/* ---------- Ebenen: nur die oberste ist bedienbar ---------- */
const LAYERS = ['home', 'mapWrap', 'dialog', 'sheet', 'picker'];
export function layers() {
  const open = LAYERS.filter(id => !$('#' + id).hidden), top = open[open.length - 1];
  for (const id of LAYERS) $('#' + id).inert = id !== top;
  document.body.classList.toggle('locked', top !== 'home');
  $('#toast').classList.toggle('under', top === 'sheet' || top === 'picker');
}
export function show(id, on) { if (on) hush(); if (!on && document.activeElement) document.activeElement.blur(); $('#' + id).hidden = !on; layers(); }

/* ---------- Meldung unten links, neben „+ Film“ ---------- */
let timer = 0, undoFn = null;
export function say(text, { undo, err } = {}) {
  clearTimeout(timer); undoFn = undo || null;
  $('#toastMsg').textContent = text; $('#toastBtn').hidden = !undo;
  $('#toast').classList.toggle('err', !!err); $('#toast').hidden = false;
  timer = setTimeout(hush, err ? 9000 : undo ? 7000 : 3000);
}
export function hush() { clearTimeout(timer); $('#toast').hidden = true; undoFn = null; }

let refresh = () => {};
export const onChange = fn => { refresh = fn; };
export const changed = () => refresh();
export const errText = e => e.code === 'QuotaExceededError' ? t('errFull') : t('errSave', e.code || e.name);

// Änderung ausführen, erst danach „erledigt“ melden, mit Rückgängig
export async function act(fn, done) {
  try { const undo = await fn(); changed(); offerUndo(done, undo); return true; }
  catch (e) { say(errText(e), { err: true }); return false; }
}
export function offerUndo(text, undo) {
  say(text, { undo: async () => { try { await undo(); changed(); say(t('undone')); } catch (e) { say(errText(e), { err: true }); } } });
}
$('#toastBtn').addEventListener('click', () => { const f = undoFn; hush(); if (f) f(); });

/* ---------- Vollbild-Dialog mit Zurück und einer Hauptaktion ---------- */
let D = null;
export function dialog(o) {
  D = o;
  $('#dBack').textContent = o.back || t('back'); $('#dMain').textContent = o.main || ''; $('#dMain').hidden = !o.main; $('#dMain').disabled = false;
  $('#dHead').textContent = o.title; paint($('#dBody'), o.html); $('#dMsg').hidden = true;
  $('#dScroll').scrollTop = 0; show('dialog', true);
}
export function dialogMsg(text) { $('#dMsg').textContent = text || ''; $('#dMsg').hidden = !text; }
export function closeDialog() { const o = D; D = null; show('dialog', false); $('#dBody').innerHTML = ''; if (o && o.closed) o.closed(); }
$('#dBack').addEventListener('click', closeDialog);
$('#dMain').addEventListener('click', async () => { if (!D || !D.go) return; const b = $('#dMain'); b.disabled = true; try { await D.go(); } finally { b.disabled = false; } });

/* ---------- Teilen: Teilen-Menü, sonst Herunterladen ---------- */
// Ergebnis: 'shared' | 'saved' | 'cancelled'
export async function shareFile(blob, name, title) {
  const file = new File([blob], name, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'shared'; }
  } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}
