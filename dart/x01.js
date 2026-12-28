// Punktezähler-Logik. Ein Match besteht nur aus der Liste der Darts; Reststand, Legs, Wurfrecht und Average folgen daraus.
const X01 = (() => {
  // Dart-Codes: '0', 'S1'..'S20', 'D1'..'D20', 'T1'..'T20', 'S25' (25), 'D25' (Bull). 'V60' = ganze Aufnahme aus der ersten Zähler-Version.
  const valid = c => typeof c === 'string' && /^(0|[SDT]([1-9]|1\d|20)|[SD]25|V(\d|[1-9]\d|1[0-7]\d|180))$/.test(c);
  const value = c => c === '0' ? 0 : +c.slice(1) * ({ S: 1, D: 2, T: 3, V: 1 })[c[0]];
  const label = c => c === 'D25' ? 'Bull' : c[0] === 'S' ? c.slice(1) : c[0] === 'V' ? c.slice(1) : c;

  function state(l, start, need) {
    const dbl = l.out === 'd', two = v => [v(), v()];
    const s = { rest: [start, start], legs: [0, 0], turn: l.first, leg: 1, sum: [0, 0], darts: [0, 0], hi: [0, 0], x180: [0, 0], fin: [0, 0], cur: two(() => []), bust: [false, false], win: null, event: null };
    let starter = l.first, open = null, pts = 0;
    for (const c of l.d) {
      if (s.win !== null) break;
      const p = s.turn, v = value(c), whole = c[0] === 'V';
      s.event = null;
      if (open === null) { open = s.rest[p]; pts = 0; s.cur[p] = []; s.bust[p] = false; }
      s.cur[p].push(c); s.darts[p] += whole ? 3 : 1; s.rest[p] -= v; s.sum[p] += v; pts += v;
      const r = s.rest[p];
      if (r < 0 || (dbl && r === 1) || (r === 0 && dbl && c[0] !== 'D' && !whole)) {
        // Überworfen: Stand vor der Aufnahme, für den Average zählen drei Darts
        s.rest[p] = open; s.sum[p] -= pts; s.darts[p] += whole ? 0 : 3 - s.cur[p].length; s.bust[p] = true; s.event = 'bust'; open = null; s.turn = 1 - p;
      } else if (r === 0) {
        s.hi[p] = Math.max(s.hi[p], pts); s.fin[p] = Math.max(s.fin[p], open); s.legs[p]++; open = null; s.event = 'leg';
        if (s.legs[p] === need) { s.win = p; break; }
        starter = 1 - starter; s.turn = starter; s.leg++; s.rest = [start, start]; s.cur = two(() => []); s.bust = [false, false];
      } else if (whole || s.cur[p].length === 3) {
        s.hi[p] = Math.max(s.hi[p], pts); if (pts === 180) s.x180[p]++;
        open = null; s.turn = 1 - p;
      }
    }
    s.left = open === null ? 3 : 3 - s.cur[s.turn].length; // Darts, die in dieser Aufnahme noch übrig sind
    if (open === null && s.win === null) { s.cur[s.turn] = []; s.bust[s.turn] = false; }
    s.avg = i => s.darts[i] ? s.sum[i] / s.darts[i] * 3 : 0;
    return s;
  }

  const S = [], D = [];
  for (let i = 20; i; i--) {
    S.push([i, `${i}`, 1 + (20 - i) * .04], [i * 3, `T${i}`, 2.4 + (20 - i) * .1]);
    D.push([i * 2, `D${i}`, ({ 20: 0, 16: 0, 18: .5, 12: .6, 10: .6, 8: .5, 4: .8, 2: 1.2 })[i] ?? 1.5 + (i % 2)]);
  }
  S.push([25, '25', 2.8], [50, 'Bull', 4]); D.push([50, 'Bull', 3.2]);
  // Günstigster Weg, r Punkte mit höchstens max Darts auszumachen, sonst null
  function way(r, dbl, max = 3) {
    if (r < 1 || r > (dbl ? 170 : 180)) return null;
    const last = dbl ? D : [...S, ...D.map(([v, n, c]) => [v, n, c + 3])];
    for (let n = 1; n <= max; n++) {
      let best = null;
      const go = (rem, k, cost, path) => {
        if (best && cost >= best.cost) return;
        if (k === 1) { for (const [v, t, c] of last) if (v === rem && (!best || cost + c < best.cost)) best = { cost: cost + c, path: [...path, t] }; return; }
        for (const [v, t, c] of S) if (v < rem) go(rem - v, k - 1, cost + c, [...path, t]);
      };
      go(r, n, 0, []);
      if (best) return best.path;
    }
    return null;
  }
  return { state, way, valid, value, label };
})();
if (typeof module !== 'undefined') module.exports = X01;
