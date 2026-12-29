// Coach: passt Workouts an Spiele und Mannschaftstraining im Kalender an (Fußball, Flügelspieler).
// Leitidee: frisch ins Spiel, Sprintreiz nur ausgeruht, Beine und Nordics weit weg vom Spieltag. Schreibt nie von selbst in den Kalender.
const LEGS = ['sprungk', 'bulg', 'pistol', 'hip', 'waden'], NORD = ['nordic', 'nordic6'], FAST = ['antritt', 'flieg', 'pendel', 'steig'], UPPER = ['klimm', 'liege', 'knie', 'pike', 'dips'];
const OFF = /abgesagt|fällt aus|faellt aus|entfällt|abgebrochen/i;
const isMatch = e => { const t = cleanTitle(e.title); return !OFF.test(t) && !/tag (nach|vor)|auslaufen|regeneration|schauen|zuschauen|fahrtspiel|spieleabend|spielplan/i.test(t) && /testspiel|rückrundenauftakt|\bspiel\b|heimspiel|auswärtsspiel|pokalspiel|ligaspiel|punktspiel|nachholspiel|turnier|derby/i.test(t); };
const isTeam = e => ruleFor(e) === 'VEREIN' && !isMatch(e) && !OFF.test(e.title);
function dayLoad(d) {
  const ev = eventsOn(d), team = ev.filter(isTeam), power = team.filter(e => /kraft/i.test(e.title));
  return { match: ev.some(isMatch), field: team.length > power.length, power: power.length > 0 };
}
function context(day) {
  const L = {}; for (let i = -3; i <= 3; i++) L[i] = dayLoad(addDays(day, i));
  return { L, to: [0, 1, 2, 3].find(i => L[i].match), ago: [1, 2].find(i => L[-i].match), week: Object.values(L).filter(x => x.match || x.field).length };
}
// Was an einem Tag wirklich hart trainiert wurde, laut Verlauf. Locker laufen und Prävention zählen nicht.
function trainedOn(d) {
  const g = new Set();
  for (const l of S.log) {
    if (ymd(l.date) !== d) continue;
    const n = {}, ints = (S.workouts[l.wid]?.blocks || []).filter(b => b.t === 'int').map(b => b.name);
    for (const it of l.items) {
      const k = it.ex && it.ex !== 'steig' ? groupOf({ t: 'set', ex: it.ex }) : it.hard || (it.txt && ints.some(x => it.txt.startsWith(x))) ? 'fast' : null;
      if (k) n[k] = (n[k] || 0) + (it.ex ? it.vals.length : 3);
    }
    for (const k of ['fast', 'leg', 'up']) if (n[k] >= 3 || (l.partial && n[k])) g.add(k);
  }
  return g;
}
// Faktor je Bereich: 1 = voll, 0 = fällt weg
function factors(day) {
  const { L, to, ago, week } = context(day), f = { leg: 1, nord: 1, fast: 1, up: 1 }, why = []; let easy = 0;
  const low = (o, w) => { for (const k in o) f[k] = Math.min(f[k], o[k]); why.push([w, o]); };
  if (to === 0) low({ leg: 0, nord: 0, fast: 0, up: 0 }, 'Heute ist Spieltag');
  else {
    if (to === 1) { low({ leg: 0, nord: 0, fast: 0, up: .5 }, 'Morgen ist Spiel'); easy = 1; }
    if (to === 2) low({ leg: .4, nord: 0, fast: .5, up: .75 }, 'In 2 Tagen ist Spiel');
    if (ago === 1) { low({ leg: 0, nord: 0, fast: 0, up: .75 }, 'Gestern war Spiel'); easy = easy || 2; }
    if (ago === 2) low({ leg: .67, nord: .67 }, 'Vor 2 Tagen war Spiel');
    if (L[0].field) { low({ leg: .67, nord: .67, fast: 0, up: .75 }, 'Heute ist Mannschaftstraining'); easy = 0; }
    if (L[0].power) low({ leg: 0, up: .5 }, 'Heute ist Krafttraining im Verein');
    if (L[-1].field) low({ leg: .67, fast: .67 }, 'Gestern war Mannschaftstraining');
    if (L[-1].power) low({ leg: .67 }, 'Gestern war Krafttraining im Verein');
    if (L[1].field) low({ leg: .67, nord: .67 }, 'Morgen ist Mannschaftstraining');
    const y = trainedOn(addDays(day, -1)), yy = trainedOn(addDays(day, -2));
    if (y.has('leg')) low({ leg: .5, fast: .67 }, 'Gestern hast du Beine trainiert');
    if (y.has('up')) low({ up: .67 }, 'Gestern hast du Oberkörper trainiert');
    if (y.has('fast') && yy.has('fast')) low({ fast: .67, leg: .67 }, 'Du bist zwei Tage am Stück schnell gelaufen');
    if (S.feel?.date === day) low(S.feel.f, S.feel.label);
    if (deloadOn(day)) low({ leg: .67, nord: .67, up: .67 }, 'Entlastungswoche nach drei vollen Wochen');
    if (week >= 4) low({ fast: .67, up: .75 }, 'Volle Woche mit dem Verein');
  }
  return { f, why, easy, to, calm: to <= 2 || ago === 1 || S.feel?.date === day }; // nur rund ums Spiel nicht steigern
}
const groupOf = st => st.t !== 'set' ? 'fast' : LEGS.includes(st.ex) ? 'leg' : NORD.includes(st.ex) ? 'nord' : FAST.includes(st.ex) ? 'fast' : UPPER.includes(st.ex) ? 'up' : null;
const GNAME = { leg: 'Beine', nord: 'Nordics', fast: 'Sprints und Läufe', up: 'Oberkörper' };
function coachPlan(wid, ev) {
  const base = buildSteps(wid, ev), none = { steps: base, chg: [], why: [] };
  if (!S.set.coach || REST.includes(wid)) return none; // ist schon Erholung
  const day = ev ? (ev.allDay ? ev.start : ymd(ev.start)) : ymd(Date.now()), { f, why, easy, to, calm } = factors(day);
  if (to !== 0 && focus(wid)[0] !== 'up' && focus(wid).includes('up') && trainedOn(addDays(day, -1)).has('up')) { f.up = 0; why.push(['Gestern hast du Oberkörper trainiert', { up: 0 }]); }
  if (!why.length) return none;
  const cut = (n, k) => k === 0 ? 0 : Math.max(1, Math.floor(n * k + .01)), chg = new Map(), used = new Set();
  const note = (g, a, b) => { used.add(g); if (!chg.has(g)) chg.set(g, []); const t = b ? `${b} statt ${a} Sätze` : 'fällt heute weg'; if (!chg.get(g).includes(t)) chg.get(g).push(t); };
  let steps = [];
  for (const st of base) {
    const g = groupOf(st), k = g ? f[g] : to === 0 ? 0 : 1;
    if (st.t === 'time') { if (f.fast > 0) steps.push(st); else note('fast', 1, 0); continue; }
    if (st.t === 'int') {
      const n = cut(st.sets, k); if (!n) { note(g, st.sets, 0); continue; }
      if (st.sets === 1 && k < 1) { const r = Math.max(2, Math.floor(st.rounds * k)); used.add(g); chg.set(g, [`${r} statt ${st.rounds} Runden`]); steps.push({ ...st, rounds: r }); }
      else { if (n < st.sets) note(g, st.sets, n); steps.push({ ...st, sets: n }); }
      continue;
    }
    const n = cut(st.n, k); if (n < st.n && g) note(g, st.n, n);
    if (st.r < n) steps.push(n < st.n ? { ...st, n, red: true } : st);
  }
  // Letzte Übung einer Supersatz-Runde trägt die Pause. Fällt sie weg, übernimmt die davor.
  steps.forEach((s, i) => { if (s.group) { const o = s.group.filter(x => steps.some(y => y.t === 'set' && y.ex === x && y.gl === s.gl)); s.group = o.length > 1 ? o : null; } });
  const runs = base.some(s => groupOf(s) === 'fast');
  if (runs && f.fast === 0 && easy) {
    const lauf = { t: 'time', name: 'Lockerer Lauf', s: easy === 1 ? 600 : 1200 };
    steps = [lauf, ...(easy === 1 ? [0, 1, 2].map(r => ({ t: 'set', ex: 'steig', r, n: 3, rest: 60, group: null, gl: '', red: true })) : []), ...steps];
    chg.set('fast', [easy === 1 ? 'nur 10 min locker und 3 Steigerungen, damit du morgen spritzig bist' : 'nur 20 min locker auslaufen']);
  }
  const reasons = [...new Set(why.filter(([, o]) => Object.keys(o).some(g => used.has(g) && o[g] < 1)).map(([w]) => w))];
  return chg.size ? { steps, chg: [...chg].map(([g, t]) => [GNAME[g], t.join(', ')]), why: reasons.length ? reasons : [why[0][0]], calm, to } : none;
}
function coachSheet(wid, id) {
  const c = coachPlan(wid, S.events[id]), a = `data-w="${esc(wid)}" data-id="${esc(id || '')}"`;
  return `${shHead(c.steps.length ? 'Coach: angepasst' : 'Coach: heute auslassen')}<p class="cwhy">${c.why.map(esc).join(' · ')}</p>
  <ul class="cchg">${c.chg.map(([g, t]) => `<li><b>${g}</b><span>${esc(t)}</span></li>`).join('')}</ul>
  <p class="hint">${c.to === 0 ? 'Deine Kraft gehört heute dem Spiel. Wärm dich gut auf und trink genug.' : c.steps.length ? 'So bleibst du für Antritte und Sprints frisch. ' + (c.calm ? 'Ziele werden heute nicht gesteigert.' : 'Deine Ziele pro Satz steigen trotzdem weiter.') : 'Sprints und Läufe hast du heute schon im Training. Mehr macht dich nur müde.'}</p>
  <div class="col">${c.steps.length ? `<button class="cta" data-a="startGo" data-m="1" ${a}>${icon('play')}Angepasst starten</button>` : '<button class="cta" data-a="close">Alles klar</button>'}
  <button class="soft wide" data-a="startGo" data-m="" ${a}>Trotzdem nach Originalplan</button></div>`;
}
const has = (wid, list) => !!S.workouts[wid] && buildSteps(wid).some(s => list.includes(s.ex));
// Was fehlt in den nächsten 7 Tagen, und welcher freie Tag passt dafür?
function weekCoach() {
  if (sickNow()) return { text: 'Du hast dich krank gemeldet oder Schmerzen. Erhol dich erst, bevor du wieder voll trainierst.', tips: [] };
  const today = ymd(Date.now()), days = Array.from({ length: 7 }, (_, i) => addDays(today, i)), w = (list, from = 0) => days.slice(from).some(d => eventsOn(d).some(e => has(ruleFor(e), list)));
  const loads = days.map(dayLoad), m = loads.findIndex(l => l.match), team = loads.filter(l => l.field || l.power).length;
  const free = days.map((d, i) => i).filter(i => !eventsOn(days[i]).some(e => ruleFor(e) || isMatch(e)));
  const recent = list => S.log.some(l => Date.now() - l.date < 3 * DAY && l.items.some(i => list.includes(i.ex)));
  const text = m === 0 ? 'Heute ist Spiel. Alles andere kann warten.' : m > 0 ? `Spiel am ${fmtDay(days[m], { weekday: 'long' })}. Harte Beine und Sprints gehören an den Wochenanfang, davor zählt Frische.` : team ? `${team}× Vereinstraining, kein Spiel. Gute Woche, um Kraft und Tempo aufzubauen.` : 'Keine Vereinstermine. Sprints und Kraft kommen aus deinem eigenen Plan.';
  const tips = [];
  if (free.length >= 2) { // mindestens ein Tag bleibt frei
    const ok = free.map(i => ({ i, f: factors(days[i]).f })).filter(x => !(x.i === 0 && new Date().getHours() >= 18));
    if (!w(UPPER) && !recent(UPPER)) { const b = ok.filter(x => x.f.up >= .75).sort((a, c) => (c.f.nord - a.f.nord) || (c.f.up - a.f.up) || a.i - c.i)[0]; if (b) tips.push({ d: days[b.i], title: 'Calisthenics Oberkörper + Prävention', why: 'Oberkörper fehlt diese Woche. Hilft dir in Zweikämpfen und beim Ballabschirmen.' }); }
    else if (!w(NORD) && !recent(NORD)) { const b = ok.filter(x => x.f.nord >= .67).sort((a, c) => c.f.nord - a.f.nord || a.i - c.i)[0]; if (b) tips.push({ d: days[b.i], title: 'Auslaufen + Prävention', why: 'Nordics fehlen diese Woche. Sie schützen deinen hinteren Oberschenkel bei Sprints.' }); }
  }
  return { text, tips };
}
function coachCard() {
  if (!S.set.coach || (!S.set.connected && !S.set.demo)) return '';
  const { text, tips } = weekCoach();
  return `<section class="coach"><h2>${icon('goal')}Coach</h2><p>${esc(text)}</p>${tips.map(t => `<div><span><b>${fmtDay(t.d, { weekday: 'long' })}: ${esc(t.title)}</b>${esc(t.why)}</span><button class="go" data-a="coachAdd" data-d="${t.d}" data-t="${esc(t.title)}">${icon('plus')}Eintragen</button></div>`).join('')}</section>`;
}

// ---- Workout fällt aus: Grund merken und den Rest der Woche neu ordnen ----
const REASONS = ['Keine Zeit', 'Einkaufen', 'Müde', 'Schmerzen', 'Krank'];
const reasonKind = t => { const s = sense(t); return s.sick ? 'krank' : s.pain || s.alarm ? 'weh' : s.tired || s.sore ? 'muede' : 'zeit'; };
const evDay = e => e.allDay ? e.start : ymd(e.start);
// Worum es im Workout geht. Nordics zählen nur, wenn sonst nichts drin ist.
function focus(wid) {
  if (wid === 'I') return ['easy'];
  if (wid === 'J') return ['mob'];
  const st = buildSteps(wid), g = new Set(st.filter(s => s.t !== 'time').map(groupOf)), out = ['fast', 'leg', 'up'].filter(x => g.has(x));
  return out.length ? out : [g.has('nord') ? 'nord' : 'fast'];
}
const FNAME = { fast: 'Laufen', leg: 'Beine', up: 'Oberkörper', nord: 'Prävention', easy: 'Lockeres Laufen', mob: 'Mobility' };
let planned = null; // Training, das gleich eingetragen wird: beim Umplanen schon mitrechnen
const ownOn = (d, id) => [...eventsOn(d), ...(planned && evDay(planned) === d ? [planned] : [])].filter(e => e.id !== id && !isDone(e) && isWorkout(ruleFor(e)));
// Freie Uhrzeit möglichst nah an der ursprünglichen
function slotOn(d, e) {
  if (e.allDay) return { start: d, end: addDays(d, Math.round((fromYmd(e.end) - fromYmd(e.start)) / DAY)) };
  const o = new Date(e.start), len = e.end - e.start, busy = eventsOn(d).filter(x => !x.allDay && x.id !== e.id && !isDone(x)), t = (h, m) => { const x = fromYmd(d); x.setHours(h, m); return x.getTime(); };
  const want = t(o.getHours(), o.getMinutes()), last = Math.max(want, t(21, 30) - len), all = [want]; for (let h = 8; h < 22; h++) all.push(t(h, 0), t(h, 30));
  const s = all.filter(s => s <= last && !busy.some(b => s < b.end + 15 * 6e4 && b.start < s + len + 15 * 6e4)).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
  return s ? { start: s, end: s + len } : null;
}
function skipPlan(id, why) {
  const e = S.events[id], wid = ruleFor(e), f = focus(wid), kind = reasonKind(why || ''), today = ymd(Date.now()), day0 = evDay(e), base = day0 > today ? day0 : today, name = f.map(g => FNAME[g]).join(' und ');
  if (kind === 'krank') return { kind, opts: [], best: null, text: 'Werd erst gesund. Nachholen bringt jetzt nichts, dein Körper braucht die Kraft.' };
  if (kind === 'weh') return { kind, opts: [], best: null, text: 'Mit Schmerzen wird nichts nachgeholt. Sag deinem Trainer Bescheid und lass es anschauen, wenn es nicht besser wird.' };
  const span = Array.from({ length: 7 }, (_, i) => addDays(base, i)), free = span.filter(d => d !== day0 && !eventsOn(d).some(x => x.id !== id && (ruleFor(x) || isMatch(x)))), opts = [];
  for (let i = kind === 'muede' ? 2 : 1; i <= 6; i++) {
    const d = addDays(base, i), own = ownOn(d, id), L = dayLoad(d), fac = factors(d).f, avg = f.reduce((s, g) => s + (fac[g] ?? 1), 0) / f.length;
    if (L.match || avg < .6 || own.length > 1 || eventsOn(d).some(x => ruleFor(x) === 'TEST') || own.some(x => focus(ruleFor(x)).some(g => f.includes(g)))) continue;
    const slot = slotOn(d, e); if (!slot) continue;
    const near = [-1, 1].some(n => ownOn(addDays(d, n), id).some(x => focus(ruleFor(x)).some(g => f.includes(g)))), lastFree = free.length <= 1 && free.includes(d);
    opts.push({ d, ...slot, own: own.length, score: avg - own.length * .35 - (L.field || L.power ? .2 : 0) - (near ? .25 : 0) - (lastFree ? .5 : 0) - i * .04 });
  }
  const top = [...opts].sort((a, b) => b.score - a.score)[0], cover = f.map(g => [1, 2, 3].map(i => addDays(base, i)).find(d => ownOn(d, id).some(x => focus(ruleFor(x)).includes(g))));
  if (cover.every(Boolean)) { const days = [...new Set(cover)].sort().map(d => fmtDay(d, { weekday: 'long' })); return { kind, opts, best: null, text: `${name} kommt ${days.length > 1 ? 'am ' + days.join(' und ') : 'am ' + days[0]} sowieso dran. Du musst nichts nachholen.` }; }
  if (!top || top.score < .35) return { kind, opts, best: null, text: 'Die nächsten Tage sind schon voll. Streichen ist besser als quetschen, sonst fehlt dir die Erholung.' };
  return { kind, opts, best: top.d, text: `${name} ${kind === 'muede' ? 'holst du ausgeruht nach' : 'holst du nach'}: ${fmtDay(top.d, { weekday: 'long' })} passt am besten${top.own ? ', zusätzlich zu dem, was da schon steht' : ', da ist noch Platz'}.` };
}
let skipping = null; // { id, why, to } – to: undefined = Vorschlag, '' = streichen
const skipTo = p => skipping.to !== undefined && (skipping.to === '' || p.opts.some(o => o.d === skipping.to)) ? skipping.to : p.best || '';
function skipBody() {
  if (!skipping.why.trim()) return '<p class="hint">Sag kurz warum, dann plane ich die Woche um.</p>';
  const p = skipPlan(skipping.id, skipping.why), to = skipTo(p);
  return `<section class="coach"><h2>${icon('goal')}So plane ich um</h2><p>${esc(p.text)}</p></section>
  ${p.opts.length ? `<label class="fld">Nachholen<select data-c="skipTo"><option value="">Nicht nachholen</option>${p.opts.map(o => `<option value="${o.d}" ${o.d === to ? 'selected' : ''}>${fmtDay(o.d, { weekday: 'long', day: 'numeric', month: 'short' })}${typeof o.start === 'number' ? ', ' + hm(o.start) : ''}${o.d === p.best ? ' (Vorschlag)' : ''}</option>`).join('')}</select></label>` : ''}
  <button class="cta" data-a="skipGo">${icon(to ? 'arrow-right' : 'trash-2')}${to ? `Auf ${fmtDay(to, { weekday: 'long' })} legen` : 'Aus dem Kalender löschen'}</button>${evDay(S.events[skipping.id]) === ymd(Date.now()) && !['krank', 'weh'].includes(p.kind) ? `<button class="soft wide" data-a="skipFeel">${icon('footprints')}Lieber heute was Lockeres</button>` : ''}`;
}
const skipSheet = () => `${shHead('Fällt aus')}<p class="cwhy">${esc(cleanTitle(S.events[skipping.id]?.title || ''))}</p>
  <div class="chips">${REASONS.map(r => `<button data-a="skipWhy" data-t="${r}" aria-pressed="${skipping.why === r}">${r}</button>`).join('')}</div>
  <label class="fld">Oder eigener Grund<input id="skwhy" autocomplete="off" placeholder="z. B. Geburtstag" value="${esc(REASONS.includes(skipping.why) ? '' : skipping.why)}"></label>
  <div id="skplan">${skipBody()}</div>`;
const paintSkip = () => { const el = document.getElementById('skplan'); if (el) el.innerHTML = skipBody(); document.querySelectorAll('.chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === skipping.why)); };
function doSkip() {
  const { id, why } = skipping, e = S.events[id]; if (!e) return null;
  const p = skipPlan(id, why), to = skipTo(p), o = p.opts.find(x => x.d === to), old = { start: e.start, end: e.end };
  const rec = { id, date: evDay(e), title: cleanTitle(e.title), why: why.trim(), kind: p.kind, to: to || null, from: S.skips.find(s => s.id === id)?.from ?? e.start, at: Date.now() };
  S.skips.push(rec); S.skips = S.skips.slice(-60); save('skips'); let back;
  if (o) { change({ op: 'move', id, allDay: e.allDay, start: o.start, end: o.end }); back = () => change({ op: 'move', id, allDay: e.allDay, ...old }); } else back = removeEvent(id);
  return { text: o ? `Verschoben auf ${fmtDay(to, { weekday: 'long' })}${e.allDay ? '' : ', ' + hm(o.start)}` : wait('Workout gelöscht'), undo: () => { S.skips = S.skips.filter(s => s !== rec); save('skips'); back(); } };
}
const sickNow = () => S.skips.some(s => (s.kind === 'krank' || s.kind === 'weh') && Date.now() - s.at < 3 * DAY);
const skipList = () => S.skips.length ? `<section class="sk"><h2>Ausgefallen</h2><ul>${[...S.skips].reverse().slice(0, 15).map(s => `<li><b>${esc(s.title)}</b><span>${fmtDay(s.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${esc(s.why)} · ${s.to ? 'verschoben auf ' + fmtDay(s.to, { weekday: 'short', day: 'numeric', month: 'short' }) : 'gestrichen'}</span></li>`).join('')}</ul></section>` : '';

// ---- Welches Training passt heute? Gerechnet aus den letzten 14 Tagen, dem Kalender und dem, was ansteht ----
const TMIN = { A: 45, B: 75, C: 50, D: 75, E: 60, F: 35, G: 55 };
function lastHard() {
  const today = ymd(Date.now()), out = {}, add = (g, n, what) => { if (!out[g]) out[g] = { n, what }; };
  for (let n = 0; n < 14; n++) {
    const d = addDays(today, -n), done = trainedOn(d);
    for (const g of done) add(g, n, FNAME[g]);
    const evs = eventsOn(d);
    for (const e of evs) if (isDone(e) && isWorkout(ruleFor(e)) && !S.log.some(l => l.evId === e.id || ymd(l.date) === d)) for (const g of ruleFor(e) === 'G' ? [] : focus(ruleFor(e))) if (['fast', 'leg', 'up'].includes(g)) add(g, n, FNAME[g]);
    if (n > 0) { const L = dayLoad(d); if (L.match) { add('fast', n, 'Spiel'); add('leg', n, 'Spiel'); } if (L.field) { add('fast', n, 'Mannschaftstraining'); add('leg', n, 'Mannschaftstraining'); } if (L.power) add('leg', n, 'Krafttraining im Verein'); }
  }
  return out;
}
const ago = n => n === 0 ? 'heute' : n === 1 ? 'gestern' : n === 2 ? 'vorgestern' : `vor ${n} Tagen`;
function recap(H = lastHard()) {
  const days = {}; for (const { n, what } of Object.values(H)) if (n <= 7) (days[n] ||= new Set()).add(what);
  const t = Object.keys(days).map(Number).sort((a, b) => a - b).slice(0, 2).map(n => `${ago(n)} ${[...days[n]].join(' und ')}`).join(', ');
  return t ? `Zuletzt: ${t}.` : 'In den letzten Tagen steht nichts Hartes im Verlauf.';
}
const fresh2 = (H, g) => !H[g] || H[g].n >= 2; // mindestens ein Tag Pause dazwischen
const titleFor = wid => S.rules.map(r => r.q).find(q => q && ruleFor({ title: q }) === wid) || S.workouts[wid].name;
function bestToday(block = []) {
  const today = ymd(Date.now()), H = lastHard(), { f, to } = factors(today), tom = addDays(today, 1), next = ownOn(tom).flatMap(e => focus(ruleFor(e))), test = eventsOn(tom).some(e => ruleFor(e) === 'TEST');
  const row = Array.from({ length: 6 }, (_, i) => addDays(today, -i - 1)).filter(d => trainedOn(d).size || dayLoad(d).field || dayLoad(d).power || dayLoad(d).match).length;
  if (to != null && to <= 1) return { why: to ? 'Morgen ist Spiel, da zählt Frische.' : 'Heute ist Spiel.' };
  if (row >= 6) return { why: 'Du hast sechs Tage am Stück trainiert. Heute ist Erholung das beste Training.' };
  const list = Object.keys(TMIN).filter(w => S.workouts[w]).map(wid => {
    const gs = focus(wid), main = wid === 'G' ? 'run' : gs[0], since = w => { const l = S.log.find(l => l.wid === w); return l ? Math.min(14, (Date.now() - l.date) / DAY) : 14; };
    if (block.some(g => gs.includes(g)) || (main !== 'run' && (!fresh2(H, main) || f[main] < .67)) || !(main in f || main === 'run')) return null;
    if (gs.includes('up') && main !== 'up' && !fresh2(H, 'up') && wid === 'D') return null;
    if ((main === 'fast' && !fresh2(H, 'leg')) || (main === 'leg' && !fresh2(H, 'fast'))) return null; // Sprints und schwere Beine nie direkt hintereinander
    if (main === 'run' && f.fast === 0) return null;
    if (test && main !== 'up') return null;
    const days = Math.min(8, H[main]?.n ?? 8);
    let sc = main === 'run' ? -1 : // Dauerlauf nur, wenn sonst nichts passt
      days / 8 + { fast: .1, leg: .05, up: 0 }[main];
    if (next.includes(main)) sc -= .35;
    const noUp = gs.includes('up') && main !== 'up' && !fresh2(H, 'up'); if (noUp) sc -= .15;
    return { wid, main, noUp, days, sc: sc + since(wid) / 14 * .2 };
  }).filter(Boolean).sort((a, b) => b.sc - a.sc);
  const b = list[0]; if (!b) return { why: 'Deine Muskeln brauchen heute noch Erholung.' };
  const why = b.main === 'run' ? 'Für hartes Training ist es noch zu früh, ein ruhiger Dauerlauf passt.' : { fast: 'Deine Beine sind frisch, das ist der richtige Moment für Tempo. Davon lebst du als Flügelspieler.', leg: 'Beine sind wieder dran. Daraus kommt dein Antritt.', up: 'Oberkörper ist wieder dran, und deine Beine können sich erholen.' }[b.main];
  return { wid: b.wid, main: b.main, why, title: titleFor(b.wid), name: b.noUp ? 'Beine explosiv, ohne Oberkörper' : S.workouts[b.wid].name, min: b.noUp ? 45 : TMIN[b.wid] };
}
