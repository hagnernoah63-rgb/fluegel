// Reine Turnierlogik ohne Oberfläche. Gespeichert werden nur Einstellungen, Spieler und Ergebnisse;
// Spielplan, Tabellen und K.-o.-Baum werden daraus jedes Mal neu berechnet.
const Plan = (() => {
  const L = i => String.fromCharCode(65 + i);
  const need = bo => (bo + 1) / 2;

  function shuffle(a) {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Kreisverfahren: jeder gegen jeden, pro Runde spielt jeder höchstens einmal
  function roundRobin(ids) {
    const a = [...ids]; if (a.length % 2) a.push(null);
    const rounds = [];
    for (let r = 0; r < a.length - 1; r++) {
      const m = [];
      for (let i = 0; i < a.length / 2; i++) {
        const p = a[i], q = a[a.length - 1 - i];
        if (p && q) m.push(r % 2 ? [q, p] : [p, q]);
      }
      rounds.push(m); a.splice(1, 0, a.pop());
    }
    return rounds;
  }

  // Reihenfolge an einem einzigen Board: möglichst niemand zweimal hintereinander, wer länger wartet zuerst
  function lineUp(ms) {
    const best = (left, last, k) => left.map(m => {
      const w = Math.min(k - (last[m.a] ?? -9), k - (last[m.b] ?? -9));
      return [m, w === 1 ? -99 : Math.min(w, 4) * 10 - m.round * 4 + (k - (last[m.a] ?? -9) + k - (last[m.b] ?? -9)) / 10];
    }).sort((x, y) => y[1] - x[1]);
    let steps = 0;
    const go = (left, last, k, strict) => {
      if (!left.length) return [];
      if (strict && ++steps > 3000) return null;
      for (const [m, s] of best(left, last, k)) {
        if (strict && s === -99) return null;
        const r = go(left.filter(x => x !== m), { ...last, [m.a]: k, [m.b]: k }, k + 1, strict);
        if (r) return [m, ...r];
      }
      return null;
    };
    return go(ms, {}, 0, true) || go(ms, {}, 0, false);
  }

  // Setzliste: 1 gegen 8, 4 gegen 5, ... sodass sich 1 und 2 erst im Finale treffen
  function seeds(size) {
    let s = [1];
    while (s.length < size) { const n = s.length * 2 + 1; s = s.flatMap(x => [x, n - x]); }
    return s;
  }

  // cut: So viele kommen weiter. Geht ein Punktgleichstand über diese Grenze, wird der letzte Platz ausgespielt:
  // Bei zwei Gleichen spielen beide gegeneinander, bei mehr sortiert zuerst der Average aus der Gruppe.
  function table(ids, matches, order = [], cut = 0) {
    const rows = new Map(ids.map(id => [id, { id, sp: 0, s: 0, n: 0, lp: 0, lm: 0, pts: 0, darts: 0 }]));
    for (const m of matches) if (m.res) {
      const a = rows.get(m.a), b = rows.get(m.b);
      a.sp++; b.sp++; a.lp += m.res.a; a.lm += m.res.b; b.lp += m.res.b; b.lm += m.res.a;
      for (const [r, x] of [[a, m.res.sa], [b, m.res.sb]]) if (x && x.d > 0 && x.p >= 0) { r.pts += x.p; r.darts += x.d; }
      if (m.res.a > m.res.b) { a.s++; b.n++; } else { b.s++; a.n++; }
    }
    const cmp = (x, y) => y.s - x.s || (y.lp - y.lm) - (x.lp - x.lm) || y.lp - x.lp;
    rows.forEach(r => { r.avg = r.darts ? r.pts / r.darts * 3 : null; });
    const list = [...rows.values()].sort(cmp), out = [], ties = [];
    let duel = null;
    const settled = tie => {
      const o = order.find(o => o.length === tie.length && new Set(o).size === o.length && o.every(id => tie.some(r => r.id === id)));
      ties.push({ ids: tie.map(r => r.id), at: 0, solved: !!o });
      return o ? o.map(id => rows.get(id)) : null;
    };
    // Gleichstand: Siege in den Spielen untereinander, dann das Stechen. Was offen bleibt, steht in ties.
    const solve = tie => {
      if (tie.length < 2) return tie;
      const set = new Set(tie.map(r => r.id)), w = new Map(tie.map(r => [r.id, matches.filter(m => m.win === r.id && set.has(m.lose)).length]));
      const steps = [...new Set(w.values())].sort((a, b) => b - a);
      if (steps.length > 1) return steps.flatMap(s => solve(tie.filter(r => w.get(r.id) === s)));
      return settled(tie) || tie;
    };
    for (let i = 0; i < list.length;) {
      let e = i + 1; while (e < list.length && list[e].s === list[i].s) e++;
      if (cut && i < cut && e > cut) {
        let tie = list.slice(i, e), ok = true;
        if (tie.length > 2) {
          const byAvg = [...tie].sort((x, y) => y.avg - x.avg), last = cut - i;
          // Ohne Average oder bei gleichem Average an einer wichtigen Stelle hilft nur ein Stechen
          ok = tie.every(r => r.avg !== null) && !byAvg.some((r, k) => k && k - 1 <= last && r.avg === byAvg[k - 1].avg);
          if (ok) tie = byAvg; else { const o = settled(tie); if (o) { tie = o; ok = true; } }
        }
        if (ok) duel = [tie[cut - 1 - i].id, tie[cut - i].id];
        out.push(...tie); i = e; continue;
      }
      let j = i + 1; while (j < list.length && list[i].s === list[j].s) j++;
      out.push(...solve(list.slice(i, j))); i = j;
    }
    ties.forEach(t => { t.at = Math.min(...t.ids.map(id => out.findIndex(r => r.id === id))); });
    return { rows: out, ties, duel };
  }

  const koName = n => ({ 2: 'Finale', 4: 'Halbfinale', 8: 'Viertelfinale', 16: 'Achtelfinale' })[n] || `Runde der letzten ${n}`;

  function build(t) {
    const ids = t.players.map(p => p.id), res = t.results || {}, all = [], duels = [];
    // Ein Ergebnis zählt nur, solange noch dieselben zwei Spieler in dem Spiel stehen
    const settle = m => {
      const r = res[m.id];
      if (r && m.a && m.b && r.pa === m.a && r.pb === m.b) { m.res = r; m.win = r.a > r.b ? m.a : m.b; m.lose = r.a > r.b ? m.b : m.a; }
      return m;
    };

    const groups = [];
    if (t.mode !== 'ko') {
      const G = t.mode === 'rr' ? 1 : t.groups;
      const parts = Array.from({ length: G }, () => []);
      ids.forEach((id, i) => parts[i % G].push(id));
      const pool = [];
      parts.forEach((p, g) => {
        const ms = [];
        roundRobin(p).forEach((r, ri) => r.forEach(([a, b], i) => {
          const m = settle({ id: `g${g}_${ri}_${i}`, phase: 'g', g, round: ri, a, b, bo: t.boGroup, label: G > 1 ? `Gruppe ${L(g)}` : `Runde ${ri + 1}` });
          ms.push(m); pool.push(m);
        }));
        groups.push({ name: G > 1 ? `Gruppe ${L(g)}` : t.mode === 'rr' ? 'Tabelle' : 'Gruppe', ids: p, matches: ms });
      });
      // Zeitfenster füllen: so viele Spiele wie Boards, niemand doppelt, wer länger wartet zuerst
      const last = {}; let slot = 0;
      // Genauso viele Boards wie Gruppen: Jede Gruppe bleibt an ihrem Board
      if (groups.length > 1 && groups.length === t.boards) {
        const lines = groups.map(g => lineUp(g.matches));
        for (let i = 0; lines.some(l => l[i]); i++) lines.forEach((l, g) => { if (l[i]) { l[i].board = g + 1; all.push(l[i]); } });
        pool.length = 0;
      }
      while (pool.length) {
        const busy = new Set(), pick = [];
        while (pick.length < t.boards) {
          let best = -1, bs = -Infinity;
          pool.forEach((m, i) => {
            if (busy.has(m.a) || busy.has(m.b)) return;
            const wa = slot - (last[m.a] ?? -9), wb = slot - (last[m.b] ?? -9);
            const s = Math.min(wa, wb, 3) * 10 - m.round * 4 + (wa + wb) / 10;
            if (s > bs) { bs = s; best = i; }
          });
          if (best < 0) break;
          const m = pool.splice(best, 1)[0]; busy.add(m.a).add(m.b); pick.push(m);
        }
        pick.forEach((m, i) => { m.board = i + 1; last[m.a] = last[m.b] = slot; all.push(m); });
        slot++;
      }
      groups.forEach((g, i) => {
        const x = table(g.ids, g.matches, (t.ties && t.ties[i]) || [], t.mode === 'gk' && g.matches.every(m => m.res) ? t.advance : 0);
        g.rows = x.rows;
        const played = g.matches.every(m => m.res);
        // Ein Stechen ist nur nötig, wenn es um einen Platz im K.-o. (oder um den Turniersieg) geht
        g.ties = played ? x.ties.filter(y => y.at < (t.mode === 'rr' ? 1 : t.advance)) : [];
        g.open = g.ties.find(y => !y.solved) || null;
        g.done = played && !g.open;
        g.duel = null;
        if (g.done && x.duel) {
          const [a, b] = [...x.duel].sort(), m = settle({ id: `e${i}`, phase: 'e', g: i, a, b, bo: t.boKo, label: groups.length > 1 ? `Entscheidung ${L(i)}` : 'Entscheidung', board: (groups.length === t.boards ? i : duels.length) % t.boards + 1 });
          g.duel = m; duels.push(m); all.push(m);
          g.done = !!m.res;
          if (m.res) { const w = g.rows.find(r => r.id === m.win), l = g.rows.find(r => r.id === m.lose); g.rows[t.advance - 1] = w; g.rows[t.advance] = l; }
        }
      });
    }

    const rounds = []; let third = null;
    if (t.mode !== 'rr') {
      let q;
      if (t.mode === 'ko') q = ids.map((id, i) => ({ id, g: -1 - i }));
      else {
        q = [];
        for (let r = 0; r < t.advance; r++) groups.forEach((g, gi) => q.push({ id: g.done ? g.rows[r].id : null, txt: groups.length > 1 ? `${r + 1}. ${g.name}` : `${r + 1}. Platz`, g: gi }));
      }
      let size = 2; while (size < q.length) size *= 2;
      const pairs = []; const s = seeds(size);
      for (let i = 0; i < size; i += 2) pairs.push([q[s[i] - 1] || null, q[s[i + 1] - 1] || null]);
      // Gruppengegner in der ersten K.-o.-Runde vermeiden
      const same = p => p[0] && p[1] && p[0].g === p[1].g;
      pairs.forEach(p => {
        if (!same(p)) return;
        const o = pairs.find(o => o !== p && o[0] && o[1] && o[1].g !== p[0].g && p[1].g !== o[0].g);
        if (o) [p[1], o[1]] = [o[1], p[1]];
      });
      let cur = pairs.map(([x, y], i) => {
        const m = { id: `k${size}_${i}`, phase: 'k', a: x && x.id, b: y && y.id, ta: x ? x.txt : 'Freilos', tb: y ? y.txt : 'Freilos', bye: !x || !y };
        if (m.bye) m.win = m.a || m.b;
        return m;
      });
      for (let n = size; n >= 2; n /= 2) {
        cur.forEach((m, i) => { m.label = koName(n); m.bo = n === 2 ? t.boFinal : t.boKo; if (!m.bye) settle(m); });
        rounds.push({ name: koName(n), n, matches: cur });
        if (n === 2) break;
        const nm = n === 4 ? 'Halbfinale' : koName(n), prev = cur, next = [];
        const from = i => prev[i].bye ? (prev[i].ta === 'Freilos' ? prev[i].tb : prev[i].ta) : `Sieger ${nm} ${i + 1}`;
        for (let i = 0; i < prev.length; i += 2) next.push({ id: `k${n / 2}_${i / 2}`, phase: 'k', a: prev[i].win || null, b: prev[i + 1].win || null, ta: from(i), tb: from(i + 1) });
        if (n === 4 && t.third && !prev.some(m => m.bye))
          third = settle({ id: 'k3', phase: 'k', a: prev[0].lose || null, b: prev[1].lose || null, ta: 'Verlierer Halbfinale 1', tb: 'Verlierer Halbfinale 2', label: 'Spiel um Platz 3', bo: t.boKo });
        cur = next;
      }
      rounds.forEach(r => {
        if (r.n === 2 && third) { third.board = 1; all.push(third); }
        r.matches.filter(m => !m.bye).forEach((m, i) => { m.board = i % t.boards + 1; all.push(m); });
      });
    }

    // Pro Board das nächste spielbare Spiel, niemand an zwei Boards gleichzeitig.
    // K.-o. startet erst, wenn alle Gruppen fertig sind.
    const gDone = groups.every(g => g.done), used = new Set(), now = [];
    // Angefangene Spiele zuerst, danach in der Reihenfolge des Plans.
    const ready = all.filter(m => !m.res && m.a && m.b && (m.phase !== 'k' || gDone));
    const runs = m => { const l = t.live && t.live[m.id]; return !!l && l.pa === m.a && l.pb === m.b; };
    for (const m of [...ready.filter(runs), ...ready.filter(m => !runs(m))]) {
      if (used.has(m.a) || used.has(m.b) || (!runs(m) && now.some(x => x.board === m.board))) continue;
      now.push(m); used.add(m.a).add(m.b);
    }
    now.sort((x, y) => x.board - y.board);
    const final = rounds.length ? rounds.at(-1).matches[0] : null;
    let champ = null, second = null, bronze = null;
    if (final) { if (final.win) { champ = final.win; second = final.lose; bronze = third ? third.win : groups.length === 1 && t.advance === 2 && groups[0].rows[2] ? groups[0].rows[2].id : null; } }
    else if (gDone && groups[0].rows.length) [champ, second, bronze] = groups[0].rows.map(r => r.id);
    const done = all.filter(m => m.res).length;
    return { groups, duels, rounds, third, all, now, champ, second, bronze, done, total: all.length, over: done === all.length };
  }

  // Grenzen der Einstellungen für n Spieler
  function limits(n) {
    const maxG = Math.max(1, Math.min(8, Math.floor(n / 3)));
    return { maxG, maxAdv: G => Math.min(4, Math.floor(n / G)), maxBoards: Math.max(1, Math.min(8, Math.floor(n / 2))) };
  }
  return { build, shuffle, need, limits, roundRobin };
})();
if (typeof module !== 'undefined') module.exports = Plan;
