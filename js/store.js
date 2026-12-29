// Lokaler Speicher (IndexedDB). S ist der komplette App-Zustand im Arbeitsspeicher.
const KEYS = ['set', 'ex', 'workouts', 'rules', 'events', 'queue', 'log', 'tests', 'days', 'active', 'arch', 'skips', 'feel', 'mood', 'food'];
const copy = o => JSON.parse(JSON.stringify(o));
const fresh = () => ({
  set: { clientId: CONFIG.clientId, sound: true, voice: true, vibe: true, remind: false, auto: true, goals: true, purge: true, coach: true, eat: true, bg: true, backup: 0, ver: 0, hint: '', token: null, synced: 0, connected: false, demo: false },
  ex: copy(EXERCISES), workouts: copy(WORKOUTS), rules: copy(RULES), events: {}, queue: [], log: copy(START_LOG), tests: [], days: {}, active: null, skips: [], feel: null, mood: null, food: {}, arch: {}, // arch: erledigte Termine, die im Kalender gelöscht sind
});
let S = fresh(), DB = null;

const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open('fluegel', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function loadAll() {
  try {
    DB = await openDB();
    await new Promise((ok, no) => {
      const tx = DB.transaction('kv'), st = tx.objectStore('kv');
      for (const k of KEYS) { const g = st.get(k); g.onsuccess = () => { if (g.result !== undefined) S[k] = g.result; }; }
      tx.oncomplete = ok; tx.onerror = () => no(tx.error);
    });
    S.set = { ...fresh().set, ...S.set };
    if (S.set.ver < 4) { addNew(); S.set.ver = 4; save('set', 'ex', 'workouts', 'rules'); }
    if (!S.set.clientId) S.set.clientId = CONFIG.clientId;
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) { console.warn('Speicher nicht verfügbar', e); DB = null; dbOff = true; setTimeout(() => toast('Deine Daten konnten nicht geladen werden. Schließ die App und öffne sie neu.'), 800); }
}
// Später dazugekommene Workouts auch auf Geräten mit gespeicherten Einstellungen
function addNew() {
  for (const k in EXERCISES) S.ex[k] ||= copy(EXERCISES[k]);
  for (const w of ['H', 'I', 'J']) { S.workouts[w] ||= copy(WORKOUTS[w]); if (!S.rules.some(r => r.to === w)) S.rules.unshift(copy(RULES.find(r => r.to === w))); }
}
// iPhones trennen den Speicher manchmal, wenn die App im Hintergrund war. Dann neu öffnen und alles Offene nachholen.
const unsaved = new Set(); let reopening = null, dbOff = false;
function save(...keys) {
  if (dbOff) return;
  keys.forEach(k => unsaved.add(k)); writeAll(keys);
}
function writeAll(keys, again) {
  try {
    const tx = DB.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
    for (const k of keys) st.put(copy(S[k] ?? null), k);
    tx.oncomplete = () => keys.forEach(k => unsaved.delete(k));
    tx.onabort = () => tx.error?.name === 'QuotaExceededError' ? toast('Speichern fehlgeschlagen. Der Speicher ist voll.') : again ? lost() : reopen();
  } catch { again ? lost() : reopen(); }
}
const lost = () => toast('Speichern klappt gerade nicht. Schließ die App und öffne sie neu.');
function reopen() { return reopening ||= openDB().then(d => { DB = d; if (unsaved.size) writeAll([...unsaved], true); }).catch(lost).finally(() => reopening = null); }

function exportJSON(imgs) {
  const d = { app: 'fluegel', version: 1, date: new Date().toISOString() };
  for (const k of KEYS) if (k !== 'active') d[k] = copy(S[k]);
  d.set.token = null; if (imgs) d.imgs = imgs;
  return JSON.stringify(d, null, 1);
}
function importJSON(txt) {
  const d = JSON.parse(txt);
  if (d.app !== 'fluegel' || !Array.isArray(d.log) || !d.ex || !d.workouts || !Array.isArray(d.rules)) throw new Error('Das ist keine Sicherung aus dieser App.');
  // Kalenderdaten bleiben die von diesem Gerät, sie kommen ohnehin von Google
  for (const k of ['ex', 'workouts', 'rules', 'log', 'tests', 'days', 'arch', 'skips', 'food']) if (d[k]) S[k] = d[k];
  for (const k of ['sound', 'voice', 'vibe', 'remind', 'goals', 'coach', 'eat', 'bg', 'purge']) if (k in (d.set || {})) S.set[k] = d.set[k];
  if (d.set?.clientId) S.set.clientId = d.set.clientId;
  for (const [k, v] of Object.entries(d.imgs || {})) if (k.startsWith('img:') && /^data:image\/jpeg;base64,[\w+/=]+$/.test(v)) putKv(k, v);
  S.set.backup = Date.now(); addNew();
  save(...KEYS);
}

// ---- Datum ----
const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const ymd = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const hm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const mmss = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => fromYmd(s).toLocaleDateString('de-DE', o);
function inTime(ms) {
  const m = Math.max(1, Math.ceil(ms / 6e4));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h >= 24 ? `${Math.round(h / 24)} ${Math.round(h / 24) === 1 ? 'Tag' : 'Tagen'}` : `${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Termine auswerten ----
const cleanTitle = t => t.replace(/^(✅\s*)+/, '');
const isDone = e => e.title.startsWith('✅');
const ruleFor = e => { const t = e.title.toLowerCase(); return S.rules.find(r => r.q && t.includes(r.q.toLowerCase()))?.to || null; };
const isWorkout = to => !!(to && S.workouts[to]);
const eventsOn = day => Object.values(S.events).filter(e => {
  if (e.allDay) return e.start <= day && day < e.end;
  return ymd(e.start) === day;
}).sort((a, b) => (b.allDay - a.allDay) || (a.allDay ? 0 : a.start - b.start) || a.title.localeCompare(b.title));
function plainText(h) {
  if (!/[<&]/.test(h)) return h;
  const d = new DOMParser().parseFromString(h.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n'), 'text/html');
  return d.body.textContent.trim();
}
// "14.01. → 4/3" oder "27.01. → 3 + 10× 15/15" für das Datum des Termins
function planFor(e, at) {
  if (!e || e.allDay) return null;
  const from = S.skips.find(s => s.id === e.id)?.from; // verschoben: es gilt weiter der Plan vom ursprünglichen Tag
  if (!at && from) return planFor(e, from);
  const d = new Date(at || e.start), key = `${pad(d.getDate())}\\.${pad(d.getMonth() + 1)}\\.`;
  const m = plainText(e.desc || '').match(new RegExp(key + '\\s*(?:→|->|:)\\s*(\\d+)(?:\\s*/\\s*(\\d+))?([^|\\n]*)'));
  return m ? { nums: [+m[1], m[2] ? +m[2] : null], extra: /15\s*\/\s*15/.test(m[3]) } : null;
}

// ---- Serie: geplante Ruhetage zählen mit, verpasste Trainings beenden sie ----
function updateDays() {
  const today = ymd(Date.now());
  for (const l of S.log) S.days[ymd(l.date)] = 'train';
  for (const t of S.tests) S.days[t.date] = 'train';
  if (S.set.connected && S.set.synced) for (let i = 0; i <= 13; i++) {
    const d = addDays(today, -i), ev = eventsOn(d).filter(e => ruleFor(e));
    if (S.log.some(l => ymd(l.date) === d) || S.tests.some(t => t.date === d) || ev.some(isDone)) S.days[d] = 'train';
    else if (i > 0) S.days[d] = ev.length ? 'missed' : 'rest';
    else delete S.days[d];
  }
  save('days');
}
function streak() {
  let d = ymd(Date.now()), n = S.days[d] === 'train' ? 1 : 0, rest = 0;
  for (let i = 0; i < 1000; i++) {
    d = addDays(d, -1);
    if (S.days[d] === 'train') { n += 1 + rest; rest = 0; }
    else if (S.days[d] === 'rest' && rest < 3) rest++;
    else break;
  }
  return n;
}
