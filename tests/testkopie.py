"""Baut aus diesem Stand eine getrennte Testkopie: python3 tests/testkopie.py Zielordner
Eigener Name, eigener Speicher am Gerät und eigener Bereich im Konto, damit sie die echte App nie berührt.
Achtung: Die echte App räumt Zwischenspeicher „filmtagebuch-…“ und die Datenbank „filmtagebuch-test“ auf, diese Namen meiden."""
import os, shutil, sys
ROOT, OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')), os.path.abspath(sys.argv[1])
for d in ('css', 'js', 'fonts', 'icons'): shutil.rmtree(f'{OUT}/{d}', ignore_errors=True); shutil.copytree(f'{ROOT}/{d}', f'{OUT}/{d}')
for f in ('index.html', 'sw.js', 'manifest.webmanifest', '.nojekyll', '.gitignore'): shutil.copy(f'{ROOT}/{f}', OUT)
def swap(f, *pairs):
    s = open(f'{OUT}/{f}', encoding='utf-8').read()
    for a, b in pairs:
        assert a in s, (f, a); s = s.replace(a, b)
    open(f'{OUT}/{f}', 'w', encoding='utf-8').write(s)
swap('js/store.js', ("DB_NAME = 'filmtagebuch'", "DB_NAME = 'abgleichtest'"))
swap('js/app.js', ('store.dropTest();\n', ''))
swap('js/theme.js', ("'filmtagebuch:farben'", "'abgleichtest:farben'"))
swap('js/cloud.js', ("SPACE = 'film'", "SPACE = 'filmtest'"))
swap('js/version.js', (".APP_VERSION = '", ".APP_VERSION = 'Test "))
swap('sw.js', ("PREFIX = 'filmtagebuch-'", "PREFIX = 'abgleichtest-'"))
swap('manifest.webmanifest', ('"id": "./"', '"id": "/filmtagebuch-test/"'), ('"Filmtagebuch"', '"Film TEST"'))
swap('index.html', ('content="Filmtagebuch"', 'content="Film TEST"'), ('<title>Filmtagebuch</title>', '<title>Film TEST</title>'), ('<h1>Filmtagebuch</h1>', '<h1>Film TEST</h1>'))
open(f'{OUT}/README.md', 'w', encoding='utf-8').write('# Filmtagebuch, Testkopie\n\nGetrennte Testkopie von [filmtagebuch](https://github.com/DarwinAW/filmtagebuch) zum Ausprobieren des Abgleichs. Nur mit erfundenen Filmen verwenden.\n')
print('Testkopie in', OUT)
