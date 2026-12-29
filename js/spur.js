// Läufe bei gesperrtem Handy: Alle Signale und Ansagen werden vorab in eine einzige Tondatei gerechnet.
// Das Handy spielt sie wie Musik ab, deshalb läuft sie weiter, auch wenn die App selbst schläft.
const SR = 11025;
let clips = null, clipsP = null, bg = null; // bg: { el, t0, url, test }
function loadClips() {
  return clipsP ||= (async () => {
    const [idx, buf] = await Promise.all([fetch('snd/ansage.json').then(r => r.json()), fetch('snd/ansage.mp3').then(r => r.arrayBuffer())]);
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext; let pcm;
    try { pcm = (await new Ctx(1, 1, SR).decodeAudioData(buf.slice(0))).getChannelData(0); }
    catch { const a = (await new Ctx(1, 1, SR * 4).decodeAudioData(buf)).getChannelData(0); pcm = Float32Array.from({ length: a.length >> 2 }, (_, i) => (a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2] + a[i * 4 + 3]) / 4); }
    clips = { idx, pcm };
  })().catch(() => { clipsP = null; });
}
const runSteps = st => st && (st.t === 'int' || st.t === 'time');
const phasesOf = st => st.t === 'int' ? intPhases(st) : [{ l: st.name, s: st.s, k: 'work' }];
const nextRun = i => { const n = S.active?.steps[i]; return runSteps(n) && !n.opt ? n : null; }; // läuft im Hintergrund von selbst weiter
function newTrack(sec) {
  const n = Math.ceil(sec * SR), u = new Uint8Array(44 + n).fill(128, 44), d = new DataView(u.buffer), w = (o, s) => [...s].forEach((c, i) => u[o + i] = c.charCodeAt(0));
  w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, SR, true); d.setUint32(28, SR, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true);
  const put = (at, len, f) => { const o = 44 + Math.round(at * SR); for (let i = 0; i < len && o + i < u.length; i++) if (o + i >= 44) u[o + i] = Math.max(0, Math.min(255, Math.round(u[o + i] + f(i) * 127))); };
  const horn = (at, f, len, vol = .6) => { const N = len * SR; put(at, N, i => { const t = i / SR, env = Math.min(1, i / 160, (N - i) / 500); return vol * env * (.62 * Math.tanh(4 * Math.sin(6.2832 * f * t)) + .38 * Math.sin(6.2832 * f * 1.5 * t)); }); };
  const say = (at, ...keys) => { if (!clips || !S.set.voice) return at; for (const k of keys) { const c = clips.idx[k]; if (!c) continue; const a = Math.round(c[0] * SR); put(at, Math.round(c[1] * SR), i => (clips.pcm[a + i] || 0) * .95); at += c[1] + .12; } return at; };
  return { u, say, horn, go(t) { horn(t, 1050, .16); horn(t + .24, 1050, .16); horn(t + .48, 1575, .85, .7); }, rest(t) { horn(t, 520, .5); horn(t + .55, 347, .9); }, end(t) { [784, 1047, 1319].forEach((f, i) => horn(t + i * .28, f, .25)); horn(t + .84, 1568, 1, .7); },
    url: () => URL.createObjectURL(new Blob([u], { type: 'audio/wav' })) };
}
// Ab jetzt bis zum Ende der Läufe, die direkt aufeinander folgen
function buildTrack() {
  const A = S.active, T = A.timer, now = Date.now(), rest = T.what === 'rest', seq = [];
  T.ph.slice(T.i).forEach((p, i) => seq.push({ ...p, s: i ? p.s : Math.max(0, (T.end - now) / 1000), st: A.steps[A.i], first: !i }));
  for (let i = A.i + 1, n; !rest && runSteps(A.steps[A.i]) && (n = nextRun(i)); i++) phasesOf(n).forEach((p, j) => seq.push({ ...p, st: n, head: !j }));
  const total = seq.reduce((s, p) => s + p.s, 0), K = newTrack(total + 5); let t = 0;
  for (const p of seq) {
    if (p.first) { if (T.i === 0 && !rest && p.s > 3) p.k === 'ready' ? K.say(.3, 'ready') : K.say(.3, 'l:' + p.l, 's' + p.s.toFixed(0)); }
    else if (p.head) { K.rest(t); K.say(t + 1.6, 'l:' + p.st.name, ...(p.k === 'ready' ? ['ready'] : ['s' + p.s])); }
    else if (p.k === 'work') { K.go(t); K.say(t + 1.4, p.r === p.st.rounds && p.s1 === p.st.sets ? 'last' : p.r ? 'r' + p.r : 'go'); }
    else { K.rest(t); K.say(t + 1.5, 'l:' + p.l, 's' + p.s); }
    if (p.s >= 40) { K.horn(t + p.s - 10, 700, .12, .4); K.horn(t + p.s - 9.8, 700, .12, .4); K.say(t + p.s - 9.4, 'soon'); }
    for (let c = 1; c <= 3; c++) if (p.s > c + 1) K.horn(t + p.s - c, 840, .18, .5);
    t += p.s;
  }
  if (rest) { K.go(t); K.say(t + 1.4, 'over'); } else { K.end(t); K.say(t + 2, 'done'); }
  return K;
}
const bgLive = () => !!bg && !bg.test && bg.ok && !bg.el.paused && !bg.el.ended;
function bgPlay(K, test) {
  bgStop(); const url = K.url(), el = new Audio(url), me = bg = { el, url, t0: Date.now(), test, ok: false }; el.playsInline = true;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  const fit = () => { const want = (Date.now() - me.t0) / 1000; if (bg === me && want < el.duration && Math.abs(el.currentTime - want) > .6) el.currentTime = want; };
  el.addEventListener('playing', () => { me.ok = true; fit(); }); el.addEventListener('timeupdate', fit); el.addEventListener('ended', () => { if (bg === me) bgStop(); });
  el.play().catch(() => { if (bg === me) { bgStop(); if (test) toast('Der Ton wurde blockiert. Tippe noch einmal.'); } });
  const ms = navigator.mediaSession;
  if (ms) try {
    ms.metadata = new MediaMetadata({ title: test ? 'Sperr-Test' : S.active.name, artist: 'Dein Lauf', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    const flip = want => () => { if (bg?.test) return bgStop(); const T = S.active?.timer; if (T && (T.left != null) !== want) actions.tpause(); };
    ms.setActionHandler('pause', flip(true)); ms.setActionHandler('play', flip(false)); for (const a of ['seekbackward', 'seekforward', 'previoustrack', 'nexttrack']) ms.setActionHandler(a, null);
  } catch {}
}
function bgStart() {
  const A = S.active, T = A?.timer; if (!T || T.left != null || !S.set.bg || !S.set.sound || !isRun(A.steps[A.i])) return;
  hush(); try { bgPlay(buildTrack()); } catch { bgStop(); }
}
function bgStop() {
  if (!bg) return; const b = bg; bg = null; b.el.pause(); b.el.removeAttribute('src'); URL.revokeObjectURL(b.url);
  try { if (navigator.audioSession) navigator.audioSession.type = 'transient'; } catch {}
}
function bgTest() {
  const K = newTrack(17); K.say(.2, 'test1'); K.horn(9, 840, .18, .5); K.horn(10, 840, .18, .5); K.horn(11, 840, .18, .5); K.go(12); K.say(13.5, 'test2'); bgPlay(K, true);
}
const bgPick = () => `<div class="chips bgp"><button data-a="bgSet" data-n="1" aria-pressed="${!!S.set.bg}">Handy sperren</button><button data-a="bgSet" data-n="" aria-pressed="${!S.set.bg}">Bildschirm an</button></div>
  <p class="tip">${S.set.bg ? 'Du kannst das Handy sperren, die Signale laufen weiter. Musik aus anderen Apps pausiert dabei.' : 'Deine Musik läuft weiter. Lass den Bildschirm an, sonst kommen keine Signale.'}</p><button class="soft wide" data-a="sigTest">${icon('volume-2')}${S.set.bg ? 'Sperren testen (15 s)' : 'Signale testen'}</button>`;
