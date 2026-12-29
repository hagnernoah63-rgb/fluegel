// Workout-Ablauf: Schritte bauen, Timer, Töne, Abschluss
let audio = null, wake = null;
function unlockAudio() {
  try {
    if (!audio) { if (navigator.audioSession) navigator.audioSession.type = 'transient'; audio = new (window.AudioContext || window.webkitAudioContext)(); }
    if (audio.state !== 'running') audio.resume();
  } catch {}
}
function tone(f, len = .12, delay = 0, vol = .35) {
  if (!S.set.sound || !audio) return;
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = f; o.type = 'triangle';
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + .02);
}
// Signale fürs Laufen: laut, lang und klar verschieden, damit man sie mit Kopfhörern und Musik erkennt
let limiter = null;
function horn(f, len, delay = 0, vol = .6) {
  if (!S.set.sound || !audio) return;
  if (!limiter) { limiter = audio.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.connect(audio.destination); }
  const t = audio.currentTime + delay, g = audio.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.setValueAtTime(vol, t + len - .05); g.gain.linearRampToValueAtTime(0, t + len);
  g.connect(limiter);
  for (const [k, type] of [[1, 'square'], [1.5, 'triangle']]) { const o = audio.createOscillator(); o.type = type; o.frequency.value = f * k; o.connect(g); o.start(t); o.stop(t + len + .02); }
}
let sayT;
function say(text, wait = 0) {
  if (!S.set.sound || !S.set.voice || !('speechSynthesis' in window)) return;
  clearTimeout(sayT);
  const go = () => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 1.05; const v = speechSynthesis.getVoices().find(v => v.lang?.startsWith('de')); if (v) u.voice = v; speechSynthesis.speak(u); } catch {} };
  wait ? sayT = setTimeout(go, wait) : go();
}
const hush = () => { clearTimeout(sayT); try { speechSynthesis.cancel(); } catch {} };
const spoken = s => s >= 60 ? `${s % 60 ? num(s / 60) : s / 60} ${s === 60 ? 'Minute' : 'Minuten'}` : `${s} Sekunden`;
const run = {
  go() { horn(1050, .16); horn(1050, .16, .24); horn(1575, .85, .48, .7); vibe([150, 80, 150, 80, 600]); }, // hoch: Vollgas
  rest() { horn(520, .5); horn(347, .9, .55); vibe([500, 150, 500]); }, // tief: locker
  count() { horn(840, .18, 0, .5); vibe(80); },
  soon() { horn(700, .12, 0, .4); horn(700, .12, .2, .4); },
  end() { [784, 1047, 1319].forEach((f, i) => horn(f, .25, i * .28)); horn(1568, 1, .84, .7); vibe([200, 100, 200, 100, 800]); },
};
const quiet = { go() { vibe([150, 80, 150, 80, 600]); }, rest() { vibe([500, 150, 500]); }, count() { vibe(80); }, soon() {}, end() { vibe([200, 100, 200, 100, 800]); } }; // die Tonspur spielt schon
const isRun = st => !!st && (st.t !== 'set' || FAST.includes(st.ex));
function sayPhase(P, st) {
  if (bgLive()) return;
  if (P.k === 'work') { const last = P.r === st.rounds && P.s1 === st.sets; say(P.r ? (last ? 'Los! Letzter!' : `Los! ${P.r} von ${st.rounds}`) : P.l, 1400); }
  else if (P.k === 'rest') say(`${P.l}, ${spoken(P.s)}`, 1500);
}
const vibe = p => { if (S.set.vibe) try { navigator.vibrate?.(p); } catch {} };
const fx = {
  tick() { tone(660, .07); tone(990, .1, .05); vibe(25); },
  untick() { tone(440, .08); vibe(12); },
  count() { tone(740, .1); },
  go() { tone(1175, .4, 0, .5); vibe([180, 80, 180]); },
  rest() { tone(587, .3, 0, .45); vibe(300); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .35, i * .11)); vibe([60, 60, 60, 60, 250]); },
};
async function keepAwake(on) {
  try {
    if (on && !wake && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}

function buildSteps(wid, ev) {
  const plan = planFor(ev), steps = [], desc = plainText(ev?.desc || '');
  const walk = (blocks, inner) => blocks.forEach(b => {
    if (b.t === 'include') { if (!inner && S.workouts[b.w]) walk(S.workouts[b.w].blocks.filter(x => !x.prev), true); return; }
    if (b.opt && plan && !plan.extra) return;
    const n = (!inner && b.plan != null && plan?.nums[b.plan]) || b.sets;
    if (b.t === 'time') {
      const m = b.run && desc.match(/(\d+)\s*Min\.?\s*locker/i);
      steps.push({ t: 'time', name: b.name, s: m ? m[1] * 60 : b.s });
    } else if (b.t === 'int') steps.push({ ...copy(b), sets: n });
    else {
      const ex = b.ex.filter(id => S.ex[id]);
      for (let r = 0; r < n; r++) ex.forEach((id, i) => steps.push({ t: 'set', ex: id, r, n, rest: i === ex.length - 1 ? b.rest : 0, group: ex.length > 1 ? ex : null, gl: b.t === 'circuit' ? 'Zirkel' : 'Supersatz' }));
    }
  });
  walk(S.workouts[wid].blocks);
  const ball = S.workouts[wid].blocks.some(b => b.run) && desc.match(/(\d+)\s*Min\.?\s*Ball/i);
  if (ball) steps.push({ t: 'time', name: 'Ball', s: ball[1] * 60 });
  return steps;
}
function lastVals(id) {
  const lvl = S.ex[id]?.lvl;
  for (const l of S.log) { const it = l.items.find(x => x.ex === id && x.lvl === lvl && x.vals.length); if (it) return it.vals; }
  return null;
}
// ---- Ziele: jedes Mal ein bisschen mehr, gerechnet aus den letzten Einheiten auf derselben Stufe ----
// Obergrenzen, wo mehr Umfang nichts bringt oder riskant wird
const CAP = { sprungk: 6, nordic: 10, nordic6: 8, copen: 40, einbein: 60, plank: 90, seit: 60 };
const sum = a => a.reduce((x, y) => x + y, 0);
const history4 = id => S.log.flatMap(l => l.items.filter(i => i.ex === id && i.lvl === S.ex[id].lvl && i.vals.length).map(i => ({ ...i, date: l.date }))).sort((a, b) => b.date - a.date);
function goalFor(id, n, calm) {
  const x = S.ex[id]; if (!x || x.kind === 'check' || MOB.includes(id) || !S.set.goals) return null;
  const [a, b] = history4(id), all = v => Array(n).fill(v);
  if (x.kind === 'hold') {
    if (!a) return { vals: all(x.s), why: 'Startwert' };
    const low = i => i && (i.vals.length >= n || i.red) ? Math.min(...i.vals) : 0, cap = Math.max(CAP[id] || 90, x.s), m = low(a);
    if (calm) return { vals: all(Math.min(cap, Math.max(x.s, m))), why: 'Heute sauber halten, nicht steigern' };
    if (m < x.s) return { vals: all(x.s), why: 'Erst alle Sätze voll halten' };
    if (m >= cap) return { vals: all(cap), why: 'Obergrenze erreicht, sauber halten' };
    return low(b) >= m ? { vals: all(Math.min(cap, Math.ceil((m + 1) / 5) * 5)), why: 'Zweimal geschafft, jetzt länger' } : { vals: all(Math.min(cap, Math.ceil(m / 5) * 5)), why: 'Noch einmal bestätigen' };
  }
  if (!a) return { vals: all(x.lo), why: 'Startwert' };
  const v = a.vals.slice(0, n), full = v.length >= n || a.red; while (v.length < n) v.push(Math.min(...a.vals));
  if (calm) return { vals: v, why: 'Heute zählt Qualität, keine Steigerung' };
  if (!full) return { vals: v, why: 'Diesmal alle Sätze schaffen' };
  if (Date.now() - a.date > 15 * DAY) return { vals: v, why: 'Nach der Pause erst wieder reinkommen' };
  if (b && b.vals.length >= n && sum(v) < sum(b.vals.slice(0, n)) * .9) return { vals: v, why: 'Letztes Mal war schwächer, erst stabil werden' };
  const more = x.lvl < x.levels.length - 1;
  if (more && a.vals.length >= Math.min(3, n) && v.every(r => r >= x.hi)) return { vals: v, why: 'Bereit für die nächste Stufe', up: true };
  const cap = more ? x.hi : Math.max(x.hi, CAP[id] || x.hi * 2);
  let add = Math.max(1, Math.round(sum(v) * .05)), given = 0;
  while (add-- > 0) { const low = Math.min(...v); if (low >= cap) break; v[v.indexOf(low)]++; given++; } // schwächster Satz zuerst
  return given ? { vals: v, why: `${given} Wdh. mehr als letztes Mal` } : { vals: v, why: 'Obergrenze erreicht, sauber ausführen' };
}
function setGoals(steps, only, calm) {
  const g = {};
  for (const st of steps) if (st.t === 'set' && (!only || st.ex === only)) { g[st.ex] ??= goalFor(st.ex, steps.filter(s => s.ex === st.ex).length, calm); g[st.ex + '#'] = (g[st.ex + '#'] || 0) + 1; const o = g[st.ex]; if (o) { st.goal = o.vals[g[st.ex + '#'] - 1]; st.why = o.why; st.up = !!o.up; } else delete st.goal; }
  return steps;
}
function startWorkout(wid, evId, adapt) {
  const c = adapt && coachPlan(wid, S.events[evId]), steps = c ? setGoals(c.steps, null, c.calm) : setGoals(buildSteps(wid, S.events[evId]));
  if (!steps.length) return toast('Dieses Workout hat noch keine Übungen.');
  S.active = { wid, name: S.workouts[wid].name, evId: evId || null, start: Date.now(), steps, i: 0, res: [], timer: null, val: null };
  prefill(); save('active'); keepAwake(true); go('run');
}
function prefill() {
  const A = S.active, st = A.steps[A.i]; A.val = null;
  if (st?.t !== 'set') return;
  const x = S.ex[st.ex]; if (x?.kind !== 'reps') return;
  const mine = A.res.filter(r => r.ex === st.ex), last = lastVals(st.ex);
  A.val = last?.[mine.length] ?? mine.at(-1)?.v ?? last?.at(-1) ?? x.lo;
}
function stepDone(r, at) {
  const A = S.active, st = A.steps[A.i]; if (!at) bgStop();
  A.res.push({ i: A.i, ...r });
  A.i++; A.timer = null;
  if (A.i >= A.steps.length) return finishWorkout(at);
  prefill();
  if (st.rest && !r.skip) { startTimer('rest', [{ l: 'Pause', s: st.rest, k: 'rest' }]); bgStart(); }
  save('active'); render();
}
function stepBack() {
  bgStop();
  const A = S.active;
  if (A.timer?.what === 'work') A.timer = null;
  else if (A.res.length) { const r = A.res.pop(); A.timer = null; A.i = r.i; prefill(); if (r.v && A.val != null) A.val = r.v; }
  save('active'); render();
}

// ---- Timer: Liste von Phasen, gerechnet mit der Uhrzeit, damit er auch im Hintergrund stimmt ----
function startTimer(what, ph) { S.active.timer = { what, ph, i: 0, end: Date.now() + ph[0].s * 1000, left: null }; lastSec = null; save('active'); }
function holdPhases(x, s = x.s) {
  const w = l => ({ l, s, k: 'work' }), p = [{ l: 'Bereit machen', s: 3, k: 'ready' }];
  return x.side ? [...p, w(x.side === 'Bein' ? 'Linkes Bein' : 'Linke Seite'), { l: 'Seite wechseln', s: 5, k: 'ready' }, w(x.side === 'Bein' ? 'Rechtes Bein' : 'Rechte Seite')] : [...p, w('Halten')];
}
function intPhases(b) {
  const p = [{ l: 'Bereit machen', s: 5, k: 'ready' }];
  for (let s = 1; s <= b.sets; s++) {
    for (let r = 1; r <= b.rounds; r++) {
      p.push({ l: b.wl, s: b.work, k: 'work', r, s1: s });
      if (b.rest && !(s === b.sets && r === b.rounds)) p.push({ l: b.rl, s: b.rest, k: 'rest', r, s1: s });
    }
    if (s < b.sets && b.setRest) p.push({ l: b.srl, s: b.setRest, k: 'rest', r: b.rounds, s1: s });
  }
  return p;
}
let lastSec = null;
function tickTimer() {
  const A = S.active, T = A?.timer; if (!T || T.left != null) return;
  const now = Date.now(), st = A.steps[A.i], loud = isRun(st), live = bgLive(), snd = live ? quiet : loud ? run : fx; let moved = false;
  while (now >= T.end) {
    T.i++; moved = true;
    if (T.i >= T.ph.length) {
      const at = T.end, more = T.what === 'work' && S.set.bg && runSteps(st) && nextRun(A.i + 1);
      if (live) T.what === 'rest' ? quiet.go() : quiet.end(); else if (loud) { if (T.what === 'rest') { run.go(); say('Pause vorbei. Los!', 1400); } else if (more) { run.rest(); say(more.name, 1500); } else { run.end(); say('Geschafft!', 2000); } } else fx.go();
      if (T.what === 'rest') { A.timer = null; save('active'); return render(); }
      timerWorkDone(at);
      if (more && S.active === A) { const ph = phasesOf(more); startTimer('work', ph); A.timer.end = at + ph[0].s * 1000; save('active'); if (view === 'run') render(); tickTimer(); } // nächster Lauf startet von selbst
      return;
    }
    T.end += T.ph[T.i].s * 1000;
  }
  if (moved) { const P = T.ph[T.i], f = snd; P.k === 'work' ? f.go() : f.rest(); if (loud) sayPhase(P, st); else if (st.t === 'set' && MOB.includes(st.ex) && P.k === 'ready') say(P.l, 500); lastSec = null; save('active'); if (view === 'run') render(); }
  const sec = Math.ceil((T.end - now) / 1000);
  if (sec !== lastSec) { if (sec <= 3 && sec > 0 && lastSec != null) snd.count(); else if (loud && sec === 10 && lastSec != null && T.ph[T.i].s >= 40) { snd.soon(); if (!live) say('Noch 10 Sekunden', 500); } lastSec = sec; }
}
function timerWorkDone(at) {
  const st = S.active.steps[S.active.i];
  if (st.t === 'set') { stepDone({ ex: st.ex, v: st.goal || S.ex[st.ex].s }); return mobNext(); }
  if (st.t === 'int') return stepDone({ txt: st.name + ' ' + (st.sets > 1 ? st.sets + '×' : '') + st.rounds + '×' }, at);
  stepDone({ txt: `${st.name} ${Math.round(st.s / 60)} min` }, at);
}
// Vorzeitig fertig: nur zählen, was wirklich gelaufen ist
function timerFinishEarly() {
  hush();
  const A = S.active, T = A.timer, st = A.steps[A.i];
  if (T.what === 'rest') { bgStop(); A.timer = null; save('active'); return render(); }
  const left = (T.left ?? T.end - Date.now()) / 1000, ran = Math.max(0, T.ph[T.i].s - left);
  if (st.t === 'time') { const m = Math.round(ran / 60); return stepDone(m ? { txt: `${st.name} ${m} min` } : { skip: true }); }
  if (st.t === 'int') { const n = T.ph.slice(0, T.i).filter(p => p.k === 'work').length; return stepDone(n ? { txt: `${st.name} ${n}×` } : { skip: true }); }
  const v = T.ph[T.i].k === 'work' && !S.ex[st.ex].side ? Math.round(ran) : T.i > 2 ? Math.round(ran) : 0;
  stepDone(v ? { ex: st.ex, v } : { skip: true });
}

// ---- Abschluss ----
const itemText = it => it.txt || (it.kind === 'check' ? `${it.name} ${it.vals.length}×` : `${it.name} ${it.vals.join('/')}${it.kind === 'hold' ? ' s' : ''}`);
const logText = l => [...l.items.map(itemText), l.dur ? `Dauer ${Math.max(1, Math.round(l.dur / 60))} min` : ''].filter(Boolean).join(' · ');
const totalReps = l => l.items.reduce((s, it) => s + (it.kind === 'reps' ? it.vals.reduce((a, b) => a + b, 0) * (it.side ? 2 : 1) : 0), 0);
const canLevel = it => { const x = S.ex[it.ex]; return !!x && it.kind === 'reps' && it.lvl === x.lvl && x.lvl < x.levels.length - 1 && it.vals.length >= (it.red ? 3 : it.n || 1) && it.vals.every(v => v >= x.hi); };
const goalHit = it => !!it.goal?.length && it.vals.length >= it.goal.length && sum(it.vals) >= sum(it.goal);
function findPRs(l) {
  const out = [];
  for (const it of l.items) {
    if (!it.ex || it.kind === 'check' || !it.vals.length) continue;
    const old = S.log.filter(o => o.id !== l.id && o.date <= l.date).flatMap(o => o.items).filter(o => o.ex === it.ex && o.lvl === it.lvl).flatMap(o => o.vals);
    const best = Math.max(...it.vals);
    if (old.length && best > Math.max(...old)) out.push({ name: it.name, v: best, old: Math.max(...old), u: it.kind === 'hold' ? 's' : 'Wdh.' });
  }
  return out;
}
function finishWorkout(at) {
  const A = S.active, items = [], end = at || Date.now(); if (!at) bgStop();
  for (const r of A.res) {
    if (r.txt) items.push({ txt: r.txt, vals: [] });
    if (r.ex) {
      let it = items.find(x => x.ex === r.ex);
      if (!it) { const x = S.ex[r.ex]; items.push(it = { ex: r.ex, name: x.name, kind: x.kind, side: x.side || '', lvl: x.lvl, hi: x.hi, n: A.steps.filter(s => s.ex === r.ex).length, ...(A.steps.some(s => s.ex === r.ex && s.red) ? { red: true } : {}), vals: [], goal: A.steps.filter(s => s.ex === r.ex && s.goal != null).map(s => s.goal) }); }
      it.vals.push(r.v);
    }
  }
  S.active = null; keepAwake(false); save('active');
  if (!items.length) { go('today'); return toast('Nichts eingetragen, also nichts gespeichert.'); }
  const l = { id: newId(), date: end, dur: Math.round((end - A.start) / 1000), wid: A.wid, name: A.name, items, evId: A.evId };
  l.prs = findPRs(l); S.log.unshift(l); save('log');
  if (A.evId && S.events[A.evId]) completeEvent(A.evId, logText(l)); else l.evId = null;
  updateDays(); finished = l; go('finish'); fx.win(); confetti();
}
let finished = null;
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.className = 'confetti'; document.body.append(c);
  const k = Math.min(2, devicePixelRatio), W = c.width = innerWidth * k, H = c.height = innerHeight * k, col = ['#e2ff3b', '#2fe07f', '#ffffff', '#ff8b2b'];
  const P = Array.from({ length: 130 }, (_, i) => ({ x: i % 2 ? 0 : W, y: H * .55, vx: (i % 2 ? 1 : -1) * (4 + Math.random() * 13) * k, vy: -(9 + Math.random() * 15) * k, a: Math.random() * 6, va: (Math.random() - .5) * .35, w: (6 + Math.random() * 7) * k, c: col[i % 4] }));
  let t0 = performance.now(), prev = t0;
  requestAnimationFrame(function f(t) {
    const d = Math.min(3, (t - prev) / 16.7); prev = t; g.clearRect(0, 0, W, H);
    for (const p of P) { p.vy += .42 * k * d; p.vx *= .985; p.x += p.vx * d; p.y += p.vy * d; p.a += p.va * d; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2 * Math.abs(Math.cos(p.a * 2)) + 1); g.restore(); }
    if (t - t0 < 3800) requestAnimationFrame(f); else c.remove();
  });
}
