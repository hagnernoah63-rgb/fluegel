# Dart-Turnier

Turnierplan: 3 bis 5 Spieler in einer Gruppe mit Finale, ab 6 Spielern zwei ausgeloste Gruppen, Halbfinale über Kreuz, Spiel um Platz 3 und Finale an zwei Boards. Der Modus steht fest in `app.js` unter `GROSS` und `KLEIN`. Nach Änderungen `?v=` in `index.html` hochzählen. Läuft ohne Build-Schritt unter `…/fluegel/dart/`.

## Punkte zählen
Spiel antippen, wählen wer anfängt, dann jeden Dart eintippen (DOUBLE oder TRIPLE vor der Zahl). Nach dem letzten Leg wird das Ergebnis übernommen. Logik: `x01.js`.

## Ohne Netz
`sw.js` speichert die Seite beim ersten Öffnen. Danach startet sie auch offline; Ergebnisse werden nachgeschickt. Neue Dateien müssen in `index.html` mit `?v=` eingebunden sein, sonst fehlen sie offline.

## Live auf mehreren Handys einrichten (einmalig, kostenlos)
1. https://console.firebase.google.com öffnen → **Projekt erstellen** (Analytics kann aus bleiben).
2. Im Menü **Realtime Database** → **Datenbank erstellen** → Standort Belgien → **im gesperrten Modus** starten.
3. Reiter **Regeln**: Inhalt von `database.rules.json` einfügen → **Veröffentlichen**.
4. Reiter **Daten**: die Adresse oben kopieren (`https://….firebasedatabase.app`) und in `config.js` bei `DART_DB` eintragen.

Ohne diesen Schritt funktioniert alles, aber der Stand bleibt auf dem Gerät, auf dem das Turnier angelegt wurde.

## Links
- Ein Turnier kann vor der Auslosung schon feste Links haben: `{"lobby":{"on":1,"n":["Anna","Ben"]}}` unter `t/CODE` ablegen.
- `#spieler=Anna,Ben,Chris` öffnet ein neues Turnier mit diesen Namen.
- `#CODE` zum Zuschauen, `#CODE.e` zum Eintragen.
- Die Trennung ist nur eine Bedienhilfe, kein echter Schutz: Wer den Code kennt, könnte mit etwas Technikwissen auch schreiben. Ohne Code kommt niemand an ein Turnier heran.
- In der Datenbank stehen nur Spielernamen und Ergebnisse. Alte Turniere kannst du in der Firebase-Konsole unter `t` löschen.
