// Alle Bildschirme als HTML-Funktionen
let filter = 'all', view = 'today', day = ymd(Date.now()), openId = null, histTab = 'form';
const btn = (a, ic, label, attr = '', cls = '') => `<button class="ib ${cls}" data-a="${a}" ${attr} aria-label="${esc(label)}">${icon(ic)}</button>`;
const RING = 2 * Math.PI * 140;

function topbar(title, right = '') {
  const n = streak();
  return `<header class="top"><h1>${title}</h1><div class="topr">${right}
    ${n ? `<span class="streak" title="Serie">${icon('flame')}<b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'}</span>` : ''}
    ${btn('go', 'settings', 'Einstellungen', 'data-v="settings"')}</div></header>`;
}
function syncBar() {
  if (S.set.demo) return `<div class="note" id="sync">${icon('info')}<span>Beispieltag. ${DEMO ? 'So sieht die App mit deinem Kalender aus.' : 'Verbinde deinen Kalender für echte Termine.'}</span>${DEMO ? '' : `<button data-a="go" data-v="settings">Verbinden</button>`}</div>`;
  if (!S.set.connected) return '<div id="sync"></div>';
  const q = S.queue.length, w = q ? `${q} ${q === 1 ? 'Änderung wartet' : 'Änderungen warten'}` : '';
  if (!navigator.onLine) return `<div class="note" id="sync">${icon('cloud-off')}<span>Offline. ${w || 'Alles bleibt nutzbar.'}</span></div>`;
  if (!hasToken()) return `<div class="note warn" id="sync">${icon('refresh-cw')}<span>Kalender pausiert. ${w}</span><button data-a="connect">Fortsetzen</button></div>`;
  if (syncError) return `<div class="note warn" id="sync">${icon('info')}<span>${esc(syncError)}</span><button data-a="sync">Nochmal</button></div>`;
  return `<div id="sync">${syncing && !S.set.synced ? `<div class="note">${icon('refresh-cw', 'spin')}<span>Kalender wird geladen</span></div>` : ''}</div>`;
}
function paintSync() { const el = document.getElementById('sync'); if (el) el.outerHTML = syncBar(); }
const resumeBar = () => S.active && view !== 'run' ? `<button class="resume" data-a="resume">${icon('play')}<span>Weiter: ${esc(S.active.name)}</span>${icon('arrow-right')}</button>` : '';

function evIcon(e) {
  const to = ruleFor(e), t = e.title.toLowerCase();
  if (isWorkout(to)) return S.workouts[to].icon || 'dumbbell';
  if (to === 'TEST') return 'timer';
  if (to === 'VEREIN') return 'users';
  if (/lern|karteik/.test(t)) return 'book-open';
  if (/uni|vorlesung|klausur|seminar|übung|tutorium/.test(t)) return 'graduation-cap';
  return 'calendar';
}
const startBtn = (e, cls = '') => {
  const to = ruleFor(e); if (isDone(e)) return '';
  if (isWorkout(to)) return `<button class="go ${cls}" data-a="start" data-w="${esc(to)}" data-id="${esc(e.id)}">${icon('play')}Starten</button>`;
  if (to === 'TEST') return `<button class="go ${cls}" data-a="test" data-id="${esc(e.id)}">${icon('timer')}Eintragen</button>`;
  return '';
};
const coachTag = e => { const to = ruleFor(e); if (!isWorkout(to) || isDone(e)) return ''; const c = coachPlan(to, e); return c.chg.length ? `<span class="ctag">${icon('goal')}${c.steps.length ? 'Angepasst' : 'Auslassen'}: ${esc(c.why[0])}</span>` : ''; };
function row(e) {
  const now = Date.now(), done = isDone(e), over = e.allDay ? e.end <= ymd(now) : e.end < now, live = !e.allDay && e.start <= now && now < e.end;
  const st = done ? 'done' : over ? 'late' : live ? 'live' : '', open = openId === e.id, id = `data-id="${esc(e.id)}"`;
  const evening = new Date().getHours() >= 19 || day < ymd(now), title = esc(cleanTitle(e.title));
  const move = `<button class="soft" data-a="move" ${id}>${icon('arrow-right')}Auf morgen verschieben</button>`;
  const desc = plainText(e.desc || '');
  return `<li class="row ${st}" data-fl="${esc(e.id)}">
    <div class="line"><button class="chk" data-a="check" ${id} aria-pressed="${done}" aria-label="${title} ${done ? 'wieder öffnen' : 'abhaken'}">${icon('check')}</button>
    <button class="main" data-a="open" ${id} aria-expanded="${open}"><span class="when">${e.allDay ? 'Ganztägig' : `${hm(e.start)}–${hm(e.end)}`}${st === 'late' ? '<em>Verpasst</em>' : st === 'live' ? '<em>Jetzt</em>' : ''}</span>
      <span class="ttl">${title}</span>${e.loc ? `<span class="loc">${icon('map-pin')}${esc(e.loc)}</span>` : ''}${coachTag(e)}</button>
    ${startBtn(e, 'mini') || `<span class="ricon">${icon(evIcon(e))}</span>`}</div>
    ${open ? `<div class="more"><p>${esc(desc) || 'Keine Beschreibung.'}</p><div class="btns">${rowRun(e)}${done ? (ruleFor(e) === 'TEST' ? `<button class="soft" data-a="test" ${id}>${icon('timer')}Weiteren Test eintragen</button>` : '') : move}<button class="soft danger" data-a="del" ${id}>${icon('trash-2')}Löschen</button></div></div>` : rowRun(e) || (st === 'late' && evening) ? `<div class="more slim"><div class="btns">${rowRun(e)}${st === 'late' && evening ? move : ''}</div></div>` : ''}</li>`;
}
function hero() {
  const now = Date.now(), today = ymd(now), evs = Object.values(S.events).filter(e => !e.allDay && !isDone(e));
  const live = evs.filter(e => e.start <= now && now < e.end).sort((a, b) => b.start - a.start)[0];
  const next = evs.filter(e => e.start > now && ymd(e.start) <= addDays(today, 1)).sort((a, b) => a.start - b.start)[0];
  const big = e => `<div class="now"><svg class="lanes" viewBox="0 0 400 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<path d="M${430 - i * 6} ${-30 + i * 34}H300a${110 - i * 20} ${110 - i * 20} 0 0 0 0 ${220 - i * 40}H430"/>`).join('')}</svg>
      <div class="nl"><b>Jetzt</b><span>noch ${inTime(e.end - now)}</span></div><h2 class="${cleanTitle(e.title).split(/[\s-]/).some(w => w.length > 15) ? 'long' : ''}">${esc(cleanTitle(e.title))}</h2>
      <p>${hm(e.start)}–${hm(e.end)}${e.loc ? ' · ' + esc(e.loc) : ''}</p>
      <div class="nb">${startBtn(e, 'dark')}<button class="fin" data-a="check" data-id="${esc(e.id)}">${icon('check')}Erledigt</button></div>
      <i class="prog"><i style="width:${Math.min(100, (now - e.start) / (e.end - e.start) * 100)}%"></i></i></div>`;
  return `<section id="hero">${live ? big(live) : `<div class="free"><b>Jetzt</b><h2>${next ? 'Freie Zeit' : 'Nichts mehr geplant'}</h2></div>`}
    ${next ? `<div class="next"><div><b>Als Nächstes in <strong>${inTime(next.start - now)}</strong></b><h3>${esc(cleanTitle(next.title))}</h3><p>${ymd(next.start) === today ? '' : 'Morgen, '}${hm(next.start)}${next.loc ? ' · ' + esc(next.loc) : ''}</p></div>${startBtn(next, 'mini')}</div>` : ''}</section>`;
}
const FILTERS = [['all', 'Alles'], ['sport', 'Sport'], ['other', 'Termine']];
const filterTabs = () => `<div class="tabs">${FILTERS.map(([k, n]) => `<button data-a="filter" data-t="${k}" aria-pressed="${k === filter}">${n}</button>`).join('')}</div>`;
// Reiter Sport / Termine: ab heute nach Tagen sortiert
function vAgenda() {
  const today = ymd(Date.now()), groups = {};
  for (const e of Object.values(S.events)) {
    if (!!ruleFor(e) !== (filter === 'sport')) continue;
    const s = e.allDay ? e.start : ymd(e.start), last = e.allDay ? addDays(e.end, -1) : s;
    if (last >= today) (groups[s < today ? today : s] ||= []).push(e);
  }
  const days = Object.keys(groups).sort();
  const name = d => d === today ? 'Heute' : d === addDays(today, 1) ? 'Morgen' : fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' });
  const list = days.map(d => `<section><h2 class="dh">${name(d)}</h2><ul>${groups[d].sort((a, b) => (b.allDay - a.allDay) || (a.allDay ? 0 : a.start - b.start)).map(row).join('')}</ul></section>`).join('');
  const empty = filter === 'sport' ? ['dumbbell', 'Kein Sport geplant', 'Trainings aus deinem Kalender erscheinen hier.'] : ['calendar-plus', 'Keine Termine', 'Zahnarzt, Uni, Treffen: Mit + legst du einen an.'];
  return `${topbar(filter === 'sport' ? 'Sport' : 'Termine')}${syncBar()}${resumeBar()}${filterTabs()}${filter === 'sport' ? laufBtn() : ''}
  <div class="list agenda">${list || `<div class="empty">${icon(empty[0])}<h2>${empty[1]}</h2><p>${empty[2]}</p></div>`}</div>`;
}
function vToday() {
  if (filter !== 'all') return vAgenda();
  const today = ymd(Date.now()), isT = day === today, evs = eventsOn(day), open = evs.filter(e => !isDone(e)), done = evs.filter(isDone);
  const rel = isT ? 'Heute' : day === addDays(today, 1) ? 'Morgen' : day === addDays(today, -1) ? 'Gestern' : fmtDay(day, { weekday: 'long' });
  const pct = evs.length ? done.length / evs.length * 100 : 0;
  const empty = !S.set.connected && !S.set.demo && !evs.length
    ? `<div class="empty">${icon('calendar-plus')}<h2>Verbinde deinen Google Kalender</h2><p>Dann stehen hier alle Termine von heute.</p><button class="cta" data-a="go" data-v="settings">Kalender verbinden</button><button class="soft" data-a="demo">Mit Beispieltag testen</button></div>`
    : `<div class="empty">${icon('moon')}<h2>Keine Termine</h2><p>Mit + legst du einen an.</p></div>`;
  return `${topbar(rel)}${syncBar()}${resumeBar()}${evs.length || S.set.connected || S.set.demo ? filterTabs() : ''}
  <nav class="days">${btn('day', 'chevron-left', 'Tag zurück', 'data-n="-1"')}<button class="dlabel" data-a="day" data-n="0">${fmtDay(day)}</button>${btn('day', 'chevron-right', 'Tag vor', 'data-n="1"')}</nav>
  ${isT && (S.set.connected || S.set.demo) ? feelBtn() : ''}<div class="cols">${isT && (evs.length || S.set.connected || S.set.demo) ? hero() : ''}
  <section class="list">${evs.length ? `<div class="bar"><span><b>${done.length} von ${evs.length}</b> erledigt</span><i class="track"><i style="width:${pct}%"></i></i></div>
    <ul>${open.map(row).join('')}${done.map(row).join('')}</ul>` : empty}</section></div>${isT && S.set.eat && (S.set.connected || S.set.demo) ? foodCard() : ''}${isT ? laufBtn() : ''}`;
}
function vWeek() {
  const today = ymd(Date.now());
  return `${topbar('Woche')}${syncBar()}${resumeBar()}${coachCard()}<div class="week">${Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i), evs = eventsOn(d), rest = !evs.some(e => ruleFor(e));
    return `<button class="wd ${i ? '' : 'is'}" data-a="goday" data-d="${d}"><span class="wdate"><b>${fromYmd(d).getDate()}</b>${fmtDay(d, { weekday: 'short' })}</span>
      <span class="wev">${evs.map(e => `<span class="${isDone(e) ? 'done' : !e.allDay && e.end < Date.now() ? 'late' : ruleFor(e) ? 'sport' : ''}">${icon(isDone(e) ? 'check' : evIcon(e))}<i>${e.allDay ? '' : hm(e.start)}</i><em>${esc(cleanTitle(e.title))}</em></span>`).join('')}
      ${rest ? `<span class="rest">${icon('moon')}<em>Ruhetag</em></span>` : ''}</span></button>`;
  }).join('')}</div>`;
}
const secs = s => s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} s`;
function blockText(b) {
  if (b.t === 'include') return `${S.workouts[b.w]?.name.split(' + ')[0] || b.w} (ohne Prävention)`;
  if (b.t === 'time') return `${b.name} ${secs(b.s)}`;
  if (b.t === 'int') return `${b.name} ${b.sets > 1 ? b.sets + '× ' : ''}${b.rounds}× ${b.work}/${b.rest} s${b.opt ? ' (optional)' : ''}`;
  return `${b.sets}× ${b.ex.map(id => S.ex[id]?.name).filter(Boolean).join(' + ')}`;
}
function vWorkouts() {
  return `${topbar('Workouts')}${resumeBar()}${laufBtn()}<div class="wlist">${Object.entries(S.workouts).map(([id, w]) => {
    const last = S.log.find(l => l.wid === id);
    return `<article class="wk"><span class="wi">${icon(w.icon || 'dumbbell')}</span><div><h2>${esc(w.name)}</h2><p>${w.blocks.map(b => esc(blockText(b))).join(' · ')}</p>
      <button class="look" data-a="exList" data-w="${esc(id)}">${icon('circle-help')}Übungen ansehen</button>
      <small>${last ? 'Zuletzt ' + fmtDay(ymd(last.date), { day: 'numeric', month: 'long' }) : 'Noch nicht gemacht'}</small></div>
      <div class="wa"><button class="go" data-a="start" data-w="${esc(id)}">${icon('play')}Starten</button>${btn('edit', 'pencil', w.name + ' bearbeiten', `data-w="${esc(id)}"`)}</div></article>`;
  }).join('')}</div><button class="soft wide" data-a="newWorkout">${icon('plus')}Eigenes Workout</button>`;
}

// ---- Verlauf ----
const TESTS = { '3km': '3 km', '30m': '30 m Sprint', '6x30': '6× 30 m' };
const num = (n, d = 2) => n.toFixed(d).replace('.', ',');
const testText = t => t.type === '3km' ? mmss(t.vals[0]) + ' min' : t.type === '30m' ? num(Math.min(...t.vals)) + ' s' : `${num(Math.min(...t.vals))} / ${num(Math.max(...t.vals))} s`;
const testGoal = (k, ts, best) => k === '3km' ? `unter ${mmss(Math.floor(best * .99))} min` : k === '30m' ? `${num(best - .02)} s` : `langsamster Sprint unter ${num(Math.min(...ts.map(t => Math.max(...t.vals))) - .03)} s`;
function vHistory() {
  const tabs = [['form', 'Form'], ['log', 'Workouts'], ['ex', 'Übungen'], ['tests', 'Tests']];
  let h = histTab === 'form' ? vForm() : '';
  if (histTab === 'log') h = S.log.map(l => `<button class="hl" data-a="log" data-id="${esc(l.id)}"><span class="wdate"><b>${new Date(l.date).getDate()}</b>${new Date(l.date).toLocaleDateString('de-DE', { month: 'short' })}</span><span class="hm"><b>${esc(l.name)}</b><span>${esc(logText(l))}${l.partial ? ' · Rest folgt' : ''}</span></span>${l.prs?.length ? `<span class="pr">${icon('trophy')}${l.prs.length}</span>` : ''}${icon('chevron-right')}</button>`).join('') || '<p class="hint">Noch kein Workout.</p>', h += skipList();
  if (histTab === 'ex') h = Object.entries(S.ex).filter(([id, x]) => x.kind !== 'check' && !MOB.includes(id)).map(([id, x]) => {
    const all = S.log.flatMap(l => l.items.filter(i => i.ex === id && i.vals.length).map(i => ({ ...i, date: l.date }))), last = all[0], best = Math.max(0, ...all.filter(i => i.lvl === x.lvl).flatMap(i => i.vals));
    const up = last && canLevel(last), goal = last && !up && goalFor(id, last.n || last.vals.length);
    return `<div class="xr ${up ? 'up' : ''}"><div><button class="xn" data-a="guide" data-x="${esc(id)}"><b>${esc(x.name)}</b>${icon('circle-help')}</button><small>${esc(x.levels[x.lvl] || (x.kind === 'hold' ? `${x.s} s halten` : `Ziel ${x.lo === x.hi ? x.hi : x.lo + '–' + x.hi}`))}</small></div>
      <div class="xv"><b>${last ? last.vals.join('/') : '–'}</b><small>${best ? 'Bestwert ' + best : 'Noch keine Werte'}</small></div>
      ${goal ? `<p class="ng">${icon('flag')}<span>Nächstes Mal <b>${goal.vals.join('/')}${x.kind === 'hold' ? ' s' : ''}</b><small>${esc(goal.why)}</small></span></p>` : ''}
      ${up ? `<button class="go" data-a="level" data-x="${esc(id)}">${icon('chevron-up')}Nächste Stufe! ${esc(x.levels[x.lvl + 1])}</button>` : ''}</div>`;
  }).join('');
  if (histTab === 'tests') h = Object.entries(TESTS).map(([k, n]) => {
    const ts = S.tests.filter(t => t.type === k).sort((a, b) => b.date.localeCompare(a.date)), v = t => Math.min(...t.vals), best = ts.length ? Math.min(...ts.map(v)) : 0;
    return `<section class="tc"><h2>${n}</h2>${k === '6x30' && ts.length ? '<small>schnellster / langsamster</small>' : ''}${ts.map((t, i) => { const p = ts[i + 1], d = p ? v(t) - v(p) : 0; return `<button data-a="testEdit" data-id="${esc(t.id)}"><span>${fmtDay(t.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><b>${testText(t)}</b>${v(t) === best ? icon('trophy') : ''}${p && d ? `<em class="${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${k === '3km' ? mmss(Math.abs(d)) : num(Math.abs(d))}</em>` : ''}</button>`; }).join('') || '<p class="hint">Noch kein Test.</p>'}${ts.length && S.set.goals ? `<p class="ng">${icon('flag')}<span>Nächstes Ziel <b>${testGoal(k, ts, best)}</b></span></p>` : ''}</section>`;
  }).join('') + `<button class="cta" data-a="test">${icon('plus')}Test eintragen</button>`;
  return `${topbar('Verlauf')}<div class="tabs">${tabs.map(([k, n]) => `<button data-a="tab" data-t="${k}" aria-pressed="${k === histTab}">${n}</button>`).join('')}</div><div class="hist">${h}</div>`;
}

// ---- Workout-Modus ----
function vRun() {
  const A = S.active; if (!A) { view = 'today'; return vToday(); }
  const st = A.steps[A.i], T = A.timer, ev = S.events[A.evId], x = st.t === 'set' ? S.ex[st.ex] : null;
  const head = `<header class="rh">${btn('quit', 'x', 'Workout beenden')}<i class="track"><i style="width:${A.i / A.steps.length * 100}%"></i></i><span id="clock">${mmss((Date.now() - A.start) / 1000)}</span></header>`;
  const desc = ev?.desc ? `<details class="rd"><summary>${icon('info')}Plan aus dem Kalender</summary><p>${esc(plainText(ev.desc))}</p></details>` : '';
  const foot = () => `<footer class="rf">${btn('back', 'undo-2', 'Einen Schritt zurück', A.res.length || T ? '' : 'disabled')}${help}${btn('skip', 'skip-forward', 'Überspringen')}</footer>`;
  const gid = stepGuide(st), help = gid ? `<button class="help" data-a="guide" data-x="${esc(gid)}">${icon('circle-help')}So geht’s</button>` : '';
  const label = s => s.t === 'set' ? `${S.ex[s.ex]?.name}${s.n > 1 ? `, Satz ${s.r + 1}` : ''}` : s.name;
  if (T) {
    const P = T.ph[T.i], nx = T.ph[T.i + 1], rest = T.what === 'rest', b = st.t === 'int' ? st : null, paused = T.left != null, mob = !rest && x && MOB.includes(st.ex);
    return `<div class="run timer ${mob ? 'mob' : ''} ${P.k} ${paused ? 'paused' : ''}">${head}
      <h1>${esc(rest ? 'Pause' : mob ? x.name : P.l)}</h1><p class="sub">${rest ? '' : b && P.r ? `Runde ${P.r}/${b.rounds}${b.sets > 1 ? ` · Satz ${P.s1}/${b.sets}` : ''}` : esc(mob ? P.l : x ? x.name : st.name)}&nbsp;</p>${mob ? svgFig(st.ex, 0, `id="fig" data-g="${st.ex}" aria-hidden="true"`) : ''}
      <div class="ring"><svg viewBox="0 0 300 300"><circle class="rb" cx="150" cy="150" r="140"/><circle class="rfill" id="ring" cx="150" cy="150" r="140" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/></svg><div id="tsec" role="timer"></div></div>
      <p class="upnext">${rest ? `Gleich: <b>${esc(label(st))}</b>` : nx ? `Danach: <b>${esc(nx.l)}</b> ${secs(nx.s)}` : '&nbsp;'}</p>
      <div class="tb">${rest ? `<button class="soft" data-a="tadd" data-n="-15">−15 s</button><button class="cta" data-a="tdone">Weiter</button><button class="soft" data-a="tadd" data-n="15">+15 s</button>`
        : `<button class="cta" data-a="tpause">${icon(paused ? 'play' : 'pause')}${paused ? 'Weiter' : 'Anhalten'}</button><button class="soft" data-a="tdone">${icon('check')}Fertig</button>`}</div>${foot()}</div>`;
  }
  let body;
  if (st.t === 'set') {
    const last = lastVals(st.ex), lvl = x.levels[x.lvl], alt = x.alt ? x.alt[st.r % x.alt.length] : '', dots = Array.from({ length: st.n }, (_, i) => `<i class="${i < st.r ? 'd' : i === st.r ? 'c' : ''}"></i>`).join('');
    const grp = st.group && !MOB.includes(st.ex) ? `<div class="grp"><span>${st.gl}</span>${st.group.map(id => `<b class="${id === st.ex ? 'c' : ''}">${esc(S.ex[id].name)}</b>`).join('')}</div>` : '';
    body = `<div class="rx">${grp}<h1>${esc(x.name)}</h1><p class="sub">${[lvl, alt, x.side && x.kind === 'reps' ? 'pro ' + x.side : ''].filter(Boolean).map(esc).join(' · ')}</p>
      <div class="dots">${MOB.includes(st.ex) ? `<span>Übung ${st.group ? st.group.indexOf(st.ex) + 1 : 1} von ${st.group?.length || 1}, läuft von selbst weiter</span>` : dots}<span ${MOB.includes(st.ex) ? 'hidden' : ''}>${st.gl === 'Zirkel' && st.group ? 'Runde' : 'Satz'} ${st.r + 1} von ${st.n}</span></div></div>`;
    if (x.kind === 'reps') body += `<div class="cnt ${A.val >= (st.goal ?? Infinity) ? 'hit' : ''}">${btn('val', 'minus', 'Weniger', 'data-n="-1"')}<div><output id="val">${A.val}</output>${st.goal != null ? `<span class="goal">${icon('flag')}Ziel heute: ${st.goal}</span>` : ''}<small>${last ? `Zuletzt ${last.join('/')}` : `Bereich ${x.lo === x.hi ? x.hi : x.lo + '–' + x.hi}`}</small></div>${btn('val', 'plus', 'Mehr', 'data-n="1"')}</div>
      ${st.up && !A.res.some(r => r.ex === st.ex) ? `<button class="soft wide lvup" data-a="levelRun" data-x="${esc(st.ex)}">${icon('chevron-up')}Nächste Stufe: ${esc(x.levels[x.lvl + 1])}</button>` : `<p class="tip">${esc(st.why || x.tip || '')}</p>`}<button class="cta huge" data-a="setDone">${icon('check')}Satz fertig</button>`;
    else if (x.kind === 'hold') body += `<div class="cnt hold"><div><output>${st.goal || x.s}</output><small>Sekunden${x.side ? ' pro ' + x.side : ''}</small></div></div><p class="tip">${esc(st.why || x.tip || '')}</p><button class="cta huge" data-a="hold">${icon('play')}Start</button>`;
    else body += `<div class="cnt hold"><div><output>${st.r + 1}<sub>/${st.n}</sub></output></div></div>${x.tip ? `<p class="tip">${esc(x.tip)}</p>` : ''}<button class="cta huge" data-a="setDone">${icon('check')}Geschafft</button>`;
  } else {
    const s = (k, l, d, u = '') => `<div class="cfg"><span>${l}</span>${btn('cfg', 'minus', l + ' weniger', `data-k="${k}" data-n="${-d}"`)}<b>${k === 's' ? Math.round(st.s / 60) : st[k]}${u}</b>${btn('cfg', 'plus', l + ' mehr', `data-k="${k}" data-n="${d}"`)}</div>`;
    body = `<div class="rx"><h1>${esc(st.name)}</h1><p class="sub">${st.t === 'int' ? `${esc(st.wl)} / ${esc(st.rl)}${st.opt ? ' · optional' : ''}` : 'Auf Zeit'}</p></div>
      <div class="cfgs">${st.t === 'time' ? s('s', 'Minuten', 60) : s('sets', 'Sätze', 1) + s('rounds', 'Runden', 1) + s('work', 'Arbeit', 1, ' s') + s('rest', 'Pause', 5, ' s') + (st.sets > 1 ? s('setRest', 'Satzpause', 15, ' s') : '')}</div>
      <button class="cta huge" data-a="runStart">${icon('play')}Start</button><button class="soft wide" data-a="sigTest">${icon('volume-2')}Signale testen</button><p class="tip">Lass den Bildschirm an, gesperrt gibt das Handy keine Signale.</p>`;
  }
  return `<div class="run">${head}${body}${desc}${foot()}</div>`;
}
function vFinish() {
  const l = finished; if (!l) { view = 'today'; return vToday(); }
  const n = streak(), ups = l.items.filter(canLevel), reps = totalReps(l);
  const gi = l.items.filter(i => i.goal?.length), hit = gi.filter(goalHit).length;
  const nextGoal = it => { const g = it.ex && S.ex[it.ex] && goalFor(it.ex, it.n || it.vals.length); return !g ? '' : g.up ? 'nächste Stufe' : g.vals.join('/') + (it.kind === 'hold' ? ' s' : ''); };
  return `<div class="win"><div class="burst">${icon('trophy')}</div><h1>${l.wid === 'R' ? 'Lauf gespeichert!' : 'Workout geschafft!'}</h1><p>${esc(l.name)}</p>
    <div class="stats">${l.items[0]?.km ? `<div><b>${kmText(l.items[0].km)}</b><span>Kilometer</span></div>` : ''}${l.dur ? `<div><b>${mmss(l.dur)}</b><span>Dauer</span></div>` : ''}${reps ? `<div><b>${reps}</b><span>Wiederholungen</span></div>` : ''}<div class="${l.prs.length ? 'hot' : ''}"><b>${l.prs.length}</b><span>${l.prs.length === 1 ? 'Rekord' : 'Rekorde'}</span></div></div>
    <div class="bigstreak">${icon('flame')}<b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'} am Stück</div>
    <div class="xp"><b>+${xpOf(l)} Punkte</b><span>Level ${level().n} · ${level().title}</span><i class="track"><i style="width:${level().left / level().need * 100}%"></i></i></div>
    ${l.prs.map(p => `<div class="prr">${icon('trophy')}<span>${esc(p.name)}</span><b>${p.v} ${p.u}</b><small>vorher ${p.old}</small></div>`).join('')}
    ${ups.map(it => `<div class="prr lv">${icon('chevron-up')}<span>${esc(it.name)}<small>Nächste Stufe!</small></span><button class="go" data-a="level" data-x="${esc(it.ex)}">${esc(S.ex[it.ex].levels[it.lvl + 1])}</button></div>`).join('')}
    ${gi.length ? `<div class="goals">${icon('flag')}<b>${hit} von ${gi.length}</b> Zielen geschafft</div>` : ''}
    <ul class="sum">${l.items.map(it => `<li class="${goalHit(it) ? 'ok' : ''}">${it.txt ? esc(it.txt) : `<span>${goalHit(it) ? icon('check') : ''}${esc(it.name)}${nextGoal(it) ? `<small>Nächstes Mal: ${esc(nextGoal(it))}</small>` : ''}</span><b>${esc(it.kind === 'check' ? it.vals.length + '×' : it.vals.join('/') + (it.kind === 'hold' ? ' s' : ''))}</b>`}</li>`).join('')}</ul>
    ${laufDone(l)}
    ${l.evId ? `<p class="hint">${icon(S.set.demo ? 'info' : 'calendar')}${S.set.demo ? 'Im Beispieltag abgehakt, mit Zusammenfassung in der Beschreibung.' : S.arch[l.evId] ? 'Erledigt. Der Termin wird aus deinem Kalender gelöscht, deine Werte bleiben im Verlauf.' : S.queue.length ? 'Termin abgehakt. Google bekommt es, sobald du verbunden bist.' : 'Termin im Kalender abgehakt, Zusammenfassung angehängt.'}</p>` : `<button class="soft wide" data-a="logEvent">${icon('calendar-plus')}In den Kalender eintragen</button>`}
    <button class="cta huge" data-a="go" data-v="today">Fertig</button></div>`;
}

// ---- Einstellungen ----
const toOpts = sel => [...Object.entries(S.workouts).map(([k, w]) => [k, w.name]), ['TEST', 'Test-Erfassung'], ['VEREIN', 'Vereinstermin']].map(([k, n]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
const sw = (k, ic, l, d) => `<label class="sw">${icon(ic)}<span>${l}<small>${d}</small></span><input type="checkbox" id="sw-${k}" data-c="toggle" data-k="${k}" ${S.set[k] ? 'checked' : ''}></label>`;
function vSettings() {
  const on = S.set.connected;
  return `<header class="top">${btn('go', 'chevron-left', 'Zurück', 'data-v="today"')}<h1>Einstellungen</h1></header>${syncBar()}
  <section class="sec"><h2>Google Kalender</h2>
    ${on ? `<p class="ok">${icon('cloud-check')}Verbunden${S.set.synced ? `, zuletzt geladen ${hm(S.set.synced)}` : ''}</p>` : `<p>${S.set.clientId ? 'Melde dich mit dem Google-Konto an, in dem dein Kalender liegt.' : 'Einmal einrichten, dauert etwa 10 Minuten. Am besten am Computer.'}</p>`}
    <label class="fld">Client-ID<input id="cid" data-c="cid" value="${esc(S.set.clientId)}" placeholder="…apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <div class="btns"><button class="cta" data-a="connect">${on ? 'Neu anmelden' : 'Mit Google anmelden'}</button>${on ? `<button class="soft" data-a="sync">${icon('refresh-cw')}Jetzt laden</button><button class="soft" data-a="disconnect">Trennen</button>` : ''}<button class="soft" data-a="redirect">Ohne Popup anmelden</button></div>
    <details ${on || S.set.clientId ? '' : 'open'}><summary>${icon('chevron-down')}So bekommst du die Client-ID</summary><ol class="steps">
      <li><a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> öffnen, <b>Projekt erstellen</b>, Name z. B. „Flügel“.</li>
      <li><a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noopener">Google Calendar API</a> öffnen und <b>Aktivieren</b>.</li>
      <li><a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">Google Auth Platform</a> einrichten: Zielgruppe <b>Extern</b>, dann unter Zielgruppe deine eigene Gmail-Adresse als <b>Testnutzer</b> hinzufügen.</li>
      <li><a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Clients</a>, <b>Client erstellen</b>, Typ <b>Webanwendung</b>.</li>
      <li>Autorisierte JavaScript-Quelle: <code>${esc(location.origin)}</code></li>
      <li>Autorisierte Weiterleitungs-URI: <code>${esc(redirectUri())}</code></li>
      <li>Client-ID kopieren, oben einfügen, anmelden. Bei „Google hat diese App nicht überprüft“ auf <b>Weiter</b>: Es ist deine eigene App.</li></ol></details></section>
  <section class="sec"><h2>Verhalten</h2>${sw('sound', 'volume-2', 'Töne', 'Countdown und Timer-Ende')}${sw('voice', 'volume-2', 'Ansagen beim Laufen', 'Sagt Runde und Pause über deine Kopfhörer an')}${sw('vibe', 'vibrate', 'Vibration', 'Nur auf Android, das iPhone erlaubt es Web-Apps nicht')}${sw('coach', 'goal', 'Fußball-Coach', 'Passt Workouts an Spiele und Vereinstraining im Kalender an')}${sw('eat', 'utensils', 'Essen und Trinken', 'Vier Haken am Tag und Tipps rund ums Training')}${sw('goals', 'flag', 'Ziele automatisch steigern', 'Rechnet aus deinen letzten Werten das Ziel für heute')}${sw('purge', 'trash-2', 'Erledigtes aus Kalender löschen', 'Aus: Termine bleiben mit ✅ und Zusammenfassung stehen')}${sw('auto', 'refresh-cw', 'Verbunden bleiben', 'Meldet sich selbst neu bei Google an, wenn der Zugriff abläuft')}${sw('remind', 'bell', 'Erinnerung 10 min vorher', 'Nur solange die App läuft. Neue Termine aus der App erinnern auch über Google Kalender')}</section>
  <section class="sec"><h2>Termin → Workout</h2><p>Steht der Text im Titel, gilt die Zuordnung. Die oberste passende gewinnt.</p>
    ${S.rules.map((r, i) => `<div class="rule"><input id="rq${i}" data-c="ruleQ" data-i="${i}" value="${esc(r.q)}" aria-label="Text im Titel"><select id="rt${i}" data-c="ruleT" data-i="${i}" aria-label="Ziel">${toOpts(r.to)}</select>${btn('ruleUp', 'chevron-up', 'Nach oben', `data-i="${i}" ${i ? '' : 'disabled'}`)}${btn('ruleDel', 'trash-2', 'Löschen', `data-i="${i}"`)}</div>`).join('')}
    <button class="soft wide" data-a="ruleAdd">${icon('plus')}Zuordnung</button></section>
  <section class="sec"><h2>Daten</h2><p>Alles liegt nur auf diesem Gerät. Mit Export und Import nimmst du es auf ein anderes mit.</p>
    <div class="btns"><button class="soft" data-a="export">${icon('download')}Export</button><button class="soft" data-a="import">${icon('upload')}Import</button><input type="file" id="file" accept=".json,application/json" data-c="file" hidden>
    ${S.set.demo && !DEMO ? '<button class="soft" data-a="demoOff">Beispieltag beenden</button>' : !on && !S.set.demo ? '<button class="soft" data-a="demo">Beispieltag laden</button>' : ''}</div><p><a href="datenschutz.html">Datenschutz</a></p></section>`;
}

// ---- Blätter (Dialoge) ----
let sheetFn = null;
const dlg = () => document.getElementById('sheet');
const sheetOpen = () => !!dlg()?.open;
function sheet(fn) { sheetFn = fn; const d = dlg(), y = d.querySelector('.sb')?.scrollTop || 0, was = d.open; d.innerHTML = `<div class="sb">${fn()}</div>`; if (!was) d.showModal(); else d.querySelector('.sb').scrollTop = y; }
const closeSheet = () => { sheetFn = null; if (dlg().open) dlg().close(); };
const shHead = t => `<header class="sh"><h2>${esc(t)}</h2>${btn('close', 'x', 'Schließen')}</header>`;
const at = p => p.split('.').reduce((o, k) => o?.[k], S);
const step = (p, l, d = 1, u = '', min = 0) => `<div class="cfg"><span>${l}</span>${btn('num', 'minus', l + ' weniger', `data-p="${p}" data-n="${-d}" data-min="${min}"`)}<b>${at(p)}${u}</b>${btn('num', 'plus', l + ' mehr', `data-p="${p}" data-n="${d}" data-min="${min}"`)}</div>`;
function editSheet(wid) {
  const w = S.workouts[wid];
  const exOpts = Object.entries(S.ex).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, x]) => `<option value="${esc(k)}">${esc(x.name)}</option>`).join('');
  const txt = (p, l) => `<label class="fld">${l}<input data-c="text" data-p="${p}" value="${esc(at(p))}"></label>`;
  return `${shHead('Workout bearbeiten')}${txt(`workouts.${wid}.name`, 'Name')}
  ${w.blocks.map((b, i) => {
    const p = `workouts.${wid}.blocks.${i}`, bi = `data-w="${esc(wid)}" data-i="${i}"`;
    let h = '';
    if (b.t === 'time') h = txt(p + '.name', 'Name') + step(p + '.s', 'Sekunden', 60, '', 60);
    else if (b.t === 'include') h = `<p>Alle Übungen aus „${esc(S.workouts[b.w]?.name)}“ ohne Prävention. Du änderst sie dort.</p>`;
    else if (b.t === 'int') h = txt(p + '.name', 'Name') + step(p + '.sets', 'Sätze', 1, '', 1) + step(p + '.rounds', 'Runden', 1, '', 1) + step(p + '.work', 'Arbeit', 1, ' s', 1) + step(p + '.rest', 'Pause', 5, ' s') + step(p + '.setRest', 'Satzpause', 15, ' s');
    else h = step(p + '.sets', b.t === 'circuit' ? 'Runden' : 'Sätze', 1, '', 1) + step(p + '.rest', b.t === 'circuit' ? 'Rundenpause' : 'Pause', 15, ' s') + b.ex.map((id, j) => {
      const x = S.ex[id]; if (!x) return ''; const e = `ex.${id}`;
      return `<details class="xe"><summary>${esc(x.name)}</summary>${txt(e + '.name', 'Name')}${x.kind === 'reps' ? step(e + '.lo', 'Wdh. von', 1, '', 1) + step(e + '.hi', 'Wdh. bis', 1, '', 1) : x.kind === 'hold' ? step(e + '.s', 'Halten', 5, ' s', 5) : ''}
        ${x.levels.length ? `<label class="fld">Stufe<select data-c="lvl" data-x="${esc(id)}">${x.levels.map((l, n) => `<option value="${n}" ${n === x.lvl ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
        <button class="soft" data-a="exDel" ${bi} data-j="${j}">${icon('trash-2')}Aus Workout nehmen</button></details>`;
    }).join('') + `<label class="fld">Übung dazu<select data-c="exAdd" ${bi}><option value="">Auswählen …</option>${exOpts}<option value="+reps">Neu: Wiederholungen</option><option value="+hold">Neu: Halten auf Zeit</option></select></label>`;
    const nm = { sets: b.ex?.length > 1 ? 'Supersatz' : 'Sätze', circuit: 'Zirkel', int: 'Intervalle', time: 'Zeit', include: 'Oberkörper' }[b.t];
    return `<section class="blk"><header><h3>${nm}</h3>${btn('blkUp', 'chevron-up', 'Nach oben', `${bi} ${i ? '' : 'disabled'}`)}${btn('blkDel', 'trash-2', 'Block löschen', bi)}</header>${h}</section>`;
  }).join('')}
  <label class="fld">Block dazu<select data-c="blkAdd" data-w="${esc(wid)}"><option value="">Auswählen …</option><option value="sets">Sätze oder Supersatz</option><option value="circuit">Zirkel</option><option value="int">Intervalle</option><option value="time">Zeit</option></select></label>
  <button class="cta" data-a="close">Fertig</button>${WORKOUTS[wid] ? '' : `<button class="soft wide" data-a="wkDel" data-w="${esc(wid)}">${icon('trash-2')}Workout löschen</button>`}`;
}
function logSheet(id) {
  const l = S.log.find(x => x.id === id), ids = [...new Set([...l.items.map(i => i.ex).filter(Boolean), ...(S.workouts[l.wid] ? buildSteps(l.wid).filter(s => s.ex).map(s => s.ex) : [])])];
  return `${shHead(l.name)}<p class="hint">${new Date(l.date).toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>
  ${l.items.filter(i => i.txt).map(i => `<p>${esc(i.txt)}</p>`).join('')}${logImg(l)}${l.wid === 'R' || l.img ? `<button type="button" class="soft wide" data-a="laufFix" data-id="${esc(l.id)}">${icon('pencil')}Strecke und Zeit ändern</button>` : ''}<form data-f="log" data-id="${esc(id)}">${ids.filter(k => S.ex[k]?.kind !== 'check').map(k => { const it = l.items.find(i => i.ex === k), n = it?.name || S.ex[k].name; return `<label class="fld row2"><span>${esc(n)}</span><input name="${esc(k)}" inputmode="text" value="${it ? it.vals.join('/') : ''}" placeholder="z. B. 7/5/5/4"></label>`; }).join('')}
  <label class="fld row2"><span>Dauer in Minuten</span><input name="_dur" inputmode="numeric" value="${l.dur ? Math.round(l.dur / 60) : ''}"></label>
  <button class="cta">Speichern</button></form><button class="soft wide" data-a="logDel" data-id="${esc(id)}">${icon('trash-2')}Eintrag löschen</button>`;
}
function testSheet(ev, t) {
  const type = t?.type || testType;
  const f = (n, l, v = '') => `<label class="fld row2"><span>${l}</span><input name="${n}" inputmode="${type === '3km' ? 'text' : 'decimal'}" value="${v}" placeholder="${type === '3km' ? '12:30' : '4,35'}"></label>`;
  return `${shHead(t ? 'Test bearbeiten' : 'Test eintragen')}${t ? '' : `<div class="tabs">${Object.entries(TESTS).map(([k, n]) => `<button data-a="ttype" data-t="${k}" data-id="${esc(ev?.id || '')}" aria-pressed="${k === type}">${n}</button>`).join('')}</div>`}
  ${ev?.desc ? `<p class="hint">${esc(plainText(ev.desc))}</p>` : ''}
  <form data-f="test" data-type="${type}" data-ev="${esc(ev?.id || '')}" data-id="${esc(t?.id || '')}">${type === '3km' ? f('v0', 'Zeit (min:s)', t ? mmss(t.vals[0]) : '') : type === '30m' ? [0, 1, 2].map(i => f('v' + i, `Versuch ${i + 1} (s)`, t?.vals[i] != null ? num(t.vals[i]) : '')).join('') : f('v0', 'Schnellster (s)', t ? num(t.vals[0]) : '') + f('v1', 'Langsamster (s)', t ? num(t.vals[1]) : '')}
  <button class="cta">Speichern</button></form>${t ? `<button class="soft wide" data-a="testDel" data-id="${esc(t.id)}">${icon('trash-2')}Löschen</button>` : ''}`;
}
let testType = '3km';
function addSheet() {
  const d = new Date(Math.ceil((Date.now() + 6e4) / 9e5) * 9e5);
  return `${shHead('Neuer Termin')}<form data-f="add"><label class="fld">Titel<input name="t" id="add-t" required autocomplete="off" placeholder="z. B. Lernen IM"></label>
  <label class="fld">Datum<input type="date" name="d" required value="${day}"></label>
  <div class="two"><label class="fld">Uhrzeit<input type="time" name="h" required value="${hm(d)}"></label><label class="fld">Dauer<select name="m">${[15, 30, 45, 60, 90, 120, 180].map(m => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${m} min</option>`).join('')}</select></label></div>
  <button class="cta">Anlegen</button></form>${laufBtn()}`;
}
const quitSheet = () => `${shHead('Workout beenden?')}<div class="col"><button class="cta" data-a="close">Weiter trainieren</button><button class="soft wide" data-a="quitSave">${icon('check')}Beenden und speichern</button><button class="soft wide danger" data-a="quitDrop">${icon('trash-2')}Verwerfen</button></div>`;
