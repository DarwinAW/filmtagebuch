# Filmtagebuch

Installierbare Web-App, die gesehene Filme festhält. Läuft ohne Internet, die Daten liegen am eigenen Gerät. Wer sich anmeldet, gleicht sie zusätzlich über ein Konto (Firebase) zwischen Geräten ab.

Funktionen: Schnell-Eintrag mit Entwurf, drei Listen (Alle, Neu, Kino), tippfehler-tolerante Suche, Rückblick mit Kinokarte und Plakat-Bild, Sicherung und Einspielen, Text-Export, Deutsch und Englisch, fünf Farbwelten.

Dieses Repository ist öffentlich und enthält nur Programmcode und erfundene Testdaten, niemals echte Einträge, Namen oder Sicherungen.

## Prüfen

    node tests/check.mjs          # Sprachdateien, Dateiliste, keine externen Adressen
    node tests/merge.mjs          # Sicherung mit vorhandenen Filmen zusammenführen
    node tests/join.mjs           # Gerät zum ersten Mal mit dem Konto verbinden
    node tests/sync.mjs           # zwei Geräte mit nachgebautem Online-Speicher (Playwright)
    node tests/jahre.mjs          # Jahreswechsel, wenige und viele Jahre, Monatsbalken (Playwright)
    python3 tests/handy.py        # Durchlauf im Handy-Format (Playwright)

## Aufbau

- `js/store.js`: einziger Zugang zum Speicher (IndexedDB `filmtagebuch`)
- `js/model.js`: Listen, Statistik, Suche, Text-Export
- `js/sheet.js`: Eintragsblatt, `js/lists.js`, `js/review.js`, `js/map.js`, `js/more.js`: Ansichten
- `js/cloud.js`: Zugang zum Online-Speicher, `js/sync.js`: Ablauf des Abgleichs
- `js/archive.js`: Sicherung und Einspielen
- `css/themes.css`: alle Farben der Farbwelten
- `js/lang/`: alle Texte in beiden Sprachen
- `js/version.js`: Versionsnummer, bei jeder Veröffentlichung erhöhen

## Schriften und Karte

Abril Fatface, Playfair Display, Libre Baskerville und Oswald, jeweils SIL Open Font License 1.1 (siehe `fonts/LICENSES.txt`).

Kartenumrisse: Natural Earth (gemeinfrei).
