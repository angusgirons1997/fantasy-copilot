// Advice scorecard: did the board's pickups win more categories than holding, by as much as it predicted, and more than
// Basketball Monster's top free agent or Yahoo's most added? Shared by the panel (Settings) and tools/advice-backtest.js.
// Method and limits: see tools/advice-backtest.js.
(function (root) {
const NM = root.NAMES || require('./names.js'); let seed = 7;
const nkey = s => NM.key(s);
const IX = { p: 1, 3: 2, r: 3, a: 4, s: 5, b: 6, fg: 7, fga: 8, ft: 9, fta: 10, to: 11 };
const RATIO = { 'fg%': ['fg', 'fga'], 'ft%': ['ft', 'fta'] };
const addDay = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// player weeks: monday -> { name key -> stats }
function score(ST, o) { o = o || {}; const H = o.weeks || 4, ACTIVE = o.active || 1; seed = 7;
const ACT = {}; Object.keys(ST).filter(k => k.startsWith('pjact:')).forEach(k => { const A = ST[k]; if (!A || !A.by) return; const m = {};
  Object.entries(A.by).forEach(([n, r]) => { const o = {}; Object.entries(IX).forEach(([c, i]) => o[c] = (r[i] || 0) * ACTIVE); m[nkey(n)] = o; }); ACT[A.start || k.slice(6)] = m; });
const statOf = (wk, name) => wk[nkey(name)] || null; // not in the table: no games that week

const val = (st, c) => { if (RATIO[c]) { const [m, a] = RATIO[c]; if (st[m] != null && st[a]) return st[m] / st[a]; return null; } return st[c] != null ? st[c] : null; };
const plus = (st, p, sign) => { const o = Object.assign({}, st); if (!p) return o; Object.keys(IX).forEach(c => { if (o[c] != null) o[c] += sign * (p[c] || 0); }); return o; };
function categoryGain(A, B, opponent, cats) {
  const points = (a, b, c) => a === b ? 0.5 : Number(c === 'to' ? a < b : a > b);
  let gain = 0, categories = 0;
  cats.forEach(c => {
    const add = val(A, c), drop = val(B, c), opp = val(opponent, c);
    if (![add, drop, opp].every(Number.isFinite)) return;
    categories++; gain += points(add, opp, c) - points(drop, opp, c);
  });
  return categories ? { gain, categories } : null;
}

// Compare adding with keeping the drop, or with holding an explicitly logged empty spot.
function weekGain(lw, me, wk, add, drop, roster, cats) {
  const mine = lw.teams[me]; if (!mine || !mine.st) return null; const on = new Set((roster || []).map(nkey));
  let base = mine.st; [add, drop].forEach(n => { if (n && on.has(nkey(n))) base = plus(base, statOf(wk, n), -1); });
  const A = plus(base, statOf(wk, add), 1), B = drop ? plus(base, statOf(wk, drop), 1) : base;
  const field = Object.entries(lw.teams).filter(([t, x]) => t !== me && x && x.st)
    .map(([tid, x]) => ({ tid, result: categoryGain(A, B, x.st, cats) })).filter(x => x.result);
  if (!field.length) return null;
  const actual = field.find(x => x.tid === String(mine.opp));
  return { real: mean(field.map(x => x.result.gain)), allCategories: field.every(x => x.result.categories === cats.length),
    opponent: actual ? { team: actual.tid, gain: actual.result.gain, categories: actual.result.categories } : null };
}

const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mean = L => L.length ? L.reduce((a, x) => a + x, 0) / L.length : null;
const boot = (L, f, n = 2000) => { if (L.length < 3) return null; const r = []; for (let i = 0; i < n; i++) { const s = L.map(() => L[Math.floor(rnd() * L.length)]); const v = f(s); if (v != null && isFinite(v)) r.push(v); } r.sort((a, b) => a - b); return r.length ? [r[Math.floor(r.length * 0.1)], r[Math.floor(r.length * 0.9)]] : null; };
function rank(values) {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = new Array(values.length);
  for (let first = 0; first < sorted.length;) {
    let end = first + 1;
    while (end < sorted.length && sorted[end].value === sorted[first].value) end++;
    const average = (first + end - 1) / 2;
    for (let i = first; i < end; i++) ranks[sorted[i].index] = average;
    first = end;
  }
  return ranks;
}
const spearman = (x, y) => { const n = x.length; if (n < 5) return null; const rx = rank(x), ry = rank(y); const mx = mean(rx), my = mean(ry); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (rx[i] - mx) * (ry[i] - my); b += (rx[i] - mx) ** 2; c += (ry[i] - my) ** 2; } return b && c ? a / Math.sqrt(b * c) : null; };

const out = {};
Object.keys(ST).filter(k => k.startsWith('advlog:')).forEach(k => { const lid = k.slice(7); const log = (ST[k] && ST[k].log) || []; const y = ST['yr:' + lid] || {}; const me = String(y.tid || '');
  if (!log.length || !me) return;
  // the start of each Yahoo week: from the forecasts and the log itself, else counted from the nearest known week
  const known = {}; Object.keys(ST).filter(q => q.startsWith('lgfc:' + lid + ':')).forEach(q => { const f = ST[q]; if (f && f.week && f.start) known[f.week] = f.start; });
  log.forEach(e => { if (e.week && e.weekEnd && !known[e.week]) known[e.week] = addDay(e.weekEnd, -6); });
  const kw = Object.keys(known).map(Number);
  const startOf = w => known[w] || (kw.length ? (() => { const w0 = kw.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a); return addDay(known[w0], 7 * (w - w0)); })() : null);
  // your roster in a week: the first log made in it, else the last one before it
  const rosterIn = w => { const s = startOf(w); if (!s) return null; const e = log.find(x => x.day >= s && x.day <= addDay(s, 6)) || log.filter(x => x.day < s).pop(); return e ? e.roster : null; };
  // one decision per Yahoo week: the first log of it
  const seen = new Set(); const dec = log.filter(e => e.week && !seen.has(e.week) && seen.add(e.week));
  const scoredCats = e => (e.cats || []).filter(c => !(e.punt || []).includes(c) && c !== '2d');
  // The new Basketball Monster gains cover the full league. A subset of outcomes cannot calibrate that prediction.
  const prediction = (e, swap) => {
    if (!swap.drop || !Number.isFinite(swap.gain)) return null;
    if (e.gainScope === 'allCategories' && (!e.cats || scoredCats(e).length !== e.cats.length)) return null;
    return swap.gain;
  };
  const realize = (e, s) => { if (!s || !s.add || (!s.drop && !(s.drop === null && s.openSlot === true))) return []; const cats = scoredCats(e); if (!cats.length) return []; const g = [];
    for (let w = e.week + 1; w <= e.week + H; w++) { const lw = ST['lgweek:' + lid + ':' + w], st = startOf(w), wk = st && ACT[st]; if (!lw || !lw.teams || !wk) continue;
      const v = weekGain(lw, me, wk, s.add, s.drop, rosterIn(w) || e.roster, cats); if (v != null) {
        const lineups = ST['ylu:' + lid] || {};
        const dates = Array.from({ length: 7 }, (_, day) => addDay(st, day));
        const pairedDays = dates.filter(date => lineups[date] && lineups[date].final && ST['pjday:' + date]?.by).length;
        g.push({ week: w, pairedDays, ...v });
      } }
    return g; };
  const averageWeeks = results => mean(results.map(x => x.real));
  const rows = dec.map(e => { const r = { day: e.day, week: e.week, add: e.pick.add, drop: e.pick.drop, pred: prediction(e, e.pick), worth: e.pick.worth };
    const picked = realize(e, e.pick); if (!picked.length) return null;
    r.real = averageWeeks(picked); r.n = picked.length;
    r.allCategories = picked.every(x => x.allCategories);
    r.lineupHistory = picked.map(({ week, pairedDays }) => ({ week, pairedDays }));
    r.opponents = picked.filter(x => x.opponent).map(x => ({ week: x.week, ...x.opponent }));
    if (!r.allCategories) r.pred = null;
    const pickedByWeek = new Map(picked.map(x => [x.week, x.real]));
    ['bbm', 'hot'].forEach(b => {
      const alternative = e[b];
      const shared = realize(e, alternative).filter(x => pickedByWeek.has(x.week));
      if (!shared.length) return;
      const weeks = shared.map(x => x.week);
      r[b] = { add: alternative.add, drop: alternative.drop, pred: alternative.gain,
        real: averageWeeks(shared), boardReal: mean(weeks.map(w => pickedByWeek.get(w))), weeks };
    });
    const list = (e.list || []).map(swap => ({ swap, results: realize(e, swap) })).filter(x => x.results.length);
    r.list = list.map(x => ({ pred: x.results.every(q => q.allCategories) ? prediction(e, x.swap) : null, real: averageWeeks(x.results) }));
    const ranked = r.list.map((x, i) => ({ pred: x.pred, results: list[i].results })).filter(x => Number.isFinite(x.pred));
    const sharedRankWeeks = new Set(picked.filter(p => ranked.every(x => x.results.some(q => q.week === p.week))).map(p => p.week));
    r.rho = sharedRankWeeks.size ? spearman(ranked.map(x => x.pred),
      ranked.map(x => averageWeeks(x.results.filter(q => sharedRankWeeks.has(q.week))))) : null;
    return r; }).filter(Boolean);
  const res = { league: y.league || lid, decisions: dec.length, scored: rows.length, complete: rows.filter(r => r.n === H).length, partial: rows.filter(r => r.n < H).length,
    horizonWeeks: H, active: ACTIVE, rows };
  if (rows.length) {
    const paired = rows.filter(r => Number.isFinite(r.pred)), R = rows.map(r => r.real);
    const ratioOf = rs => { const sp = rs.reduce((a, r) => a + r.pred, 0); return sp ? rs.reduce((a, r) => a + r.real, 0) / sp : null; };
    res.pick = { pred: mean(paired.map(r => r.pred)), predN: paired.length, real: mean(R), realCI: boot(R, mean),
      ratio: ratioOf(paired), positive: R.filter(x => x > 0).length / R.length, ratioCI: boot(paired, ratioOf) };
    const W = rows.filter(r => r.worth), N = rows.filter(r => !r.worth); res.worth = { n: W.length, real: mean(W.map(r => r.real)) }; res.notWorth = { n: N.length, real: mean(N.map(r => r.real)) };
    ['bbm', 'hot'].forEach(b => { const both = rows.filter(r => r[b]); if (!both.length) return; const d = both.map(r => r[b].boardReal - r[b].real);
      res[b] = { n: both.length, weeks: both.reduce((n, r) => n + r[b].weeks.length, 0), real: mean(both.map(r => r[b].real)), boardMinus: mean(d), boardMinusCI: boot(d, mean), boardBetter: d.filter(x => x > 0).length / d.length }; });
    const all = rows.flatMap(r => r.list).filter(x => Number.isFinite(x.pred)); const sp2 = all.reduce((a, x) => a + x.pred * x.pred, 0); res.slope = sp2 ? all.reduce((a, x) => a + x.pred * x.real, 0) / sp2 : null; res.listPairs = all.length;
    const rh = rows.map(r => r.rho).filter(x => x != null); res.rankCorr = rh.length ? { n: rh.length, mean: mean(rh) } : null; }
  out[lid] = res; });
  return out; }

const A = { score }; if (typeof module !== 'undefined' && module.exports) module.exports = A; root.ADVICE = A;
})(typeof window !== 'undefined' ? window : globalThis);
