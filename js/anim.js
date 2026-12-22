// Kurzer Gruß nach dem Speichern: Stempel (zu Hause) oder abgerissenes Ticket (Kino). Nimmt nie Tipps entgegen.
import { esc } from './util.js';
import { t, fmtDate } from './i18n.js';
let el = null, timer = 0;
export function stop() { clearTimeout(timer); if (el) el.remove(); el = null; }
export function play(e) {
  stop();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el = document.createElement('div'); el.className = 'fx ' + (e.cinema ? 'tear' : 'stamped'); el.setAttribute('aria-hidden', 'true');
  const day = `<b>${+e.date.slice(8, 10) || '✦'}</b><small>${esc(t('monthsShort')[+e.date.slice(5, 7) - 1])}</small>`;
  el.innerHTML = e.cinema
    ? `<div class="fxcard tick"><div class="fxstub">${day}</div><div class="fxbody">${esc(e.title)}</div></div>`
    : `<div class="fxcard"><div class="fxbody">${esc(e.title)}<small>${esc(fmtDate(e.date))}</small></div><i>${esc(t('stamp'))}</i></div>`;
  document.body.append(el);
  timer = setTimeout(stop, 950);
}
