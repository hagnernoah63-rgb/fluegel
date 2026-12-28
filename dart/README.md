# Dart-Turnier

Turnierplan für 2 bis 32 Spieler: Gruppen + K.-o., jeder gegen jeden oder nur K.-o. Läuft ohne Build-Schritt unter `…/fluegel/dart/`.

## Live auf mehreren Handys einrichten (einmalig, kostenlos)
1. https://console.firebase.google.com öffnen → **Projekt erstellen** (Analytics kann aus bleiben).
2. Im Menü **Realtime Database** → **Datenbank erstellen** → Standort Belgien → **im gesperrten Modus** starten.
3. Reiter **Regeln**: Inhalt von `database.rules.json` einfügen → **Veröffentlichen**.
4. Reiter **Daten**: die Adresse oben kopieren (`https://….firebasedatabase.app`) und in `config.js` bei `DART_DB` eintragen.

Ohne diesen Schritt funktioniert alles, aber der Stand bleibt auf dem Gerät, auf dem das Turnier angelegt wurde.

## Links
- `#spieler=Anna,Ben,Chris` öffnet ein neues Turnier mit diesen Namen.
- `#CODE` zum Zuschauen, `#CODE.e` zum Eintragen.
- Die Trennung ist nur eine Bedienhilfe, kein echter Schutz: Wer den Code kennt, könnte mit etwas Technikwissen auch schreiben. Ohne Code kommt niemand an ein Turnier heran.
- In der Datenbank stehen nur Spielernamen und Ergebnisse. Alte Turniere kannst du in der Firebase-Konsole unter `t` löschen.
