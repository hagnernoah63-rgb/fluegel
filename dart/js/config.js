// Nur für Geräte mit einer alten Flügel-Version (sw.js bis v9): Deren Offline-Speicher liefert unter /dart/
// die Flügel-Startseite aus, die dann diese Datei lädt. Hier wird der alte Speicher abgemeldet und neu geladen.
// Flügel meldet sich beim nächsten Öffnen selbst wieder an.
navigator.serviceWorker.getRegistrations()
  .then(l => Promise.all(l.filter(r => location.href.startsWith(r.scope)).map(r => r.unregister())))
  .then(() => location.reload());
