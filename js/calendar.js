// Google Kalender: Anmeldung, Laden, Warteschlange für Änderungen (auch offline)
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
let syncing = false, syncAgain = false, syncError = '';
const hasToken = () => S.set.token && S.set.token.exp > Date.now() + 30e3;
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

let lastTry = 0, owed = 0; // owed: Änderungen, die auf die Anmeldung gewartet haben
const paused = () => S.set.connected && !S.set.demo && (!hasToken() || !navigator.onLine);
const wait = t => paused() ? t + '. In Google erst nach „Jetzt übertragen“' : t;
function setToken(r) {
  if (r.scope && !r.scope.includes('calendar.events')) { toast('Bitte bei Google das Häkchen für den Kalender setzen.'); return; }
  if (S.set.demo) { S.set.demo = false; S.events = {}; S.queue = []; S.days = {}; S.arch = {}; }
  S.set.token = { v: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 };
  S.set.connected = true; lastTry = 0; owed = S.queue.length;
  save('set', 'events', 'queue', 'days', 'arch');
  render(); sync();
}
const loadGis = () => window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('offline')); };
  document.head.append(s);
});
let gisReady = false;
const prepGoogle = () => { if (S.set.clientId && navigator.onLine && !DEMO) loadGis().then(() => gisReady = true).catch(() => {}); };
async function connect() {
  if (DEMO) return toast('In der Vorschau gibt es nur Beispieltermine.');
  if (!S.set.clientId) { go('settings'); return toast('Trag zuerst deine Client-ID ein.'); }
  if (!navigator.onLine) return toast('Du bist offline. Deine Änderungen sind gemerkt.');
  if (lastTry && Date.now() - lastTry < 3 * 6e4) return connectRedirect(false); // das Fenster hat eben nicht geklappt, also der direkte Weg
  lastTry = Date.now();
  try {
    if (!gisReady) { await loadGis(); gisReady = true; }
    google.accounts.oauth2.initTokenClient({
      client_id: S.set.clientId, scope: SCOPE,
      callback: r => r.error ? toast('Anmeldung abgelehnt: ' + r.error) : setToken(r),
      error_callback: e => e.type === 'popup_failed_to_open' ? connectRedirect(false) : toast('Das hat nicht geklappt. Tippe einfach noch einmal.'),
    }).requestAccessToken({ prompt: S.set.connected ? '' : 'select_account' });
  } catch { toast('Google ist gerade nicht erreichbar.'); }
}
// Ausweichweg ohne Popup, falls iPhone-Homescreen-Apps das Popup blockieren
function connectRedirect(silent) {
  if (DEMO || !S.set.clientId) return connect();
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
  localStorage.setItem('oauth_state', state);
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: S.set.clientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, state, ...(silent ? { prompt: 'none' } : {}), ...(S.set.hint ? { login_hint: S.set.hint } : {}) });
}
// Meldet sich ohne Tippen neu an: kurz zu Google und sofort zurück. Nie mitten im Workout oder beim Tippen.
// 'auto_try' bleibt stehen, wenn Google nicht zurückleitet. Dann schaltet sich das ab, statt dich auszusperren.
let renewing = false, lastTap = Date.now();
async function autoRenew(idle) {
  if (DEMO || renewing || syncing || !S.set.auto || !S.set.connected || !S.set.clientId || !S.set.hint || !navigator.onLine || document.hidden) return;
  if (S.set.token && S.set.token.exp > Date.now() + (idle ? 60e3 : 6e5)) return;
  const calmNow = () => ['today', 'week'].includes(view) && !S.active && !sheetOpen() && !document.hidden && (!idle || Date.now() - lastTap > 20e3);
  if (!calmNow() || Date.now() - (+localStorage.getItem('auto_fail') || 0) < 6 * 36e5) return;
  renewing = true;
  try {
    await fetch('https://accounts.google.com/gsi/client', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(4000) }); // wirklich online?
    if (!calmNow()) throw 0;
    localStorage.setItem('auto_try', Date.now());
    connectRedirect(true);
  } catch {}
  setTimeout(() => renewing = false, 8000);
}
function readRedirect() {
  const tried = localStorage.getItem('auto_try'); localStorage.removeItem('auto_try');
  if (tried && !/access_token=|error=/.test(location.hash)) { S.set.auto = false; save('set'); toast('Automatisch anmelden klappt hier nicht. Tippe auf „Fortsetzen“.'); }
  if (!/access_token=|error=/.test(location.hash)) return;
  const p = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname);
  const want = localStorage.getItem('oauth_state'); localStorage.removeItem('oauth_state');
  if (!want || p.get('state') !== want) return;
  if (p.get('access_token')) { localStorage.removeItem('auto_fail'); setToken(Object.fromEntries(p)); }
  else if (tried) { localStorage.setItem('auto_fail', Date.now()); paintSync(); }
  else toast('Anmeldung abgelehnt.');
}
function disconnect() {
  try { window.google?.accounts?.oauth2?.revoke(S.set.token?.v, () => {}); } catch {}
  Object.assign(S.set, { token: null, connected: false, synced: 0, hint: '' });
  S.events = {}; S.queue = []; S.arch = {}; save('set', 'events', 'queue', 'arch'); render();
}

async function api(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + S.set.token.v, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.ok) return r.status === 204 ? null : r.json();
  const b = await r.json().catch(() => ({})), reason = b.error?.errors?.[0]?.reason || '';
  if (r.status === 401) { S.set.token = null; save('set'); }
  const err = new Error(b.error?.message || 'HTTP ' + r.status);
  err.status = r.status; err.retry = r.status === 401 || r.status === 429 || r.status >= 500 || /rateLimit|quota|accessNotConfigured/i.test(reason);
  err.setup = /accessNotConfigured/.test(reason) || /has not been used|disabled/.test(err.message);
  throw err;
}
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const gTime = (e, k) => e.allDay ? { date: e[k], dateTime: null } : { dateTime: new Date(e[k]).toISOString(), timeZone: tz(), date: null };
const noNull = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
const fromG = g => ({
  id: g.id, title: g.summary || '(Ohne Titel)', loc: g.location || '', desc: g.description || '', allDay: !!g.start.date,
  start: g.start.date || Date.parse(g.start.dateTime), end: g.end.date || Date.parse(g.end.dateTime),
});

// Änderung sofort lokal anwenden; die gleiche Funktion spielt offene Änderungen nach dem Laden erneut ein
function applyOp(o) {
  if (o.op === 'create' || o.op === 'restore') { S.events[o.id] = copy(o.ev); return; }
  if (o.op === 'purge') return;
  if (o.op === 'delete') { delete S.events[o.id]; return; }
  const e = S.events[o.id]; if (!e) return;
  if (o.op === 'done') e.title = (o.v ? '✅ ' : '') + cleanTitle(e.title);
  if (o.op === 'append' && !e.desc.includes(o.text)) e.desc = (e.desc ? e.desc + '\n\n' : '') + o.text;
  if (o.op === 'move') { e.start = o.start; e.end = o.end; }
}
function change(o) {
  applyOp(o);
  if (!S.set.demo) {
    // Nur der letzte Stand zählt bei Abhaken und Verschieben (die laufende erste Änderung bleibt unberührt)
    if (o.op === 'done' || o.op === 'move') S.queue = S.queue.filter(q => q.busy || !(q.op === o.op && q.id === o.id));
    S.queue.push({ ...o, q: Date.now() + Math.random() });
  }
  save('events', 'queue'); updateDays(); sync();
}
// Termin erledigt: im Google Kalender löschen (nach 7 Sekunden, wegen Rückgängig), in der App als erledigt behalten
function completeEvent(id, text) {
  const e = S.events[id]; if (!e) return;
  if (S.set.demo || !S.set.purge) { change({ op: 'done', id, v: true }); if (text) change({ op: 'append', id, text }); return; }
  const known = S.arch[id], a = known || (S.arch[id] = copy(e));
  a.title = '✅ ' + cleanTitle(a.title); if (text && !a.desc.includes(text)) a.desc = (a.desc ? a.desc + '\n\n' : '') + text;
  S.events[id] = a;
  for (const k in S.arch) if (Date.now() - (S.arch[k].allDay ? +fromYmd(S.arch[k].end) : S.arch[k].end) > 60 * DAY) delete S.arch[k];
  save('arch', 'events');
  if (!known) { change({ op: 'purge', id, at: Date.now() + 7000 }); setTimeout(sync, 7200); }
}
function reopenEvent(id) {
  const a = S.arch[id]; if (!a) return change({ op: 'done', id, v: false });
  delete S.arch[id]; const e = S.events[id] = { ...copy(a), title: cleanTitle(a.title) }, q = S.queue.find(x => x.op === 'purge' && x.id === id && !x.busy);
  if (q) { S.queue = S.queue.filter(x => x !== q); save('queue', 'arch', 'events'); updateDays(); }
  else { save('arch'); change({ op: 'restore', id, ev: copy(e) }); }
}
// Löschen geht erst nach 7 Sekunden an Google, so lange ist Rückgängig möglich
function removeEvent(id) {
  const old = copy(S.events[id]), arch = S.arch[id]; delete S.arch[id]; save('arch'); change({ op: 'delete', id, at: Date.now() + 7000 }); setTimeout(sync, 7200);
  return () => {
    const q = S.queue.find(x => x.op === 'delete' && x.id === id);
    if (!S.set.demo && (!q || q.busy)) return toast('Schon im Kalender gelöscht.');
    S.queue = S.queue.filter(x => x !== q); S.events[id] = old; if (arch) S.arch[id] = arch; save('events', 'queue', 'arch'); updateDays();
  };
}
async function pushOp(o) {
  const url = `${API}/${encodeURIComponent(o.id)}`;
  if (o.op === 'create') {
    const e = o.ev, body = { id: o.id, summary: e.title, description: e.desc, start: noNull(gTime(e, 'start')), end: noNull(gTime(e, 'end')) };
    if (o.remind) body.reminders = { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] };
    try { await api(API, { method: 'POST', body: JSON.stringify(body) }); } catch (x) { if (x.status !== 409) throw x; }
    return;
  }
  if (o.op === 'restore') { // aus dem Papierkorb holen, sonst neu anlegen
    try { await api(url, { method: 'PATCH', body: JSON.stringify({ status: 'confirmed', summary: o.ev.title }) }); }
    catch (x) { if (x.status === undefined || x.retry) throw x; o.nid ||= newId(); save('queue'); await pushOp({ op: 'create', id: o.nid, ev: o.ev }); }
    return;
  }
  if (o.op === 'delete' || o.op === 'purge') { try { await api(url, { method: 'DELETE' }); } catch (x) { if (x.status !== 404 && x.status !== 410) throw x; } return; }
  let body;
  if (o.op === 'move') body = { start: gTime(o, 'start'), end: gTime(o, 'end') };
  else {
    const g = await api(url); // aktueller Stand, damit nichts überschrieben wird
    if (o.op === 'done') { body = { summary: (o.v ? '✅ ' : '') + cleanTitle(g.summary || '') }; if (body.summary === g.summary) return; }
    if (o.op === 'append') { if ((g.description || '').includes(o.text)) return; body = { description: (g.description ? g.description + '\n\n' : '') + o.text }; }
  }
  await api(url, { method: 'PATCH', body: JSON.stringify(body) });
}
async function sync() {
  if (S.set.demo || !S.set.connected || !navigator.onLine || !hasToken()) { paintSync(); return; }
  if (syncing) { syncAgain = true; return; }
  syncing = true; syncError = ''; paintSync();
  try {
    let o;
    while (o = S.queue.find(x => !x.at || x.at <= Date.now())) {
      o.busy = true;
      try { await pushOp(o); }
      catch (e) {
        o.busy = false;
        if (e.status === undefined || e.retry) throw e;
        toast(`„${cleanTitle(S.events[o.id]?.title || 'Termin')}“ ließ sich im Kalender nicht ändern.`);
      }
      S.queue = S.queue.filter(q => q !== o); save('queue');
    }
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 14);
    const to = new Date(from); to.setDate(to.getDate() + 14 + 90);
    const got = {}; let page = '', mail = '';
    do {
      const r = await api(`${API}?` + new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeMin: from.toISOString(), timeMax: to.toISOString(), ...(page ? { pageToken: page } : {}) }));
      for (const g of r.items || []) if (g.status !== 'cancelled' && g.start && g.eventType !== 'workingLocation') got[g.id] = fromG(g);
      page = r.nextPageToken; if (r.summary?.includes('@')) mail = r.summary; // richtiges Konto für die stille Anmeldung
    } while (page);
    S.set.hint = mail || S.set.hint; S.events = { ...got, ...S.arch }; S.queue.forEach(applyOp);
    S.set.synced = Date.now(); save('events', 'set'); updateDays();
    if (owed && !S.queue.length) { toast(owed === 1 ? '1 Änderung ist jetzt in Google' : `${owed} Änderungen sind jetzt in Google`); owed = 0; }
  } catch (e) {
    S.queue.forEach(q => delete q.busy);
    syncError = e.setup ? 'Google Calendar API ist noch nicht aktiviert (Schritt 2 der Anleitung).' : e.status && e.status !== 401 ? e.message : '';
    if (e.setup) toast(syncError);
  }
  syncing = false;
  if (['today', 'week', 'settings'].includes(view) && !sheetOpen() && !document.activeElement?.matches('input,textarea')) render(); else paintSync();
  if (syncAgain) { syncAgain = false; sync(); }
}
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => '0123456789abcdefghijklmnopqrstuv'[b & 31]).join('');

const addMin = (t, m) => t + m * 6e4;
function demoEvents() {
  const now = Math.floor(Date.now() / 3e5) * 3e5, mk = (start, min, title, loc = '', desc = '') => { const id = newId(); return [id, { id, title, loc, desc, allDay: false, start, end: addMin(start, min) }]; };
  const at = (n, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.getTime(); };
  const up = 'OBERKÖRPER (je 4 Sätze, 90 Sek. Pause):\n• Klimmzüge 5–10, zuerst!\n• Liegestütze 8–15\n• Pike-Liegestütze 6–12\n• Dips am Stuhl 8–15\n• Knieheben hängend 10\n\nPRÄVENTION (je 3 Sätze)';
  return Object.fromEntries([
    mk(addMin(now, -330), 90, '✅ Vorlesung Statistik', 'Hörsaal 3'), mk(addMin(now, -200), 45, 'Wäsche waschen'), mk(addMin(now, -130), 60, '✅ Mittagessen mit Tim', 'Mensa'),
    mk(addMin(now, -20), 60, 'Lernen: Informationsmanagement', 'Bibliothek', 'Kapitel 4 und 5, danach Karteikarten.'),
    mk(addMin(now, 65), 45, '💪🛡️ Calisthenics Oberkörper + Prävention', 'Zuhause', up), mk(addMin(now, 150), 60, 'Abendessen'),
    mk(at(-1, 18), 90, '✅ 💪 Krafttraining (Pflicht)', 'Turnhalle'), mk(at(-1, 10), 90, 'Lernen: BWL'),
    mk(at(1, 9), 90, 'Vorlesung BWL', 'Hörsaal 1'), mk(at(1, 18), 60, '🦵💪 Calisthenics: Beine explosiv + Oberkörper', 'Zuhause'),
    mk(at(8, 9, 30), 30, 'Zahnarzt', 'Praxis am Markt'),
    mk(at(2, 11), 120, 'Lernen: SQL', 'Bibliothek'),
    mk(at(3, 10), 35, '⏱️ Test 1: 3 km auf Zeit', 'Laufstrecke', '15 Min. aufwärmen, dann 3 km so schnell wie möglich.'),
    mk(at(5, 10), 60, 'Lernen: Statistik', 'Zuhause'),
    mk(at(4, 18), 40, '⚡ Sprintblöcke + Nordics', 'Sportplatz'), mk(at(5, 18), 45, '🚀⚽ Speed + Ball', 'Sportplatz'), mk(at(6, 14), 120, 'Testspiel', 'Sportplatz'),
  ]);
}
function startDemo() {
  S.set.demo = true; S.set.connected = false; S.queue = []; S.events = demoEvents();
  for (let i = 1; i <= 4; i++) S.days[addDays(ymd(Date.now()), -i)] = i === 2 ? 'rest' : 'train';
  save('set', 'events', 'days', 'queue');
}
