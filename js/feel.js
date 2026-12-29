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
    tired: yes(/müd|kaputt|platt|erschöpf|schlapp|kraftlos|bin fertig|und fertig|(schlecht|wenig|kaum) geschlafen|schwere beine|ausgelaugt/) || /(keine?|null|wenig) (energie|kraft|bock|lust|motivation)|nicht geschlafen/.test(t) || no(fit),
    time: /(wenig|keine?|kaum|net viel|nicht viel) zeit|stress|eilig/.test(t),
    run: yes(/lauf|jogg|joggen/), noRun: no(/lauf|jogg/), fit: yes(fit), mins: mins ? Math.min(60, Math.max(10, +mins[1])) : 0,
  };
}
const REST = ['H', 'I']; // Erholungs-Workouts
let feel = null; // { chips, text, pick, time }
const FCHIPS = ['Fit', 'Muskelkater Beine', 'Muskelkater Oberkörper', 'Müde', 'Wenig Zeit', 'Schmerzen', 'Krank'];
const feelText = () => [...feel.chips, feel.text.trim()].filter(Boolean).join(', ');
const plannedToday = () => ownOn(ymd(Date.now())).filter(e => !REST.includes(ruleFor(e)));
function feelPlan() {
  const s = sense(feelText()), today = ymd(Date.now()), L = dayLoad(today), next = dayLoad(addDays(today, 1)), own = plannedToday(), names = own.map(e => cleanTitle(e.title)).join(' und ');
  const heard = [s.alarm && 'Warnzeichen', s.sick && 'krank', s.pain && 'Schmerzen', s.sore && `${s.strong ? 'starker ' : s.mild ? 'leichter ' : ''}Muskelkater${s.legs && s.up ? ' überall' : s.legs ? ' in den Beinen' : s.up ? ' im Oberkörper' : ''}`, s.tired && 'müde', s.time && 'wenig Zeit', s.run && 'Lust auf Laufen', s.noRun && 'kein Laufen', s.fit && !s.tired && 'fit'].filter(Boolean);
  const O = {
    rest: { k: 'rest', t: 'Ruhetag', d: 'Schlafen, trinken, gut essen. Dabei wirst du auch besser.' },
    plan: { k: 'plan', t: 'Wie geplant', d: names },
    light: { k: 'light', t: 'Geplantes, aber leichter', d: `${names} mit weniger Sätzen` },
    upper: { k: 'upper', t: 'Oberkörper statt Beine', d: 'Deine Beine erholen sich, du trainierst trotzdem', min: 45, title: 'Calisthenics Oberkörper + Prävention', wid: 'A' },
  };
  const out = (text, list) => ({ s, heard, text, opts: list.filter(Boolean), own });
  if (s.alarm) return out('Heute kein Sport. Bei Brustschmerz, Atemnot oder starkem Schwindel ruf den Notruf 112. Auch wenn es wieder weggeht, lass es ärztlich abklären.', [O.rest]);
  if (s.sick) return out('Krank wird nicht trainiert, auch nicht locker. Steig wieder ein, wenn du einen Tag lang keine Beschwerden mehr hast.', [O.rest]);
  if (s.pain) return out('Schmerzen sind etwas anderes als Muskelkater. Heute Pause. Wird es nicht besser, lass es anschauen.', [O.rest]);
  if (L.match) return out('Heute ist Spiel, da kommt nichts dazu. Wärm dich länger auf und sag dem Trainer, wie es dir geht.', [O.rest]);
  let min = s.mins || (s.strong && s.sore ? 20 : s.tired && s.sore ? 20 : s.time ? 20 : s.tired || s.sore ? 25 : 30); if (next.match) min = Math.min(min, 15);
  const run = { k: 'run', t: `Lockerer Lauf, ${min} min`, d: 'So langsam, dass du dich dabei unterhalten kannst', min, title: 'Erholungslauf', wid: 'I' };
  const weak = s.sore || s.tired, yest = addDays(today, -1), upNear = [yest, today, addDays(today, 1)].some(d => ownOn(d).some(e => focus(ruleFor(e)).includes('up'))) || S.log.some(l => ymd(l.date) >= yest && l.items.some(i => UPPER.includes(i.ex)));
  const canUp = s.legs && !s.up && !s.tired && !next.match && !upNear && O.upper;
  if (L.field || L.power) return out(weak ? 'Heute ist noch Vereinstraining, das reicht. Sag dem Trainer vorher, wie es dir geht, und wärm dich länger auf.' : 'Heute ist schon Vereinstraining. Mehr brauchst du nicht.', [O.rest, !weak && own.length && O.plan]);
  if (s.fit && !weak) return own.length && !s.run ? out('Stark, dann zieh deinen Plan durch.', [O.plan, !s.noRun && run]) : out('Gut drauf und Platz im Plan: Ein lockerer Lauf passt.', [s.noRun ? O.rest : run, own.length && O.plan, O.rest]);
  const easy = own.length && (s.strong && s.sore ? null : O.light);
  if (s.noRun) return out('Dann ohne Laufen. Gönn dir Erholung oder mach dein Training kürzer.', [O.rest, easy, canUp]);
  const why = s.sore ? `${s.strong ? 'Starker ' : ''}Muskelkater heißt: deine Muskeln bauen gerade auf. Locker bewegen tut gut, hartes Training nicht.${s.legs || s.strong ? ' Wird es beim Laufen schlimmer, geh ein Stück oder hör auf.' : ''}` : s.tired ? 'Du bist müde, also heute nichts Hartes. Ein ruhiger Lauf bringt den Kreislauf in Schwung und kostet wenig Kraft.' : s.time ? 'Kurz und locker ist besser als gar nichts.' : s.run ? 'Klar, ein lockerer Lauf passt heute.' : 'Das habe ich nicht genau verstanden. Tippe oben an, was passt, oder nimm einen der Vorschläge.';
  return out(why + (next.match ? ' Morgen ist Spiel, deshalb ganz kurz.' : ''), [run, easy, canUp, O.rest, !weak && own.length && O.plan]);
}
// Freie Uhrzeit heute: am liebsten die vom ersetzten Workout
function feelTime(min) {
  const now = Date.now(), today = ymd(now), own = plannedToday(), gone = [...S.skips].reverse().find(k => k.date === today)?.from, len = min * 6e4;
  const busy = eventsOn(today).filter(e => !e.allDay && !isDone(e) && !own.includes(e)), first = Math.ceil((now + 5 * 6e4) / 9e5) * 9e5, wish = [own.find(e => !e.allDay)?.start, gone].find(t => typeof t === 'number' && t > now && ymd(t) === today) || first;
  const all = [wish]; for (let t = first; ymd(t + len) === today; t += 9e5) all.push(t);
  return all.filter(t => !busy.some(b => t < b.end && b.start < t + len)).sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish))[0] || first;
}
const feelPick = p => p.opts.find(o => o.k === feel.pick) || p.opts[0];
function feelBody() {
  if (!feelText()) return '<p class="hint">Schreib einfach, wie du dich fühlst. Danach schlage ich dir etwas vor.</p>';
  const p = feelPlan(), o = feelPick(p), move = p.own.length && !['plan', 'light'].includes(o.k);
  return `<section class="coach"><h2>${icon('goal')}Meine Einschätzung</h2>${p.heard.length ? `<p class="heard">Verstanden: ${esc(p.heard.join(', '))}</p>` : ''}<p>${esc(p.text)}</p></section>
  <div class="fopts">${p.opts.map(x => `<button data-a="feelPick" data-k="${x.k}" aria-pressed="${x === o}"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></button>`).join('')}</div>
  ${move ? `<p class="hint">${p.own.map(e => { const k = skipPlan(e.id, feelText()); return `„${esc(cleanTitle(e.title))}“ ${k.best ? `lege ich auf ${fmtDay(k.best, { weekday: 'long' })}` : 'streiche ich für heute'}.`; }).join(' ')}</p>` : ''}
  ${o.wid ? `<label class="fld">Uhrzeit<input type="time" id="ftime" value="${feel.time || hm(feelTime(o.min))}"></label><button class="cta" data-a="feelGo">${icon('calendar-plus')}In den Kalender eintragen</button><button class="soft wide" data-a="feelGo" data-now="1">${icon('play')}Gleich starten</button>`
    : `<button class="cta" data-a="feelGo">${icon('check')}${{ rest: 'Ruhetag machen', light: 'Leichter machen', plan: 'Passt so' }[o.k]}</button>`}`;
}
const feelSheet = () => `${shHead('Wie geht’s dir heute?')}<label class="fld">In deinen Worten<textarea id="fwhy" rows="3" placeholder="z. B. Muskelkater in den Beinen, lieber locker laufen">${esc(feel.text)}</textarea></label>
  <div class="chips">${FCHIPS.map(c => `<button data-a="feelChip" data-t="${c}" aria-pressed="${feel.chips.has(c)}">${c}</button>`).join('')}</div><div id="fplan">${feelBody()}</div>`;
const paintFeel = () => { const el = document.getElementById('fplan'); if (el) el.innerHTML = feelBody(); };
function openFeel(text = '') { feel = { chips: new Set(FCHIPS.includes(text) ? [text] : []), text: FCHIPS.includes(text) ? '' : text, pick: null, time: '' }; sheet(feelSheet); }
function doFeel(now) {
  const p = feelPlan(), o = feelPick(p), text = feelText(), back = [], oldFeel = S.feel, today = ymd(Date.now());
  S.feel = null;
  if (o.k === 'light') {
    const f = { leg: 1, nord: 1, fast: .67, up: 1 }; if (p.s.tired || !p.s.sore) Object.assign(f, { leg: .67, nord: .67, fast: .5, up: .67 });
    if (p.s.sore && (p.s.legs || !p.s.up)) Object.assign(f, { leg: .34, nord: .34, fast: .5 }); if (p.s.sore && (p.s.up || !p.s.legs)) f.up = .5;
    S.feel = { date: today, f, label: p.s.sore ? 'Du hast Muskelkater' : p.s.time ? 'Du hast wenig Zeit' : 'Du bist heute müde' };
  }
  save('feel'); back.push(() => { S.feel = oldFeel; save('feel'); });
  let msg = { rest: 'Ruhetag. Erhol dich gut.', light: 'Heutiges Training ist gekürzt', plan: 'Viel Erfolg!' }[o.k], id = null;
  const start = o.wid && (now ? Date.now() : (() => { const [h, m] = (document.getElementById('ftime')?.value || hm(feelTime(o.min))).split(':').map(Number), d = fromYmd(today); d.setHours(h, m); return d.getTime(); })());
  if (!['plan', 'light'].includes(o.k)) for (const e of p.own) { skipping = { id: e.id, why: text }; const r = doSkip(); if (r) back.push(r.undo); }
  if (o.wid) {
    id = newId(); const desc = o.k === 'run' ? `${o.min} Min. locker laufen. So langsam, dass du dich dabei unterhalten kannst.` : '';
    change({ op: 'create', id, remind: S.set.remind, ev: { id, title: o.title, loc: '', desc, allDay: false, start, end: addMin(start, o.min) } });
    back.push(() => removeEvent(id)); msg = `${o.title} eingetragen: ${hm(start)}`;
  }
  return { msg, id, wid: o.wid, undo: () => back.reverse().forEach(f => f()) };
}
const feelBtn = () => `<button class="fbtn" data-a="feel">${icon('heart-pulse')}<span>Wie geht’s dir heute?</span>${icon('chevron-right')}</button>`;
