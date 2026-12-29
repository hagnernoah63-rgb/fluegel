// Ernährung ohne Kalorienzählen: vier Haken am Tag und Tipps passend zum Training im Kalender
const FOOD = [['ei', 'egg', 'Eiweiß', 'Bei jeder Mahlzeit eine Portion, etwa so groß wie deine Handfläche: Eier, Quark, Hähnchen, Fisch, Linsen, Tofu.'],
  ['tr', 'glass-water', 'Trinken', 'Über den Tag verteilt etwa 2 Liter Wasser oder Schorle, an Trainingstagen mehr.'],
  ['ob', 'apple', 'Obst, Gemüse', 'Insgesamt etwa 5 Handvoll, am besten bunt gemischt.'],
  ['kh', 'wheat', 'Energie', 'Nudeln, Reis, Kartoffeln, Brot oder Haferflocken. Viel an harten Tagen, etwas weniger an Ruhetagen.']];
const foodOn = d => S.food[d] || [];
const foodFull = d => foodOn(d).length === FOOD.length;
// Wichtigster Sporttermin heute: Spiel vor Verein vor eigenem Workout
function foodEvent() {
  const c = eventsOn(ymd(Date.now())).filter(e => !e.allDay && !OFF.test(e.title) && (isMatch(e) || ruleFor(e) === 'TEST' || ruleFor(e) === 'VEREIN' || (isWorkout(ruleFor(e)) && !REST.includes(ruleFor(e)))));
  const rank = e => isMatch(e) ? 0 : ruleFor(e) === 'VEREIN' ? 1 : 2; return c.sort((a, b) => rank(a) - rank(b) || b.start - a.start)[0] || null;
}
function foodTips() {
  const e = foodEvent(), today = ymd(Date.now()), tom = dayLoad(addDays(today, 1));
  if (!e) return { head: tom.match ? 'Morgen ist Spiel' : 'Heute ist nichts Hartes geplant', rows: tom.match
    ? [['Mittags', 'Normal essen, mit einer guten Portion Nudeln, Reis oder Kartoffeln.'], ['Abends', 'Nudeln mit Tomatensoße und Hähnchen oder Linsen. Nichts Fettiges und nichts Neues.'], ['Ganzer Tag', 'Viel trinken, damit du morgen gut versorgt startest.']]
    : [['Mahlzeiten', 'Iss normal und regelmäßig. Dein Körper baut heute auf.'], ['Eiweiß', 'Bleib bei einer Portion pro Mahlzeit, auch ohne Training.'], ['Snack', 'Quark mit Beeren, Nüsse oder ein Käsebrot.']] };
  const m = isMatch(e), t = n => hm(e.start + n * 36e5), h = new Date(e.start).getHours() + new Date(e.start).getMinutes() / 60, rows = [];
  if (h >= 10.5) rows.push([`Um ${t(m ? -3.5 : -3)}`, m ? 'Letzte große Mahlzeit: Nudeln oder Reis mit wenig Fett und etwas Hähnchen. Nur was du gut verträgst.' : 'Richtige Mahlzeit: Reis, Nudeln oder Kartoffeln mit Eiweiß und Gemüse.', e.start - (m ? 3.5 : 3) * 36e5]);
  else rows.push([`Um ${t(-1.5)}`, 'Leichtes Frühstück: Toast mit Honig oder Haferflocken mit Banane.', e.start - 1.5 * 36e5]);
  if (h >= 10.5) rows.push([`Um ${t(-1)}`, 'Kleiner Snack: Banane, Reiswaffeln oder Toast mit Marmelade. Dazu ein großes Glas Wasser.', e.start - 36e5]);
  rows.push([m ? 'In der Halbzeit' : 'Währenddessen', m ? 'Ein paar Schlucke Schorle, wenn du magst eine halbe Banane.' : 'Immer wieder kleine Schlucke. Über eine Stunde Training: Apfelschorle.', e.end]);
  rows.push([`Bis ${hm(e.end + 36e5)}`, e.end > +fromYmd(today) + 20.5 * 36e5 ? 'Es ist spät, also etwas Leichtes: Brot mit Ei, Quark mit Banane oder Kakao.' : 'Energie und Eiweiß zusammen: Reis mit Hähnchen, Wrap, Nudeln mit Linsen oder Quark mit Banane.', e.end + 36e5]);
  return { head: `${cleanTitle(e.title)}, ${hm(e.start)}`, rows };
}
const foodTicks = () => `<div class="food">${FOOD.map(([k, i, n]) => `<button data-a="food" data-k="${k}" aria-pressed="${foodOn(ymd(Date.now())).includes(k)}">${icon(i)}<span>${n}</span></button>`).join('')}</div>`;
const foodCard = () => { const n = foodOn(ymd(Date.now())).length; return `<section class="fcard fd"><button data-a="foodInfo">${icon('utensils')}<span>Essen und Trinken<small>${n === FOOD.length ? 'Alles geschafft, stark!' : `${n} von ${FOOD.length} · Tipps für heute`}</small></span>${icon('chevron-right')}</button>${foodTicks()}</section>`; };
const foodSheet = () => { const t = foodTips(), now = Date.now(); return `${shHead('Essen und Trinken')}${foodTicks()}
  <section class="coach"><h2>${icon('goal')}Heute</h2><p>${esc(t.head)}</p></section><ul class="cchg">${t.rows.map(([a, b, x]) => `<li class="${x && x < now ? 'past' : ''}"><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul>
  <h3>Was heißt das?</h3><ul class="cchg">${FOOD.map(([, , n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('')}</ul>
  <p class="hint">Allgemeine Tipps für Sportler. Verträgst du etwas nicht, tausch es aus. Bei Krankheiten oder Allergien frag deinen Arzt.</p>`; };
