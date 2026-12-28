const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('dart:' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('dart:' + k) : localStorage.setItem('dart:' + k, JSON.stringify(v)); } catch { /* privater Modus */ } }
};
const DB = DART_DB.replace(/\/+$/, '');

let code = '', edit = false, T = null, P = null, tab = 'plan', only = '', conn = 'off', missing = false;
let pend = {}, es = null, sending = false, draft = null;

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
  const bo = v => [1, 3, 5, 7, 9].includes(v) ? v : 3;
  const players = Object.values(d.players).filter(p => p && /^p\d+$/.test(p.id)).slice(0, 32).map(p => ({ id: p.id, name: String(p.name).slice(0, 24) }));
  if (players.length < 2) return null;
  const L = Plan.limits(players.length), mode = ['gk', 'rr', 'ko'].includes(d.mode) ? d.mode : 'gk', groups = n(d.groups, 1, L.maxG, 1);
  const results = {};
  for (const [k, r] of Object.entries(d.results || {})) if (r && Number.isInteger(r.a) && Number.isInteger(r.b) && r.a !== r.b) results[k] = r;
  const ties = {};
  for (const [g, l] of Object.entries(d.ties || {})) ties[g] = Object.values(l || {}).filter(Array.isArray);
  return { name: String(d.name || 'Dart-Turnier').slice(0, 40), start: n(d.start, 101, 1001, 501), mode, groups, advance: n(d.advance, 1, L.maxAdv(groups), 1), boards: n(d.boards, 1, L.maxBoards, 1), boGroup: bo(d.boGroup), boKo: bo(d.boKo), boFinal: bo(d.boFinal), third: !!d.third, players, results, ties, draw: d.draw || 0 };
}

let raw = null;
function refresh() {
  let d = raw && JSON.parse(JSON.stringify(raw));
  for (const [p, v] of Object.entries(pend)) d = put(d, p, v);
  T = clean(d); P = T && Plan.build(T);
  if (T) { missing = false; store.set('t:' + code, d); }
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
    draft = { ...newDraft(), players: [] }; addNames(names);
    history.replaceState(null, '', location.pathname);
  }
  const [, c, e] = location.hash.match(/^#([a-z0-9]{10,20})(\.e)?$/) || [];
  if (es) es.close();
  es = null; raw = T = P = null; pend = {}; missing = false; code = c || ''; tab = 'plan'; only = '';
  $('#dlg').close();
  if (!code) { draft ||= newDraft(); return render(); }
  draft = null;
  edit = !!e || !!store.get('e:' + code);
  if (edit) store.set('e:' + code, 1);
  raw = store.get('t:' + code); pend = store.get('p:' + code) || {};
  const d = clean(raw);
  if (d) store.set('list', [{ code, name: d.name }, ...(store.get('list') || []).filter(x => x.code !== code)].slice(0, 6));
  if (!raw && !DB) missing = true;
  connect(); refresh(); flush();
}
addEventListener('hashchange', open);

/* ---------- Anzeige ---------- */
const nm = id => esc(T.players.find(p => p.id === id)?.name);
const board = (() => {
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
  return `<svg class="disc" viewBox="-226 -226 452 452" aria-hidden="true"><g font-family="BC,Arial Narrow,sans-serif" font-weight="800" font-size="30" fill="#f2e3c2" text-anchor="middle">${s}</g>${dart(-12, -102, 24, '#f5c518')}${dart(3, -101, -20, '#f5c518')}${dart(-2, -104, 2, '#f5c518')}</svg>`;
})();

function header() {
  const h = $('#head'); h.className = T ? '' : 'big';
  if (!T) { h.innerHTML = `${board}<div class="w"><h1>Dart-Turnier</h1><p>Spieler eintragen, auslosen, loswerfen.</p></div>`; return; }
  const open = Object.keys(pend).length;
  const s = conn === 'local' ? 'Nur auf diesem Gerät' : conn === 'err' ? 'Kein Zugriff auf den Online-Speicher' : open ? 'Wird gesendet, sobald Netz da ist' : conn === 'on' ? 'Live' : 'Verbinde …';
  h.innerHTML = `${board}<div class="w"><h1>${esc(T.name)}</h1><p class="live ${conn === 'on' && !open ? 'on' : ''}"><i></i>${s}</p>${DB ? '<div class="acts"><button class="btn main" data-do="share">Link teilen</button></div>' : ''}</div>`;
}

function matchRow(m) {
  const c = id => !m.res ? '' : m.win === id ? 'win' : 'lose';
  const n = (id, t) => id ? `<span class="n ${c(id)}">${nm(id)}</span>` : `<span class="n tbd">${esc(t)}</span>`;
  const can = edit && m.a && m.b, tag = can ? 'button' : 'div';
  return `<${tag} class="m" ${can ? `data-m="${m.id}"` : ''}><span class="a">${n(m.a, m.ta)}</span><span class="s">${m.res ? `<b>${m.res.a} : ${m.res.b}</b>` : `<small>Board ${m.board}</small>`}<small>${esc(m.label)}</small></span><span>${n(m.b, m.tb)}</span></${tag}>`;
}

function vPlan() {
  let h = '';
  if (P.over && P.champ) h += `<div class="now"><section class="w champ"><h2>Turniersieg</h2><b>${nm(P.champ)}</b><p>Platz 2: ${nm(P.second)}${P.bronze ? `, Platz 3: ${nm(P.bronze)}` : ''}</p></section></div>`;
  const open = P.groups.map((g, i) => [g, i]).filter(([g]) => g.open);
  if (open.length) h += `<div class="now"><section class="w"><h2>Stechen nötig</h2><div class="boards">${open.map(([g, i]) => { const tag = edit ? 'button' : 'div'; return `<${tag} class="board" ${edit ? `data-tie="${i}"` : ''}><span class="t"><span>${g.name}</span><span>Gleichstand</span></span><span class="p">${g.open.ids.map(nm).join(', ')}</span><span class="vs">Jeder wirft einen Dart aufs Bull, der nächste Dart gewinnt.${edit ? ' Tippen zum Eintragen' : ''}</span></${tag}>`; }).join('')}</div></section></div>`;
  if (P.now.length) h += `<div class="now"><section class="w"><h2>Jetzt am Board</h2><div class="boards">${P.now.map(m => {
    const tag = edit ? 'button' : 'div';
    return `<${tag} class="board" ${edit ? `data-m="${m.id}"` : ''}><span class="t"><span>Board ${m.board}</span><span>${esc(m.label)}</span></span><span class="p">${nm(m.a)}</span><span class="vs">gegen</span><span class="p">${nm(m.b)}</span><span class="vs">${T.start}, wer zuerst ${Plan.need(m.bo)} ${Plan.need(m.bo) === 1 ? 'Leg' : 'Legs'} hat${edit ? '. Tippen zum Eintragen' : ''}</span></${tag}>`;
  }).join('')}</div></section></div>`;
  const f = P.all.filter(m => !only || m.a === only || m.b === only), todo = f.filter(m => !m.res), done = f.filter(m => m.res).reverse();
  h += `<div class="w"><section><div class="top"><h2>Spielplan</h2><label for="only" class="mut">Nur Spiele von<select id="only"><option value="">allen</option>${T.players.map(p => `<option value="${p.id}" ${p.id === only ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
  <div class="bar"><i style="width:${P.done / P.total * 100}%"></i></div><p class="mut">${P.done} von ${P.total} Spielen fertig</p>
  <div class="cols">${todo.map(matchRow).join('')}</div></section>${done.length ? `<section><h2>Ergebnisse</h2><div class="cols">${done.map(matchRow).join('')}</div></section>` : ''}</div>`;
  return h;
}

function vTable() {
  return `<div class="w"><section><h2>${T.mode === 'rr' ? 'Tabelle' : 'Gruppen'}</h2><div class="tabs">${P.groups.map(g => `<div>${P.groups.length > 1 ? `<h3>${g.name}</h3>` : ''}<table><thead><tr><th>Platz</th><th>Name</th><th>Spiele</th><th>Legs</th><th>Diff.</th><th>Punkte</th></tr></thead><tbody>${g.rows.map((r, i) => `<tr class="${T.mode === 'gk' && i < T.advance ? 'up' : ''}"><td>${i + 1}</td><td>${nm(r.id)}</td><td>${r.sp}</td><td>${r.lp}:${r.lm}</td><td>${r.lp - r.lm > 0 ? '+' : ''}${r.lp - r.lm}</td><td>${r.s * 3}</td></tr>`).join('')}</tbody></table>${edit && g.ties.length ? `<button class="btn" style="margin-top:12px" data-tie="${P.groups.indexOf(g)}">${g.open ? 'Stechen eintragen' : 'Stechen ändern'}</button>` : ''}</div>`).join('')}</div>
  <p class="mut" style="margin-top:20px">${T.mode === 'gk' ? 'Grün markierte Plätze kommen weiter. ' : ''}3 Punkte pro Sieg. Reihenfolge: Punkte, Leg-Differenz, gewonnene Legs, direkter Vergleich, Stechen.</p></section></div>`;
}

function vTree() {
  const card = m => {
    const l = (id, t, s) => `<span class="${m.res ? (m.win === id ? 'win' : 'lose') : id ? '' : 'tbd'}"><span style="all:unset">${id ? nm(id) : esc(t)}</span>${m.res ? `<b>${s}</b>` : ''}</span>`;
    const can = edit && m.a && m.b && !m.bye, tag = can ? 'button' : 'div';
    return `<${tag} class="k" ${can ? `data-m="${m.id}"` : ''}>${l(m.a, m.ta, m.res?.a)}${l(m.b, m.tb, m.res?.b)}</${tag}>`;
  };
  return `<div class="w"><section><h2>K.-o.-Runde</h2><div class="tree">${P.rounds.map(r => `<div class="col"><h3>${r.name}</h3><div>${r.matches.map(card).join('')}</div></div>`).join('')}</div>${P.third ? `<h3 style="margin:18px 0 10px">Spiel um Platz 3</h3><div style="max-width:320px">${card(P.third)}</div>` : ''}</section></div>`;
}

function render() {
  header();
  const app = $('#app');
  if (!code) return setup();
  if (!T) {
    app.innerHTML = `<div class="w"><section><h2>${missing ? 'Turnier nicht gefunden' : 'Turnier wird geladen …'}</h2><p>${missing ? 'Prüfe, ob der Link vollständig ist.' : conn === 'err' ? 'Der Online-Speicher verweigert den Zugriff. Prüfe die Firebase-Regeln.' : 'Falls das länger dauert, prüfe deine Internetverbindung.'}</p><div class="row"><button class="btn" data-do="new">Neues Turnier</button></div></section></div>`;
    return;
  }
  document.title = T.name;
  const tabs = [['plan', 'Spielplan'], T.mode !== 'ko' && ['table', T.mode === 'rr' ? 'Tabelle' : 'Gruppen'], T.mode !== 'rr' && ['tree', 'K.-o.-Baum']].filter(Boolean);
  if (!tabs.some(t => t[0] === tab)) tab = 'plan';
  const sx = $('.tree')?.scrollLeft, foc = document.activeElement?.id;
  app.innerHTML = `<nav><div class="w" role="tablist">${tabs.map(([k, n]) => `<button role="tab" id="tab-${k}" aria-selected="${k === tab}" data-tab="${k}">${n}</button>`).join('')}</div></nav>${{ plan: vPlan, table: vTable, tree: vTree }[tab]()}
  <footer><div class="w">${edit ? '<button class="btn" data-do="names">Namen ändern</button><button class="btn" data-do="redraw">Neu auslosen</button>' : ''}<button class="btn" data-do="new">Neues Turnier</button></div></footer>`;
  if (sx) $('.tree').scrollLeft = sx;
  if (foc) document.getElementById(foc)?.focus({ preventScroll: true });
}

/* ---------- Turnier anlegen ---------- */
function newDraft() {
  return store.get('draft') || { name: '', players: [], mode: 'gk', start: 501, groups: 2, advance: 2, boards: 1, boGroup: 1, boKo: 5, boFinal: 5, third: true };
}
// Wünsche bleiben im Entwurf stehen; gespielt wird mit dem, was zur Spielerzahl passt
function fit(d) {
  d = { ...d }; const L = Plan.limits(d.players.length || 2);
  d.groups = Math.min(d.groups, L.maxG); d.boards = Math.min(d.boards, L.maxBoards);
  d.advance = Math.max(d.groups === 1 ? 2 : 1, Math.min(d.advance, L.maxAdv(d.groups)));
  return { d, L };
}
const preview = d => Plan.build({ ...d, players: d.players.map((name, i) => ({ id: 'p' + i, name })), results: {} });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const seg = (d, k, opts) => { const o = opts.map(x => Array.isArray(x) ? x : [x, x]); return `<div class="seg" role="group">${o.map(([v, t]) => `<button type="button" id="s-${k}-${v}" data-set="${k}" data-v="${v}" aria-pressed="${String(d[k]) === String(v)}">${t}</button>`).join('')}</div>`; };

function setup() {
  document.title = 'Dart-Turnier';
  const { d, L } = fit(draft), n = d.players.length, foc = document.activeElement?.id, typed = $('#pname')?.value || '';
  store.set('draft', draft);
  const bo = [1, 3, 5, 7].map(b => [b, Plan.need(b)]);
  let sum = 'Mindestens 2 Spieler eintragen.';
  if (n > 1) {
    const p = preview(d);
    const min = p.all.reduce((s, m) => s + [0, 1, 2.5, 4.1, 5.8][Plan.need(m.bo)] * (d.start === 301 ? 4 : 6), 0) / d.boards;
    sum = `<b>${p.total} ${p.total === 1 ? 'Spiel' : 'Spiele'}</b> an ${d.boards} ${d.boards === 1 ? 'Board' : 'Boards'}, grob ${min < 60 ? Math.ceil(min / 10) * 10 + ' Minuten' : (Math.round(min / 30) / 2).toLocaleString('de') + ' Stunden'}.`;
  }
  const list = store.get('list') || [];
  $('#app').innerHTML = `<div class="w"><form id="f" autocomplete="off"><div>
    <h2>Wer spielt mit?</h2>
    <div class="add"><input type="text" id="pname" maxlength="200" placeholder="Name" aria-label="Name des Spielers" enterkeyhint="done"><button class="btn main">Hinzufügen</button></div>
    <p class="mut">Mehrere Namen auf einmal: mit Komma trennen. ${n} von 32.</p>
    <ol id="plist">${d.players.map((p, i) => `<li><span>${esc(p)}</span><button type="button" data-rm="${i}" aria-label="${esc(p)} entfernen">×</button></li>`).join('')}</ol>
    ${list.length ? `<h3>Frühere Turniere</h3><div class="seg">${list.map(x => `<button type="button" data-open="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  </div><div>
    <h2>Wie wird gespielt?</h2>
    <label for="tname">Name des Turniers<input type="text" id="tname" maxlength="40" value="${esc(d.name)}" placeholder="Dart-Turnier"></label>
    <div class="f">Modus${seg(d, 'mode', [['gk', 'Gruppen + K.-o.'], ['rr', 'Jeder gegen jeden'], ['ko', 'Nur K.-o.']])}</div>
    ${d.mode === 'gk' ? `<div class="f">Gruppen${seg(d, 'groups', range(1, L.maxG))}</div>${n > 1 ? `<div class="f">Weiter pro Gruppe${seg(d, 'advance', range(d.groups === 1 ? 2 : 1, L.maxAdv(d.groups)))}</div>` : ''}` : ''}
    <div class="f">Boards${seg(d, 'boards', range(1, L.maxBoards))}</div>
    <div class="f">Startpunkte${seg(d, 'start', [301, 501])}</div>
    ${d.mode !== 'ko' ? `<div class="f">Legs zum Sieg${d.mode === 'gk' ? ' in der Gruppe' : ''}${seg(d, 'boGroup', bo)}</div>` : ''}
    ${d.mode !== 'rr' ? `<div class="f">Legs zum Sieg in der K.-o.-Runde${seg(d, 'boKo', bo)}</div><div class="f">Legs zum Sieg im Finale${seg(d, 'boFinal', bo)}</div><div class="f">Spiel um Platz 3${seg(d, 'third', [[true, 'Ja'], [false, 'Nein']])}</div>` : ''}
    <p class="sum">${sum}</p>
    <button type="button" class="btn go" data-do="start" ${n < 2 ? 'disabled' : ''}>Auslosen und starten</button>
    ${DB ? '' : '<p class="mut">Der Online-Speicher ist noch nicht eingerichtet. Bis dahin bleibt der Stand nur auf diesem Gerät.</p>'}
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
  const c = newCode(), t = { ...fit(draft).d, name: draft.name.trim() || 'Dart-Turnier', players: Plan.shuffle(draft.players).map((name, i) => ({ id: 'p' + i, name })), draw: Date.now() };
  store.set('t:' + c, t); store.set('e:' + c, 1); store.set('draft', null);
  if (DB) store.set('p:' + c, { '': t });
  location.hash = c + '.e'; scrollTo(0, 0);
}

/* ---------- Dialoge ---------- */
const dlg = h => { $('#dlg').innerHTML = h; if (!$('#dlg').open) $('#dlg').showModal(); };
function dMatch(id) {
  const m = P.all.find(m => m.id === id); if (!m) return;
  const f = Plan.need(m.bo), b = (a, c) => `<button data-res="${a}:${c}" aria-pressed="${!!m.res && m.res.a === a && m.res.b === c}">${a} : ${c}</button>`;
  dlg(`<h2>Wer hat gewonnen?</h2><p class="mut">${esc(m.label)}, Board ${m.board}</p><div class="duo" data-id="${m.id}" data-pa="${m.a}" data-pb="${m.b}"><div><b>${nm(m.a)}</b>${range(0, f - 1).map(l => b(f, l)).join('')}</div><div><b>${nm(m.b)}</b>${range(0, f - 1).map(l => b(l, f)).join('')}</div></div><div class="row">${m.res ? '<button class="btn del" data-do="clear">Ergebnis löschen</button>' : '<span></span>'}<button class="btn" data-do="close">Abbrechen</button></div>`);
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
  start, share: dShare, names: dNames, redraw: dRedraw, close: () => $('#dlg').close(),
  new() { location.hash = ''; scrollTo(0, 0); },
  clear() { save('/results/' + $('.duo').dataset.id, null); $('#dlg').close(); },
  savenames() {
    const v = new Map([...document.querySelectorAll('[data-p]')].map(i => [i.dataset.p, i.value.trim()]));
    // Pro Name einzeln speichern, damit gleichzeitige Änderungen sich nicht überschreiben
    T.players.map(p => ({ ...p })).forEach((p, i) => { const x = v.get(p.id); if (x && x !== p.name) save(`/players/${i}/name`, x); });
    $('#dlg').close();
  },
  doredraw() {
    const names = Plan.shuffle(T.players.map(p => p.name));
    const { results, ties, ...rest } = T;
    save('', { ...rest, players: names.map((name, i) => ({ id: 'p' + i, name })), draw: Date.now() });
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
  else if (d.rank) rank(d.rank);
  else if (d.res) {
    const [a, c] = d.res.split(':').map(Number), x = $('.duo').dataset, m = P.all.find(m => m.id === x.id);
    $('#dlg').close();
    if (!m || m.a !== x.pa || m.b !== x.pb) return toast('Die Paarung hat sich gerade geändert. Bitte neu eintragen.');
    save('/results/' + x.id, { a, b: c, pa: x.pa, pb: x.pb });
  }
  else if (d.set) { draft[d.set] = d.v === 'true' ? true : d.v === 'false' ? false : isNaN(d.v) ? d.v : +d.v; setup(); }
  else if (d.rm) { draft.players.splice(+d.rm, 1); setup(); }
  else if (d.open) location.hash = d.open;
  else if (d.send) send(d.send);
});
document.addEventListener('submit', e => { e.preventDefault(); addNames($('#pname').value); $('#pname').value = ''; setup(); $('#pname').focus(); });
document.addEventListener('input', e => { if (e.target.id === 'tname') { draft.name = e.target.value; store.set('draft', draft); } });
document.addEventListener('change', e => { if (e.target.id === 'only') { only = e.target.value; render(); } });
open();
