// Start, Navigation, Klicks, Wischen
const DEMO = (() => { try { return self !== top || !!window.claude; } catch { return true; } })();
const app = document.getElementById('app'), nav = document.getElementById('nav');
const VIEWS = { today: vToday, week: vWeek, workouts: vWorkouts, history: vHistory, settings: vSettings, run: vRun, finish: vFinish };
const NAV = [['today', 'sun', 'Heute'], ['week', 'calendar-days', 'Woche'], ['workouts', 'dumbbell', 'Workouts'], ['history', 'trending-up', 'Verlauf']];
const PLUS = `<button class="plus" data-a="add" aria-label="Neuer Termin">${icon('plus')}</button>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function render(anim) {
  const old = new Map([...app.querySelectorAll('[data-fl]')].map(e => [e.dataset.fl, e.getBoundingClientRect().top]));
  const bars = [...app.querySelectorAll('.track>i')].map(e => e.style.width);
  app.innerHTML = VIEWS[view]();
  document.body.dataset.view = view;
  app.className = anim || '';
  nav.innerHTML = NAV.map(([v, i, l]) => `<button data-a="go" data-v="${v}" ${v === view ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></button>`).flatMap((b, i) => i === 2 ? [PLUS, b] : b).join('');
  nav.hidden = view === 'run' || view === 'finish';
  if (!calm.matches) {
    if (!anim) app.querySelectorAll('[data-fl]').forEach(e => { const o = old.get(e.dataset.fl), d = o - e.getBoundingClientRect().top; if (d) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.25,1)' }); });
    app.querySelectorAll('.track>i').forEach((e, i) => { if (bars[i] && bars[i] !== e.style.width) e.animate([{ width: bars[i] }, { width: e.style.width }], { duration: 500, easing: 'ease-out' }); });
  }
  paintTimer();
}
function go(v, anim = 'fade') { view = v; filter = 'all'; openId = null; document.getElementById('toast').className = ''; render(anim); scrollTo(0, 0); }

let toastT;
function toast(msg, undo) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Rückgängig</button>' : ''}`;
  try { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); if (sheetOpen()) t.showPopover(); } catch {} // sonst liegt die Meldung hinter einem offenen Fenster
  t.className = 'on'; if (undo) t.querySelector('button').onclick = () => { t.className = ''; undo(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', undo ? 6000 : 4000);
}
function shiftDay(n) { day = n ? addDays(day, n) : ymd(Date.now()); openId = null; render(n > 0 ? 'right' : n < 0 ? 'left' : 'fade'); }

const acts = {
  go: d => { if (d.v === 'today') day = ymd(Date.now()); go(d.v); },
  filter: d => { filter = d.t; day = ymd(Date.now()); openId = null; render('fade'); scrollTo(0, 0); },
  day: d => shiftDay(+d.n), goday: d => { day = d.d; go('today'); },
  open: d => { openId = openId === d.id ? null : d.id; render(); },
  check(d, el) {
    const e = S.events[d.id]; if (!e) return; const v = !isDone(e);
    v ? fx.tick() : fx.untick();
    el.closest('.row')?.classList.toggle('pop', v);
    const flip = x => { x ? completeEvent(d.id) : reopenEvent(d.id); render(); };
    setTimeout(() => { flip(v); if (v) toast(S.set.purge && !S.set.demo ? (paused() ? wait('Erledigt') : 'Erledigt, wird aus dem Kalender gelöscht') : 'Erledigt!', () => flip(false)); }, v && !calm.matches ? 330 : 0);
  },
  move(d) {
    const e = S.events[d.id], o = { start: e.start, end: e.end }, to = addDays(ymd(Date.now()), 1), days = Math.round((fromYmd(to) - fromYmd(e.allDay ? e.start : ymd(e.start))) / DAY);
    const sh = t => { if (e.allDay) return addDays(t, days); const x = new Date(t); x.setDate(x.getDate() + days); return x.getTime(); };
    change({ op: 'move', id: d.id, allDay: e.allDay, start: sh(e.start), end: sh(e.end) }); openId = null; render();
    toast('Auf morgen verschoben', () => { change({ op: 'move', id: d.id, allDay: e.allDay, ...o }); render(); });
  },
  del(d) { const e = S.events[d.id]; if (e && !isDone(e) && isWorkout(ruleFor(e))) { skipping = { id: d.id, why: '' }; return sheet(skipSheet); } openId = null; const undo = removeEvent(d.id); render(); vibe(25); toast(wait('Termin gelöscht'), () => { undo(); render(); }); },
  skipWhy(d) { skipping.why = d.t; delete skipping.to; document.getElementById('skwhy').value = ''; paintSkip(); },
  skipGo() { const r = doSkip(); closeSheet(); openId = null; render(); vibe(25); if (r) toast(r.text, () => { r.undo(); render(); }); },
  feelN(d) { if (!sheetOpen()) return openFeel('', +d.n); feel.n = feel.n === +d.n ? 0 : +d.n; feel.pick = null; dlg().querySelectorAll('.scale button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === feel.n)); paintFeel(); },
  feel: () => openFeel(), skipFeel: () => openFeel(skipping.why),
  feelChip(d, el) { const on = !feel.chips.delete(d.t); if (on) feel.chips.add(d.t); el.setAttribute('aria-pressed', on); feel.pick = null; paintFeel(); },
  feelPick(d) { feel.pick = d.k; paintFeel(); },
  feelGo(d) {
    if (d.now && S.active) return toast('Es läuft noch ein Workout. Beende es zuerst.');
    const r = doFeel(!!d.now); closeSheet(); openId = null; vibe(25);
    if (d.now) return startWorkout(r.wid, r.id, true);
    day = ymd(Date.now()); render(); toast(r.msg, () => { r.undo(); render(); });
  },
  bar(d) { barSel[d.c] = +d.i; render(); }, calGo(d) { calM = Math.min(0, calM + +d.n); render(); }, logMore() { logMax += 20; render(); },
  bgSet(d) { S.set.bg = !!d.n; save('set'); bgStop(); render(); },
  sigTest() { if (S.set.bg) return loadClips().then(bgTest); run.go(); say('Los! 1 von 8', 1400); setTimeout(() => { run.rest(); say('Zurücktraben, 20 Sekunden', 1500); }, 3600); },
  add: () => { if (view !== 'today') day = ymd(Date.now()); sheet(addSheet); document.getElementById('add-t').focus(); },
  close: () => { closeSheet(); render(); },
  start(d) { if (S.active) { sheet(() => `${shHead('Es läuft noch ein Workout')}<div class="col"><button class="cta" data-a="resume">Weiter: ${esc(S.active.name)}</button><button class="soft wide danger" data-a="restart" data-w="${esc(d.w)}" data-id="${esc(d.id || '')}">Verwerfen und neu starten</button></div>`); return; } acts.begin(d); },
  begin: d => coachPlan(d.w, S.events[d.id]).chg.length ? sheet(() => coachSheet(d.w, d.id)) : (closeSheet(), startWorkout(d.w, d.id)),
  startGo: d => { closeSheet(); startWorkout(d.w, d.id, !!d.m); },
  coachAdd(d) {
    const s = fromYmd(d.d); s.setHours(17, 30); const id = newId();
    change({ op: 'create', id, remind: S.set.remind, ev: { id, title: d.t, loc: '', desc: '', allDay: false, start: s.getTime(), end: addMin(s.getTime(), 45) } });
    render(); toast(`Eingetragen: ${fmtDay(d.d, { weekday: 'long' })}, 17:30`, () => { removeEvent(id); render(); });
  },
  restart: d => { S.active = null; keepAwake(false); save('active'); acts.begin(d); },
  resume: () => { closeSheet(); keepAwake(true); go('run'); },
  // Workout
  val(d) { const A = S.active; A.val = Math.max(0, A.val + +d.n); const o = document.getElementById('val'); o.textContent = A.val; o.closest('.cnt').classList.toggle('hit', A.val >= (A.steps[A.i].goal ?? Infinity)); if (!calm.matches) o.animate([{ transform: `translateY(${d.n > 0 ? 14 : -14}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], 140); vibe(10); save('active'); },
  setDone() { const A = S.active, st = A.steps[A.i]; fx.tick(); stepDone({ ex: st.ex, v: S.ex[st.ex].kind === 'check' ? 1 : A.val }); },
  hold() { const st = S.active.steps[S.active.i]; if (MOB.includes(st.ex)) say(S.ex[st.ex].name); startTimer('work', holdPhases(S.ex[st.ex], st.goal || S.ex[st.ex].s)); vibe(25); render(); },
  runStart() { const st = S.active.steps[S.active.i]; startTimer('work', st.t === 'int' ? intPhases(st) : [{ l: st.name, s: st.s, k: 'work' }]); vibe(25); bgStart(); render(); if (!bg) say(st.t === 'int' ? 'Mach dich bereit' : `${st.name}, ${spoken(st.s)}`); },
  cfg(d) { const st = S.active.steps[S.active.i], min = { rest: 0, setRest: 0, s: 60 }[d.k] ?? 1; st[d.k] = Math.max(min, st[d.k] + +d.n); save('active'); render(); },
  tadd(d) { const T = S.active.timer; T.end += d.n * 1000; T.ph[T.i].s = Math.max(1, T.ph[T.i].s + +d.n); lastSec = null; save('active'); bgStart(); tickTimer(); paintTimer(); },
  tpause() { hush(); const T = S.active.timer; if (T.left == null) { T.left = T.end - Date.now(); bgStop(); } else { T.end = Date.now() + T.left; T.left = null; bgStart(); } save('active'); render(); },
  tdone: () => timerFinishEarly(),
  back: () => stepBack(),
  skip() { const A = S.active; if (A.timer?.what === 'rest') return timerFinishEarly(); stepDone({ skip: true }); },
  quit: () => sheet(quitSheet),
  quitSave: () => { closeSheet(); finishWorkout(); },
  quitDrop: () => { closeSheet(); bgStop(); S.active = null; keepAwake(false); save('active'); go('today'); },
  logEvent() {
    const l = finished, id = newId(), end = l.date;
    change({ op: 'create', id, ev: { id, title: '✅ ' + l.name, loc: '', desc: logText(l), allDay: false, start: end - Math.max(60, l.dur) * 1000, end } });
    l.evId = id; save('log'); render(); toast('Termin angelegt');
  },
  level(d) { const x = S.ex[d.x]; x.lvl++; save('ex'); fx.win(); render(); toast(`${x.name}: jetzt ${x.levels[x.lvl]}`, () => { x.lvl--; save('ex'); render(); }); },
  guide: d => { sheet(() => guideSheet(d.x, d.back)); dlg().querySelector('.sb').scrollTop = 0; },
  exList: d => sheet(() => exListSheet(d.w)),
  levelRun(d) {
    const A = S.active, x = S.ex[d.x]; x.lvl++; save('ex'); setGoals(A.steps, d.x); prefill(); save('active'); fx.win(); render(); toast(`${x.name}: jetzt ${x.levels[x.lvl]}`);
  },
  // Verlauf
  tab: d => { histTab = d.t; render('fade'); },
  log: d => sheet(() => logSheet(d.id)),
  foodInfo: () => sheet(foodSheet),
  food(d) {
    const t = ymd(Date.now()), a = foodOn(t), on = !a.includes(d.k); S.food[t] = on ? [...a, d.k] : a.filter(k => k !== d.k); if (!S.food[t].length) delete S.food[t]; save('food');
    on && foodFull(t) ? (fx.win(), toast('Heute alles geschafft: +5 Punkte')) : on ? fx.tick() : fx.untick(); sheetOpen() ? (sheet(sheetFn), render()) : render();
  },
  lauf: () => openLauf(), laufFix: d => fixLauf(d.id),
  runHard(d) { const i = finished.items[0]; d.h ? i.hard = true : delete i.hard; finished.name = d.h ? 'Harter Lauf' : 'Lauf'; save('log'); render(); },
  laufHard(d, el) { lauf.hard = !!d.h; el.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)); },
  logDel(d) { const old = S.log; S.log = S.log.filter(l => l.id !== d.id); save('log'); closeSheet(); render(); toast('Eintrag gelöscht', () => { S.log = old; save('log'); render(); }); },
  test(d) { const e = S.events[d.id]; if (e) testType = /sprint|30\s*m/i.test(e.title) ? '30m' : '3km'; sheet(() => testSheet(S.events[d.id])); },
  ttype: d => { testType = d.t; sheet(() => testSheet(S.events[d.id])); },
  testEdit: d => sheet(() => testSheet(null, S.tests.find(t => t.id === d.id))),
  testDel: d => { S.tests = S.tests.filter(t => t.id !== d.id); save('tests'); closeSheet(); render(); },
  // Bearbeiten
  edit: d => sheet(() => editSheet(d.w)),
  newWorkout() { const id = 'W' + Date.now().toString(36); S.workouts[id] = { name: 'Mein Workout', icon: 'dumbbell', blocks: [] }; save('workouts'); render(); sheet(() => editSheet(id)); },
  wkDel: d => { delete S.workouts[d.w]; S.rules = S.rules.filter(r => r.to !== d.w); save('workouts', 'rules'); closeSheet(); render(); },
  num(d) { const p = d.p.split('.'), k = p.pop(), o = at(p.join('.')); o[k] = Math.max(+d.min, o[k] + +d.n); if (k === 'lo' && o.hi < o.lo) o.hi = o.lo; if (k === 'hi' && o.lo > o.hi) o.lo = o.hi; save('ex', 'workouts'); reSheet(); },
  blkUp: d => { const b = S.workouts[d.w].blocks, i = +d.i; [b[i - 1], b[i]] = [b[i], b[i - 1]]; save('workouts'); reSheet(); },
  blkDel: d => { S.workouts[d.w].blocks.splice(+d.i, 1); save('workouts'); reSheet(); },
  exDel: d => { const b = S.workouts[d.w].blocks; b[d.i].ex.splice(+d.j, 1); save('workouts'); reSheet(); },
  // Einstellungen
  connect: () => connect(), redirect: () => connectRedirect(false), sync: () => { sync(); toast('Kalender wird geladen'); },
  disconnect: () => { const q = S.queue.length; if (q) return sheet(() => `${shHead('Noch nicht übertragen')}<p>${q} Änderungen fehlen noch bei Google und gehen verloren.</p><div class="col"><button class="cta" data-a="close">Abbrechen</button><button class="soft wide danger" data-a="reallyOff">Trotzdem trennen</button></div>`); disconnect(); },
  reallyOff: () => { closeSheet(); disconnect(); },
  ruleUp: d => { const i = +d.i, r = S.rules; [r[i - 1], r[i]] = [r[i], r[i - 1]]; save('rules'); render(); },
  ruleDel: d => { S.rules.splice(+d.i, 1); save('rules'); render(); },
  ruleAdd: () => { S.rules.unshift({ q: '', to: 'A' }); save('rules'); render(); document.getElementById('rq0').focus(); },
  demo: () => { startDemo(); day = ymd(Date.now()); go('today'); },
  demoOff: () => { S.set.demo = false; S.events = {}; S.days = {}; updateDays(); save('set', 'events'); render(); },
  async export() {
    if (DEMO) return toast('Export geht erst in der fertigen App.');
    const f = new File([exportJSON(await allImgs())], `fluegel-${ymd(Date.now())}.json`, { type: 'application/json' }), ok = () => { S.set.backup = Date.now(); save('set'); render(); toast('Gesichert'); };
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return ok(); } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); ok();
  },
  backupLater() { S.set.backupNot = Date.now() + 7 * DAY; save('set'); render(); },
  import: () => document.getElementById('file').click(),
};
const reSheet = () => { const open = [...dlg().querySelectorAll('details')].map(x => x.open); sheet(sheetFn); dlg().querySelectorAll('details').forEach((x, i) => x.open = !!open[i]); };

const changes = {
  toggle(d, el) { S.set[d.k] = el.checked; save('set'); if (d.k === 'auto') localStorage.removeItem('auto_fail'); if (d.k === 'remind' && el.checked && 'Notification' in window && !DEMO) Notification.requestPermission().then(p => { if (p !== 'granted') toast('Mitteilungen sind im Browser blockiert.'); }).catch(() => {}); if (el.checked) fx.tick(); },
  runPick(d, el) { const f = el.files[0]; if (f) pickRun(f, d); el.value = ''; },
  runImg(d, el) { if (el.files[0]) readRun(el.files[0]); },
  skipTo(d, el) { skipping.to = el.value; paintSkip(); },
  cid(d, el) { S.set.clientId = el.value.trim(); save('set'); prepGoogle(); },
  ruleQ(d, el) { S.rules[d.i].q = el.value.trim(); save('rules'); }, ruleT(d, el) { S.rules[d.i].to = el.value; save('rules'); },
  text(d, el) { const p = d.p.split('.'), k = p.pop(); if (el.value.trim()) at(p.join('.'))[k] = el.value.trim(); save('ex', 'workouts'); },
  lvl(d, el) { S.ex[d.x].lvl = +el.value; save('ex'); },
  exAdd(d, el) {
    let id = el.value; if (!id) return;
    if (id[0] === '+') { const kind = id.slice(1); id = 'x' + Date.now().toString(36); S.ex[id] = { name: 'Neue Übung', kind, ...(kind === 'hold' ? { s: 30 } : { lo: 8, hi: 12 }), levels: [], lvl: 0 }; }
    S.workouts[d.w].blocks[d.i].ex.push(id); save('ex', 'workouts'); reSheet();
  },
  blkAdd(d, el) {
    const b = { sets: { t: 'sets', ex: [], sets: 3, rest: 90 }, circuit: { t: 'circuit', ex: [], sets: 3, rest: 60 }, time: { t: 'time', name: 'Einlaufen', s: 600 }, int: { t: 'int', name: 'Intervalle', sets: 1, rounds: 8, work: 30, rest: 30, wl: 'Schnell', rl: 'Locker', setRest: 120, srl: 'Satzpause' } }[el.value];
    if (b) { S.workouts[d.w].blocks.push(b); save('workouts'); reSheet(); }
  },
  async file(d, el) { try { importJSON(await el.files[0].text()); updateDays(); render(); toast('Daten importiert'); } catch (e) { toast(e instanceof SyntaxError ? 'Die Datei ist beschädigt.' : e.message); } el.value = ''; },
};
const forms = {
  lauf: () => saveLauf(),
  add(f) {
    const [h, m] = f.get('h').split(':').map(Number), s = fromYmd(f.get('d')); s.setHours(h, m); const id = newId();
    change({ op: 'create', id, remind: S.set.remind, ev: { id, title: f.get('t').trim(), loc: '', desc: '', allDay: false, start: s.getTime(), end: addMin(s.getTime(), +f.get('m')) } });
    closeSheet();
    if (view === 'today') { if (filter === 'all') day = f.get('d'); else { filter = ruleFor(S.events[id]) ? 'sport' : 'other'; if (f.get('d') < ymd(Date.now())) { filter = 'all'; day = f.get('d'); } } }
    render(); toast(`Termin angelegt: ${fmtDay(f.get('d'), { weekday: 'short', day: 'numeric', month: 'short' })}, ${f.get('h')}`);
  },
  log(f, d) {
    const l = S.log.find(x => x.id === d.id);
    const parsed = [];
    for (const [k, v] of f) { if (k === '_dur') continue; if (v.trim() && !/^\d+(\s*[\/,\s]\s*\d+)*$/.test(v.trim())) return toast(`${S.ex[k].name}: bitte so eintragen: 7/5/5/4`); parsed.push([k, (v.match(/\d+/g) || []).map(Number)]); }
    for (const [k, vals] of parsed) {
      let it = l.items.find(i => i.ex === k);
      if (!vals.length) { l.items = l.items.filter(i => i !== it); continue; }
      if (!it) { const x = S.ex[k]; l.items.push(it = { ex: k, name: x.name, kind: x.kind, side: x.side || '', lvl: x.lvl, hi: x.hi, n: S.workouts[l.wid] ? buildSteps(l.wid).filter(s => s.ex === k).length : vals.length }); }
      it.vals = vals;
    }
    l.dur = Math.round((parseInt(f.get('_dur')) || 0) * 60) || 0; if (l.items.some(i => i.ex !== 'klimm') || l.id !== 'start-2026-12-28') delete l.partial;
    save('log'); closeSheet(); render(); toast('Gespeichert');
  },
  test(f, d) {
    const p = s => { s = String(s || '').trim().replace(',', '.'); if (!s) return null; const m = s.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/); return m ? +m[1] * 60 + +m[2] : /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
    let vals = [...f.values()].map(p).filter(v => v != null);
    if (!vals.length || vals.some(v => !(v > 0)) || (d.type === '6x30' && vals.length < 2)) return toast(d.type === '3km' ? 'Bitte so eintragen: 12:30' : 'Bitte Sekunden eintragen, z. B. 4,35');
    if (d.type === '3km' && vals[0] < 60) return toast('Bitte so eintragen: 12:30');
    if (d.type === '6x30') vals.sort((a, b) => a - b);
    const old = S.tests.find(t => t.id === d.id);
    if (old) old.vals = vals; else {
      const e = S.events[d.ev], t = { id: newId(), date: e && !e.allDay ? ymd(e.start) : ymd(Date.now()), type: d.type, vals }; S.tests.push(t);
      if (e) completeEvent(e.id, `${TESTS[d.type]}: ${testText(t)}`);
    }
    save('tests'); updateDays(); closeSheet(); fx.win(); histTab = 'tests'; go('history');
  },
};

document.addEventListener('click', e => {
  unlockAudio(); lastTap = Date.now();
  if (e.target === dlg()) { closeSheet(); return render(); }
  const el = e.target.closest('[data-a]'); if (el && !el.disabled) acts[el.dataset.a]?.(el.dataset, el);
});
document.addEventListener('change', e => { const el = e.target.closest('[data-c]'); if (el) changes[el.dataset.c]?.(el.dataset, el); });
document.addEventListener('input', e => {
  if (/^l-/.test(e.target.id) && lauf) { lauf[e.target.id.slice(2)] = e.target.value; const p = document.getElementById('lpace'); if (p) { p.textContent = paceLine(); p.classList.remove('err'); } return; }
  if (e.target.id === 'fwhy') { feel.text = e.target.value; feel.pick = null; return paintFeel(); }
  if (e.target.id === 'ftime') { feel.time = e.target.value; return; }
  if (e.target.id === 'skwhy') { skipping.why = e.target.value; delete skipping.to; paintSkip(); } });
document.addEventListener('submit', e => { e.preventDefault(); forms[e.target.dataset.f]?.(new FormData(e.target), e.target.dataset); });

let tx = null, ty;
app.addEventListener('touchstart', e => { tx = view === 'today' && filter === 'all' && e.touches.length === 1 ? e.touches[0].clientX : null; ty = e.touches[0].clientY; }, { passive: true });
app.addEventListener('touchend', e => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) shiftDay(dx < 0 ? 1 : -1); });

function paintTimer() {
  const A = S.active; if (view !== 'run' || !A) return;
  const c = document.getElementById('clock'); if (c) c.textContent = mmss((Date.now() - A.start) / 1000);
  const T = A.timer, r = document.getElementById('ring'); if (!T || !r) return;
  const left = Math.max(0, T.left ?? T.end - Date.now()), s = Math.ceil(left / 1000), el = document.getElementById('tsec'), txt = s >= 100 || T.ph[T.i].s >= 100 ? mmss(s) : String(s);
  r.style.strokeDashoffset = RING * Math.min(1, left / (T.ph[T.i].s * 1000));
  if (el.textContent !== txt) { el.textContent = txt; el.className = s <= 3 ? 'last' : ''; if (s <= 3 && !calm.matches) el.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], 300); }
}
(function loop() { if (S.active?.timer && view === 'run') { tickTimer(); paintTimer(); } requestAnimationFrame(loop); })();

// Jede Sekunde: Uhr. Alle 15 s: Startseite und Erinnerungen
let n = 0, lastDay = ymd(Date.now()); const told = new Set();
setInterval(() => {
  if (S.active) { if (view !== 'run' || document.hidden) tickTimer(); else if (!S.active.timer) paintTimer(); }
  if (++n % 15) return;
  autoRenew(true);
  const t = ymd(Date.now()); if (t !== lastDay) { if (day === lastDay) day = t; lastDay = t; updateDays(); if (view === 'today') render(); }
  if (view === 'today') { const h = document.getElementById('hero'); if (h) h.outerHTML = hero(); }
  if (S.set.remind) for (const e of Object.values(S.events)) {
    const d = e.start - Date.now(); if (e.allDay || isDone(e) || d <= 0 || d > 6e5 || told.has(e.id + e.start)) continue;
    told.add(e.id + e.start); const msg = `In ${inTime(d)}: ${cleanTitle(e.title)}`; toast(msg); fx.count();
    if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification(msg, { body: [hm(e.start), e.loc].filter(Boolean).join(' · '), icon: 'icons/icon-192.png', tag: e.id })).catch(() => {});
  }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (S.active && view === 'run') keepAwake(true); if (bg && !bg.test && bg.el.paused) bgStart(); if (audio && audio.state !== 'running') audio.resume().catch(() => {}); sync(); autoRenew(); if (view === 'today' && !sheetOpen()) render(); });
addEventListener('online', () => { prepGoogle(); sync(); autoRenew(); }); addEventListener('offline', paintSync);

(async () => {
  await loadAll(); dropImgs(); S.queue.forEach(q => delete q.busy);
  if (DEMO && !Object.values(S.events).some(e => !e.allDay && ymd(e.start) === ymd(Date.now()))) startDemo();
  updateDays();
  if (S.active) { view = 'run'; keepAwake(true); }
  render('fade'); readRedirect(); prepGoogle(); sync(); autoRenew();
  if ('serviceWorker' in navigator && !DEMO && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!S.active && !sheetOpen()) location.reload(); }, { once: true });
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
