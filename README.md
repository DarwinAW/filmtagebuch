# Filmtagebuch

Installierbare Web-App, die gesehene Filme festhält. Läuft ohne Server und ohne Internet, alle Daten bleiben am eigenen Gerät.

**Stand: Mini-Test.** Nur das Eintragsblatt mit Speichern und Entwurf. Die Testfilme liegen in einer eigenen Test-Datenbank.

Dieses Repository ist öffentlich und enthält nur Programmcode und erfundene Testdaten, niemals echte Einträge, Namen oder Sicherungen.

## Prüfen

    node tests/check.mjs          # Sprachdateien, Dateiliste, keine externen Adressen
    python3 tests/handy.py        # Durchlauf im Handy-Format (Playwright)

## Schriften

Abril Fatface, Playfair Display, Libre Baskerville und Oswald, jeweils SIL Open Font License 1.1 (siehe `fonts/LICENSES.txt`).
