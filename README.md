# Flügel: Workout- und Tagesplaner

Web-App ohne eigenes Backend und ohne Build-Schritt. Der Ordner kann so, wie er ist, auf GitHub Pages, Netlify oder Vercel liegen.

## 1. Online stellen (HTTPS ist Pflicht)
**GitHub Pages:** Repository anlegen, diese Dateien hochladen, *Settings → Pages → Deploy from a branch → main / (root)*.
**Netlify:** Auf https://app.netlify.com/drop den Ordner ins Fenster ziehen.

## 2. Google Kalender verbinden
1. https://console.cloud.google.com/projectcreate → Projekt erstellen.
2. „Google Calendar API“ suchen → **Aktivieren**.
3. *Google Auth Platform* einrichten: Zielgruppe **Extern**, eigene Gmail-Adresse als **Testnutzer** eintragen.
4. *Clients → Client erstellen → Webanwendung*.
   - Autorisierte JavaScript-Quelle: nur die Domain, z. B. `https://NAME.github.io`
   - Autorisierte Weiterleitungs-URI: die ganze Adresse mit `/` am Ende, z. B. `https://NAME.github.io/fluegel/`
5. Client-ID kopieren und in der App unter **Einstellungen** einfügen (auf jedem Gerät) oder einmal in `js/config.js` eintragen.

Die App zeigt unter Einstellungen genau die Adressen an, die du brauchst.

## 3. Auf den Homescreen
- **iPhone:** in Safari öffnen → Teilen → *Zum Home-Bildschirm*. Danach immer über das Symbol öffnen, denn Safari und Homescreen-App speichern getrennt.
- **Android:** in Chrome öffnen → Menü ⋮ → *App installieren*.

## Grenzen
- Google-Anmeldungen gelten ohne Backend rund 1 Stunde. Die App erneuert sie selbst über eine kurze Weiterleitung. Klappt das nicht, reicht ein Tipp auf „Fortsetzen“. Solange das Google-Projekt im Status „Test“ ist, verlangt Google alle 7 Tage eine neue Zustimmung; „App veröffentlichen“ unter Zielgruppe behebt das.
- Erinnerungen kommen nur, solange die App läuft. Zuverlässig erinnert der Google Kalender selbst.
- iPhones erlauben Web-Apps keine Vibration.
- Verlauf und Rekorde liegen auf dem Gerät. Zum Übertragen: Export / Import.

## Ändern
Nach jeder Änderung `VERSION` in `sw.js` hochzählen, sonst zeigen Geräte die alte Fassung. Übungen und Workouts: `js/data.js`.

Schrift: Barlow (SIL OFL). Icons: Lucide (ISC). Texterkennung für Lauf-Screenshots: Tesseract.js (Apache 2.0) in `ocr/`, läuft auf dem Gerät. Ansagen beim Laufen (`snd/`): erzeugt mit Piper, Stimme Thorsten (CC0).

## Dart-Turnier
Eigene Seite unter `dart/`, siehe [dart/README.md](dart/README.md).
