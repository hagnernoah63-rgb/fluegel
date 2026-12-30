const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('dart:' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('dart:' + k) : localStorage.setItem('dart:' + k, JSON.stringify(v)); } catch { /* privater Modus */ } }
};
const DB = DART_DB.replace(/\/+$/, '');

let code = '', edit = false, T = null, P = null, tab = 'plan', only = '', conn = 'off', missing = false;
let pend = {}, es = null, sending = false, draft = null;
let W = null; // Warteraum: Link steht schon, ausgelost ist noch nicht
let cnt = null, mult = 'S';

/* ---------- Speicher und Live-Abgleich (Firebase REST + EventSource, ohne SDK) ---------- */
const url = (c, p = '') => `${DB}/t/${c}${p}.json`;

function put(o, path, v) {
  const k = path.split('/').filter(Boolean);
  if (!k.length) return v;
  o = o && typeof o === 'object' ? o : {};
  let x = o;
  k.slice(0, -1).forEach(s => { x = x[s] = x[s] && typeof x[s] === 'object' ? x[s] : {}; });
  if (v === null) delete x[k.at(-1)]; else x[k.at(-1)] = v;
  return o;
}

// Fremde oder kaputte Daten nie ungeprüft übernehmen
function clean(d) {
  if (!d || typeof d !== 'object' || !d.players) return null;
  const n = (v, lo, hi, def) => Number.isInteger(v) && v >= lo && v <= hi ? v : def;
  const players = Object.values(d.players).filter(p => p && /^p\d+$/.test(p.id)).slice(0, 32).map(p => ({ id: p.id, name: String(p.name).slice(0, 24) }));
  if (players.length < 2) return null;
  const M = modus(players.length), L = Plan.limits(players.length), mode = ['gk', 'rr', 'ko'].includes(d.mode) ? d.mode : 'gk', groups = n(d.groups, 1, L.maxG, 1);
  const results = {};
  for (const [k, r] of Object.entries(d.results || {})) if (r && Number.isInteger(r.a) && Number.isInteger(r.b) && r.a !== r.b) results[k] = r;
  const ties = {};
  for (const [g, l] of Object.entries(d.ties || {})) ties[g] = Object.values(l || {}).filter(Array.isArray);
  const live = {};
  for (const [k, l] of Object.entries(d.live || {})) if (l && (l.first === 0 || l.first === 1)) live[k] = { pa: l.pa, pb: l.pb, first: l.first, out: 'd', d: (l.d ? Object.values(l.d) : Object.values(l.t || {}).map(x => 'V' + x)).filter(X01.valid).slice(0, 2500) };
  return { name: String(d.name || 'Dart-Turnier').slice(0, 40), start: n(d.start, 101, 1001, 501), mode, groups, advance: n(d.advance, 1, L.maxAdv(groups), 1), boards: n(d.boards, 1, L.maxBoards, 1), boGroup: M.boGroup, boKo: M.boKo, boFinal: M.boFinal, third: !!d.third, players, results, ties, live, draw: d.draw || 0 };
}

let raw = null;
function refresh() {
  let d = raw && JSON.parse(JSON.stringify(raw));
  for (const [p, v] of Object.entries(pend)) d = put(d, p, v);
  const T0 = T;
  T = clean(d); P = T && Plan.build(T);
  const had = W, drawn = T0 && T && T.draw !== T0.draw, l = !T && d && d.lobby;
  W = l ? { names: [...new Set(Object.values(l.n || {}).map(x => String(x).slice(0, 24)))].slice(0, 32), last: l.last ? String(l.last).slice(0, 24) : '' } : null;
  if (W) draft = { players: W.names };
  // Frisch ausgelost: alle Geräte zeigen die Ziehung, danach zuerst die Gruppen
  const isNew = T && (had || drawn || fresh === code);
  if (had && T) { tab = T.groups > 1 ? 'table' : 'plan'; scrollTo(0, 0); }
  if (T || W) { missing = false; store.set('t:' + code, d); }
  if (isNew) { fresh = ''; if (!calm() && T.groups > 1) return startShow(); }
  render();
}

function connect() {
  if (es) es.close();
  es = null;
  if (!DB) { conn = 'local'; return; }
  conn = 'wait';
  const c = code;
  es = new EventSource(url(c));
  const on = e => {
    const m = JSON.parse(e.data); if (c !== code || !m) return;
    conn = 'on';
    if (e.type === 'put') raw = put(raw, m.path, m.data);
    else for (const [k, v] of Object.entries(m.data)) raw = put(raw, m.path + '/' + k, v);
    if (m.path === '/' && m.data === null) missing = true;
    refresh(); flush();
  };
  es.addEventListener('put', on); es.addEventListener('patch', on);
  es.addEventListener('cancel', () => { conn = 'err'; render(); });
  es.onerror = () => {
    conn = 'wait'; render();
    if (es && es.readyState === 2) setTimeout(() => { if (c === code) connect(); }, 5000);
  };
}

// Änderungen erst lokal zeigen, dann senden. Ohne Netz bleiben sie in der Warteschlange.
function save(path, v) {
  if (path === '') pend = {}; // ersetzt das ganze Turnier, ältere Änderungen sind hinfällig
  pend[path] = v;
  if (!DB) { raw = put(raw, path, v); pend = {}; }
  else store.set('p:' + code, pend);
  refresh(); flush();
}
async function flush() {
  if (!DB || sending) return;
  const c = code, [p] = Object.keys(pend); if (p === undefined) return;
  sending = true;
  const v = pend[p]; let ok = false;
  try {
    const r = await fetch(url(c, p), { method: 'PUT', body: JSON.stringify(v), signal: AbortSignal.timeout?.(10000) });
    ok = r.ok;
    if (r.status === 401 || r.status === 403) toast('Der Online-Speicher lehnt das Speichern ab. Prüfe die Firebase-Regeln.');
  } catch { /* kein Netz */ }
  sending = false;
  if (c !== code) return flush();
  if (ok && pend[p] === v) { raw = put(raw, p, v); delete pend[p]; store.set('p:' + c, Object.keys(pend).length ? pend : null); refresh(); }
  if (ok) flush(); else setTimeout(flush, 5000);
}
addEventListener('online', flush);

/* ---------- Adresse: #CODE zum Zuschauen, #CODE.e zum Eintragen ---------- */
function open() {
  // #spieler=Anna,Ben füllt die Spielerliste vor, ohne dass Namen im Code stehen
  if (location.hash.startsWith('#spieler=')) {
    let names = ''; try { names = decodeURIComponent(location.hash.slice(9)); } catch { /* kaputter Link */ }
    draft = { players: [] }; addNames(names);
    history.replaceState(null, '', location.pathname);
  }
  const [, c, e] = location.hash.match(/^#([a-z0-9]{10,20})(\.e)?$/) || [];
  if (es) es.close();
  es = null; raw = T = P = W = null; show = null; document.body.classList.remove('showing'); pend = {}; missing = false; code = c || ''; tab = 'plan'; only = ''; mult = 'S';
  cnt = code ? store.get('c:' + code) : null;
  $('#dlg').close();
  if (!code) { draft ||= newDraft(); return render(); }
  draft = null;
  edit = !!e || !!store.get('e:' + code);
  if (edit) store.set('e:' + code, 1);
  raw = store.get('t:' + code); pend = store.get('p:' + code) || {};
  const d = clean(raw);
  if (d) store.set('list', [{ code, name: d.name, at: d.draw }, ...(store.get('list') || []).filter(x => x.code !== code)].slice(0, 6));
  if (!raw && !DB) missing = true;
  connect(); refresh(); flush();
}
addEventListener('hashchange', open);

/* ---------- Anzeige ---------- */
const nm = id => esc(T.players.find(p => p.id === id)?.name);
const [board, face, oneDart] = (() => {
  const pt = (r, a) => `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`, st = Math.PI / 10;
  const seg = (r1, r2, i) => { const a = (i - .5) * st, b = a + st; return `M${pt(r1, a)}L${pt(r2, a)}A${r2} ${r2} 0 0 1 ${pt(r2, b)}L${pt(r1, b)}A${r1} ${r1} 0 0 0 ${pt(r1, a)}Z`; };
  const nums = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  let s = '<circle r="225" fill="#0c0b0a"/><circle r="223" fill="none" stroke="#3a3732" stroke-width="3"/>';
  nums.forEach((n, i) => {
    const a = i % 2 ? '#f2e3c2' : '#171513', b = i % 2 ? '#0b7a45' : '#c8202c';
    s += `<path d="${seg(16, 170, i)}" fill="${a}"/><path d="${seg(97, 107, i)}${seg(160, 170, i)}" fill="${b}"/>`;
    const [x, y] = pt(197, i * st).split(' '); s += `<text x="${x}" y="${+y + 10}">${n}</text>`;
  });
  s += '<g fill="none" stroke="#a8a294" stroke-width="1.2"><circle r="97"/><circle r="107"/><circle r="160"/><circle r="170"/></g><circle r="16" fill="#0b7a45"/><circle r="7" fill="#c8202c"/>';
  const dart = (x, y, r, f) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0L-9 120L9 130Z" fill="#0006" transform="rotate(-14)"/><path d="M-1.5 0h3v34h-3z" fill="#d9d9d9"/><rect x="-5" y="30" width="10" height="48" rx="3" fill="#8d8f92"/><path d="M-5 38h10M-5 46h10M-5 54h10M-5 62h10M-5 70h10" stroke="#55575a" stroke-width="2"/><path d="M-2.5 78h5v34h-5z" fill="#1c1c1c"/><path d="M0 100L-17 118V146L0 136Z" fill="${f}"/><path d="M0 100L17 118V146L0 136Z" fill="#fff"/></g>`;
  const open = '<svg class="disc" viewBox="-226 -226 452 452" aria-hidden="true">', rings = `<g font-family="BC,Arial Narrow,sans-serif" font-weight="800" font-size="30" fill="#f2e3c2" text-anchor="middle">${s}</g>`;
  return [`${open}${rings}${dart(-12, -102, 24, '#f5c518')}${dart(3, -101, -20, '#f5c518')}${dart(-2, -104, 2, '#f5c518')}</svg>`, `${open}${rings}</svg>`, `<svg class="fly" viewBox="-60 -6 120 160" aria-hidden="true">${dart(0, 0, -18, '#f5c518')}</svg>`];
})();

function header() {
  const h = $('#head'); h.hidden = false; h.className = T ? '' : 'big';
  if (!T) { h.innerHTML = `${board}<div class="w"><h1>Dart-Turnier</h1><p>Spieler eintragen, auslosen, loswerfen.</p></div>`; return; }
  const open = Object.keys(pend).length;
  const s = conn === 'local' ? 'Nur auf diesem Gerät' : conn === 'err' ? 'Kein Zugriff auf den Online-Speicher' : open ? 'Wird gesendet, sobald Netz da ist' : conn === 'on' ? 'Live' : navigator.onLine ? 'Verbinde …' : 'Offline';
  h.innerHTML = `${board}<div class="w"><h1>${esc(T.name)}</h1><p class="live ${conn === 'on' && !open ? 'on' : ''}"><i></i>${s}</p>${DB ? '<div class="acts"><button class="btn main" data-do="share">Link teilen</button></div>' : ''}</div>`;
}

// Darts, die der Sieger im ganzen Spiel gebraucht hat (nur bei mitgezählten Spielen)
const winDarts = m => { const x = m.res && (m.win === m.a ? m.res.sa : m.res.sb); return x && Number.isInteger(x.d) && x.d > 0 ? `${x.d} Darts` : ''; };

function matchRow(m) {
  const c = id => !m.res ? '' : m.win === id ? 'win' : 'lose';
  const n = (id, t) => id ? `<span class="n ${c(id)}">${nm(id)}</span>` : `<span class="n tbd">${esc(t)}</span>`;
  const can = edit && m.a && m.b, tag = can ? 'button' : 'div';
  return `<${tag} class="m" ${can ? `data-m="${m.id}"` : ''}><span class="a">${n(m.a, m.ta)}</span><span class="s">${m.res ? `<b>${m.res.a} : ${m.res.b}</b>` : `<small>Board ${m.board}</small>`}<small>${esc(m.label)}</small>${winDarts(m) ? `<small class="wd">${winDarts(m)}</small>` : ''}</span><span>${n(m.b, m.tb)}</span></${tag}>`;
}

// Laufender Zähler eines Spiels, nur wenn noch dieselben zwei Spieler antreten
function liveOf(m) {
  const l = m && !m.res && m.a && m.b && T.live[m.id];
  return l && l.pa === m.a && l.pb === m.b ? { l, st: X01.state(l, T.start, Plan.need(m.bo)) } : null;
}

const num = (x, n = 2) => x.toFixed(n).replace('.', ',');
const ICO = {
  on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="M15 9a4 4 0 010 6M17.5 6.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v8h8L8 10c4-3 9-2 12 5 0-9-8-13-14-8z" fill="currentColor"/></svg>',
  dart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 22l9-9" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 13.5l5-5 2 2-5 5z" fill="currentColor"/><path d="M14 8l1-4 4-3v4h4l-3 4-4 1z" fill="currentColor"/></svg>'
};
function vCount(m, { l, st }) {
  const dbl = l.out === 'd', ids = [m.a, m.b], over = st.win !== null, legs = Plan.need(m.bo);
  const way = over ? null : X01.way(st.rest[st.turn], dbl, st.left);
  const row = i => {
    const on = !over && st.turn === i, c = st.cur[i], tips = on && way ? way : [];
    const box = [0, 1, 2].map(k => c[k] ? `<i>${X01.label(c[k])}</i>` : `<i class="tip">${tips[k - c.length] || ''}</i>`).join('');
    return `<div class="pl ${on ? 'on' : ''}"><div class="r"><b>${st.rest[i]}</b><span>${nm(ids[i])}</span></div><div class="v ${st.bust[i] ? 'bust' : ''}"><div>${box}</div><span>${st.bust[i] ? 'Überworfen' : c.reduce((s, x) => s + X01.value(x), 0)}</span></div><div class="st"><span>Legs: <b>${st.legs[i]}</b></span><span aria-label="Geworfene Darts">${ICO.dart}<b>${st.darts[i]}</b></span><span aria-label="Average">Ø <b>${num(st.avg(i))}</b></span></div></div>`;
  };
  const head = `<div class="ctop"><button data-do="leave" aria-label="Zurück">${ICO.back}</button><div><h2>${esc(m.label)}</h2><span>${T.start}, ${dbl ? 'Double' : 'Single'} Out, ${T.groups === 1 ? '1 Satz, ' : ''}${legs === 1 ? '1 Leg' : `First to ${legs} Legs`}, Board ${m.board}</span></div><button class="spk" data-do="voice" aria-pressed="${voice.on}" aria-label="Ansage">${voice.on ? ICO.on : ICO.off}</button></div>${row(0)}${row(1)}`;
  if (over) {
    const line = (t, f) => `<tr><td>${f(0)}</td><th>${t}</th><td>${f(1)}</td></tr>`;
    return `<div class="count">${head}<div class="fin"><h2>${nm(ids[st.win])} gewinnt ${st.legs[st.win]} : ${st.legs[1 - st.win]}</h2><p>mit ${st.darts[st.win]} Darts</p><table class="cmp">${line('Average', i => num(st.avg(i)))}${line('Darts', i => st.darts[i])}${line('Höchste Aufnahme', i => st.hi[i])}${line('180er', i => st.x180[i])}${line('Höchstes Finish', i => st.fin[i] || '–')}</table><button class="btn go" data-do="finish">Ergebnis speichern</button><button class="btn" data-do="undo">Letzten Dart zurück</button></div></div>`;
  }
  const k = n => `<button data-dart="${n}" ${n === 25 && mult === 'T' ? 'disabled' : ''}>${n}</button>`;
  return `<div class="count">${head}<div class="keys ${mult}">${range(1, 20).map(k).join('')}${k(25)}${k(0)}<button class="kd" data-mult="D" aria-pressed="${mult === 'D'}">DOUBLE</button><button class="kt" data-mult="T" aria-pressed="${mult === 'T'}">TRIPLE</button><button class="ku" data-do="undo" aria-label="Letzten Dart zurücknehmen" ${l.d.length ? '' : 'disabled'}>${ICO.undo}</button></div></div>`;
}

// Ansage über die Sprachausgabe des Handys, nur auf dem Gerät, das gerade zählt. Aus, bis jemand den Lautsprecher antippt.
const voice = { on: store.get('say') === 1 };
function say(t) {
  if (!voice.on || !t || !self.speechSynthesis) return;
  try {
    const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE';
    const v = speechSynthesis.getVoices().find(v => /^de/i.test(v.lang)); if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* keine Sprachausgabe */ }
}
// Was nach einem Dart gesagt wird: mitten in der Aufnahme nichts
function call(before, st, l, names) {
  const p = before.turn;
  if (st.win !== null) return `${names[p]} gewinnt das Spiel!`;
  let t = '';
  if (st.event === 'bust') t = 'Überworfen.';
  else if (st.event === 'leg') t = `Leg für ${names[p]}.`;
  else if (st.turn !== p) { const x = st.cur[p].reduce((s, c) => s + X01.value(c), 0); t = x === 180 ? '180!' : x ? `${x}.` : 'Keine Punkte.'; }
  else return '';
  const r = st.rest[st.turn];
  return X01.way(r, l.out === 'd') ? `${t} ${names[st.turn]}, du brauchst ${r}.` : t;
}

let lock = null;
const awake = async on => { try { if (on && !lock) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } else if (!on && lock) { await lock.release(); lock = null; } } catch { /* nicht unterstützt */ } };

function goCount(id) { cnt = id; mult = 'S'; store.set('c:' + code, id); render(); scrollTo(0, 0); }
function startCount(first) {
  const { id, pa, pb } = $('#who').dataset, m = P.all.find(m => m.id === id);
  $('#dlg').close();
  if (!m || m.a !== pa || m.b !== pb) return toast('Die Paarung hat sich gerade geändert.');
  save('/live/' + id, { pa, pb, first, out: 'd', d: [] }); goCount(id);
}
function throwDart(n) {
  const m = P.all.find(m => m.id === cnt), v = liveOf(m); if (!v || v.st.win !== null) return;
  const c = n === 0 ? '0' : mult + n; if (!X01.valid(c)) return;
  const names = [m.a, m.b].map(id => T.players.find(q => q.id === id).name), who = names[v.st.turn];
  mult = 'S';
  const l = { ...v.l, d: [...v.l.d, c] }, st = X01.state(l, T.start, Plan.need(m.bo));
  save('/live/' + cnt, l);
  say(call(v.st, st, l, names));
  if (st.event === 'leg' && st.win === null) toast(`Leg für ${who}.`);
}

// Jedes Tablet kann sich auf ein Board festlegen. Gilt nur für dieses Gerät.
const myBoard = () => { const b = edit && store.get('board'); return Number.isInteger(b) && b > 0 && b <= T.boards ? b : 0; };
function pickBoard() {
  if (!edit || T.boards < 2) return '';
  const fix = P.groups.length === T.boards, b = myBoard(), o = [...range(1, T.boards).map(i => [i, `Board ${i}${fix ? `, ${P.groups[i - 1].name}` : ''}`]), [0, 'Alle Boards']];
  return `<div class="mine"><span>Dieses Tablet zählt:</span><div class="seg" role="group" aria-label="Dieses Tablet zählt">${o.map(([v, t]) => `<button data-mine="${v}" aria-pressed="${v === b}">${t}</button>`).join('')}</div></div>`;
}

function vPlan() {
  const mineB = myBoard(), here = m => !mineB || m.board === mineB, now = P.now.filter(here);
  let h = P.over ? '' : `<div class="now">${edit && T.boards > 1 ? `<div class="w" style="padding-top:18px">${pickBoard()}</div>` : ''}`;
  if (P.over && P.champ) h += `<div class="now"><section class="w champ"><h2>Turniersieg</h2><b>${nm(P.champ)}</b><p>Platz 2: ${nm(P.second)}${P.bronze ? `, Platz 3: ${nm(P.bronze)}` : ''}</p>${awards()}</section></div>`;
  const open = P.groups.map((g, i) => [g, i]).filter(([g, i]) => g.open && (!mineB || P.groups.length !== T.boards || i + 1 === mineB));
  if (open.length) h += `<section class="w"><h2>Stechen nötig</h2><div class="boards">${open.map(([g, i]) => { const tag = edit ? 'button' : 'div'; return `<${tag} class="board" ${edit ? `data-tie="${i}"` : ''}><span class="t"><span>${g.name}</span><span>Gleichstand</span></span><span class="p">${g.open.ids.map(nm).join(', ')}</span><span class="vs">${T.mode === 'gk' ? 'Average fehlt oder ist gleich. ' : ''}Jeder wirft einen Dart aufs Bull, der nächste Dart gewinnt.${edit ? ' Tippen zum Eintragen' : ''}</span></${tag}>`; }).join('')}</div></section>`;
  if (now.length) h += `<section class="w"><h2>Jetzt am Board</h2><div class="boards">${now.map(m => {
    const tag = edit ? 'button' : 'div';
    const x = liveOf(m), pl = (id, i) => `<span class="p">${nm(id)}${x ? `<b>${x.st.rest[i]}</b>` : ''}</span>`;
    return `<${tag} class="board" ${edit ? `data-m="${m.id}"` : ''}><span class="t"><span>Board ${m.board}</span><span>${esc(m.label)}</span></span>${pl(m.a, 0)}<span class="vs">${x && m.bo > 1 ? `Legs ${x.st.legs.join(' : ')}` : 'gegen'}</span>${pl(m.b, 1)}<span class="vs">${T.start}, ${Plan.need(m.bo) === 1 ? '1 Leg' : `wer zuerst ${Plan.need(m.bo)} Legs hat`}${edit ? x ? '. Tippen zum Weiterzählen' : '. Tippen zum Zählen' : ''}</span></${tag}>`;
  }).join('')}</div></section>`;
  else if (!P.over && !open.length) h += `<section class="w"><h2>${mineB ? `Pause an Board ${mineB}` : 'Kurze Pause'}</h2><p>${P.all.some(m => !m.res && here(m)) ? 'Hier geht es weiter, sobald das andere Board fertig ist.' : 'Hier sind alle Spiele gespielt. Weiter geht es am anderen Board.'}</p></section>`;
  if (!P.over) h += '</div>';
  const f = P.all.filter(m => here(m)).filter(m => !only || m.a === only || m.b === only), todo = f.filter(m => !m.res), done = f.filter(m => m.res).reverse();
  h += `<div class="w"><section><div class="top"><h2>Spielplan${mineB ? ` Board ${mineB}` : ''}</h2><label for="only" class="mut">Nur Spiele von<select id="only"><option value="">allen</option>${T.players.map(p => `<option value="${p.id}" ${p.id === only ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  <div class="bar"><i style="width:${P.done / P.total * 100}%"></i></div><p class="mut">${P.done} von ${P.total} Spielen fertig</p>
  <div class="cols">${todo.map(matchRow).join('')}</div></section>${done.length ? `<section><h2>Ergebnisse</h2><div class="cols">${done.map(matchRow).join('')}</div></section>` : ''}</div>`;
  return h;
}

// Werte aus allen mitgezählten Spielen
function stats() {
  const by = new Map(T.players.map(p => [p.id, { id: p.id, p: 0, d: 0, h: 0, x: 0, f: 0 }])), n = v => Number.isFinite(v) && v > 0 ? v : 0;
  for (const m of P.all) if (m.res) for (const [id, s] of [[m.a, m.res.sa], [m.b, m.res.sb]]) if (s) {
    const q = by.get(id); q.p += n(s.p); q.d += n(s.d); q.x += n(s.x); q.h = Math.max(q.h, n(s.h)); q.f = Math.max(q.f, n(s.f));
  }
  return [...by.values()].filter(q => q.d).sort((a, b) => b.p / b.d - a.p / a.d);
}
// Dezente Bestwerte unter dem Turniersieger, bei Gleichstand alle Namen
function awards() {
  const l = stats(), top = (t, f, show = String) => {
    const m = Math.max(0, ...l.map(f));
    return m > 0 ? `<span>${t}: <b>${l.filter(q => f(q) === m).map(q => nm(q.id)).join(', ')}</b> (${show(m)})</span>` : '';
  };
  const h = top('Bester Average', q => q.p / q.d * 3, m => num(m, 1)) + top('Meiste 180er', q => q.x) + top('Höchstes Finish', q => q.f);
  return h && `<div class="best">${h}</div>`;
}
const vStats = () => {
  const l = stats();
  return l.length ? `<section><h2>Averages</h2><table><thead><tr><th></th><th>Name</th><th>180er</th><th>Höchste</th><th>Finish</th><th>Ø</th></tr></thead><tbody>${l.map((q, i) => `<tr><td>${i + 1}</td><td>${nm(q.id)}</td><td>${q.x}</td><td>${q.h}</td><td>${q.f || '–'}</td><td>${num(q.p / q.d * 3, 1)}</td></tr>`).join('')}</tbody></table><p class="mut" style="margin-top:12px">Aus allen Spielen, die mit dem Zähler gespielt wurden.</p></section>` : '';
};

function vTable() {
  return `<div class="w"><section><h2>${T.mode === 'rr' ? 'Tabelle' : 'Gruppen'}</h2><div class="tabs">${P.groups.map(g => `<div>${P.groups.length > 1 ? `<h3>${g.name}</h3>` : ''}<table><thead><tr><th>Platz</th><th>Name</th><th>Spiele</th><th>Legs</th><th>Ø</th><th>Punkte</th></tr></thead><tbody>${g.rows.map((r, i) => `<tr class="${T.mode === 'gk' && i < T.advance ? 'up' : ''}"><td>${i + 1}</td><td>${nm(r.id)}</td><td>${r.sp}</td><td>${r.lp}:${r.lm}</td><td>${r.avg === null ? '–' : num(r.avg, 1)}</td><td>${r.s * 3}</td></tr>`).join('')}</tbody></table>${edit && g.ties.length ? `<button class="btn" style="margin-top:12px" data-tie="${P.groups.indexOf(g)}">${g.open ? 'Stechen eintragen' : 'Stechen ändern'}</button>` : ''}</div>`).join('')}</div>
  <p class="mut" style="margin-top:20px">${T.mode === 'gk' ? 'Grün markierte Plätze kommen weiter. ' : ''}3 Punkte pro Sieg. ${T.mode === 'gk' ? `Sind Platz ${T.advance} und ${T.advance + 1} punktgleich, gibt es ein Entscheidungsspiel. Sind es mehr als zwei Spieler, zählt vorher der Average (Ø) aus der Gruppe. Sonst entscheidet der direkte Vergleich.` : 'Bei Gleichstand entscheidet der direkte Vergleich, dann ein Stechen.'}</p></section>${vStats()}</div>`;
}

function vTree() {
  const card = m => {
    const l = (id, t, s) => `<span class="${m.res ? (m.win === id ? 'win' : 'lose') : id ? '' : 'tbd'}"><span style="all:unset">${id ? nm(id) : esc(t)}</span>${m.res ? `<b>${s}</b>` : ''}</span>`;
    const can = edit && m.a && m.b && !m.bye, tag = can ? 'button' : 'div';
    return `<${tag} class="k" ${can ? `data-m="${m.id}"` : ''}>${l(m.a, m.ta, m.res?.a)}${l(m.b, m.tb, m.res?.b)}${winDarts(m) ? `<small class="wd">Sieg mit ${winDarts(m)}</small>` : ''}</${tag}>`;
  };
  return `<div class="w"><section>${P.duels.length ? `<h2>Entscheidungsspiele</h2><p class="mut">Der Sieger kommt ins ${T.groups > 1 ? 'Halbfinale' : 'Finale'}.</p><div class="boards" style="margin:12px 0 28px">${P.duels.map(m => `<div><h3 style="margin-bottom:8px">${T.advance}. Platz ${P.groups[m.g].name}</h3>${card(m)}</div>`).join('')}</div>` : ''}<h2>K.-o.-Runde</h2><div class="tree">${P.rounds.map(r => `<div class="col"><h3>${r.name}</h3><div>${r.matches.map(card).join('')}</div></div>`).join('')}</div>${P.third ? `<h3 style="margin:18px 0 10px">Spiel um Platz 3</h3><div style="max-width:320px">${card(P.third)}</div>` : ''}</section></div>`;
}

/* ---------- Auslosung als Show ---------- */
let show = null, fresh = '', mine = false, audio = null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(ok => setTimeout(ok, ms));

// Geräusche nur auf dem Gerät, das auslost. Sie müssen im Tippen selbst freigeschaltet werden.
function openShow() {
  if (calm() || small((T ? T.players : draft.players).length)) return;
  mine = true;
  try { audio ||= new (self.AudioContext || self.webkitAudioContext)(); audio.resume(); } catch { audio = null; }
}
function thud(f = 150, len = .16, vol = .7) {
  if (!audio || !show?.mine) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f / 3, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}

function endShow() {
  if (!show) return;
  show = null; tab = 'table'; document.body.classList.remove('showing'); render(); scrollTo(0, 0);
}
async function startShow() {
  const me = show = { draw: T.draw, mine }, live = () => show === me;
  mine = false; cnt = null; store.set('c:' + code, null); awake(false);
  const pl = T.players.map(p => p.name), G = P.groups.length, first = P.now.map(m => [m.board, nm(m.a), nm(m.b)]);
  $('#dlg').close(); $('#head').hidden = true; document.body.classList.add('showing'); scrollTo(0, 0);
  $('#app').innerHTML = `<div class="show"><div class="stop"><h1>Die Auslosung</h1><button class="btn" data-do="skip">Überspringen</button></div>
    <div class="stage"><div class="wheel">${face}</div><div class="hit" hidden>${oneDart}</div></div>
    <p class="reel" aria-live="polite">3</p><p class="to">&nbsp;</p>
    <div class="pots">${P.groups.map((g, k) => `<div class="pot" data-pot="${k}"><h2>${g.name}</h2><ol>${g.ids.map(() => '<li></li>').join('')}</ol></div>`).join('')}</div></div>`;
  const reel = $('.reel'), to = $('.to'), wheel = $('.wheel'), hit = $('.hit'); let deg = 0;
  const pop = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  for (const n of [3, 2, 1]) { reel.textContent = n; pop(reel, 'pop'); if (n < 3) thud(420, .09, .3); await wait(750); if (!live()) return; }
  for (let i = 0; i < pl.length; i++) {
    const rest = pl.slice(i), g = i % G, pot = $(`[data-pot="${g}"]`), slot = pot.querySelectorAll('li')[Math.floor(i / G)];
    hit.hidden = true; reel.classList.remove('pop', 'got'); to.innerHTML = '&nbsp;';
    document.querySelectorAll('.pot').forEach(x => x.classList.toggle('next', x === pot));
    deg += 540 + Math.random() * 360; wheel.style.transform = `rotate(${deg}deg)`;
    // Namen rattern erst schnell, dann langsamer. Beim letzten gibt es nichts mehr zu mischen.
    for (let k = 0, d = 45; d < 230 && rest.length > 1; k++, d *= 1.17) {
      reel.textContent = [...rest].sort()[k % rest.length]; thud(700, .03, .08); await wait(d); if (!live()) return;
    }
    hit.hidden = false; pop(hit, 'in'); await wait(170); if (!live()) return;
    thud(); pop(wheel.firstElementChild, 'shake');
    reel.textContent = pl[i]; pop(reel, 'got'); to.textContent = P.groups[g].name;
    slot.textContent = pl[i]; slot.classList.add('in');
    await wait(1650); if (!live()) return;
  }
  document.querySelectorAll('.pot').forEach(x => x.classList.remove('next'));
  hit.hidden = true; reel.textContent = 'Game on!'; pop(reel, 'got');
  to.innerHTML = first.map(([b, x, y]) => `Board ${b}: ${x} gegen ${y}`).join('<br>');
  $('[data-do=skip]').textContent = 'Zu den Gruppen';
  $('.show').insertAdjacentHTML('beforeend', `<div class="conf" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#c8202c', '#4fd08c', '#f2e3c2', '#f5bd1f'][i % 4]};animation-delay:${(Math.random() * 1.2).toFixed(2)}s"></i>`).join('')}</div>`);
  await wait(9000); if (live()) endShow();
}

function render() {
  if (show) { if (T && T.draw === show.draw) return; show = null; document.body.classList.remove('showing'); }
  header();
  const app = $('#app');
  if (!code) return setup();
  if (W) return edit ? setup() : lobby();
  if (!T) {
    app.innerHTML = `<div class="w"><section><h2>${missing ? 'Turnier nicht gefunden' : 'Turnier wird geladen …'}</h2><p>${missing ? 'Prüfe, ob der Link vollständig ist.' : conn === 'err' ? 'Der Online-Speicher verweigert den Zugriff. Prüfe die Firebase-Regeln.' : 'Falls das länger dauert, prüfe deine Internetverbindung.'}</p><div class="row"><button class="btn" data-do="new">Neues Turnier</button></div></section></div>`;
    return;
  }
  document.title = T.name;
  if (cnt) {
    const m = P.all.find(m => m.id === cnt), v = edit && liveOf(m);
    if (v) { $('#head').hidden = true; awake(true); const f = document.activeElement?.dataset?.dart; app.innerHTML = vCount(m, v); if (f) $(`[data-dart="${f}"]`)?.focus({ preventScroll: true }); return; }
    cnt = null; store.set('c:' + code, null);
  }
  awake(false);
  const tabs = [['plan', 'Spielplan'], T.mode !== 'ko' && ['table', T.mode === 'rr' ? 'Tabelle' : 'Gruppen'], T.mode !== 'rr' && ['tree', 'K.-o.-Baum']].filter(Boolean);
  if (!tabs.some(t => t[0] === tab)) tab = 'plan';
  const sx = $('.tree')?.scrollLeft, foc = document.activeElement?.id;
  app.innerHTML = `<nav><div class="w" role="tablist">${tabs.map(([k, n]) => `<button role="tab" id="tab-${k}" aria-selected="${k === tab}" data-tab="${k}">${n}</button>`).join('')}</div></nav>${{ plan: vPlan, table: vTable, tree: vTree }[tab]()}
  <footer><div class="w">${edit ? '<button class="btn" data-do="names">Namen ändern</button><button class="btn" data-do="redraw">Neu auslosen</button><button class="btn" data-do="reset">Neues Turnier</button>' : ''}</div></footer>`;
  if (sx) $('.tree').scrollLeft = sx;
  if (foc) document.getElementById(foc)?.focus({ preventScroll: true });
}

/* ---------- Turnier anlegen ---------- */
// Der Modus richtet sich nach der Spielerzahl.
// Ab 6: zwei ausgeloste Gruppen, die besten zwei über Kreuz ins Halbfinale, zwei Boards.
// 3 bis 5: eine Gruppe, 1 Satz bis 2 Legs, dann das Finale der besten zwei.
const GROSS = { mode: 'gk', start: 501, groups: 2, advance: 2, boards: 2, boGroup: 1, boKo: 1, boFinal: 3, third: true };
const KLEIN = { mode: 'gk', start: 501, groups: 1, advance: 2, boards: 2, boGroup: 3, boKo: 3, boFinal: 3, third: false };
const MIN = 3, small = n => n < 6;
const modus = n => small(n) ? { ...KLEIN, boards: n < 4 ? 1 : 2 } : GROSS;
const newDraft = () => ({ players: store.get('draft')?.players || [] });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function lobby() {
  document.title = 'Dart-Turnier';
  $('#app').innerHTML = `<div class="now"><section class="w"><h2>Gleich geht’s los</h2><p>Es wird noch ausgelost. Diese Seite aktualisiert sich von selbst.</p></section></div><div class="w"><section><h2>Dabei sind</h2><ol id="plist">${W.names.map(p => `<li><span>${esc(p)}</span></li>`).join('')}</ol></section>${W.last ? `<p class="sum">Letzter Sieger: <b>${esc(W.last)}</b></p>` : ''}</div>`;
}
// Spielerliste merken: vor dem ersten Start auf dem Gerät, bei festen Links für alle Tablets
function keepNames() { if (code) save('/lobby/n', draft.players); else setup(); }

function setup() {
  document.title = 'Dart-Turnier';
  const n = draft.players.length, foc = document.activeElement?.id, typed = $('#pname')?.value || '';
  // Von früheren Turnieren nur den Sieger zeigen. Ein angefangenes bleibt erreichbar, sonst ginge es verloren.
  const old = (code ? [] : store.get('list') || []).map(x => { const t = clean(store.get('t:' + x.code)); return t && { code: x.code, t, p: Plan.build(t) }; }).filter(Boolean);
  const run = old[0] && !old[0].p.over && old[0].p.done + Object.keys(old[0].t.live).length ? old[0] : null;
  const won = old.find(x => x.p.over && x.p.champ), last = code ? W.last : won && won.t.players.find(p => p.id === won.p.champ).name;
  if (!code) store.set('draft', draft);
  const M = modus(n), legs = b => Plan.need(b) === 1 ? '1 Leg' : `wer zuerst ${Plan.need(b)} Legs hat`;
  $('#app').innerHTML = `<div class="w"><form id="f" autocomplete="off"><div>
    ${run ? `<button type="button" class="btn go" data-open="${esc(run.code)}">Laufendes Turnier fortsetzen</button>` : ''}
    <h2>Wer spielt mit?</h2>
    <div class="add"><input type="text" id="pname" maxlength="200" placeholder="Name" aria-label="Name des Spielers" enterkeyhint="done"><button class="btn main">Hinzufügen</button></div>
    <p class="mut">${n} Spieler. Mehrere Namen auf einmal: mit Komma trennen.</p>
    <ol id="plist">${draft.players.map((p, i) => `<li><span>${esc(p)}</span><button type="button" data-rm="${i}" aria-label="${esc(p)} entfernen">×</button></li>`).join('')}</ol>
  </div><div>
    <h2>So wird gespielt</h2>
    <ol class="how">
      ${n < MIN || small(n) ? `<li><b>Gruppe</b>${n < MIN ? 'Alle' : `Alle ${n}`} in einer Gruppe, jeder gegen jeden. ${M.start}, Double Out, 1 Satz, ${legs(M.boGroup)}. 3 Punkte pro Sieg.</li>
      <li><b>Bei Punktgleichheit</b>Platz 2 und 3 spielen gegeneinander um das Finale. Sind auch die Ersten gleich, wird der beste Average Gruppenerster.</li>
      <li><b>Finale</b>Platz 1 gegen Platz 2, ${legs(M.boFinal)}.</li>` : `<li><b>Gruppenphase</b>Zwei ausgeloste Gruppen mit ${Math.ceil(n / 2)} und ${Math.floor(n / 2)} Spielern, jeder gegen jeden. ${M.start}, Double Out, ${legs(M.boGroup)}, 3 Punkte pro Sieg.</li>
      <li><b>Bei Punktgleichheit</b>Platz 2 und 3 spielen gegeneinander um das Halbfinale, ${legs(M.boKo)}. Sind auch die Ersten gleich, wird der beste Average Gruppenerster.</li>
      <li><b>Halbfinale</b>Der Erste jeder Gruppe gegen den Zweiten der anderen, ${legs(M.boKo)}.</li>
      <li><b>Spiel um Platz 3</b>${legs(M.boKo)}.</li>
      <li><b>Finale</b>Es gewinnt, ${legs(M.boFinal)}.</li>`}
    </ol>
    <p class="sum">${n < MIN ? `Es braucht mindestens ${MIN} Spieler.` : `<b>${Plan.build({ ...M, players: draft.players.map((name, i) => ({ id: 'p' + i, name })) }).total} Spiele</b> an ${M.boards} ${M.boards === 1 ? 'Board' : 'Boards'}.${small(n) ? ' Ab 6 Spielern werden zwei Gruppen ausgelost.' : ''}`}</p>
    <button type="button" class="btn go" data-do="start" ${n < MIN ? 'disabled' : ''}>${small(n) ? 'Spielplan auslosen' : 'Gruppen auslosen'}</button>
    ${DB ? '' : '<p class="mut">Der Stand bleibt auf diesem Gerät.</p>'}
${last ? `<p class="sum">Letzter Sieger: <b>${esc(last)}</b></p>` : ''}
  </div></form></div>`;
  $('#pname').value = typed;
  if (foc) document.getElementById(foc)?.focus({ preventScroll: true });
}

function addNames(s) {
  for (let x of s.split(/[,;\n]/)) {
    x = x.trim().slice(0, 24); if (!x) continue;
    if (draft.players.some(p => p.toLowerCase() === x.toLowerCase())) { toast(`${x} ist schon dabei.`); continue; }
    if (draft.players.length >= 32) { toast('Mehr als 32 Spieler gehen nicht.'); break; }
    draft.players.push(x);
  }
}
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

function start() {
  if ($('#pname').value.trim()) { addNames($('#pname').value); $('#pname').value = ''; }
  if (draft.players.length < MIN) return setup();
  openShow();
  const c = code || newCode(), t = { ...modus(draft.players.length), name: 'Dart-Turnier', players: Plan.shuffle(draft.players).map((name, i) => ({ id: 'p' + i, name })), draw: Date.now() };
  if (code) return save('', t);
  store.set('t:' + c, t); store.set('e:' + c, 1); store.set('draft', null);
  if (DB) store.set('p:' + c, { '': t });
  fresh = c; location.hash = c + '.e'; scrollTo(0, 0);
}

/* ---------- Dialoge ---------- */
const dlg = h => { $('#dlg').innerHTML = h; if (!$('#dlg').open) $('#dlg').showModal(); };
function dMatch(id) {
  const m = P.all.find(m => m.id === id); if (!m) return;
  const f = Plan.need(m.bo), b = (a, c) => `<button data-res="${a}:${c}" aria-pressed="${!!m.res && m.res.a === a && m.res.b === c}">${a} : ${c}</button>`;
  if (liveOf(m)) return goCount(id);
  const count = m.res ? '' : `<h2>Wer fängt an?</h2><p class="mut">${esc(m.label)}, Board ${m.board}. Danach zählst du hier jeden Dart mit.</p><div class="who" id="who" data-id="${m.id}" data-pa="${m.a}" data-pb="${m.b}"><button class="btn go" data-first="0">${nm(m.a)}</button><button class="btn go" data-first="1">${nm(m.b)}</button></div>`;
  dlg(`${count}${m.res ? `<h2>Ergebnis ändern</h2><p class="mut">${esc(m.label)}, Board ${m.board}</p>` : '<h3 style="margin-top:26px">Oder nur das Ergebnis eintragen</h3>'}<div class="duo" data-id="${m.id}" data-pa="${m.a}" data-pb="${m.b}"><div><b>${nm(m.a)}</b>${range(0, f - 1).map(l => b(f, l)).join('')}</div><div><b>${nm(m.b)}</b>${range(0, f - 1).map(l => b(l, f)).join('')}</div></div><div class="row">${m.res ? '<button class="btn del" data-do="clear">Ergebnis löschen</button>' : '<span></span>'}<button class="btn" data-do="close">Abbrechen</button></div>`);
}
let tie = null;
function dTie(g) {
  const x = P.groups[g]?.open || P.groups[g]?.ties[0]; if (!x) return;
  tie = { g, ids: [...x.ids].sort(), order: [] }; tieView();
}
function tieView() {
  const { ids, order } = tie;
  dlg(`<h2>Stechen: Wer war ${order.length ? 'der Nächstbeste' : 'am besten'}?</h2><p class="mut">Tippe die Namen vom besten zum schlechtesten Wurf an.</p>${order.length ? `<p style="margin-top:12px">${order.map((id, i) => `${i + 1}. ${nm(id)}`).join(', ')}</p>` : ''}<div class="link">${ids.filter(id => !order.includes(id)).map(id => `<button class="btn" data-rank="${id}">${nm(id)}</button>`).join('')}</div><div class="row"><span></span><button class="btn" data-do="close">Abbrechen</button></div>`);
}
function rank(id) {
  const { g, ids, order } = tie; order.push(id);
  const rest = ids.filter(x => !order.includes(x));
  if (rest.length > 1) return tieView();
  order.push(...rest); $('#dlg').close();
  const now = P.groups[g]?.ties.some(t => [...t.ids].sort().join() === ids.join());
  if (!now) return toast('Die Tabelle hat sich gerade geändert. Bitte neu eintragen.');
  save('/ties/' + g, [...(T.ties[g] || []).filter(o => [...o].sort().join() !== ids.join()), order]);
}
function dShare() {
  const base = location.href.split('#')[0] + '#' + code;
  const l = (t, s, u) => `<div class="link"><h3>${t}</h3><p class="mut">${s}</p><input type="text" readonly value="${esc(u)}" aria-label="${t}"><button class="btn main" data-send="${esc(u)}">Teilen</button></div>`;
  dlg(`<h2>Link teilen</h2>${l('Zum Zuschauen', 'Zeigt Spielplan, Tabellen und Baum live.', base)}${edit ? l('Zum Eintragen', 'Wer diesen Link hat, kann auch Ergebnisse ändern.', base + '.e') : ''}<div class="row"><span></span><button class="btn" data-do="close">Schließen</button></div>`);
}
const dNames = () => dlg(`<h2>Namen ändern</h2><div class="link">${T.players.map((p, i) => `<input type="text" maxlength="24" data-p="${p.id}" value="${esc(p.name)}" aria-label="Spieler ${i + 1}">`).join('')}</div><div class="row"><button class="btn" data-do="close">Abbrechen</button><button class="btn main" data-do="savenames">Speichern</button></div>`);
const dRedraw = () => dlg(`<h2>Neu auslosen?</h2><p style="margin-top:10px">${P.done ? `${P.done === 1 ? 'Das eingetragene Ergebnis wird' : `Alle ${P.done} eingetragenen Ergebnisse werden`} gelöscht. ` : ''}Spieler und Einstellungen bleiben gleich.</p><div class="row"><button class="btn" data-do="close">Abbrechen</button><button class="btn main" data-do="doredraw">Neu auslosen</button></div>`);

let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3500); }

async function send(u) {
  if (navigator.share) { try { await navigator.share({ title: T.name, url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(u); toast('Link kopiert.'); } catch { toast('Bitte den Link im Feld markieren und kopieren.'); }
}

const acts = {
  start, skip: endShow, share: dShare, names: dNames, redraw: dRedraw, close: () => $('#dlg').close(),
  new() { location.hash = ''; scrollTo(0, 0); },
  leave() {
    // Nur geöffnet, nichts geworfen: Das Spiel gilt nicht als angefangen
    const v = liveOf(P.all.find(m => m.id === cnt)); if (v && !v.l.d.length) save('/live/' + cnt, null);
    cnt = null; mult = 'S'; store.set('c:' + code, null); render(); scrollTo(0, 0); },
  voice() {
    voice.on = !voice.on; store.set('say', voice.on ? 1 : 0); render();
    if (voice.on) say('Ansage an.'); else self.speechSynthesis?.cancel();
  },
  undo() {
    const v = liveOf(P.all.find(m => m.id === cnt)); if (!v || !v.l.d.length) return;
    self.speechSynthesis?.cancel();
    mult = 'S'; save('/live/' + cnt, { ...v.l, d: v.l.d.slice(0, -1) });
  },
  finish() {
    const id = cnt, m = P.all.find(m => m.id === id), v = liveOf(m); if (!v || v.st.win === null) return;
    const st = v.st, [a, b] = st.legs, stat = i => ({ p: st.sum[i], d: st.darts[i], h: st.hi[i], x: st.x180[i], f: st.fin[i] }); cnt = null; store.set('c:' + code, null);
    save('/results/' + id, { a, b, pa: m.a, pb: m.b, sa: stat(0), sb: stat(1) }); save('/live/' + id, null);
    scrollTo(0, 0); toast('Ergebnis gespeichert.');
  },
  reset() { dlg(`<h2>Neues Turnier?</h2><p style="margin-top:10px">Alle Ergebnisse werden gelöscht. Danach könnt ihr die Spielerliste ändern und neu auslosen. Eure Links bleiben gleich.</p><div class="row"><button class="btn" data-do="close">Abbrechen</button><button class="btn main" data-do="doreset">Neues Turnier</button></div>`); },
  doreset() {
    const n = T.players.map(p => p.name), w = P.over && P.champ && T.players.find(p => p.id === P.champ).name;
    $('#dlg').close(); save('', { lobby: { on: 1, n, ...(w ? { last: w } : {}) } }); scrollTo(0, 0);
  },
  clear() { save('/results/' + $('.duo').dataset.id, null); $('#dlg').close(); },
  savenames() {
    const v = new Map([...document.querySelectorAll('[data-p]')].map(i => [i.dataset.p, i.value.trim()]));
    // Pro Name einzeln speichern, damit gleichzeitige Änderungen sich nicht überschreiben
    T.players.map(p => ({ ...p })).forEach((p, i) => { const x = v.get(p.id); if (x && x !== p.name) save(`/players/${i}/name`, x); });
    $('#dlg').close();
  },
  doredraw() {
    openShow();
    const names = Plan.shuffle(T.players.map(p => p.name));
    const { results, ties, live, ...rest } = T;
    save('', { ...rest, ...modus(T.players.length), players: names.map((name, i) => ({ id: 'p' + i, name })), draw: Date.now() });
    $('#dlg').close(); scrollTo(0, 0);
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.do) acts[d.do]();
  else if (d.tab) { tab = d.tab; render(); if (scrollY > $('#head').offsetHeight) scrollTo(0, $('#head').offsetHeight); }
  else if (d.m) dMatch(d.m);
  else if (d.tie) dTie(+d.tie);
  else if (d.mine) { store.set('board', +d.mine); only = ''; render(); }
  else if (d.rank) rank(d.rank);
  else if (d.first) startCount(+d.first);
  else if (d.dart) throwDart(+d.dart);
  else if (d.mult) { mult = mult === d.mult ? 'S' : d.mult; render(); }
  else if (d.res) {
    const [a, c] = d.res.split(':').map(Number), x = $('.duo').dataset, m = P.all.find(m => m.id === x.id);
    $('#dlg').close();
    if (!m || m.a !== x.pa || m.b !== x.pb) return toast('Die Paarung hat sich gerade geändert. Bitte neu eintragen.');
    save('/results/' + x.id, { a, b: c, pa: x.pa, pb: x.pb });
  }
  else if (d.rm) { draft.players.splice(+d.rm, 1); keepNames(); }
  else if (d.open) location.hash = d.open;
  else if (d.send) send(d.send);
});
document.addEventListener('submit', e => { e.preventDefault(); addNames($('#pname').value); $('#pname').value = ''; keepNames(); $('#pname').focus(); });
document.addEventListener('change', e => { if (e.target.id === 'only') { only = e.target.value; render(); } });
open();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* z. B. privater Modus */ });
