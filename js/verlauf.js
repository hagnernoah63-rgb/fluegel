// Verlauf: Form, Workouts, Übungen und Tests zum Anschauen
let calM = 0, logMax = 15, barSel = {};
const kindOf = l => l.wid === 'J' ? 'mob' : ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'R'].includes(l.wid) ? 'jog' : 'pow';
const KIND = { pow: ['dumbbell', 'Kraft'], jog: ['footprints', 'Laufen'], mob: ['heart-pulse', 'Mobility'], team: ['users', 'Verein'], ok: ['check', 'Training'] };
const logsOn = d => S.log.filter(l => ymd(l.date) === d);
// Was an einem Tag gemacht wurde, das Wichtigste zuerst
const dayKind = d => { const k = logsOn(d).map(kindOf); return ['pow', 'jog', 'mob'].find(x => k.includes(x)) || (teamPast(d) || teamPast(d, 'power') ? 'team' : S.days[d] === 'train' ? 'ok' : ''); };
const ringSvg = (pct, cls, inner) => `<div class="rg ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/><circle class="f" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${Math.max(0, Math.min(100, pct))} 100" ${pct <= 0 ? 'hidden' : ''}/></svg><div>${inner}</div></div>`;
const hrs = s => s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))} h`;
const weeks8 = f => { const m = monday(ymd(Date.now())); return Array.from({ length: 8 }, (_, i) => { const a = addDays(m, (i - 7) * 7), b = addDays(a, 7); return { a, v: f(l => { const d = ymd(l.date); return d >= a && d < b; }) }; }); };
// Balken der letzten 8 Wochen. Antippen zeigt den Wert, ohne Tippen gilt diese Woche.
function barChart(id, title, W, fmt) {
  const i = barSel[id] ?? 7, max = Math.max(...W.map(w => w.v)) || 1, name = k => k === 7 ? 'Diese Woche' : k === 6 ? 'Letzte Woche' : `Woche ab ${fmtDay(W[k].a, { day: 'numeric', month: 'long' })}`;
  return `<section class="bx"><div class="bh"><h2>${title}</h2><div><b>${fmt(W[i].v)}</b><small>${name(i)}</small></div></div>
    <div class="bars">${W.map((w, k) => `<button data-a="bar" data-c="${id}" data-i="${k}" aria-pressed="${k === i}" aria-label="${name(k)}: ${fmt(w.v)}"><i><i style="height:${w.v ? Math.max(4, w.v / max * 100) : 0}%"></i></i><small>${fromYmd(w.a).getDate()}.${fromYmd(w.a).getMonth() + 1}.</small></button>`).join('')}</div></section>`;
}
// Linie mit letztem Punkt. flip: kleiner ist besser, also zeigt oben immer Fortschritt
function lineSvg(v, flip, w = 100, h = 36) {
  const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1, P = v.map((x, i) => [5 + i * (w - 10) / (v.length - 1), hi === lo ? h / 2 : 5 + (h - 10) * ((flip ? x - lo : hi - x) / r)]);
  return `<svg class="ls" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${P.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}"/><circle cx="${P.at(-1)[0]}" cy="${P.at(-1)[1]}" r="4"/></svg>`;
}
function vForm() {
  const L = level(), R = recovery(), C = cycle(), today = ymd(Date.now()), m = monday(today), pr = S.log.reduce((s, l) => s + (l.prs?.length || 0), 0), bd = badges(), got = bd.filter(b => b.n >= b.of), open = bd.filter(b => b.n < b.of).sort((a, b) => b.n / b.of - a.n / a.of);
  const bdg = b => `<div class="${b.n >= b.of ? 'ok' : ''}">${ringSvg(b.n / b.of * 100, 'sm', icon(b.i))}<b>${b.t}</b><small>${b.n >= b.of || b.of === 1 ? b.d : `${b.n} von ${b.of}`}</small></div>`;
  return `<section class="hx">${ringSvg(L.left / L.need * 100, 'lv', `<b>${L.n}</b><span>Level</span>`)}<h2>${L.title}</h2><p>Noch ${L.need - L.left} Punkte bis Level ${L.n + 1}</p>
    <div class="h3"><div><b>${S.log.length}</b><span>Workouts</span></div><div><b>${Math.round(S.log.reduce((s, l) => s + (l.dur || 0), 0) / 3600)} h</b><span>Trainiert</span></div><div><b>${pr}</b><span>${pr === 1 ? 'Rekord' : 'Rekorde'}</span></div></div></section>
  <section class="bx"><h2>Diese Woche</h2><div class="wkd">${Array.from({ length: 7 }, (_, i) => { const d = addDays(m, i), k = d <= today ? dayKind(d) : ''; return `<div class="${k ? 'on ' + k : d < today ? 'off' : ''} ${d === today ? 'td' : ''}"><span>${k ? icon(KIND[k][0]) : d < today ? icon('moon') : fromYmd(d).getDate()}</span><small>${fmtDay(d, { weekday: 'short' }).replace('.', '')}</small></div>`; }).join('')}</div>
    <div class="pill ${S.set.eat ? 'p5' : ''}">${weekStats().map(s => `<div class="${s.n >= s.of ? 'ok' : ''}"><b>${s.n}/${s.of}</b><span>${s.t}</span><i class="track"><i style="width:${Math.min(100, s.n / s.of * 100)}%"></i></i></div>`).join('')}</div>
    <p class="hint">${C.deload ? 'Entlastungswoche: Beim Krafttraining machst du weniger Sätze. Danach bist du stärker.' : `Aufbauwoche ${C.week} von 3, danach kommt eine leichtere.`}</p></section>
  <section class="bx"><h2>Erholung</h2><div class="rc">${Object.entries(R).map(([k, v]) => `<div>${ringSvg(v, v >= 80 ? 'g' : v >= 55 ? 'y' : 'r', `<b>${v}%</b>`)}<div><b>${k}</b><small>${v >= 80 ? 'Bereit' : v >= 55 ? 'Fast fit' : 'Schonen'}</small></div></div>`).join('')}</div><button class="soft wide" data-a="start" data-w="J">${icon('play')}7 min Mobility</button></section>
  ${S.log.length ? barChart('zeit', 'Trainingszeit', weeks8(f => S.log.filter(f).reduce((s, l) => s + (l.dur || 0), 0)), hrs) : ''}
  ${runStats()}
  <section class="bx"><div class="bh"><h2>Abzeichen</h2><div><b>${got.length} von ${bd.length}</b></div></div><div class="bdg">${[...got, ...open].map(bdg).join('')}</div></section>`;
}
function runStats() {
  const R = allRuns(), W = weeks8(f => R.filter(f).reduce((s, r) => s + r.km, 0)), f = R.filter(r => r.km >= 3).map(r => r.sec / r.km);
  return `${R.length ? barChart('km', 'Kilometer', W, v => kmText(Math.round(v * 10) / 10) + ' km') : ''}<section class="bx rn"><h2>Laufen</h2>${R.length ? `<div class="pill p3"><div><b>${kmText(Math.round(W[7].v * 10) / 10)}</b><span>km diese Woche</span></div><div><b>${kmText(Math.max(...R.map(r => r.km)))}</b><span>km am weitesten</span></div><div><b>${f.length ? pace(Math.min(...f)) : '–'}</b><span>bestes Tempo</span></div></div>` : '<p class="hint">Mach einen Screenshot von deinem Lauf und lade ihn hier hoch.</p>'}${laufBtn()}</section>`;
}
function monthCal() {
  const n = new Date(), a = new Date(n.getFullYear(), n.getMonth() + calM, 1), first = ymd(a.getTime()), days = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(), lead = (a.getDay() + 6) % 7, today = ymd(Date.now()), D = Array.from({ length: days }, (_, i) => addDays(first, i)), c = D.filter(d => d <= today && dayKind(d)).length;
  return `<section class="bx cal"><div class="ch">${btn('calGo', 'chevron-left', 'Monat zurück', 'data-n="-1"')}<h2>${a.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}<small>${c} ${c === 1 ? 'Trainingstag' : 'Trainingstage'}</small></h2>${btn('calGo', 'chevron-right', 'Monat vor', `data-n="1" ${calM >= 0 ? 'disabled' : ''}`)}</div>
    <div class="cg">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<small>${x}</small>`).join('')}${'<i></i>'.repeat(lead)}${D.map((d, i) => { const k = d <= today ? dayKind(d) : '', l = logsOn(d); return `<${l.length ? `button data-a="log" data-id="${esc(l[0].id)}" aria-label="${i + 1}., ${KIND[k][1]}"` : 'div'} class="${k ? 'on ' + k : ''} ${d === today ? 'td' : ''}">${k ? icon(KIND[k][0]) : i + 1}</${l.length ? 'button' : 'div'}>`; }).join('')}</div>
    <div class="lg">${['pow', 'jog', 'mob', 'team'].map(k => `<span class="${k}">${icon(KIND[k][0])}${KIND[k][1]}</span>`).join('')}</div></section>`;
}
function logRow(l) {
  const k = kindOf(l), r = l.items.find(i => i.km), reps = totalReps(l), d = new Date(l.date), ch = [l.dur ? `${Math.max(1, Math.round(l.dur / 60))} min` : '', r ? `${kmText(r.km)} km` : '', r ? `${pace(r.sec / r.km)} min/km` : '', reps ? `${reps} Wdh.` : ''].filter(Boolean);
  return `<button class="hl" data-a="log" data-id="${esc(l.id)}"><span class="kd ${k}">${icon(l.wid === 'R' ? 'footprints' : S.workouts[l.wid]?.icon || KIND[k][0])}</span><span class="hm"><small>${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric' }).replace(/\.?$/, '.')} ${d.toLocaleDateString('de-DE', { month: 'short' })}</small><b>${esc(l.name)}</b><span>${ch.join(' · ')}${l.partial ? ' · Rest folgt' : ''}</span></span>${l.prs?.length ? `<span class="pr">${icon('trophy')}${l.prs.length}</span>` : ''}${icon('chevron-right')}</button>`;
}
function vLogs() {
  let mon = '';
  return monthCal() + (S.log.slice(0, logMax).map(l => { const m = new Date(l.date).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), h = m !== mon ? `<h2 class="mh">${mon = m}</h2>` : ''; return h + logRow(l); }).join('') || '<p class="hint">Noch kein Workout.</p>') + (S.log.length > logMax ? '<button class="soft wide" data-a="logMore">Ältere zeigen</button>' : '') + skipList();
}
function vExs() {
  const none = [], rows = Object.entries(S.ex).filter(([id, x]) => x.kind !== 'check' && !MOB.includes(id)).map(([id, x]) => {
    const all = S.log.flatMap(l => l.items.filter(i => i.ex === id && i.vals.length).map(i => ({ ...i, date: l.date }))), last = all[0]; if (!last) { none.push([id, x]); return ''; }
    const lv = all.filter(i => i.lvl === x.lvl), best = Math.max(0, ...lv.flatMap(i => i.vals)), up = canLevel(last), goal = !up && goalFor(id, last.n || last.vals.length), u = x.kind === 'hold' ? ' s' : '', tr = lv.slice(0, 10).reverse().map(i => Math.max(...i.vals));
    return `<div class="xr ${up ? 'up' : ''}"><div><button class="xn" data-a="guide" data-x="${esc(id)}"><b>${esc(x.name)}</b>${icon('circle-help')}</button><small>${esc(x.levels[x.lvl] || (x.kind === 'hold' ? `${x.s} s halten` : `Ziel ${x.lo === x.hi ? x.hi : x.lo + '–' + x.hi}`))}</small></div>
      <div class="xv"><b>${best || '–'}${best ? u : ''}</b><small>Bestwert</small></div>
      <div class="xt">${tr.length > 1 ? lineSvg(tr) : ''}<span><small>Zuletzt</small><b>${last.vals.join('/')}${u}</b></span></div>
      ${goal ? `<p class="ng">${icon('flag')}<span>Nächstes Mal <b>${goal.vals.join('/')}${u}</b><small>${esc(goal.why)}</small></span></p>` : ''}
      ${up ? `<button class="go" data-a="level" data-x="${esc(id)}">${icon('chevron-up')}Nächste Stufe! ${esc(x.levels[x.lvl + 1])}</button>` : ''}</div>`;
  }).join('');
  return rows + (none.length ? `<section class="bx"><h2>Noch nicht gemacht</h2><div class="nx">${none.map(([id, x]) => `<button data-a="guide" data-x="${esc(id)}">${esc(x.name)}</button>`).join('')}</div></section>` : '');
}
function vTests() {
  return Object.entries(TESTS).map(([k, n]) => {
    const ts = S.tests.filter(t => t.type === k).sort((a, b) => b.date.localeCompare(a.date)), v = t => Math.min(...t.vals), best = ts.length ? Math.min(...ts.map(v)) : 0, bt = ts.find(t => v(t) === best), gain = ts.length > 1 ? v(ts.at(-1)) - best : 0, f = x => k === '3km' ? mmss(x) + ' min' : num(x) + ' s';
    return `<section class="tc"><div class="bh"><h2>${n}</h2>${bt ? `<div><b class="hot">${testText(bt)}</b><small>Bestzeit</small></div>` : ''}</div>${ts.length > 1 ? `${lineSvg(ts.map(v).reverse(), true, 320, 90)}<p class="hint">${gain > 0 ? `${f(gain)} schneller als beim ersten Test` : 'Linie nach oben heißt schneller'}</p>` : ''}${k === '6x30' && ts.length ? '<small>schnellster / langsamster</small>' : ''}${ts.map((t, i) => { const p = ts[i + 1], d = p ? v(t) - v(p) : 0; return `<button data-a="testEdit" data-id="${esc(t.id)}"><span>${fmtDay(t.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><b>${testText(t)}</b>${v(t) === best ? icon('trophy') : ''}${p && d ? `<em class="${d < 0 ? 'good' : 'bad'}">${d < 0 ? '−' : '+'}${k === '3km' ? mmss(Math.abs(d)) : num(Math.abs(d))}</em>` : ''}</button>`; }).join('') || '<p class="hint">Noch kein Test.</p>'}${ts.length && S.set.goals ? `<p class="ng">${icon('flag')}<span>Nächstes Ziel <b>${testGoal(k, ts, best)}</b></span></p>` : ''}</section>`;
  }).join('') + `<button class="cta" data-a="test">${icon('plus')}Test eintragen</button>`;
}
function vHistory() {
  const tabs = [['form', 'Form'], ['log', 'Workouts'], ['ex', 'Übungen'], ['tests', 'Tests']];
  return `${topbar('Verlauf')}<div class="tabs">${tabs.map(([k, n]) => `<button data-a="tab" data-t="${k}" aria-pressed="${k === histTab}">${n}</button>`).join('')}</div><div class="hist">${{ form: vForm, log: vLogs, ex: vExs, tests: vTests }[histTab]()}</div>`;
}
