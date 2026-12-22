"""Durchlauf im Handy-Format mit erfundenen Daten: python3 tests/handy.py [Ordner für Bilder]"""
import datetime, functools, http.server, json, os, random, re, sys, threading, tempfile, shutil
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

def sample():
    """550 erfundene Filme, 17 Kinos, 21 Personen im Sicherungsformat"""
    r = random.Random(7); at = '2026-01-01T10:00:00.000Z'
    A = 'letzte rote stille gläserne ferne verlorene gelbe blinde zweite goldene kalte singende'.split(); B = 'Leuchtturm Sommer Koffer Kapitän Garten Zeuge Zug Winter Uhrmacher Berg Brief Tänzer Mond Fluss Gast Zirkus'.split()
    C = [('Teststadt', 'AT', 48.2, 16.4), ('Probedorf', 'AT', 47.1, 15.4), ('Musterburg', 'AT', 47.3, 11.4), ('Beispielheim', 'DE', 52.5, 13.4), ('Testville', 'US', 40.7, -74.0)]
    V = [dict(id=f'v{i}', name=f'Lichtspiele {B[i % 16]} {i}', city=C[i % 5][0], country=C[i % 5][1], note='', lat=C[i % 5][2] + i / 500, lon=C[i % 5][3], active=True, updatedAt=at) for i in range(17)]
    P = [dict(id=f'p{i}', name=n, active=True, linkedUserId=None, updatedAt=at) for i, n in enumerate('Adelheid Balduin Cosima Dagobert Edeltraud Friedbert Gundula Hartwig Isolde Jodokus Kunigunde Leberecht Mechthild Notburga Ottokar Philomena Quirin Roswitha Sieglinde Traugott Ulrike'.split())]
    E, seen, d0 = [], set(), datetime.date(2023, 1, 1)
    for i in range(550):
        title = f'Der {r.choice(A)} {r.choice(B)}'; cin = i % 7 == 3; d = (d0 + datetime.timedelta(days=i * 2.6)).isoformat()
        E.append(dict(id=f'e{i}', title=title, date=d if cin or i > 480 else d[:7], seq=i + 1, isNew=title not in seen, cinema=cin, venueId=f'v{r.randrange(r.randrange(17) + 1)}' if cin else None, personIds=[f'p{x}' for x in r.sample(range(21), r.randrange(4))] if cin else [], createdAt=at, updatedAt=at, deletedAt=None)); seen.add(title)
    return dict(app='Filmtagebuch', format=2, exportedAt=at, entries=E, venues=V, people=P)

with sync_playwright() as p:
    tmp = tempfile.mkdtemp(); prof = tmp + '/a'; DATA = sample(); F1 = tmp + '/test.txt'; json.dump(DATA, open(F1, 'w'), ensure_ascii=False)
    def start(lang='de-AT', prof=prof, **kw):
        c = p.chromium.launch_persistent_context(prof, viewport=FULL, device_scale_factor=2, is_mobile=True, has_touch=True, locale=lang, accept_downloads=True, **kw)
        g = c.pages[0]; g.errs = []; g.ext = []; g.set_default_timeout(8000)
        g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and g.errs.append(m.text))
        g.on('request', lambda r: r.url.startswith((URL, 'data:', 'blob:')) or g.ext.append(r.url))
        g.goto(URL); g.wait_for_selector('html[data-ready]'); return c, g
    n = [0]
    def shot(g, name, full=False):
        n[0] += 1
        if SHOTS: g.screenshot(path=f'{SHOTS}/{n[0]:02d}-{name}.png', full_page=full)
    y = lambda g, s: g.locator(s).bounding_box()['y']
    def visible(g, s):
        b, v = g.locator(s).bounding_box(), g.viewport_size
        return b and b['y'] >= 0 and b['y'] + b['height'] <= v['height'] and b['x'] >= 0 and b['x'] + b['width'] <= v['width']
    hit = lambda g, s: g.evaluate("s=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e===h||e.contains(h)}", s)
    total = lambda g: g.evaluate("async()=>(await import('./js/store.js')).data.entries.filter(e=>!e.deletedAt).length")
    tab = lambda g, v: g.locator(f'#tabs [data-v="{v}"]').tap()
    toast = lambda g: g.locator('#toastMsg').inner_text()
    def closed(g): g.locator('#sheet').wait_for(state='hidden')
    def wide(g): return g.evaluate("[document.documentElement,...document.querySelectorAll('.scroll,#home main')].filter(e=>e.offsetParent!==null||e===document.documentElement).every(e=>e.scrollWidth<=innerWidth+1)")

    c, g = start()
    ok('Begrüßung bei leerer App', g.locator('#welcome').is_visible() and wide(g)); shot(g, 'willkommen')
    g.locator('#welcome [data-v="en"]').tap(); ok('Sprachwahl in der Begrüßung', 'WELCOME' in g.locator('#welcome').inner_text().upper()); g.locator('#welcome [data-v="de"]').tap()
    g.set_input_files('#file', {'name': 'falsch.json', 'mimeType': 'application/json', 'buffer': b'{"x":1}'}); g.locator('#toast.err').wait_for(); ok('Falsche Datei wird abgelehnt', total(g) == 0)
    g.set_input_files('#file', F1); g.locator('#dialog').wait_for(); t = g.locator('#dBody').inner_text(); shot(g, 'einspielen')
    ok('Vorschau vor dem Einspielen', '550' in t and 'Letzter Film' in t and total(g) == 0); g.locator('#dMain').tap(); g.locator('#dialog').wait_for(state='hidden')
    ok('Eingespielt', total(g) == 550 and '550' in toast(g)); shot(g, 'listen')

    # Eintragen mit offener Tastatur
    g.locator('#fab').tap(); ok('Titelfeld aktiv', g.evaluate("document.activeElement.id") == 'fTitle')
    pos = {s: y(g, s) for s in ('#fSave', '#fYes', '#fDate', '#fCinema')}
    g.set_viewport_size(KEYS); g.keyboard.type('Der rote', delay=5); shot(g, 'tastatur')
    ok('Vorschläge, nichts springt', g.locator('#fSug button').count() == 5 and pos == {s: y(g, s) for s in pos}, (pos, {s: y(g, s) for s in pos}, g.evaluate('scrollY+" "+document.querySelector("#sheetScroll").scrollTop')))
    ok('Speichern sichtbar und frei', visible(g, '#fSave') and hit(g, '#fSave'))
    g.locator('#fTitle').fill('Erfundener Testfilm Eins'); g.locator('#fSave').tap()
    ok('Fragt nach Ja/Nein', 'Ja oder Nein' in g.locator('#fMsg').inner_text())
    g.locator('#fYes').tap(); g.locator('#fSave').tap(); closed(g); g.set_viewport_size(FULL)
    g.locator('.fx').wait_for(state='attached'); ok('Stempel läuft und blockiert nichts', g.locator('.fx canvas').count() == 2 and hit(g, '#fab')); g.wait_for_timeout(430); shot(g, 'stempel')
    ok('Meldung verdeckt keinen Knopf', hit(g, '#fab') and all(hit(g, f'#tabs [data-v="{v}"]') for v in ('lists', 'review', 'more')))
    ok('Gespeichert mit Rückgängig', toast(g) == 'Gespeichert' and total(g) == 551)
    g.locator('#toastBtn').tap(); g.locator('#toastMsg', has_text='Rückgängig gemacht').wait_for(); ok('Rückgängig', total(g) == 550)

    # Kino mit neuem Ort, mehrere Personen, Entwurf übersteht das Beenden
    g.locator('#fab').tap(); g.keyboard.type('gläs'); g.locator('#fSug button').first.tap()
    ok('Bekannter Titel: automatisch Nein', g.locator('#fNo').get_attribute('aria-pressed') == 'true')
    good = True; before = y(g, '#fCinema')
    for i in range(25): g.locator('#fCinema').tap(); good &= g.locator('#fCinema').get_attribute('aria-checked') == str(i % 2 == 0).lower() and y(g, '#fCinema') == before
    ok('Kino-Schalter 25 von 25', good); ok('Je 4 sichtbar', g.locator('#fVenues button').count() == 4 and g.locator('#fPeople button').count() == 4)
    g.locator('#fPeople button').nth(0).tap(); g.locator('#fPeople button').nth(2).tap(); shot(g, 'kino')
    g.locator('#fMorePeople').tap(); g.locator('#pQ').tap(); g.keyboard.type('Zacharias'); g.locator('#pList .add').tap(); g.locator('#pDone').tap()
    g.locator('#fMoreVenues').tap(); g.locator('#pQ').tap(); g.keyboard.type('Kino Wolkenheim'); g.locator('#pList .add').tap(); g.keyboard.type('Graz')
    c.close(); c, g = start()
    ok('Entwurf: Ortsabfrage wieder offen', g.locator('#pForm').is_visible() and g.locator('#pCity').input_value() == 'Graz')
    g.locator('#pCountry').select_option('AT'); g.locator('#pDone').tap(); title = g.locator('#fTitle').input_value()
    g.reload(); g.wait_for_selector('html[data-ready]')
    ok('Entwurf vollständig', g.locator('#fTitle').input_value() == title and 'Zacharias' in g.locator('#fWith').inner_text() and 'Wolkenheim' in g.locator('#fMoreVenues').inner_text())
    g.evaluate("()=>{window._p=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('voll','QuotaExceededError')}}")
    g.locator('#fSave').tap(); g.locator('#fMsg').wait_for(); ok('Speicherfehler sichtbar, Eingaben bleiben', 'voll' in g.locator('#fMsg').inner_text() and g.locator('#fTitle').input_value() == title and total(g) == 550)
    g.evaluate("()=>{IDBObjectStore.prototype.put=window._p}"); g.locator('#fSave').dblclick(); closed(g)
    g.locator('.fx').wait_for(state='attached'); ok('Ticket-Abriss, Doppeltipp zählt einmal', g.locator('.fx canvas').count() == 4 and total(g) == 551); g.wait_for_timeout(480); shot(g, 'ticketabriss')
    ok('Pin für bekannte Stadt automatisch', g.evaluate("async()=>(await import('./js/store.js')).data.venues.find(v=>v.name==='Kino Wolkenheim').lat") == 47.0707)
    g.locator('#fab').tap(); ok('Sofort nächster Film, Animation weg', g.locator('.fx').count() == 0 and g.locator('#sheet').is_visible()); g.locator('#fCancel').tap()

    # Kinoliste, Bearbeiten, Löschen
    g.locator('#listCtl [data-v="cinema"]').tap(); shot(g, 'kinoliste'); tk = g.locator('.ticket', has_text='Kino Wolkenheim')
    ok('Ticket zeigt alles', 'mit ' in tk.inner_text() and ' und Zacharias' in tk.inner_text())
    tk.tap(); ok('Antippen öffnet den Eintrag', g.locator('#fTitle').input_value() == title and g.locator('#fDelete').count() == 1); shot(g, 'bearbeiten')
    g.locator('#fTitle').fill('Umgetaufter Film'); g.reload(); g.wait_for_selector('html[data-ready]')
    ok('Entwurf auch beim Bearbeiten', g.locator('#fTitle').input_value() == 'Umgetaufter Film' and g.locator('#fDelete').is_visible())
    g.locator('#fSave').tap(); closed(g); ok('Geändert, kein Doppel', toast(g) == 'Geändert' and total(g) == 551)
    g.locator('.film', has_text='Umgetaufter Film').tap(); g.locator('#fDelete').tap(); closed(g); ok('Gelöscht', total(g) == 550 and toast(g) == 'Gelöscht')
    g.locator('#toastBtn').tap(); g.locator('#toastMsg', has_text='Rückgängig gemacht').wait_for(); ok('Löschen rückgängig', total(g) == 551)
    g.locator('#listCtl [data-v="2023"]').tap(); g.locator('.film').last.tap(); ok('Alter Eintrag: nur Monat, Tag ergänzbar', g.locator('#fDate').get_attribute('type') == 'month' and g.locator('#fDay').is_visible()); shot(g, 'nurmonat')
    g.locator('#fDay').tap(); ok('Tag ergänzt', g.locator('#fDate').input_value() == '2023-01-01'); g.locator('#fCancel').tap()

    # Suche
    ok('Suchfeld eingeklappt', g.locator('#searchBar').is_hidden()); g.evaluate('scrollTo(0,0)'); g.locator('#lens').tap(); ok('Lupe öffnet das Suchfeld', g.evaluate('document.activeElement.id') == 'q'); g.locator('#q').fill('Umgetaufter Flim'); ok('Tippfehler-tolerant', 'ähnliche' in g.locator('#listBody').inner_text() and 'Umgetaufter Film'.upper() in g.locator('#listBody').inner_text().upper()); ok('Leiste weg beim Tippen', g.locator('#tabs').is_hidden())
    for q, w in (('März 2024', 'MÄRZ 2024'), ('Austria', 'ÖSTERREICH'), ('Adelheid', 'MIT ADELHEID'), ('Teststadt', 'IN TESTSTADT')):
        g.locator('#q').fill(q); ok('Suche: ' + q, w in g.locator('#listBody').inner_text().upper())
    shot(g, 'suche'); g.locator('#listCtl [data-act="fNew"]').tap(); ok('Filter', 'zum Filter' in g.locator('#listBody').inner_text() or 'Keine Treffer' in g.locator('#listBody').inner_text()); g.locator('#qClear').tap(); ok('Suche schließt ganz', g.locator('#searchBar').is_hidden() and g.locator('.listhead').is_visible())

    # Rückblick, Plakat, Karte
    tab(g, 'review'); ok('Rückblick', g.locator('.hero .num').is_visible() and wide(g)); shot(g, 'rueckblick', True)
    g.locator('#revCtl [data-v="all"]').tap(); shot(g, 'rueckblick-alle', True)
    f = g.locator('.card', has_text='BEGLEITUNG').or_(g.locator('.card', has_text='Begleitung')).last; seen = lambda: f.locator('li:visible').count()
    ok('Begleitung: Top 5', seen() == 5); f.locator('.unfold').tap(); ok('Alle Personen aufgeklappt', seen() == f.locator('li').count() > 15 and 'Weniger' in f.locator('.unfold').inner_text().capitalize()); f.locator('.unfold').tap(); ok('Wieder zugeklappt', seen() == 5)
    g.locator('.lands summary').first.tap(); ok('Land zeigt Städte', g.locator('.lands details[open] li').count() >= 3)
    ok('Teilen-Symbol nur im Rückblick', g.locator('#share').is_visible() and g.locator('#lens').is_hidden()); g.evaluate('scrollTo(0,0)')
    g.locator('#share').tap(); g.locator('#dBody img').wait_for(); g.wait_for_timeout(200); shot(g, 'plakat')
    with g.expect_download() as d: g.locator('#dMain').tap()
    ok('Plakat als Bild', d.value.suggested_filename.endswith('.png')); g.locator('#dBack').tap()
    g.locator('[data-act="openmap"]').tap(); g.wait_for_timeout(300); ok('Karte mit Pins', g.locator('.pin').count() >= 3); shot(g, 'karte')
    g.locator('.pin').first.tap(); g.wait_for_timeout(500)
    if g.locator('#mapPanel').is_hidden(): g.locator('.pin').first.tap(); g.wait_for_timeout(500)
    ok('Pin öffnet Tafel', g.locator('#mapPanel').is_visible()); shot(g, 'karte-tafel'); g.locator('[data-act="mappanelclose"]').tap()
    g.locator('#mapNav [data-v="world"]').tap(); g.wait_for_timeout(500); shot(g, 'karte-welt'); g.locator('.maphead [data-act="mapclose"]').tap()

    # Mehr: Kino mit Pin, Person umbenennen, Titel umbenennen, Sicherung, Einspielen
    tab(g, 'more'); g.wait_for_timeout(100); ok('Mehr passt ohne Scrollen auf den Bildschirm', wide(g) and g.locator('.foot').bounding_box()['y'] < 560); shot(g, 'mehr')
    page = lambda v: g.locator(f'.menu [data-v="{v}"]').tap(); back = lambda: g.locator('#dBack').tap()
    red = g.evaluate("getComputedStyle(document.querySelector('#fab')).backgroundColor"); page('colors'); shot(g, 'farben'); g.locator('[data-v="mitternacht"]').tap(); g.wait_for_timeout(150)
    blue = g.evaluate("getComputedStyle(document.querySelector('#fab')).backgroundColor"); ok('Farbwelt wechselt sofort', red != blue == 'rgb(30, 60, 112)')
    c.close(); c, g = start(); ok('Farbwelt bleibt nach Neustart', g.evaluate("document.documentElement.dataset.theme") == 'mitternacht' and g.evaluate("document.querySelector('meta[name=theme-color]').content") == '#E3E8ED')
    g.evaluate("localStorage.clear()"); g.reload(); g.wait_for_selector('html[data-ready]'); ok('Farbwelt auch ohne schnelle Kopie', g.evaluate("document.documentElement.dataset.theme") == 'mitternacht'); tab(g, 'more'); page('colors'); g.locator('[data-v="kinorot"]').tap(); g.wait_for_timeout(150); back()
    tab(g, 'lists'); g.locator('#listCtl [data-v="cinema"]').tap(); shot(g, 'kinoliste-neu'); g.locator('.duo [data-v="venues"]').tap(); shot(g, 'kinos'); g.locator('#dBody .first').tap(); g.locator('#veName').fill('Kino Nirgendwo'); g.locator('#veCity').fill('Unbekanntdorf'); g.locator('#veCountry').select_option('AT'); ok('Hinweis unbekannte Stadt', 'kennt die App nicht' in g.locator('#veHint').inner_text()); g.locator('#dMain').tap(); g.locator('.vrow', has_text='Kino Nirgendwo').wait_for(); ok('Nach dem Speichern zurück in der Kinoliste', g.locator('#dHead').inner_text() == 'Kinos')
    g.locator('.vrow', has_text='Kino Nirgendwo').tap(); g.locator('#vePick').tap(); g.wait_for_timeout(200); g.touchscreen.tap(180, 450); g.wait_for_timeout(100); shot(g, 'pin-setzen'); g.locator('[data-act="pickok"]').tap(); g.locator('#toastMsg', has_text='Ort gespeichert').wait_for()
    ok('Pin gesetzt', g.evaluate("async()=>typeof (await import('./js/store.js')).data.venues.find(v=>v.name==='Kino Nirgendwo').lat") == 'number' and g.locator('#dHead').inner_text() == 'Kinos' and g.locator('#mapWrap').is_hidden()); back(); ok('Zurück zur Liste', g.locator('#dialog').is_hidden())
    g.locator('.duo [data-v="people"]').tap()
    g.locator('.vrow', has_text='Balduin').tap(); shot(g, 'person'); g.locator('[data-act="remove"]').tap(); g.locator('#toastMsg', has_text='Entfernt').wait_for(); ok('Person ausgeblendet, Einträge bleiben', g.locator('.vrow', has_text='Balduin').count() == 0 and g.evaluate("async()=>{const d=(await import('./js/store.js')).data;return d.entries.some(e=>e.personIds.includes('p1'))&&d.people.some(p=>p.id==='p1'&&!p.active)}"))
    back(); tab(g, 'more'); page('rename'); shot(g, 'umbenennen'); g.locator('#rnFrom').fill('Umgetaufter Film'); g.locator('#rnTo').fill('Endgültiger Titel'); g.locator('[data-act="rename"]').tap(); g.locator('#toastMsg', has_text='1× umbenannt').wait_for(); ok('Titel umbenannt', True)
    back(); page('export'); shot(g, 'export'); g.locator('#dBody [data-v="2023"]').tap(); ok('Export 2023', '2023' in g.locator('#exText').input_value()[:20])
    ok('Text-Export', g.locator('#exText').input_value().startswith('Alle Filme 20'))
    back(); page('backup'); shot(g, 'sicherung')
    with g.expect_download() as d: g.locator('#dBody [data-act="backup"]').tap()
    F2 = tmp + '/sicherung.txt'; d.value.save_as(F2); S = json.load(open(F2)); g.wait_for_timeout(200)
    ok('Sicherung vollständig', len([e for e in S['entries'] if not e['deletedAt']]) == 551 and 'Letzte Sicherung' in g.locator('#dBody').inner_text()); back()

    # Einspielen mit vorhandenen Filmen: behalten oder ersetzen
    tab(g, 'lists'); g.evaluate('scrollTo(0,0)'); g.locator('#listCtl [data-v="all"]').tap(); g.locator('#fab').tap(); g.keyboard.type('Nur hier vorhanden'); g.locator('#fYes').tap(); g.locator('#fSave').tap(); closed(g)
    g.set_input_files('#file', F1); g.locator('#dialog').wait_for(); shot(g, 'behalten-ersetzen'); g.locator('#dMain').tap(); ok('Ohne Wahl passiert nichts', g.locator('#dMsg').is_visible() and total(g) == 552)
    g.locator('[data-mode="merge"]').tap(); shot(g, 'behalten'); g.locator('#dMain').tap(); g.locator('#dialog').wait_for(state='hidden')
    ok('Behalten: nichts doppelt, eigener Film bleibt', total(g) == 552 and 'Nur hier vorhanden' in g.locator('#listBody').inner_text(), total(g))
    g.set_input_files('#file', F1); g.locator('[data-mode="replace"]').tap(); g.locator('#dMain').tap(); g.locator('#dialog').wait_for(state='hidden'); ok('Ersetzen', total(g) == 550)
    g.locator('#toastBtn').tap(); g.locator('#toastMsg', has_text='Rückgängig gemacht').wait_for(); ok('Ersetzen rückgängig', total(g) == 552)
    g.locator('.film', has_text='Nur hier vorhanden').tap(); g.locator('#fDelete').tap(); closed(g)

    # Offline, viele hintereinander, Update
    tab(g, 'lists'); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); c.set_offline(True); g.reload(); g.wait_for_selector('html[data-ready]')
    for i in range(12): g.locator('#fab').tap(); g.keyboard.type(f'Flugmodus {i}'); g.locator('#fYes').tap(); g.locator('#fSave').tap(); closed(g)
    ok('12 Filme hintereinander im Flugmodus', total(g) == 563); c.set_offline(False)
    vf = www + '/filmtagebuch/js/version.js'; s = open(vf).read(); open(vf, 'w').write(re.sub(r"'[^']+'", "'probe-1'", s))
    g.locator('#fab').tap(); g.keyboard.type('Während des Updates'); g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); g.wait_for_selector('[data-act="update"]', state='attached')
    ok('Update stört den offenen Eintrag nicht', g.locator('#fTitle').input_value() == 'Während des Updates'); g.locator('#fCancel').tap()
    g.locator('[data-act="update"]').tap(); g.wait_for_timeout(1500); g.wait_for_selector('html[data-ready]'); tab(g, 'more'); ok('Update auf Knopfdruck', 'probe-1' in g.locator('#moreBody').inner_text() and total(g) == 563)
    ok('Keine Fehler, keine externen Anfragen', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # Leeres Gerät auf Englisch: Sicherung einspielen, alles identisch
    c, g = start('en-US', tmp + '/b'); g.set_viewport_size({'width': 320, 'height': 640}); g.set_input_files('#file', F2); g.locator('#dMain').tap(); g.locator('#dialog').wait_for(state='hidden')
    same = g.evaluate("async()=>{const d=(await import('./js/store.js')).data;return JSON.stringify([d.entries,d.venues,d.people])}")
    ok('Sicherung und Einspielen identisch', json.loads(same) == [S['entries'], S['venues'], S['people']])
    small = []
    for v in ('lists', 'review', 'more'):
        tab(g, v); g.wait_for_timeout(100); ok(f'Englisch, 320 px breit: {v}', wide(g)); shot(g, 'en-' + v)
        small += g.evaluate("[...document.querySelectorAll('button,input,select,summary')].filter(e=>e.offsetParent&&e.type!=='file'&&e.getBoundingClientRect().height<47.5).map(e=>e.className+' '+e.textContent.slice(0,20))")
    b = g.locator('.langrow .seg').bounding_box(); ok('Sprachschalter bleibt im Rand', b['x'] + b['width'] <= 305, b)
    for k in ('colors', 'backup', 'export', 'rename'):
        g.locator(f'.menu [data-v="{k}"]').tap(); ok(f'Englisch: Seite {k}', wide(g)); g.locator('#dBack').tap()
    text = g.locator('#home').inner_text(); ok('Kein deutscher Text übrig', not re.search(r'\b(und|mit|neu|Kino|Filme|Jänner|Sicherung|gesehen)\b', re.sub(r'(Der|Endgültiger|Kino|Lichtspiele)[^\n]*', '', text)), re.findall(r'\b(?:und|mit|neu|Kino|Filme|Jänner|Sicherung|gesehen)\b.{0,30}', re.sub(r'(Der|Endgültiger|Kino|Lichtspiele)[^\n]*', '', text))[:5])
    ok('Tippflächen mindestens 48 px', not small, small[:8])
    g.locator('#fab').tap(); g.locator('#fCinema').tap(); ok('Eintragsblatt englisch', wide(g)); shot(g, 'en-blatt'); g.locator('#fCancel').tap()
    tab(g, 'review'); g.locator('#revCtl [data-v="all"]').tap(); g.locator('#revBody [data-act="poster"]').tap(); g.locator('#dBody img').wait_for(); g.wait_for_timeout(200); shot(g, 'en-plakat'); g.locator('#dBack').tap()
    ok('Keine Fehler (englisch)', not g.errs and not g.ext, (g.errs, g.ext)); c.close()

    # Bewegung reduzieren, Android: Sicherung als .txt über das Teilen-Menü
    c, g = start('de-AT', tmp + '/c', reduced_motion='reduce', user_agent='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36')
    g.locator('#fab').tap(); g.keyboard.type('Ruhiger Film'); g.locator('#fYes').tap(); g.locator('#fSave').tap(); closed(g); ok('Reduzierte Bewegung: nur Hinweis', g.locator('.fx').count() == 0 and toast(g) == 'Gespeichert')
    g.evaluate("()=>{navigator.canShare=()=>true;navigator.share=async d=>{window._s=d.files[0].name+'|'+d.files[0].type}}"); tab(g, 'more'); g.locator('.menu [data-v="backup"]').tap(); g.locator('#dBody [data-act="backup"]').tap(); g.wait_for_timeout(200)
    ok('Android teilt .txt', re.match(r'filmtagebuch-sicherung-.*\.txt\|text/plain', g.evaluate('window._s'))); ok('Keine Fehler (Android)', not g.errs, g.errs); c.close()
srv.shutdown(); shutil.rmtree(tmp, True); print('Fertig:', 'alles in Ordnung' if not bad else f'{bad} Fehler'); sys.exit(bool(bad))
