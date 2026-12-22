"""Durchlauf im Handy-Format mit erfundenen Daten: python3 tests/handy.py [Ordner für Bilder]"""
import functools, http.server, os, re, sys, threading, tempfile, shutil
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
www = tempfile.mkdtemp(); shutil.copytree(ROOT, www + '/filmtagebuch', ignore=shutil.ignore_patterns('.git', 'tests'))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=www))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_port}/filmtagebuch/'
FULL, KEYS = {'width': 360, 'height': 740}, {'width': 360, 'height': 400}   # 400 = mit offener Tastatur
bad = 0
def ok(name, cond, info=''):
    global bad
    if not cond: bad += 1
    print(('✓ ' if cond else '✗ ') + name, info if not cond else '')

with sync_playwright() as p:
    prof = tempfile.mkdtemp()
    def start(lang='de-AT', prof=prof):
        c = p.chromium.launch_persistent_context(prof, viewport=FULL, device_scale_factor=2, is_mobile=True, has_touch=True, locale=lang)
        g = c.pages[0]; g.errs = []; g.ext = []
        g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and g.errs.append(m.text))
        g.on('request', lambda r: r.url.startswith(URL) or r.url.startswith('data:') or g.ext.append(r.url))
        g.goto(URL); g.wait_for_selector('html[data-ready]'); return c, g
    def shot(g, n):
        if SHOTS: g.screenshot(path=f'{SHOTS}/{n}.png')
    def y(g, s): return g.locator(s).bounding_box()['y']
    def count(g): return int(re.search(r'\((\d+)\)', g.locator('#listHead').inner_text()).group(1))
    def visible(g, s):
        b, v = g.locator(s).bounding_box(), g.viewport_size
        return b and b['y'] >= 0 and b['y'] + b['height'] <= v['height'] and b['x'] >= 0 and b['x'] + b['width'] <= v['width']
    def hit(g, s):
        return g.evaluate("s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e===h||e.contains(h)}", s)

    c, g = start()
    shot(g, '1-start')
    ok('Start leer, Testdaten geladen', count(g) == 0 and g.evaluate("async()=>(await import('./js/store.js')).data.entries.length") == 550)

    # Unbekannter Titel, offene Tastatur
    g.locator('#fab').tap(); ok('Titelfeld aktiv', g.evaluate("document.activeElement.id") == 'fTitle')
    pos = {s: y(g, s) for s in ('#fSave', '#fYes', '#fDate', '#fCinema')}
    g.set_viewport_size(KEYS)
    g.keyboard.type('Der rote', delay=5); shot(g, '2-tastatur')
    ok('Vorschläge erscheinen', g.locator('#fSug button').count() == 5)
    ok('Nichts springt', pos == {s: y(g, s) for s in pos})
    ok('Speichern sichtbar und frei bei Tastatur', visible(g, '#fSave') and hit(g, '#fSave'))
    g.locator('#fTitle').fill('Erfundener Testfilm Eins')
    g.locator('#fSave').tap(); ok('Fragt nach Ja/Nein', 'Ja oder Nein' in g.locator('#fMsg').inner_text()); shot(g, '3-frage')
    g.locator('#fYes').tap(); g.locator('#fSave').tap(); g.locator('#sheet').wait_for(state='hidden')
    ok('Gespeichert', count(g) == 1 and 'gespeichert' in g.locator('#status').inner_text().lower())
    g.set_viewport_size(FULL); shot(g, '4-gespeichert')

    # Bekannter Titel über Vorschlag
    g.locator('#fab').tap(); g.keyboard.type('gläs'); g.locator('#fSug button').first.tap()
    ok('Bekannter Titel: automatisch Nein', g.locator('#fNo').get_attribute('aria-pressed') == 'true' and 'Zuletzt' in g.locator('#fNewHint').inner_text())
    # Kino-Schalter 25-mal, jeder Tipp zählt, nichts darüber springt
    good = True; before = y(g, '#fCinema')
    for i in range(25):
        g.locator('#fCinema').tap(); good &= g.locator('#fCinema').get_attribute('aria-checked') == str(i % 2 == 0).lower() and y(g, '#fCinema') == before
    ok('Kino-Schalter reagiert 25 von 25 Mal ohne Springen', good)
    ok('Je 4 Kinos und Personen', g.locator('#fVenues button').count() == 4 and g.locator('#fPeople button').count() == 4)
    g.locator('#fVenues button').nth(1).tap(); g.locator('#fPeople button').nth(0).tap(); g.locator('#fPeople button').nth(2).tap(); shot(g, '5-kino')
    ok('Begleitung „mit … und …“', re.match(r'mit \w+ und \w+$', g.locator('#fWith').inner_text()) is not None)
    # Mehr: Person suchen, neue Person
    g.locator('#fMorePeople').scroll_into_view_if_needed(); g.locator('#fMorePeople').tap(); shot(g, '6-personen')
    ok('Alle 21 Personen', g.locator('#pList .opt').count() == 21)
    g.locator('#pQ').tap(); g.keyboard.type('Zacharias'); g.locator('#pList .add').tap()
    g.locator('#pDone').tap(); ok('Neue Person gewählt', 'Zacharias' in g.locator('#fMorePeople').inner_text())
    # Neues Kino mit Stadt und Land, Entwurf mitten drin
    g.locator('#fMoreVenues').tap(); g.locator('#pQ').tap(); g.keyboard.type('Kino Wolkenheim'); shot(g, '7-kino-neu'); g.locator('#pList .add').tap()
    g.keyboard.type('Musterst'); g.set_viewport_size(KEYS); shot(g, '8-ort'); ok('Übernehmen sichtbar', visible(g, '#pDone')); g.set_viewport_size(FULL)
    c.close(); c, g = start()          # App ganz beendet und neu geöffnet
    ok('Entwurf: Ortsabfrage wieder offen', g.locator('#pForm').is_visible() and g.locator('#pName').input_value() == 'Kino Wolkenheim' and g.locator('#pCity').input_value() == 'Musterst')
    g.locator('#pCity').fill('Musterstadt'); g.locator('#pCountry').select_option('AT'); g.locator('#pDone').tap()
    ok('Neues Kino gewählt', 'Wolkenheim' in g.locator('#fMoreVenues').inner_text())
    title = g.locator('#fTitle').input_value()
    g.locator('#fDate').fill('2026-11-30'); g.reload(); g.wait_for_selector('html[data-ready]')
    ok('Entwurf: alles da nach Neuladen', g.locator('#fTitle').input_value() == title and g.locator('#fDate').input_value() == '2026-11-30' and g.locator('#fCinema').get_attribute('aria-checked') == 'true' and 'Zacharias' in g.locator('#fWith').inner_text() and 'Wolkenheim' in g.locator('#fMoreVenues').inner_text() and g.locator('#fNo').get_attribute('aria-pressed') == 'true'); shot(g, '9-entwurf')

    # Speicherfehler: Meldung, Eingaben bleiben, danach klappt es
    g.evaluate("()=>{window._p=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('voll','QuotaExceededError')}}")
    g.locator('#fSave').tap(); g.locator('#fMsg').wait_for(state='visible')
    ok('Speicherfehler sichtbar, Blatt bleibt', 'voll' in g.locator('#fMsg').inner_text() and g.locator('#fTitle').input_value() == title and g.locator('#fSave').is_enabled()); shot(g, '10-fehler')
    g.evaluate("()=>{IDBObjectStore.prototype.put=window._p}")
    g.locator('#fSave').dblclick(); g.locator('#sheet').wait_for(state='hidden')
    ok('Nach Fehler gespeichert, Doppeltipp zählt einmal', count(g) == 2)
    ok('Eintrag vollständig', all(x in g.locator('#list .item').first.inner_text() for x in ['30. November 2026', 'im Kino: Kino Wolkenheim', 'Zacharias'])); shot(g, '11-liste')

    # Abbrechen löscht den Entwurf, danach sofort wieder offline eintragen
    g.locator('#fab').tap(); g.keyboard.type('Weg damit'); g.locator('#fCancel').tap(); g.reload(); g.wait_for_selector('html[data-ready]')
    ok('Abbrechen löscht den Entwurf', g.locator('#sheet').is_hidden())
    g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); c.set_offline(True); srv_down = True
    g.reload(); g.wait_for_selector('html[data-ready]')
    for i in range(12):
        g.locator('#fab').tap(); g.keyboard.type(f'Flugmodus {i}'); g.locator('#fYes').tap(); g.locator('#fCinema').tap(); g.locator('#fSave').tap(); g.locator('#sheet').wait_for(state='hidden')
    ok('12 Filme hintereinander im Flugmodus', count(g) == 14)
    c.set_offline(False)

    # Neue Version: Hinweis, kein automatisches Neuladen, Entwurf überlebt
    vf = www + '/filmtagebuch/js/version.js'; s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'neu-1'", s))
    g.locator('#fab').tap(); g.keyboard.type('Während des Updates')
    g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('#bUpdate', state='attached')
    ok('Update stört den offenen Eintrag nicht', g.locator('#fTitle').input_value() == 'Während des Updates')
    g.locator('#fYes').tap(); g.locator('#fSave').tap(); g.locator('#sheet').wait_for(state='hidden'); shot(g, '12-update')
    g.locator('#bUpdate').tap(); g.locator('#version', has_text='neu-1').wait_for()
    ok('Update auf Knopfdruck, Daten bleiben', count(g) == 15)
    ok('Keine Fehler, keine externen Anfragen', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # Englisch auf schmalem Handy, nichts abgeschnitten
    c, g = start('en-US', tempfile.mkdtemp()); g.set_viewport_size({'width': 320, 'height': 640})
    g.locator('#fab').tap(); g.keyboard.type('Der'); g.locator('#fCinema').tap(); shot(g, '13-englisch')
    ok('Englisch', g.locator('#fSave').inner_text().upper() == 'SAVE' and 'In Theater' in g.locator('#fCinema').inner_text())
    ok('Nichts breiter als der Bildschirm', g.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#sheetScroll').scrollWidth<=innerWidth"))
    small = g.evaluate("[...document.querySelectorAll('#sheet button,#sheet input')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<48).map(e=>e.id||e.textContent)")
    ok('Tippflächen mindestens 48 px', not small, small); c.close()
srv.shutdown(); print('Fertig:', 'alles in Ordnung' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
