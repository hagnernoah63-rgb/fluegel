// „Wie geht’s dir?“: freien Text einschätzen und den heutigen Tag daran anpassen.
// Feste Wortregeln, keine KI. Der Text bleibt auf dem Gerät und kommt nicht in den Google Kalender.
const NEG = /(^|\s)(kein\w*|nicht|nich|net|ned|ohne|nimmer|null)(\s|$)/;
function sense(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ', parts = t.split(/[.,;!?\n]|\saber\s|\sund\s|\ssondern\s/);
  const find = re => parts.map(c => ({ c, m: c.match(re) })).filter(x => x.m), neg = x => NEG.test(x.c.slice(0, x.m.index));
  const yes = re => find(re).some(x => !neg(x)), no = re => { const f = find(re); return f.length > 0 && f.every(neg); };
  const sore = yes(/muskelkater|muskeln? .*(weh|schwer|zu\s)|verspannt|verkatert/), fit = /(^|[^a-zäöüß])(top)?fit|gut drauf|frisch|motiviert|voller energie|geht.*(gut|super)/;
  const mins = t.match(/(\d{2})\s*min/);
  return {
    alarm: yes(/brustschmerz|brustenge|druck auf der brust|schwindel|schwindl|atemnot|(krieg|bekomm).*luft|herzrasen|herzstolp|ohnm/) || (!sore && yes(/brust.*(weh|stich|eng)|(weh|stich|eng).*brust/)),
    sick: yes(/krank(?!en)|fieber|erkält|grippe|halsweh|halsschmerz|husten|schnupfen|übelkeit|ist übel|kotz|erbroch|durchfall|magen/),
    pain: yes(/zerr|gezogen|zieht|stech|sticht|umgeknickt|verletz|geschwollen/) || (!sore && yes(/schmerz|tut.*weh|tun.*weh|weh(\s|$)/)),
    sore, legs: sore && yes(/bein|oberschenkel|wade|hintern|(^|\s)po(\s|$)|hüft|unterkörper/), up: sore && yes(/(^|[^w])arme?n?(\s|$)|schulter|brust|rücken|bauch|oberkörper|bizeps|trizeps|nacken/),
    strong: yes(/stark|krass|heftig|extrem|mega|brutal|übelst|(^|\s)(sehr|voll|richtig|kaum|total\w*)(\s|$)/), mild: yes(/bisschen|bissl|leicht|etwas/),
    tired: yes(/müd|kaputt|platt|erschöpf|schlapp|kraftlos|bin fertig|und fertig|(schlecht|wenig|kaum) geschlafen|schwere beine|ausgelaugt/) || /(keine?|null|wenig) (energie|kraft|bock|lust|motivation)(?! auf)|nicht geschlafen/.test(t) || no(fit),
    time: /(wenig|keine?|kaum|net viel|nicht viel) zeit|stress|eilig/.test(t),
    run: yes(/lauf|jogg|joggen/), noRun: no(/lauf|jogg/), fit: yes(fit), mins: mins ? Math.min(60, Math.max(10, +mins[1])) : 0,
  };
}
const REST = ['H', 'I', 'J']; // Erholungs-Workouts
let feel = null; // { n, chips, text, pick, time }
const FSCALE = ['Gar nicht', 'Platt', 'Okay', 'Gut', 'Top'];
const FCHIPS = ['Muskelkater Beine', 'Muskelkater Oberkörper', 'Schlecht geschlafen', 'Wenig Zeit', 'Schmerzen', 'Krank'];
const feelText = () => [...feel.chips, feel.text.trim()].filter(Boolean).join(', ');
const feelWhy = () => feelText() || (!feel.n ? '' : feel.n <= 2 ? `Müde (${feel.n} von 5)` : `Gefühl ${feel.n} von 5`);
const plannedToday = () => ownOn(ymd(Date.now())).filter(e => !REST.includes(ruleFor(e)));
function feelPlan(txt = feelText(), n = feel?.n || 0) {
  const s = sense(txt); if (n === 1 || n === 2) s.tired = true; if (n >= 4 && !s.tired) s.fit = true;
  const today = ymd(Date.now()), L = dayLoad(today), next = dayLoad(addDays(today, 1)), own = plannedToday(), names = own.map(e => cleanTitle(e.title)).join(' und ');
  const heard = [s.alarm && 'Warnzeichen', s.sick && 'krank', s.pain && 'Schmerzen', s.sore && `${s.strong ? 'starker ' : s.mild ? 'leichter ' : ''}Muskelkater${s.legs && s.up ? ' überall' : s.legs ? ' in den Beinen' : s.up ? ' im Oberkörper' : ''}`, s.tired && 'müde', s.time && 'wenig Zeit', s.run && 'Lust auf Laufen', s.noRun && 'kein Laufen', s.fit && !s.tired && 'fit'].filter(Boolean);
  const H = lastHard(), top = bestToday(s.sore ? [...(s.up || !s.legs ? ['up'] : []), ...(s.legs || !s.up ? ['leg', 'fast'] : [])] : []), best = top.wid && { k: 'best', t: top.name, d: `${top.min} min, passt zu deinem letzten Training`, min: top.min, title: top.title, wid: top.wid };
  const O = {
    rest: { k: 'rest', t: 'Ruhetag', d: 'Schlafen, trinken, gut essen. Dabei wirst du auch besser.' },
    mob: { k: 'mob', t: 'Mobility, 7 min', d: 'Dehnen und Beweglichkeit, geht auch abends', min: 10, title: 'Mobility', wid: 'J' },
    plan: { k: 'plan', t: 'Wie geplant', d: names },
    light: { k: 'light', t: 'Geplantes, aber leichter', d: `${names} mit weniger Sätzen` },
    upper: { k: 'upper', t: 'Oberkörper statt Beine', d: 'Deine Beine erholen sich, du trainierst trotzdem', min: 45, title: 'Calisthenics Oberkörper + Prävention', wid: 'A' },
  };
  const out = (text, list) => ({ s, heard, text, opts: list.filter(Boolean), own });
  if (s.alarm) return out('Heute kein Sport. Bei Brustschmerz, Atemnot oder starkem Schwindel ruf den Notruf 112. Auch wenn es wieder weggeht, lass es ärztlich abklären.', [O.rest]);
  if (s.sick) return out('Krank wird nicht trainiert, auch nicht locker. Steig wieder ein, wenn du einen Tag lang keine Beschwerden mehr hast.', [O.rest]);
  if (s.pain) return out('Schmerzen sind etwas anderes als Muskelkater. Heute Pause. Wird es nicht besser, lass es anschauen.', [O.rest]);
  if (L.match) return out('Heute ist Spiel, da kommt nichts dazu. Wärm dich länger auf und sag dem Trainer, wie es dir geht.', [O.rest]);
  if (n === 1) return out('Eine 1 heißt: Dein Körper will Pause. Morgen schauen wir neu.', [O.rest, O.mob, !s.noRun && { k: 'run', t: 'Nur kurz an die Luft, 15 min', d: 'Spazieren oder ganz langsam laufen', min: 15, title: 'Erholungslauf', wid: 'I' }]);
  let min = s.mins || (s.strong && s.sore ? 20 : s.tired && s.sore ? 20 : s.time ? 20 : s.tired || s.sore ? 25 : 30); if (next.match) min = Math.min(min, 15);
  const run = { k: 'run', t: `Lockerer Lauf, ${min} min`, d: 'So langsam, dass du dich dabei unterhalten kannst', min, title: 'Erholungslauf', wid: 'I' };
  const weak = s.sore || s.tired, yest = addDays(today, -1), upNear = [yest, today, addDays(today, 1)].some(d => ownOn(d).some(e => focus(ruleFor(e)).includes('up'))) || S.log.some(l => ymd(l.date) >= yest && l.items.some(i => UPPER.includes(i.ex)));
  const canUp = s.legs && !s.up && !s.tired && !next.match && !upNear && O.upper;
  if (L.field || L.power) return out(weak ? 'Heute ist noch Vereinstraining, das reicht. Sag dem Trainer vorher, wie es dir geht, und wärm dich länger auf.' : 'Heute ist schon Vereinstraining. Mehr brauchst du nicht.', [O.rest, !weak && own.length && O.plan]);
  const nothing = !heard.length && !txt.trim();
  const soft = n === 3;
  if (!weak && !s.time && (nothing || (soft && !s.run) || (s.fit && !s.run) || (!heard.length && /trainier|training|workout|was soll|normal|passt schon|okay|(^|\s)ok(\s|$)/i.test(txt)))) {
    const lr = s.noRun ? null : run, okBest = best && !(s.noRun && ['fast', 'run'].includes(top.main)) ? (soft ? { ...best, soft, d: `Etwas kürzer als sonst, passt zu deinem letzten Training` } : best) : null, tail = soft ? ' Bei einer 3 machst du etwas weniger Sätze.' : n === 5 ? ' Bei einer 5 darfst du heute Gas geben.' : '';
    if (S.log.some(l => ymd(l.date) === today && l.wid !== 'J') || Object.values(H).some(h => h.n === 0)) return out('Du hast heute schon trainiert. Das reicht, stark wirst du in der Pause danach.', [O.rest, O.mob, own.length && O.plan]);
    if (own.length) {
      const g = own.flatMap(e => ruleFor(e) === 'G' ? [] : focus(ruleFor(e)).slice(0, 1)), bad = g.find(x => !fresh2(H, x)), cut = own.some(e => coachPlan(ruleFor(e), e).chg.length);
      if (!bad || (okBest && own.some(e => ruleFor(e) === top.wid)) || !okBest) return out(`${recap(H)} Dein Plan passt dazu${cut ? ', ich habe ihn dir nur etwas gekürzt' : ''}.${tail}`, [soft && O.light, O.plan, okBest && !own.some(e => ruleFor(e) === top.wid) && okBest, lr]);
      return out(`${recap(H)} ${FNAME[bad]} heute schon wieder wäre zu früh. ${top.why}${tail}`, [okBest, O.plan, lr, O.rest]);
    }
    return okBest ? out(`${recap(H)} ${top.why}${tail}`, [okBest, lr, O.rest]) : out(`${recap(H)} ${top.wid ? 'Ohne Laufen ist heute eine Pause am besten.' : top.why}`, [lr, O.rest]);
  }
  const easy = own.length && (s.strong && s.sore ? null : O.light);
  if (s.noRun) return out('Dann ohne Laufen. Gönn dir Erholung oder mach dein Training kürzer.', [O.rest, O.mob, easy, canUp]);
  const why = s.sore ? `${s.strong ? 'Starker ' : ''}Muskelkater heißt: deine Muskeln bauen gerade auf. Locker bewegen tut gut, hartes Training nicht.${s.legs || s.strong ? ' Wird es beim Laufen schlimmer, geh ein Stück oder hör auf.' : ''}` : s.tired ? 'Du bist müde, also heute nichts Hartes. Ein ruhiger Lauf bringt den Kreislauf in Schwung und kostet wenig Kraft.' : s.time ? 'Kurz und locker ist besser als gar nichts.' : s.run ? 'Klar, ein lockerer Lauf passt heute.' : 'Das habe ich nicht genau verstanden. Tippe oben an, was passt, oder nimm einen der Vorschläge.';
  return out(why + (next.match ? ' Morgen ist Spiel, deshalb ganz kurz.' : ''), [run, easy, canUp, !canUp && !s.strong && !s.tired && !next.match && (s.sore ? s.up && !s.legs : !s.run) && best, weak && O.mob, O.rest, !weak && own.length && O.plan]);
}
// Freie Uhrzeit heute: am liebsten die vom ersetzten Workout
function feelTime(min) {
  const now = Date.now(), today = ymd(now), own = plannedToday(), gone = [...S.skips].reverse().find(k => k.date === today)?.from, len = min * 6e4;
  const busy = eventsOn(today).filter(e => !e.allDay && !isDone(e) && !own.includes(e)), first = Math.ceil((now + 5 * 6e4) / 9e5) * 9e5, wish = [own.find(e => !e.allDay)?.start, gone].find(t => typeof t === 'number' && t > now && ymd(t) === today) || first;
  const all = [wish]; for (let t = first; ymd(t + len) === today; t += 9e5) all.push(t);
  return all.filter(t => !busy.some(b => t < b.end && b.start < t + len)).sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish))[0] || first;
}
const withPlanned = (o, fn) => { planned = o.wid ? { id: '_neu', title: o.title, allDay: false, start: Date.now(), end: Date.now() } : null; try { return fn(); } finally { planned = null; } };
const feelPick = p => p.opts.find(o => o.k === feel.pick) || p.opts[0];
function feelBody() {
  const p = feelPlan(), o = feelPick(p), move = p.own.length && !['plan', 'light'].includes(o.k);
  return `<section class="coach"><h2>${icon('goal')}${feelWhy() ? 'Meine Einschätzung' : 'Das passt heute'}</h2>${p.heard.length ? `<p class="heard">Verstanden: ${esc(p.heard.join(', '))}</p>` : ''}<p>${esc(p.text)}</p></section>
  <div class="fopts">${p.opts.map(x => `<button data-a="feelPick" data-k="${x.k}" aria-pressed="${x === o}"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></button>`).join('')}</div>
  ${move ? `<p class="hint">${p.own.map(e => { const k = withPlanned(o, () => skipPlan(e.id, feelWhy())); return `„${esc(cleanTitle(e.title))}“ ${k.best ? `lege ich auf ${fmtDay(k.best, { weekday: 'long' })}` : 'streiche ich für heute'}.`; }).join(' ')}</p>` : ''}
  ${o.wid ? `<label class="fld">Uhrzeit<input type="time" id="ftime" value="${feel.time || hm(feelTime(o.min))}"></label><button class="cta" data-a="feelGo">${icon('calendar-plus')}In den Kalender eintragen</button><button class="soft wide" data-a="feelGo" data-now="1">${icon('play')}Gleich starten</button>`
    : `<button class="cta" data-a="feelGo">${icon('check')}${{ rest: 'Ruhetag machen', light: 'Leichter machen', plan: 'Passt so' }[o.k]}</button>`}`;
}
const scale = sel => `<div class="scale">${FSCALE.map((l, i) => `<button data-a="feelN" data-n="${i + 1}" aria-pressed="${sel === i + 1}"><b>${i + 1}</b><span>${l}</span></button>`).join('')}</div>`;
const feelSheet = () => `${shHead('Wie geht’s dir heute?')}${scale(feel.n)}
  <div class="chips">${FCHIPS.map(c => `<button data-a="feelChip" data-t="${c}" aria-pressed="${feel.chips.has(c)}">${c}</button>`).join('')}</div><label class="fld">Noch was?<textarea id="fwhy" rows="2" placeholder="z. B. schlecht geschlafen, lieber locker laufen">${esc(feel.text)}</textarea></label><div id="fplan">${feelBody()}</div>`;
const paintFeel = () => { const el = document.getElementById('fplan'); if (el) el.innerHTML = feelBody(); };
function openFeel(text = '', n = 0) { feel = { n, chips: new Set(FCHIPS.includes(text) ? [text] : []), text: FCHIPS.includes(text) ? '' : text, pick: null, time: '' }; sheet(feelSheet); }
function doFeel(now) {
  const p = feelPlan(), o = feelPick(p), text = feelWhy(), back = [], oldFeel = S.feel, today = ymd(Date.now());
  S.feel = null; S.mood = { date: today, n: feel.n || 0, leg: p.s.sore && (p.s.legs || !p.s.up), up: p.s.sore && (p.s.up || !p.s.legs) }; save('mood');
  if (o.k === 'light') {
    const f = { leg: 1, nord: 1, fast: .67, up: 1 }; if (p.s.tired || !p.s.sore) Object.assign(f, { leg: .67, nord: .67, fast: .5, up: .67 });
    if (p.s.sore && (p.s.legs || !p.s.up)) Object.assign(f, { leg: .34, nord: .34, fast: .5 }); if (p.s.sore && (p.s.up || !p.s.legs)) f.up = .5;
    if (feel.n === 3 && !p.s.sore && !p.s.tired) f.fast = .67;
    S.feel = { date: today, f, label: feel.n === 3 && !p.s.sore && !p.s.tired ? 'Du fühlst dich heute mittel' : p.s.sore ? 'Du hast Muskelkater' : p.s.time ? 'Du hast wenig Zeit' : 'Du bist heute müde' };
  }
  if (o.soft) S.feel = { date: today, f: { leg: .67, nord: .67, fast: .67, up: .75 }, label: 'Du fühlst dich heute mittel' };
  save('feel'); back.push(() => { S.feel = oldFeel; save('feel'); });
  let msg = { rest: 'Ruhetag. Erhol dich gut.', light: 'Heutiges Training ist gekürzt', plan: 'Viel Erfolg!' }[o.k], id = null;
  const start = o.wid && (now ? Date.now() : (() => { const [h, m] = (document.getElementById('ftime')?.value || hm(feelTime(o.min))).split(':').map(Number), d = fromYmd(today); d.setHours(h, m); return d.getTime(); })());
  if (!['plan', 'light'].includes(o.k)) for (const e of p.own) { skipping = { id: e.id, why: text || `Besser: ${o.t}` }; const r = withPlanned(o, doSkip); if (r) back.push(r.undo); }
  if (o.wid) {
    id = newId(); const desc = o.k === 'run' ? `${o.min} Min. locker laufen. So langsam, dass du dich dabei unterhalten kannst.` : '';
    change({ op: 'create', id, remind: S.set.remind, ev: { id, title: o.title, loc: '', desc, allDay: false, start, end: addMin(start, o.min) } });
    back.push(() => removeEvent(id)); msg = `${o.title} eingetragen: ${hm(start)}`;
  }
  return { msg, id, wid: o.wid, undo: () => back.reverse().forEach(f => f()) };
}
const feelBtn = () => `<section class="fcard"><button data-a="feel">${icon('heart-pulse')}<span>Wie geht’s dir heute?<small>Passt heute: ${esc((o => o.k === 'plan' ? 'dein Plan' : o.t)(feelPlan('', 0).opts[0]))}</small></span>${icon('chevron-right')}</button>${scale(0)}</section>`;
