# Filmtagebuch

Installierbare Web-App, die gesehene Filme festhält. Läuft ohne Server und ohne Internet, alle Daten bleiben am eigenen Gerät.

Funktionen: Schnell-Eintrag mit Entwurf, drei Listen (Alle, Neu, Kino), tippfehler-tolerante Suche, Rückblick mit Kinokarte und Plakat-Bild, Sicherung und Einspielen, Text-Export, Deutsch und Englisch, fünf Farbwelten.

Dieses Repository ist öffentlich und enthält nur Programmcode und erfundene Testdaten, niemals echte Einträge, Namen oder Sicherungen.

## Prüfen

    node tests/check.mjs          # Sprachdateien, Dateiliste, keine externen Adressen
    node tests/merge.mjs          # Sicherung mit vorhandenen Filmen zusammenführen
    python3 tests/handy.py        # Durchlauf im Handy-Format (Playwright)

## Aufbau

- `js/store.js`: einziger Zugang zum Speicher (IndexedDB `filmtagebuch`)
- `js/model.js`: Listen, Statistik, Suche, Text-Export
- `js/sheet.js`: Eintragsblatt, `js/lists.js`, `js/review.js`, `js/map.js`, `js/more.js`: Ansichten
- `js/archive.js`: Sicherung und Einspielen
- `css/themes.css`: alle Farben der Farbwelten
- `js/lang/`: alle Texte in beiden Sprachen
- `js/version.js`: Versionsnummer, bei jeder Veröffentlichung erhöhen

## Schriften und Karte

Abril Fatface, Playfair Display, Libre Baskerville und Oswald, jeweils SIL Open Font License 1.1 (siehe `fonts/LICENSES.txt`).

Kartenumrisse: Natural Earth (gemeinfrei).
