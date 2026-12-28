// Punktezähler-Logik. Ein Match besteht nur aus der Liste der Aufnahmen; Reststand, Legs und Wurfrecht folgen daraus.
const X01 = (() => {
  const NOT3 = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]); // mit drei Darts unmöglich
  const NOFIN = new Set([159, 162, 163, 165, 166, 168, 169]);          // kein Double Out möglich
  const possible = s => Number.isInteger(s) && s >= 0 && s <= 180 && !NOT3.has(s);
  const canFinish = (r, dbl) => dbl ? r >= 2 && r <= 170 && !NOFIN.has(r) : r >= 1 && possible(r);

  function state(l, start, need) {
    const s = { rest: [start, start], legs: [0, 0], turn: l.first, leg: 1, sum: [0, 0], n: [0, 0], last: [null, null], win: null, legWin: null };
    let starter = l.first;
    for (const x of l.t) {
      if (s.win !== null) break;
      const p = s.turn; s.legWin = null;
      s.rest[p] -= x; s.sum[p] += x; s.n[p]++; s.last[p] = x; s.turn = 1 - p;
      if (s.rest[p] === 0) {
        s.legs[p]++; s.legWin = p;
        if (s.legs[p] === need) { s.win = p; break; }
        starter = 1 - starter; s.turn = starter; s.leg++; s.rest = [start, start]; s.last = [null, null];
      }
    }
    return s;
  }

  // Prüft eine Eingabe: { ok, score, bust } oder { ok: false, why }
  function check(rest, x, dbl) {
    if (!possible(x)) return { ok: false, why: `${x} geht mit drei Darts nicht.` };
    if (x > rest || (dbl && rest - x === 1)) return { ok: true, score: 0, bust: true };
    if (x === rest && !canFinish(rest, dbl)) return { ok: false, why: `${rest} kann man nicht mit drei Darts auschecken.` };
    return { ok: true, score: x, bust: false };
  }

  const S = [], D = [];
  for (let i = 20; i; i--) {
    S.push([i, `${i}`, 1 + (20 - i) * .04], [i * 3, `T${i}`, 2.4 + (20 - i) * .1]);
    D.push([i * 2, `D${i}`, ({ 20: 0, 16: 0, 18: .5, 12: .6, 10: .6, 8: .5, 4: .8, 2: 1.2 })[i] ?? 1.5 + (i % 2)]);
  }
  S.push([25, '25', 2.8], [50, 'Bull', 4]); D.push([50, 'Bull', 3.2]);
  function way(r, dbl) {
    if (!canFinish(r, dbl)) return null;
    const last = dbl ? D : [...S, ...D.map(([v, n, c]) => [v, n, c + 3])];
    for (let n = 1; n < 4; n++) {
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
  return { state, check, way, possible, canFinish };
})();
if (typeof module !== 'undefined') module.exports = X01;
