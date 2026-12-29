// Form: Level, Erholung, Wochenziele, Abzeichen. Alles wird aus Verlauf und Kalender berechnet, nichts davon extra gespeichert.
const TITLES = ['Rohdiamant', 'Joker', 'Rotationsspieler', 'Stammspieler', 'Flügelflitzer', 'Leistungsträger', 'Schlüsselspieler', 'Kapitän', 'Unaufhaltsam', 'Legende'];
const xpOf = l => l.wid === 'J' ? 20 : 50 + 10 * l.items.filter(goalHit).length + 25 * (l.prs?.length || 0);
function level() {
  const xp = S.log.reduce((s, l) => s + xpOf(l), 0) + S.tests.length * 40 + Object.values(S.days).filter(d => d === 'train').length * 10 + Object.keys(S.food).filter(foodFull).length * 5;
  // Ein voller Ernährungstag bringt 5 Punkte
  let n = 1, left = xp, need = 150; while (left >= need) { left -= need; n++; need += 75; }
  return { xp, n, left, need, title: TITLES[Math.min(TITLES.length - 1, Math.floor((n - 1) / 2))] };
}
const monday = d => addDays(d, -((fromYmd(d).getDay() + 6) % 7));
const teamPast = (d, k) => (d < ymd(Date.now()) || eventsOn(d).some(e => isTeam(e) && e.end < Date.now())) && (k === 'power' ? dayLoad(d).power : dayLoad(d).field || dayLoad(d).match);
const active = d => S.days[d] === 'train' || trainedOn(d).size > 0;
// Periodisierung: nach drei vollen Wochen (mindestens 4 Trainingstage) kommt eine leichtere
function cycle() {
  const m = monday(ymd(Date.now())); let c = 0;
  while (c < 52 && Array.from({ length: 7 }, (_, i) => addDays(m, -7 * (c + 1) + i)).filter(active).length >= 4) c++;
  return { deload: c % 4 === 3, week: c % 4 + 1 };
}
const deloadOn = day => monday(day) === monday(ymd(Date.now())) && cycle().deload;
function recovery() {
  const H = lastHard(), p = g => !H[g] ? 100 : [30, 60, 85][H[g].n] ?? 100, r = { Beine: Math.min(p('leg'), p('fast')), Oberkörper: p('up') }, m = S.mood;
  if (m?.date === ymd(Date.now())) {
    if (m.leg) r.Beine = Math.min(r.Beine, 45); if (m.up) r.Oberkörper = Math.min(r.Oberkörper, 45);
    if (m.n && m.n <= 2) for (const k in r) r[k] = Math.min(r[k], 50);
  }
  return r;
}
function weekStats() {
  const m = monday(ymd(Date.now())), today = ymd(Date.now()), days = Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter(d => d <= today), c = f => days.filter(f).length;
  return [
    { t: 'Kraft', n: c(d => trainedOn(d).has('up') || trainedOn(d).has('leg') || teamPast(d, 'power')), of: 2, i: 'dumbbell' },
    { t: 'Laufen', n: c(d => trainedOn(d).has('fast') || teamPast(d) || S.log.some(l => ymd(l.date) === d && ['G', 'I', 'H', 'R'].includes(l.wid))), of: 3, i: 'footprints' },
    { t: 'Mobility', n: c(d => S.log.some(l => l.wid === 'J' && ymd(l.date) === d)), of: 3, i: 'heart-pulse' },
    { t: 'Ruhetag', n: c(d => d < today && !trainedOn(d).size && !teamPast(d) && !teamPast(d, 'power')), of: 1, i: 'moon' },
    ...(S.set.eat ? [{ t: 'Essen', n: c(foodFull), of: 5, i: 'utensils' }] : []),
  ];
}
function bestStreak() {
  let best = streak(), n = 0, rest = 0, prev = null;
  for (const d of Object.keys(S.days).sort()) {
    if (prev && addDays(prev, 1) !== d) n = rest = 0;
    if (S.days[d] === 'train') { n += 1 + (n ? rest : 0); rest = 0; best = Math.max(best, n); } else if (S.days[d] === 'rest' && rest < 3) rest++; else n = rest = 0;
    prev = d;
  }
  return best;
}
function badges() {
  const it = S.log.flatMap(l => l.items), w = S.log.filter(l => l.wid !== 'J').length, max = (id, lvl) => Math.max(0, ...it.filter(i => i.ex === id && i.lvl >= lvl).flatMap(i => i.vals));
  return [
    ['Anpfiff', 'Erstes Workout', w, 1, 'play'], ['Zweistellig', '10 Workouts', w, 10, 'dumbbell'], ['Dauerbrenner', '50 Workouts', w, 50, 'flame'],
    ['Wochenserie', '7 Tage Serie', bestStreak(), 7, 'flame'], ['Eisern', '30 Tage Serie', bestStreak(), 30, 'shield-check'],
    ['Rekordjäger', '5 Rekorde', S.log.reduce((s, l) => s + (l.prs?.length || 0), 0), 5, 'trophy'], ['Klimmzug-König', '10 am Stück', max('klimm', 1), 10, 'chevron-up'],
    ['Aufsteiger', 'Erste neue Stufe', Object.keys(EXERCISES).some(k => S.ex[k]?.lvl > EXERCISES[k].lvl) ? 1 : 0, 1, 'trending-up'],
    ['Geschmeidig', '10× Mobility', S.log.length - w, 10, 'heart-pulse'], ['Kraftstoff', '10 volle Essenstage', Object.keys(S.food).filter(foodFull).length, 10, 'utensils'], ['Messbar', '3 Tests', S.tests.length, 3, 'timer'],
  ].map(([t, d, n, of, i]) => ({ t, d, n: Math.min(n, of), of, i }));
}
function vForm() {
  const L = level(), R = recovery(), C = cycle(), col = v => v >= 80 ? 'g' : v >= 55 ? 'y' : 'r';
  return `<section class="lvl"><div class="ln"><b>${L.n}</b><span>Level</span></div><div><h2>${L.title}</h2><i class="track"><i style="width:${L.left / L.need * 100}%"></i></i><small>Noch ${L.need - L.left} Punkte bis Level ${L.n + 1}</small></div></section>
  <section class="fm"><h2>Erholung</h2>${Object.entries(R).map(([k, v]) => `<div class="rec ${col(v)}"><span>${k}</span><i><i style="width:${v}%"></i></i><b>${v} %</b></div>`).join('')}<p class="hint">Geschätzt aus deinen letzten Einheiten und deiner Tagesform.</p></section>
  <section class="fm"><h2>Diese Woche</h2><div class="pill ${S.set.eat ? 'p5' : ''}">${weekStats().map(s => `<div class="${s.n >= s.of ? 'ok' : ''}">${icon(s.n >= s.of ? 'check' : s.i)}<b>${s.n}/${s.of}</b><span>${s.t}</span></div>`).join('')}</div>
    <p class="hint">${C.deload ? 'Entlastungswoche: Nach drei vollen Wochen machst du beim Krafttraining weniger Sätze. Danach bist du stärker.' : `Aufbauwoche ${C.week} von 3. Nach drei vollen Wochen kommt automatisch eine leichtere.`}</p>
    <button class="soft wide" data-a="start" data-w="J">${icon('play')}7 min Mobility</button></section>
  ${runStats()}
  <section class="fm"><h2>Abzeichen</h2><div class="bdg">${badges().map(b => `<div class="${b.n >= b.of ? 'ok' : ''}"><span>${icon(b.i)}</span><b>${b.t}</b><small>${b.d}${b.n < b.of && b.of > 1 ? `<br>${b.n} von ${b.of}` : ''}</small></div>`).join('')}</div></section>`;
}
// Mobility läuft ohne Tippen durch
function mobNext() {
  const A = S.active, n = A && !A.timer && A.steps[A.i]; if (n?.t !== 'set' || !MOB.includes(n.ex)) return;
  const ph = holdPhases(S.ex[n.ex]); ph[0].s = 8; startTimer('work', ph); say(S.ex[n.ex].name, 700); render();
}
