// Lauf aus einem Screenshot (z. B. Adidas Running) eintragen. Texterkennung läuft komplett auf dem Gerät.
let lauf = null; // { km, sec, date, hard, img, state, url }
const pace = s => `${Math.floor(Math.round(s) / 60)}:${pad(Math.round(s) % 60)}`;
const hms = s => s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}` : mmss(s);
const kmText = k => k.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const toSec = t => { const p = String(t).trim().split(':').map(Number); return p.length > 1 && p.length < 4 && p.every(n => n >= 0) && p.slice(1).every(n => n < 60) ? p.reduce((a, b) => a * 60 + b, 0) : NaN; };
// Eingetippte Zeit: 28:30, 28.30, 28,30, 28, 28 min, 1:02:30, 1 h 2 min
function timeIn(t) {
  t = String(t).toLowerCase().trim(); let m;
  if (m = t.match(/^(?:(\d+)\s*(?:h|std)\w*\.?\s*)?(?:(\d+)\s*(?:m|min)\w*\.?\s*)?(?:(\d+)\s*(?:s|sek)?\w*\.?)?$/)) if (m[1] || m[2]) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (m[1] && !m[2] ? (+m[3] || 0) * 60 : +m[3] || 0);
  if (/^\d+[.,]\d$/.test(t)) return Math.round(+t.replace(',', '.') * 60); // 28,5 = 28 und eine halbe Minute
  t = t.replace(/[^\d:.,;' ]/g, '').trim().replace(/[.,;' ]+/g, ':').replace(/:+$/, '');
  if (/^\d{1,3}$/.test(t)) return t * 60;
  return toSec(t);
}
const kmIn = t => +(String(t).replace(',', '.').match(/\d+(\.\d+)?/) || [0])[0];
// Zahlen finden, die zusammenpassen: Strecke × Tempo = Zeit. So ist egal, wie die App aufgebaut ist.
function parseRun(text) {
  const t = text.replace(/[|]/g, ' ').replace(/(\d)\s*([:.,])\s*(?=\d)/g, '$1$2'), kms = [], times = [];
  for (const m of t.matchAll(/(?<![\d:.,])(\d{1,2})[.,](\d{1,2})(?![\d:.,]*\d)\s*(k\s?m(?!\s*\/?\s*h))?/gi)) { const v = +`${m[1]}.${m[2]}`; if (v >= .3 && v < 60) kms.push({ v, unit: !!m[3] }); }
  for (const m of t.matchAll(/(?<![\d:.,])(\d{1,2}:\d{2}(?::\d{2})?)(?![\d:])/g)) { const s = toSec(m[1]); if (s) times.push({ s, long: m[1].split(':').length === 3 }); }
  let best = null;
  for (const k of kms) for (const d of times) for (const p of times) {
    if (p === d || p.long && p.s > 900 || p.s < 150 || p.s > 900 || d.s <= p.s && k.v > 1.02) continue;
    const off = Math.abs(k.v * p.s - d.s) / d.s; if (off < .025 && (!best || off - (k.unit ? .01 : 0) < best.off)) best = { km: k.v, sec: d.s, off: off - (k.unit ? .01 : 0), sure: true };
  }
  if (!best) { // Notlösung: Zahl mit „km“ und passende Zeit
    const k = kms.find(x => x.unit) || (kms.length === 1 ? kms[0] : null), d = k && times.filter(x => x.s / k.v >= 150 && x.s / k.v <= 900).sort((a, b) => b.long - a.long || b.s - a.s)[0];
    best = { km: k?.v || 0, sec: d?.s || 0, sure: false };
  }
  const MON = ['jan', 'feb', 'mär|mar|mrz', 'apr', 'mai|may', 'jun', 'jul', 'aug', 'sep', 'okt|oct', 'nov', 'dez|dec']; let date = '';
  let m = t.match(/(?<!\d)([0-3]?\d)\.\s?([01]?\d)\.\s?(20\d\d|\d\d)(?!\d)/); if (m) date = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;
  else if (m = t.match(/(?<!\d)([0-3]?\d)\.?\s+(jan|feb|m[äa]r|mrz|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zä]*\.?\s*(20\d\d)?/i)) {
    const i = MON.findIndex(x => new RegExp(x, 'i').test(m[2])), y = new Date().getFullYear(); date = `${m[3] || y}-${pad(i + 1)}-${pad(m[1])}`; if (!m[3] && date > ymd(Date.now())) date = `${y - 1}${date.slice(4)}`;
  } else if (/gestern|yesterday/i.test(t)) date = addDays(ymd(Date.now()), -1);
  if (date && (isNaN(fromYmd(date)) || ymd(fromYmd(date)) !== date || date > ymd(Date.now()))) date = '';
  return { km: best.km, sec: best.sec, sure: best.sure, date };
}
const loadImg = f => new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('Bild')); }; i.src = u; });
// Himmel, Trikots und andere helle Flächen entfernen: Buchstaben sind klein und berühren den Rand nicht
function onlyText(o, w, h) {
  const seen = new Uint8Array(w * h), st = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || o[s * 4]) continue;
    let n = 0, i = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[n++] = s; seen[s] = 1;
    while (i < n) { const p = st[i++], x = p % w, y = (p - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x && p - 1, x < w - 1 && p + 1, y && p - w, y < h - 1 && p + w]) if (q !== false && q >= 0 && !seen[q] && !o[q * 4] && (q || p === 1 || p === w)) { seen[q] = 1; st[n++] = q; } }
    if (!x0 || !y0 || x1 === w - 1 || y1 === h - 1 || y1 - y0 > h * .2 || x1 - x0 > w * .3 || n < 6) for (i = 0; i < n; i++) o[st[i] * 4] = o[st[i] * 4 + 1] = o[st[i] * 4 + 2] = 255;
  }
}
function drawn(img, w, gray, flip) {
  const c = document.createElement('canvas'), k = Math.min(gray ? 2 : 1, w / img.naturalWidth), x = c.getContext('2d', { willReadFrequently: gray }); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); x.drawImage(img, 0, 0, c.width, c.height);
  if (!gray) return c;
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let s = 0; for (let i = 0; i < p.length; i += 4) { const g = Math.max(p[i], p[i + 1], p[i + 2]) * .5 + (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) * .5; p[i] = g; s += g; }
  if (flip === 'white') { const q = x.getImageData(0, 0, c.width, c.height), o = q.data; x.drawImage(img, 0, 0, c.width, c.height); const v = x.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < o.length; i += 4) o[i] = o[i + 1] = o[i + 2] = Math.min(v[i], v[i + 1], v[i + 2]) > 215 ? 0 : 255; onlyText(o, c.width, c.height); x.putImageData(q, 0, 0); return c; } // weiße Schrift auf einem Foto
  const inv = (s / (p.length / 4) < 128) !== flip; for (let i = 0; i < p.length; i += 4) { const g = inv ? 255 - p[i] : p[i]; p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, (g - 128) * 1.5 + 128)); }
  x.putImageData(d, 0, 0); return c;
}
let ocrW = null;
async function ocr() {
  if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Netz')); }; document.head.append(s); });
  const base = new URL('ocr/', location.href).href.replace(/\/$/, '');
  return ocrW ||= Tesseract.createWorker('eng', 1, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, cacheMethod: 'none', errorHandler: () => {} }).catch(e => { ocrW = null; throw e; });
}
async function readRun(file) {
  const L = lauf; L.state = 'read'; paintLauf();
  try {
    const img = await loadImg(file); L.img = drawn(img, 720).toDataURL('image/jpeg', .72); paintLauf();
    let stop; const late = new Promise((_, no) => stop = setTimeout(() => no(new Error('Zeit')), 30000)), wait = x => Promise.race([x, late]); late.catch(() => {});
    const w = await wait(ocr()); let r = null;
    for (const [size, flip, mode] of [[1100, false, '11'], [1100, 'white', '3'], [1100, false, '3'], [1500, true, '11'], [1100, 'white', '6'], [800, 'white', '11'], [800, 'white', '3']]) { await wait(w.setParameters({ tessedit_pageseg_mode: mode })); const { data } = await wait(w.recognize(drawn(img, size, true, flip))), n = parseRun(data.text); if (!r || n.sure || (!!n.km + !!n.sec > !!r.km + !!r.sec)) r = { ...n, date: n.date || r?.date || '' }; if (r.sure) break; }
    clearTimeout(stop); if (lauf !== L) return;
    if (r.km) L.km = kmText(r.km); if (r.sec) L.sec = hms(r.sec); if (r.date && !L.fix) L.date = r.date;
    L.state = r.km && r.sec ? (r.sure ? 'ok' : 'check') : 'none';
  } catch (e) { L.state = e.message === 'Bild' ? 'bad' : navigator.onLine ? 'none' : 'net'; }
  finally { if (ocrW) ocrW.then(w => w.terminate()).catch(() => {}); ocrW = null; }
  if (lauf === L) { paintLauf(); if (L.state === 'ok') saveLauf(); } // sicher gelesen: gleich speichern
}
const LSTATE = { read: 'Ich lese dein Foto … Beim ersten Mal dauert es etwas länger.', ok: 'Gelesen! Schau kurz, ob alles stimmt.', check: 'Ich bin mir nicht ganz sicher. Bitte prüfe Strecke und Zeit.', none: 'Dein Foto ist da. Strecke und Zeit konnte ich nicht lesen. Tippe auf Speichern oder trag sie noch ein.', bad: 'Das Bild lässt sich nicht öffnen. Nimm am besten einen Screenshot.', net: 'Dein Foto ist da. Zum Lesen brauche ich beim ersten Mal Internet. Du kannst trotzdem speichern.' };
const laufVals = () => { const km = kmIn(lauf.km), sec = timeIn(lauf.sec); return km > 0 && km < 100 && sec > 0 ? { km, sec } : null; };
const paceLine = () => { const v = laufVals(); return v ? `${kmText(v.km)} km in ${hms(v.sec)}, Tempo ${pace(v.sec / v.km)} min/km` : 'Zeit in Minuten und Sekunden, z. B. 28:30'; };
function laufErr(msg, id) { const p = document.getElementById('lpace'); if (p) { p.textContent = msg; p.classList.add('err'); } document.getElementById(id)?.focus(); vibe(40); }
const laufSheet = () => `${shHead('Lauf eintragen')}<label class="cta pick ${lauf.state === 'read' ? 'busy' : ''}">${icon('upload')}${lauf.img ? 'Anderes Foto wählen' : 'Foto auswählen'}<input type="file" accept="image/*" data-c="runImg" ${lauf.state === 'read' ? 'disabled' : ''}></label>
  ${lauf.state ? `<p class="lst ${lauf.state}" role="status">${LSTATE[lauf.state]}</p>` : '<p class="hint">Am besten die Übersicht deines Laufs, auf der Strecke, Zeit und Tempo stehen. Das Bild bleibt auf deinem Handy.</p>'}
  <form data-f="lauf"><div class="two ${lauf.img ? 'three' : ''}">${lauf.img ? `<img class="limg" src="${lauf.img}" alt="Dein Screenshot">` : ''}<label class="fld">Kilometer<input id="l-km" inputmode="decimal" autocomplete="off" placeholder="5,2" value="${esc(lauf.km)}"></label><label class="fld">Zeit<input id="l-sec" inputmode="text" autocomplete="off" placeholder="28:30" value="${esc(lauf.sec)}"></label></div>
  <p class="hint" id="lpace">${paceLine()}</p>
  <label class="fld">Datum<input type="date" id="l-date" max="${ymd(Date.now())}" value="${lauf.date}"></label>
  <div class="chips">${[['Locker', false], ['Hart', true]].map(([n, h]) => `<button type="button" data-a="laufHard" data-h="${h ? 1 : ''}" aria-pressed="${lauf.hard === h}">${n}</button>`).join('')}</div>
  <button class="cta" ${lauf.state === 'read' && !lauf.img ? 'disabled' : ''}>${icon('check')}Speichern</button></form>`;
function paintLauf() { if (lauf && sheetFn === laufSheet) sheet(laufSheet); }
function openLauf() { lauf = { km: '', sec: '', date: ymd(Date.now()), hard: false, img: '', state: '' }; sheet(laufSheet); }
const RUNW = ['C', 'D', 'E', 'F', 'G', 'I'];
const allRuns = () => S.log.flatMap(l => l.items.filter(i => i.km).map(i => ({ ...i, date: l.date, id: l.id })));
const FOTO = 'Lauf mit Foto';
function saveLauf() {
  const bare = lauf.img && !lauf.km.trim() && !lauf.sec.trim(), v = bare ? { km: 0, sec: 0 } : laufVals(), ed = lauf.edit && S.log.find(l => l.id === lauf.edit); if (!v) return kmIn(lauf.km) > 0 ? laufErr('Es fehlt noch die Zeit, z. B. 28:30', 'l-sec') : laufErr('Es fehlen noch die Kilometer, z. B. 5,2', 'l-km');
  const p = v.sec / v.km; if (!bare && (p < 140 || p > 1500)) return laufErr(`${pace(p)} min pro km kann nicht stimmen. Prüfe Strecke und Zeit.`, 'l-sec');
  const today = ymd(Date.now()), date = lauf.date && lauf.date <= today ? lauf.date : today, old = allRuns().filter(r => r.id !== lauf.edit && r.id !== lauf.into), item = bare ? { txt: FOTO, vals: [], ...(lauf.hard ? { hard: true } : {}) } : { txt: `Lauf ${kmText(v.km)} km in ${hms(v.sec)} (${pace(p)} min/km)`, vals: [], ...v, ...(lauf.hard ? { hard: true } : {}) };
  if (old.some(r => ymd(r.date) === date && r.km === v.km && r.sec === v.sec)) return laufErr('Diesen Lauf hast du schon eingetragen.', 'l-km');
  const same = !ed && (lauf.into ? S.log.find(l => l.id === lauf.into) : S.log.find(l => ymd(l.date) === date && RUNW.includes(l.wid) && !l.items.some(i => i.km) && !(bare && l.img))); let l = same;
  if (same) same.items = [...same.items.filter(i => !i.km && i.txt !== FOTO), item];
  else {
    const d = date === today ? new Date() : fromYmd(date); if (date !== today) d.setHours(18);
    if (ed) S.log = S.log.filter(x => x !== ed);
    l = { id: ed ? ed.id : newId(), date: d.getTime(), dur: v.sec, wid: 'R', name: lauf.hard ? 'Harter Lauf' : 'Lauf', items: [item], prs: [], evId: ed?.evId || null, ...(ed?.img ? { img: true } : {}) };
    if (old.length && !bare) {
      const far = Math.max(...old.map(r => r.km)), fast = Math.min(...old.filter(r => r.km >= 3).map(r => r.sec / r.km));
      if (v.km > far) l.prs.push({ name: 'Weitester Lauf', v: kmText(v.km), old: kmText(far), u: 'km' });
      if (v.km >= 3 && p < fast && fast < Infinity) l.prs.push({ name: 'Schnellstes Tempo', v: pace(p), old: pace(fast), u: 'min/km' });
    }
    const e = !ed && eventsOn(date).find(e => !isDone(e) && ['F', 'G', 'I'].includes(ruleFor(e))); if (e) { l.evId = e.id; }
    S.log.push(l); S.log.sort((a, b) => b.date - a.date);
  }
  if (lauf.img) { l.img = true; putKv('img:' + l.id, lauf.img); }
  save('log'); if (!same && !ed && l.evId) completeEvent(l.evId, logText(l)); updateDays(); closeSheet(); lauf = null;
  if (same) { histTab = 'log'; go('history'); fx.win(); sheet(() => logSheet(l.id)); return toast('Lauf gespeichert'); }
  finished = l; go('finish'); fx.win(); confetti();
}
// Bilder liegen einzeln im Speicher, damit der Verlauf schnell bleibt
const putKv = (k, v, again) => { try { const t = DB.transaction('kv', 'readwrite'); v == null ? t.objectStore('kv').delete(k) : t.objectStore('kv').put(v, k); t.onabort = () => toast('Das Bild passt nicht mehr in den Speicher.'); } catch { if (!again && !dbOff) reopen().then(() => putKv(k, v, true)); } };
const allImgs = async () => Object.fromEntries((await Promise.all(S.log.filter(l => l.img).map(async l => ['img:' + l.id, await getKv('img:' + l.id)]))).filter(x => x[1]));
const getKv = k => new Promise(ok => { try { const r = DB.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
function logImg(l) { if (!l.img) return ''; getKv('img:' + l.id).then(u => { const el = document.getElementById('logimg'); if (el) u ? el.src = u : el.remove(); }); return '<img id="logimg" class="logimg" alt="Screenshot vom Lauf">'; }
function dropImgs() { try { const st = DB.transaction('kv', 'readwrite').objectStore('kv'), r = st.getAllKeys(); r.onsuccess = () => r.result.forEach(k => { if (String(k).startsWith('img:') && !S.log.some(l => 'img:' + l.id === k)) st.delete(k); }); } catch {} }
const laufBtn = () => `<div class="lbtn"><label class="soft wide pick">${icon('upload')}Lauf-Foto hochladen<input type="file" accept="image/*" data-c="runPick"></label><button class="nofoto" data-a="lauf">Ohne Foto eintragen</button></div>`;
function pickRun(f, d) { openLauf(); if (d.d) { lauf.date = d.d; lauf.fix = true; } readRun(f); }
// Foto-Knopf direkt am Lauf im Kalender
const runLog = d => S.log.find(l => ymd(l.date) === d && l.img);
function rowRun(e) {
  if (e.allDay || e.start > Date.now() || !(['F', 'G', 'I'].includes(ruleFor(e)) || /lauf(?!en lernen)|laufen|joggen/i.test(e.title) && ruleFor(e) !== 'TEST')) return '';
  const d = ymd(e.start), l = runLog(d);
  return l ? `<button class="soft" data-a="log" data-id="${esc(l.id)}">${icon('footprints')}Lauf ansehen</button>` : `<label class="soft pick">${icon('upload')}Lauf-Foto hochladen<input type="file" accept="image/*" data-c="runPick" data-d="${d}"></label>`;
}
function fixLauf(id) { const l = S.log.find(x => x.id === id), i = l.items.find(x => x.km) || (l.wid === 'R' ? l.items[0] : {}); openLauf(); Object.assign(lauf, { [l.wid === 'R' ? 'edit' : 'into']: id, km: i.km ? kmText(i.km) : '', sec: i.sec ? hms(i.sec) : '', date: ymd(l.date), hard: !!i.hard }); const L = lauf; paintLauf(); if (l.img) getKv('img:' + id).then(u => { if (lauf === L && u) { L.img = u; paintLauf(); } }); }
const laufDone = l => l.wid !== 'R' ? (RUNW.includes(l.wid) ? laufBtn() : '') : `${logImg(l)}<p class="hint">Wie war der Lauf?</p><div class="chips">${[['Locker', false], ['Hart', true]].map(([n, h]) => `<button data-a="runHard" data-h="${h ? 1 : ''}" aria-pressed="${!!l.items[0].hard === h}">${n}</button>`).join('')}</div><button class="soft wide" data-a="laufFix" data-id="${esc(l.id)}">${icon('pencil')}Werte ändern</button>`;
