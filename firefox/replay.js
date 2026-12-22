// Sixth Man offline replay (Performance phase, Stages 3, 4 and 6). Pure functions over the evidence archive: no network, no storage,
// and nothing in the live recommendation code calls them (tools/test/t_perf_isolation.js). See handoff 02-DATA-AND-REPLAY.md.
//
// The method, in one paragraph: a matchup is rebuilt day by day from Yahoo's FINAL lineups (who was in an active spot) and each day's
// actual player results. That "actual path" must add up to Yahoo's official totals before anything is scored (reconcile). A
// counterfactual path changes only the players a decision moved, using a predeclared, deterministic lineup policy that looks only at
// facts known before the games (eligibility, schedule, injury tag at decision time), never at the box scores (substitute). Both paths
// are scored against the same OBSERVED opponent totals; the opponent's own reaction is not simulated. Unknown is never zero.
(function (root) {
const NM = root.NAMES || require('./names.js');
const COLS = ['g', 'p', '3', 'r', 'a', 's', 'b', 'fg', 'fga', 'ft', 'fta', 'to'];
const ABBR = { 'FG%': 'fg%', 'FT%': 'ft%', '3PTM': '3', 'PTS': 'p', 'REB': 'r', 'AST': 'a', 'ST': 's', 'STL': 's', 'BLK': 'b', 'TO': 'to', 'DD': '2d', 'FGM': 'fg', 'FTM': 'ft' };
const RATIO = { 'fg%': ['fg', 'fga'], 'ft%': ['ft', 'fta'] };
const LOWER = new Set(['to']); // lower wins
const POLICY = 'substitute-and-fill-v1';
const prims = cats => [...new Set(cats.flatMap(c => RATIO[c] || [c]))];
const hardOut = inj => /^(O|OUT|INJ|SUSP|NA|OFS)$/i.test(String(inj || '').trim().split(/\s/)[0]);
const isActive = slot => !!slot && slot !== 'BN' && !/^IL/.test(slot);
const addDay = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const days = (a, b) => { const L = []; if (!a || !b) return L; for (let d = a; d <= b; d = addDay(d, 1)) L.push(d); return L; };
const same = (r, p) => !!r && !!p && ((p.pid && r.pid && String(p.pid) === String(r.pid)) || (!p.pid || !r.pid ? NM.same(r.name, p.name) : false));

// ---- league categories from Yahoo's settings text: "(FG%) ... (DD)". Anything not understood blocks a full result ----
function catsFromRules(rules) { if (!rules) return { keys: [], unsupported: ['no-settings'] }; if (Array.isArray(rules.keys)) return { keys: rules.keys, unsupported: [] };
  const ab = [...String(rules.cats || '').matchAll(/\(([^)]+)\)/g)].map(m => m[1].trim()); const keys = [], unsupported = [];
  ab.forEach(a => ABBR[a] ? keys.push(ABBR[a]) : unsupported.push(a)); return { keys, unsupported: ab.length ? unsupported : ['no-categories-read'] }; }

// ---- a day's results: name -> [g,p,3,r,a,s,b,fg,fga,ft,fta,to]; double-doubles only from a one-game line (a per-game event) ----
// (results read before 16 Dec kept Basketball Monster's "fouls" mark in the name: taken off here)
function dayIndex(by) { const idx = new Map(), dup = new Set(); Object.entries(by || {}).forEach(([n, v]) => { const k = NM.key(n.replace(/\s+fouls$/, '')); if (idx.has(k)) dup.add(k); idx.set(k, v); }); dup.forEach(k => idx.set(k, 'ambiguous')); return idx; }
// a column Basketball Monster did not show stays unknown (null), never 0
function lineOf(idx, name) { if (!idx) return { status: 'no-results' }; const v = idx.get(NM.key(name)); if (v === undefined) return { status: 'absent' }; if (v === 'ambiguous') return { status: 'ambiguous' };
  const o = {}; COLS.forEach((c, i) => { o[c] = v[i] === null ? null : +v[i] || 0; }); o['2d'] = o.g === 1 ? ([o.p, o.r, o.a, o.s, o.b].filter(x => x >= 10).length >= 2 ? 1 : 0) : o.g === 0 ? 0 : null; return { status: 'ok', line: o }; }
const zero = () => Object.fromEntries(COLS.concat(['2d']).map(c => [c, 0]));
const addTo = (t, l, s) => { Object.keys(t).forEach(c => { if (t[c] == null) return; if (l[c] == null) { if (c in l) t[c] = null; return; } t[c] += (s || 1) * l[c]; }); return t; };

// ---- build one league's timeline from archive documents ----
function timeline(docs, lid, opt) { opt = opt || {}; const latest = d => d.revs[d.revs.length - 1]; const of = (t, l) => docs.filter(d => d.type === t && (l === null ? !d.lid : d.lid === l));
  const rulesDoc = of('rules', lid)[0]; const cats = catsFromRules(opt.rules || (rulesDoc && latest(rulesDoc).payload));
  const rosters = of('roster', lid).flatMap(d => d.revs.map(e => e.payload)).filter(p => p.date).sort((a, b) => a.date < b.date ? -1 : 1);
  const tid = opt.tid || (rosters.find(r => r.tid) || {}).tid || null;
  const matchups = {}; of('matchup', lid).forEach(d => { const e = latest(d); matchups[+d.key] = { week: +d.key, teams: e.payload.teams, complete: e.completeness === 'complete', revisions: d.revs.length }; });
  // official matchup dates: Yahoo's own week start/end where the roster read had them; else a Matchup Monster week whose dates contain a
  // roster read of a known week. Never assumed to be Monday-Sunday.
  const weekDates = Object.assign({}, opt.weekDates || {});
  rosters.forEach(r => { if (r.week && r.weekStart && r.weekEnd && !weekDates[r.week]) weekDates[r.week] = { start: r.weekStart, end: r.weekEnd, source: 'yahoo' }; });
  // the daily log of Yahoo's week number (15 Dec): a week whose first and last days are both bounded by the weeks either side is
  // Yahoo's own matchup, two-week matchups included. Days the log has fix which week they belong to: a Matchup Monster week (always
  // Monday to Sunday) is never used for a week the log contradicts.
  const wlog = {}; of('legacyadvice', lid).forEach(d => { const e = latest(d).payload; if (e && e.day && e.week) wlog[e.day] = +e.week; }); rosters.forEach(r => { if (r.week) wlog[r.date] = +r.week; }); of('weeklog', lid).forEach(d => Object.assign(wlog, latest(d).payload.days || {}));
  [...new Set(Object.values(wlog))].forEach(w => { if (weekDates[w]) return; const ds = Object.keys(wlog).filter(d => wlog[d] === w).sort(); const s = ds[0], e = ds[ds.length - 1];
    if (wlog[addDay(s, -1)] === w - 1 && wlog[addDay(e, 1)] === w + 1) weekDates[w] = { start: s, end: e, source: 'yahoo-week-log' }; });
  // a matchup period is whole Monday-to-Sunday weeks: each logged week covers the calendar weeks its logged days fall in. One calendar
  // week left over between two logged matchups belongs to the two-week one, the one with clearly more games played league-wide (16 Dec:
  // the 30 Nov to 13 Dec matchup was dated as one week, which moved the weeks before it). Not clear = left undated.
  const mon = d => addDay(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7)); const span = {};
  Object.keys(wlog).sort().forEach(d => { const s = span[wlog[d]] = span[wlog[d]] || { start: mon(d) }; s.end = addDay(mon(d), 6); });
  const played = w => { const T = Object.values((matchups[w] || {}).teams || {}); return matchups[w] && T.length && T.every(t => t.games && t.games.total) ? T.reduce((n, t) => n + t.games.total, 0) : null; };
  // a matchup with no logged day, between two logged ones: it fills a one-week gap; a two-week gap is its own only when it clearly has
  // more games than both sides; otherwise it and its neighbours' open ends stay undated
  Object.keys(span).map(Number).forEach(w => { const a = span[w], b = span[w + 2]; if (span[w + 1] || !b || a.end >= b.start) return; const gap = days(a.end, b.start).length - 2, m = played(w + 1), x = played(w), y = played(w + 2);
    if (gap === 7 || gap === 14 && m && x && y && m > x * 1.25 && m > y * 1.25) span[w + 1] = { start: addDay(a.end, 1), end: addDay(b.start, -1), by: gap === 14 ? 'games' : null }; else { span[w + 1] = { open: true, start: addDay(a.end, 1), end: addDay(b.start, -1) }; a.open = true; b.open = true; } });
  Object.keys(span).map(Number).sort((a, b) => a - b).forEach(w => { const a = span[w], b = span[w + 1]; if (!b || a.end >= b.start) return; const gap = days(a.end, b.start).length - 2; if (!gap) return;
    const x = played(w), y = played(w + 1); if (gap === 7 && x && y && x > y * 1.25) { a.end = addDay(b.start, -1); a.by = 'games'; } else if (gap === 7 && x && y && y > x * 1.25) { b.start = addDay(a.end, 1); b.by = 'games'; } else { a.open = true; b.open = true; } });
  Object.keys(span).forEach(w => { const s = span[w]; if (!weekDates[w] && !s.open) weekDates[w] = { start: s.start, end: s.end, source: s.by ? 'yahoo-week-number-and-games' : span[+w - 1] ? 'yahoo-week-number' : 'yahoo-week-number-start-assumed' }; });
  const fits = (w, p) => Object.keys(wlog).every(d => (d >= p.start && d <= p.end) ? wlog[d] === w : wlog[d] !== w);
  of('mmforecast', lid).forEach(d => { const p = latest(d).payload; if (!p.start || !p.end) return; const r = rosters.find(x => x.week && x.date >= p.start && x.date <= p.end);
    if (r && !weekDates[r.week] && fits(r.week, p)) weekDates[r.week] = { start: p.start, end: p.end, source: 'matchup-monster-week-with-yahoo-week' }; });
  // Yahoo's matchup periods are back to back: a Matchup Monster week ending the day before a dated week starts is the week before it,
  // one starting the day after a dated week ends is the week after (chained only from weeks dated as above)
  const mmW = of('mmforecast', lid).map(d => latest(d).payload).filter(p => p.start && p.end); let grew = true;
  const dated = w => !weekDates[w] && !(span[w] && span[w].open); while (grew) { grew = false; Object.keys(weekDates).map(Number).forEach(w => { const W = weekDates[w];
    const b = mmW.find(p => p.end === addDay(W.start, -1)), n = mmW.find(p => p.start === addDay(W.end, 1));
    if (b && w > 1 && dated(w - 1) && fits(w - 1, b)) { weekDates[w - 1] = { start: b.start, end: b.end, source: 'matchup-monster-week-contiguous' }; grew = true; }
    if (n && dated(w + 1) && fits(w + 1, n)) { weekDates[w + 1] = { start: n.start, end: n.end, source: 'matchup-monster-week-contiguous' }; grew = true; } }); }
  const lineups = {}; of('lineup', lid).forEach(d => { const fin = d.revs.filter(e => e.payload.final); const e = fin.length ? fin[fin.length - 1] : latest(d); lineups[d.key] = { final: !!e.payload.final, rows: e.payload.rows, empty: e.payload.empty || [], revs: d.revs.map(x => x.payload) }; });
  const stats = {}; of('daystats', null).forEach(d => { stats[d.key] = dayIndex(latest(d).payload.by); });
  const schedDoc = of('nbaschedule', null)[0]; const sched = {}; if (schedDoc) Object.entries(latest(schedDoc).payload.by || {}).forEach(([t, L]) => { sched[t] = new Set(L); });
  // the schedule and Yahoo write some teams differently (PHO / PHX, NOR / NOP): the same games under both, or their players could never be scored (16 Dec)
  [['PHO', 'PHX'], ['NOR', 'NOP'], ['GS', 'GSW'], ['SA', 'SAS'], ['NY', 'NYK'], ['UTAH', 'UTA']].forEach(([a, b]) => { if (sched[a] && !sched[b]) sched[b] = sched[a]; else if (sched[b] && !sched[a]) sched[a] = sched[b]; });
  const settings = (of('ownersettings', lid)[0] && latest(of('ownersettings', lid)[0]).payload) || null;
  return { lid, tid: tid ? String(tid) : null, cats: cats.keys, unsupported: cats.unsupported, matchups, weekDates, lineups, stats, sched, hasSched: !!schedDoc, rosters, settings }; }
const weekOf = (tl, date) => { const w = Object.entries(tl.weekDates).find(([, x]) => x.start <= date && x.end >= date); return w ? +w[0] : null; };

// ---- the actual path and its check against Yahoo's official totals (A08) ----
function actualTotals(tl, week) { const W = tl.weekDates[week]; if (!W) return { complete: false, reason: 'matchup-dates-unknown' };
  const tot = zero(); const miss = { lineup: [], results: [], ambiguous: [], absentActive: [] }; let starts = 0;
  days(W.start, W.end).forEach(d => { const L = tl.lineups[d]; if (!L || !L.final) { miss.lineup.push(d); return; } const act = L.rows.filter(r => isActive(r.slot) && r.hasGame); if (!act.length) return;
    const idx = tl.stats[d]; if (!idx) { miss.results.push(d); return; }
    act.forEach(r => { const x = lineOf(idx, r.name); if (x.status === 'ok') { addTo(tot, x.line); if (x.line.g > 0) starts++; } else if (x.status === 'absent') miss.absentActive.push(d + ' ' + r.name); else miss.ambiguous.push(d + ' ' + r.name); }); });
  return { tot, starts, miss, complete: !miss.lineup.length && !miss.results.length && !miss.ambiguous.length }; }
function reconcileWeek(tl, week) { const m = tl.matchups[week]; if (!m) return { status: 'unscoreable', reason: 'no-official-matchup' }; const off = (m.teams[tl.tid] || {}).st; if (!off) return { status: 'unscoreable', reason: 'no-official-totals' };
  const A = actualTotals(tl, week); if (!A.complete) return { status: 'incomplete', reason: A.reason || 'missing-days', miss: A.miss };
  const est = off.est || []; const P = prims(tl.cats).filter(p => off[p] != null && !est.includes(p)); const diffs = P.filter(p => A.tot[p] == null || Math.abs(A.tot[p] - off[p]) > 1e-9).map(p => ({ prim: p, replay: A.tot[p], official: off[p] }));
  // totals Yahoo didn't show, or that are worked out from a percentage, can't be checked: a match on the rest is 'part-checked', never 'exact' (22 Dec)
  const unchecked = prims(tl.cats).filter(p => !P.includes(p)); return { status: diffs.length ? 'mismatch' : unchecked.length ? 'part-checked' : 'exact', diffs, unchecked, checked: P, absentTreatedAsDidNotPlay: A.miss.absentActive.length, starts: A.starts }; }

// ---- scoring: one side's totals against the observed opponent's, per category (lower turnovers win; ratios from makes/attempts) ----
function catValue(st, c) { if (!st) return null; if (RATIO[c]) { const [m, a] = RATIO[c]; if (st.est && st.est.includes(a) && st[c] != null) return st[c]; if (st[m] == null || st[a] == null) return st[c] != null && st[m] == null ? st[c] : null; return st[a] > 0 ? st[m] / st[a] : null; } return st[c] != null ? st[c] : null; }
function score(me, opp, cats, opt) { opt = opt || {}; const per = {}; let w = 0, l = 0, t = 0; const unscoreable = [];
  cats.forEach(c => { const a = catValue(me, c), b = catValue(opp, c);
    if (a == null || b == null) { unscoreable.push(c + (RATIO[c] && me && me[RATIO[c][1]] === 0 ? ':zero-attempts-rule-unverified' : '')); return; }
    const res = a === b ? 'T' : (LOWER.has(c) ? a < b : a > b) ? 'W' : 'L'; res === 'W' ? w++ : res === 'L' ? l++ : t++;
    // Yahoo shows percentages to 3 decimals; its comparison precision is not verified, so a result that rounding would change is flagged
    const r3 = x => Math.round(x * 1000) / 1000; const sensitive = !!RATIO[c] && res !== (r3(a) === r3(b) ? 'T' : (r3(a) > r3(b) ? 'W' : 'L'));
    per[c] = { res, me: a, opp: b, sensitive, reconstructed: !!RATIO[c] && [me, opp].some(x => x && (x.recon || []).concat(x.est || []).includes(RATIO[c][1])) }; });
  return { w, l, t, points: w + 0.5 * t, per, unscoreable, complete: !unscoreable.length && !(opt.unsupported || []).length }; }
// a change on top of estimated attempts can only be worked out from them: the category is marked reconstructed, never exact
const withDelta = (st, delta) => { const o = Object.assign({}, st); if (o.est) { const moved = o.est.filter(a => Object.keys(RATIO).some(c => RATIO[c][1] === a && (delta[a] || delta[RATIO[c][0]]))); if (moved.length) { o.est = o.est.filter(a => !moved.includes(a)); o.recon = (o.recon || []).concat(moved); } } Object.entries(delta).forEach(([c, v]) => { if (c === 'g') return; if (o[c] == null) return; o[c] = v == null ? null : o[c] + v; });
  Object.keys(RATIO).forEach(c => { if (o[c] != null && o[RATIO[c][0]] != null && o[RATIO[c][1]] != null) delete o[c]; }); return o; };
const official = st => { const o = Object.assign({}, st); Object.keys(RATIO).forEach(c => { if (o[RATIO[c][0]] != null && o[RATIO[c][1]] != null && !(o.est && o.est.includes(RATIO[c][1]))) delete o[c]; }); return o; };

// ---- the counterfactual lineup policy (substitute-and-fill-v1). For each day, on Yahoo's final lineup:
//   1 a removed player's active line comes out; his spot is freed
//   2 an inserted player starts if his NBA team plays that day (schedule), he wasn't tagged out when the decision was made, and he is
//     eligible for a freed spot, else for an active spot whose occupant had no game (or an empty one). Eligibility = his last Yahoo
//     eligibility before the decision; unknown eligibility = Util only (every player can play Util). Box scores never choose him.
//   3 a freed spot no inserted player takes goes to the one benched player with a game who is healthy and eligible (the approved
//     full-lineup fill). Two or more such players and no archived order = flagged, not guessed.
// out / ins entries carry their own [from, to] dates. Returns the change to the team's totals, plus starts and the flags. ----
function substitute(tl, out, ins, opt) { opt = opt || {}; // opt.fill false: no full-lineup fill (a lineup alternative is the pre-press lineup as it was)
  const delta = zero(); const flags = []; const log = []; let complete = true; const starts = { removed: 0, inserted: 0, filled: 0 }; const bench = { removed: 0, inserted: 0 };
  const all = out.concat(ins); if (!all.length) return { delta, flags, log, complete, starts, bench };
  const from = all.map(x => x.from).sort()[0], to = all.map(x => x.to).sort().pop();
  days(from, to).forEach(d => { const L = tl.lineups[d]; const o = out.filter(x => x.from <= d && x.to >= d), n = ins.filter(x => x.from <= d && x.to >= d); if (!o.length && !n.length) return;
    if (!L || !L.final) { complete = false; flags.push(d + ':no-final-lineup'); return; } const idx = tl.stats[d]; const rows = L.rows; const day = { date: d, removed: [], inserted: [] };
    const freed = []; const gone = new Set();
    o.forEach(p => { const r = rows.find(x => same(x, p)); if (!r) return; gone.add(r); if (isActive(r.slot)) freed.push(r.slot);
      if (!r.hasGame) return; const x = lineOf(idx, r.name);
      if (x.status === 'ok') { if (isActive(r.slot)) { addTo(delta, x.line, -1); if (x.line.g > 0) starts.removed++; day.removed.push(r.name + '@' + r.slot); } else if (x.line.g > 0) bench.removed++; }
      else if (x.status === 'absent') { if (isActive(r.slot)) { flags.push(d + ':removed-absent-as-did-not-play'); day.removed.push(r.name + '@' + r.slot + '(dnp)'); } }
      else { complete = false; flags.push(d + ':removed-' + x.status); } });
    const open = freed.map(s => ({ slot: s, freed: true })).concat(rows.filter(r => !gone.has(r) && isActive(r.slot) && !r.hasGame).map(r => ({ slot: r.slot, freed: false, over: r }))).concat((L.empty || []).filter(isActive).map(s => ({ slot: s, freed: false })));
    n.forEach(h => { const own = rows.find(r => same(r, h)); if (own && !h.move) { flags.push(d + ':inserted-already-on-roster'); return; }
      if (own) { if (!own.hasGame) return; gone.add(own); } // a move: his own benched row comes out of the bench (his bench game was never counted)
      const S = own ? { has: () => true } : tl.sched[h.team]; if (!S) { complete = false; flags.push(d + ':schedule-unknown-for-' + (h.team || '?')); return; }
      // the bundled schedule has no NBA Cup knockout games: a day he has a result on is a day his team played
      if (!S.has(d)) { const q = lineOf(idx, h.name); if (!(q.status === 'ok' && q.line.g > 0)) return; flags.push(d + ':game-missing-from-schedule'); }
      if (hardOut(h.inj)) { day.inserted.push(h.name + ' out at decision'); return; }
      const elig = h.elig && h.elig.length ? h.elig : ['Util']; if (!(h.elig && h.elig.length)) flags.push(d + ':eligibility-unknown-util-only');
      const i = open.findIndex(s => s.freed && elig.includes(s.slot)); const j = i >= 0 ? i : open.findIndex(s => elig.includes(s.slot));
      const x = lineOf(idx, h.name);
      if (j < 0) { if (x.status === 'ok' && x.line.g > 0) bench.inserted++; day.inserted.push(h.name + ' bench (no spot)'); return; }
      const sl = open.splice(j, 1)[0];
      if (x.status === 'ok') { addTo(delta, x.line, 1); if (x.line.g > 0) starts.inserted++; day.inserted.push(h.name + '@' + sl.slot); }
      else if (x.status === 'absent') { flags.push(d + ':inserted-absent-as-did-not-play'); day.inserted.push(h.name + '@' + sl.slot + '(dnp)'); }
      else { complete = false; flags.push(d + ':inserted-' + x.status); } });
    open.filter(s => s.freed && opt.fill !== false).forEach(s => { const c = rows.filter(r => !gone.has(r) && r.slot === 'BN' && r.hasGame && !hardOut(r.inj) && (r.elig || []).includes(s.slot));
      if (c.length === 1) { const x = lineOf(idx, c[0].name); if (x.status === 'ok') { addTo(delta, x.line, 1); if (x.line.g > 0) starts.filled++; day.inserted.push(c[0].name + ' fills ' + s.slot); } else if (x.status !== 'absent') { complete = false; flags.push(d + ':fill-' + x.status); } }
      else if (c.length > 1) { complete = false; flags.push(d + ':fill-order-unknown'); } });
    log.push(day); });
  return { delta, flags, log, complete, starts, bench }; }

// what was known about a player before a date: his last Yahoo row (eligibility, NBA team, injury tag) on your lineup or roster
function knownBefore(tl, p, date) { const dates = Object.keys(tl.lineups).filter(d => d < date).sort().reverse();
  for (const d of dates) { const r = tl.lineups[d].rows.find(x => same(x, p)); if (r) return { pid: r.pid, name: r.name, team: r.team, elig: (r.elig || []).filter(isActive), inj: r.inj || '', asOf: d }; }
  const ro = tl.rosters.filter(r => r.date < date).reverse().find(r => r.rows.some(x => same(x, p))); if (ro) { const r = ro.rows.find(x => same(x, p)); return { pid: r.pid, name: r.name, team: r.team, elig: (r.elig || []).filter(isActive), inj: r.inj || '', asOf: ro.date }; }
  return null; }
// the first day after `from` on which a player stops being on (or starts being on) your Yahoo roster: where a later move begins
function rosterChange(tl, p, from, onRoster) { const ds = Object.keys(tl.lineups).filter(d => d > from).sort(); for (const d of ds) { const has = tl.lineups[d].rows.some(r => same(r, p)); if (has !== onRoster) return d; } return null; }
const HZ_DAYS = { 7: 7, 14: 14, 21: 21 };

// ---- one matchup, one counterfactual: assisted (official) vs alternative, both against the observed opponent ----
function scoreWeek(tl, week, cf, extra) { const m = tl.matchups[week]; const me = m.teams[tl.tid], op = me && m.teams[me.opp];
  if (!me || !op || !me.st || !op.st) return { status: 'unscoreable', reason: 'opponent-or-totals-missing' };
  const rec = reconcileWeek(tl, week); const A = score(official(me.st), official(op.st), tl.cats, tl); const B = score(withDelta(me.st, cf.delta), official(op.st), tl.cats, tl);
  const flips = Object.keys(A.per).filter(c => B.per[c] && A.per[c].res !== B.per[c].res).map(c => ({ cat: c, assisted: A.per[c].res, baseline: B.per[c].res }));
  const full = A.complete && B.complete && !tl.unsupported.length;
  const status = !cf.complete ? 'partial' : rec.status === 'exact' ? (full ? 'complete' : 'partial') : (full ? 'conditional' : 'partial');
  const reasons = []; if (!cf.complete) reasons.push('counterfactual-days-missing'); if (rec.status !== 'exact') reasons.push('actual-path-' + rec.status + (rec.status === 'part-checked' ? ':' + rec.unchecked.join('|') : '')); if (!full) reasons.push('category-unscoreable:' + B.unscoreable.concat(tl.unsupported).join('|'));
  return Object.assign({ week, status, reasons, assisted: { points: A.points, w: A.w, l: A.l, t: A.t }, baseline: { points: B.points, w: B.w, l: B.l, t: B.t }, delta: A.points - B.points,
    flips, sensitive: Object.keys(A.per).filter(c => A.per[c].sensitive || (B.per[c] && B.per[c].sensitive)), reconciliation: rec.status, cats: tl.cats.length, flags: cf.flags, starts: cf.starts, bench: cf.bench, prim: cf.delta, log: cf.log }, extra || {}); }

// ---- estimand A: an executed pickup vs holding (keep the dropped player, or leave the open spot empty) ----
function evaluatePickup(tl, dec, opt) { opt = opt || {}; const asOf = opt.asOf || '9999-12-31';
  const base = { estimand: 'A-executed-vs-hold', policy: POLICY, decision: dec.id || null, horizon: dec.horizon || 'ros', add: dec.add, drop: dec.drop || null, weeks: [], pending: [], assumptions: ['opponent reactions not simulated', 'lineups other than the moved players as Yahoo finalised them'] };
  if (!dec.effectiveDate) return Object.assign(base, { status: 'unscoreable', reason: 'effective-date-unknown' });
  const eff = dec.effectiveDate; let held = null;
  if (dec.drop) { held = knownBefore(tl, dec.drop, eff); if (!held) return Object.assign(base, { status: 'unscoreable', reason: 'dropped-player-facts-unknown' }); if (!held.elig.length) base.assumptions.push('dropped player eligibility unknown: Util only'); }
  // the window: the horizon picked, cut at the first later move that involves either player (the hold path can't be extended past it)
  const hzEnd = HZ_DAYS[dec.horizon] ? addDay(eff, HZ_DAYS[dec.horizon] - 1) : '9999-12-31';
  const cutA = rosterChange(tl, dec.add, eff, true), cutH = dec.drop ? rosterChange(tl, dec.drop, eff, false) : null;
  const cut = [cutA, cutH].filter(Boolean).sort()[0] || null; const end = [hzEnd, cut ? addDay(cut, -1) : null].filter(Boolean).sort()[0];
  base.window = { from: eff, to: end === '9999-12-31' ? null : end, truncatedAt: cut, rule: 'truncate-at-first-later-move-involving-either-player' };
  Object.keys(tl.weekDates).map(Number).sort((a, b) => a - b).forEach(w => { const W = tl.weekDates[w]; if (W.end < eff || W.start > end) return;
    const m = tl.matchups[w]; const from = W.start > eff ? W.start : eff, to = W.end < end ? W.end : end;
    if (!m || !m.complete || W.end > asOf) { base.pending.push({ week: w, reason: !m ? 'no-official-result-yet' : 'matchup-not-finished' }); return; }
    const cf = substitute(tl, [Object.assign({}, dec.add, { from, to })], held ? [Object.assign({}, held, { from, to })] : []);
    base.weeks.push(scoreWeek(tl, w, cf, { window: { from, to }, partialWindow: from !== W.start || to !== W.end })); });
  const done = base.weeks.filter(x => x.status === 'complete'); base.status = !base.weeks.length ? (base.pending.length ? 'pending' : 'unscoreable') : done.length === base.weeks.length && !base.pending.length ? 'complete' : done.length ? 'partial' : base.weeks.some(x => x.status === 'conditional') ? 'conditional' : 'partial';
  if (!base.weeks.length && !base.pending.length) base.reason = 'no-matchup-in-window';
  return base; }

// ---- estimand B: a suggestion that was NOT executed, both sides replayed from the same snapshot with the same policy ----
function evaluateSuggestion(tl, sug, opt) { opt = opt || {}; const asOf = opt.asOf || '9999-12-31'; const from = sug.from;
  const base = { estimand: 'B-hypothetical-suggestion', policy: POLICY, snapshot: sug.snapshot || null, benchmark: sug.benchmark || 'sixthman', horizon: sug.horizon || 'ros', add: sug.add, drop: sug.drop || null, weeks: [], pending: [],
    assumptions: ['suggestion assumed effective ' + from + ' (the day after it was shown)', 'opponent reactions not simulated', 'free agent eligibility not read from Yahoo: Util only'] };
  if (!from) return Object.assign(base, { status: 'unscoreable', reason: 'no-start-date' });
  if (sug.drop && !rosterHas(tl, sug.drop, from)) return Object.assign(base, { status: 'unscoreable', reason: 'drop-not-on-roster-on-start-date' });
  const hzEnd = HZ_DAYS[sug.horizon] ? addDay(from, HZ_DAYS[sug.horizon] - 1) : '9999-12-31'; const cut = sug.drop ? rosterChange(tl, sug.drop, from, true) : null; const cutA = rosterChange(tl, sug.add, addDay(from, -1), false);
  const end = [hzEnd, cut ? addDay(cut, -1) : null, cutA ? addDay(cutA, -1) : null].filter(Boolean).sort()[0]; base.window = { from, to: end === '9999-12-31' ? null : end };
  Object.keys(tl.weekDates).map(Number).sort((a, b) => a - b).forEach(w => { const W = tl.weekDates[w]; if (W.end < from || W.start > end) return; const m = tl.matchups[w];
    const a = W.start > from ? W.start : from, b = W.end < end ? W.end : end;
    if (!m || !m.complete || W.end > asOf) { base.pending.push({ week: w, reason: 'matchup-not-finished' }); return; }
    // scenario: out = the drop, in = the free agent; the other side is Yahoo's actual (the identity of the same policy)
    const cf = substitute(tl, sug.drop ? [Object.assign({}, sug.drop, { from: a, to: b })] : [], [Object.assign({ elig: null, inj: '' }, sug.add, { from: a, to: b })]);
    // scored as the replay always is (official = actual, official + change = the suggestion), then labelled the other way round:
    // the suggestion is the assisted side, what actually happened is the baseline; delta = suggestion - actual
    const r = scoreWeek(tl, w, cf, { window: { from: a, to: b } }); const sw = { W: 'W', L: 'L', T: 'T' };
    base.weeks.push(Object.assign(r, { assisted: r.baseline, baseline: r.assisted, suggestion: r.baseline, actual: r.assisted, delta: r.delta == null ? null : 0 - r.delta,
      flips: (r.flips || []).map(x => ({ cat: x.cat, assisted: sw[x.baseline], baseline: sw[x.assisted] })), prim: cf.delta, primNote: 'suggestion minus actual production' })); });
  const done = base.weeks.filter(x => x.status === 'complete'); base.status = !base.weeks.length ? (base.pending.length ? 'pending' : 'unscoreable') : done.length === base.weeks.length && !base.pending.length ? 'complete' : 'partial';
  return base; }
const rosterHas = (tl, p, d) => { const L = tl.lineups[d] || tl.lineups[Object.keys(tl.lineups).filter(x => x <= d).sort().pop()]; return !!(L && L.rows.some(r => same(r, p))); };

// ---- joint replay (A17): several executed moves in one matchup against ONE consistent baseline. Isolated effects are reported too,
// labelled non-additive: two moves that each flip rebounds are one rebounds flip together. ----
function evaluateJoint(tl, decs, week) { const W = tl.weekDates[week]; const m = tl.matchups[week]; if (!W || !m || !m.complete) return { week, status: 'pending' };
  const out = [], ins = []; const notes = [];
  // CR-003 (10 Dec): every confirmed transaction handed in is accounted for: included, or excluded with its reason. One listed in or
  // just before the matchup with no known effective date may have changed it, so the joint replay can't be complete without it.
  const included = [], excluded = [];
  decs.forEach(dec => { const id = dec.id || null;
    if (!dec.effectiveDate) { const blocks = !dec.listed || (dec.listed >= addDay(W.start, -1) && dec.listed <= W.end); excluded.push({ id, reason: 'effective-date-unknown', blocks }); return; }
    if (dec.effectiveDate > W.end) { excluded.push({ id, reason: 'effective-after-matchup', blocks: false }); return; }
    included.push(id); });
  decs.forEach(dec => { if (!dec.effectiveDate || dec.effectiveDate > W.end) return; const from = dec.effectiveDate > W.start ? dec.effectiveDate : W.start;
    const cutA = rosterChange(tl, dec.add, dec.effectiveDate, true); const to = cutA && addDay(cutA, -1) < W.end ? addDay(cutA, -1) : W.end;
    out.push(Object.assign({}, dec.add, { from, to }));
    if (dec.drop) { const h = knownBefore(tl, dec.drop, dec.effectiveDate); if (h) ins.push(Object.assign({}, h, { from, to })); else notes.push('dropped-player-facts-unknown:' + dec.drop.name); } });
  const joint = scoreWeek(tl, week, substitute(tl, out, ins));
  const blocking = excluded.filter(x => x.blocks); if (blocking.length && joint.status === 'complete') { joint.status = 'incomplete'; joint.reasons = (joint.reasons || []).concat(blocking.map(x => 'confirmed-transaction-not-replayed:' + x.id + ':' + x.reason)); }
  const coverage = { confirmed: decs.length, included: included.length, excluded, ids: { included, excluded: excluded.map(x => x.id) } };
  const isolated = decs.map(dec => { const r = evaluatePickup(tl, Object.assign({}, dec, { horizon: 'ros' })); const x = (r.weeks || []).find(q => q.week === week); return { decision: dec.id || null, delta: x ? x.delta : null, status: x ? x.status : r.status }; });
  return { week, joint, isolated, additive: false, notes, acquisitions: included.length, coverage }; }

// ---- Stage 4: a streaming chain = the moves of one matchup labelled short-horizon (owner label, or the 7-day range picked when shown).
// Acquisitions are Yahoo's actual adds; starts are credited appearances in active spots; bench appearances are factual. ----
function evaluateChain(tl, chain, week, opt) { opt = opt || {}; const W = tl.weekDates[week]; const m = tl.matchups[week]; if (!W || !m || !m.complete) return { week, status: 'pending' };
  // one baseline for the whole chain: the players held before it started, kept all matchup (a drop of a player the chain itself added
  // is not a hold: the hold path never had him). Each acquisition counts while he is on the roster.
  const cs = chain.filter(c => c.effectiveDate && c.effectiveDate <= W.end).slice().sort((x, y) => x.effectiveDate < y.effectiveDate ? -1 : 1);
  const acquired = [], out = [], ins = [], notes = [];
  cs.forEach(c => { const from = c.effectiveDate > W.start ? c.effectiveDate : W.start; const cutA = rosterChange(tl, c.add, c.effectiveDate, true);
    out.push(Object.assign({}, c.add, { from, to: cutA && addDay(cutA, -1) < W.end ? addDay(cutA, -1) : W.end })); acquired.push(c.add);
    if (!c.drop || acquired.some(q => same(q, c.drop))) return; const h = knownBefore(tl, c.drop, c.effectiveDate);
    if (!h) { notes.push('dropped-player-facts-unknown:' + c.drop.name); return; } const cutH = rosterChange(tl, c.drop, c.effectiveDate, false);
    ins.push(Object.assign({}, h, { from, to: cutH && addDay(cutH, -1) < W.end ? addDay(cutH, -1) : W.end })); });
  const cf = substitute(tl, out, ins); const joint = scoreWeek(tl, week, cf); if (notes.length) { joint.status = 'unscoreable'; joint.reasons = (joint.reasons || []).concat(notes); }
  const acq = cs.length; const added = cf.starts.removed, held = cf.starts.inserted + cf.starts.filled; const net = added - held;
  const allow = opt.addsMax != null ? opt.addsMax : null, usedAll = opt.addsUsed != null ? opt.addsUsed : null;
  return { week, kind: 'streaming-chain', joint, additive: false, notes, intent: cs.map(c => c.intent || 'unknown'), acquisitions: acq, activeStartsAdded: added, heldStarts: held, netStarts: net,
    perAcquisition: acq ? net / acq : null, benchAppearances: cf.bench.removed, unusedAcquisitions: allow != null && usedAll != null ? allow - usedAll : null, categoryEffect: joint.delta,
    status: joint.status }; }

// ---- Stage 6a: lineups. What a Set run changed vs the lineup Yahoo had before the press, on the days it touched ----
function lineupStats(tl, week) { const W = tl.weekDates[week]; if (!W) return null; const out = { credited: 0, unfilled: 0, unfilledDays: [], capacity: 0, outTaggedStarters: 0, days: 0, missing: [] };
  days(W.start, W.end).forEach(d => { const L = tl.lineups[d]; if (!L || !L.final) { out.missing.push(d); return; } out.days++; const idx = tl.stats[d];
    const act = L.rows.filter(r => isActive(r.slot)); out.capacity += act.length + (L.empty || []).filter(isActive).length;
    act.forEach(r => { if (r.hasGame && hardOut(r.inj)) out.outTaggedStarters++; const x = r.hasGame ? lineOf(idx, r.name) : null; if (x && x.status === 'ok' && x.line.g > 0) out.credited++; });
    const noGame = act.filter(r => !r.hasGame).map(r => r.slot).concat((L.empty || []).filter(isActive));
    const avail = L.rows.filter(r => r.slot === 'BN' && r.hasGame && !hardOut(r.inj));
    let n = 0; const used = new Set(); noGame.forEach(s => { const b = avail.find(r => !used.has(r) && (r.elig || []).includes(s)); if (b) { used.add(b); n++; } });
    if (n) { out.unfilled += n; out.unfilledDays.push(d); } });
  return out; }
// L01: each owner-pressed Set run against Yahoo's own per-day answer ('lineupresult', the run's id). A run with no answer stored is
// unverified, never counted as done.
function lineupExecution(docs, lid) { const runs = docs.filter(d => d.type === 'event' && d.lid === lid && /^lineupset\|/.test(d.key)).map(d => d.revs[d.revs.length - 1].payload);
  const res = {}; docs.filter(d => d.type === 'lineupresult' && (d.lid == null || d.lid === lid)).forEach(d => { res[d.key] = d.revs[d.revs.length - 1].payload; });
  const out = { runs: runs.length, attemptedDays: 0, verifiedDays: 0, failedDays: 0, unverifiedDays: 0, failures: [], perRun: [] };
  runs.forEach(r => { const R0 = res[r.runId]; const days = (r.days || []).map(x => x.date); out.attemptedDays += days.length;
    const per = { runId: r.runId, days: days.length, verified: 0, failed: 0, unverified: 0 };
    days.forEach(d => { const x = R0 && (R0.results || []).find(q => q.date === d);
      if (!x) { per.unverified++; return; } if (x.ok) per.verified++; else { per.failed++; out.failures.push({ runId: r.runId, date: d, reason: /as out/.test(x.msg || '') ? 'stale-out-tag' : (x.msg || 'refused') }); } });
    out.verifiedDays += per.verified; out.failedDays += per.failed; out.unverifiedDays += per.unverified; out.perRun.push(per); });
  out.rate = out.attemptedDays ? out.verifiedDays / out.attemptedDays : null; return out; }
function lineupEffect(tl, ev, week, result) { // ev: the 'lineup-set' event payload (before rows per day); result: the run's 'lineupresult' payload
  const W = tl.weekDates[week]; if (!W) return { status: 'unscoreable', reason: 'matchup-dates-unknown' }; const m = tl.matchups[week]; if (!m || !m.complete) return { status: 'pending' };
  const out = [], ins = []; const scratches = [], outAtSet = [];
  const okDay = d => !result || (result.results || []).some(q => q.date === d && q.ok); // only days Yahoo confirmed the press changed
  (ev.days || []).filter(x => x.date >= W.start && x.date <= W.end && okDay(x.date)).forEach(x => { const L = tl.lineups[x.date]; if (!L || !L.final) return;
    const before = (x.before || []).filter(r => L.rows.some(q => same(q, r))); // time-consistent: only players still on the roster that day
    const lockedAtSet = before.filter(r => r.locked); const bAct = before.filter(r => isActive(r.slot) && !r.locked), fAct = L.rows.filter(r => isActive(r.slot) && !lockedAtSet.some(q => same(q, r)));
    fAct.filter(r => !bAct.some(q => same(q, r))).forEach(r => out.push({ pid: r.pid, name: r.name, from: x.date, to: x.date }));
    bAct.filter(r => !fAct.some(q => same(q, r))).forEach(r => { const f = L.rows.find(q => same(q, r)); ins.push({ pid: r.pid, name: r.name, team: f.team, elig: [r.slot], inj: r.inj || '', move: true, from: x.date, to: x.date }); });
    before.filter(r => isActive(r.slot) && r.hasGame && hardOut(r.inj)).forEach(r => outAtSet.push(x.date + ' ' + r.name));
    const idx = tl.stats[x.date]; fAct.filter(r => r.hasGame && !hardOut((before.find(q => same(q, r)) || {}).inj)).forEach(r => { const y = lineOf(idx, r.name); if (y.status === 'absent') scratches.push(x.date + ' ' + r.name); }); });
  // the alternative is the saved pre-press lineup: the final lineup's changes are taken out, the pre-press starters put back in their spots
  const cf = substitute(tl, out, ins, { fill: false }); const r = scoreWeek(tl, week, cf);
  return Object.assign(r, { kind: 'lineup', alternative: 'lineup before the Set press', outTaggedAtSet: outAtSet, laterScratches: scratches, verification: result ? 'yahoo-per-day-results' : 'unverified: no result stored for this run' }); }

// trades by state: offers open now (sent / received, Yahoo's pending list) and executed deals (Yahoo's transactions). Yahoo never says
// whether an offer that left the pending list was rejected, cancelled or expired, so rejections are not counted.
function tradeLedger(docs, lid, myTid) { const lt = d => d.revs[d.revs.length - 1].payload;
  const offers = docs.filter(d => d.type === 'offer' && d.lid === lid).map(lt); const trades = docs.filter(d => d.type === 'trade' && d.lid === lid).map(lt);
  return { proposedOpen: offers.filter(o => o.dir === 'out').length, receivedOpen: offers.filter(o => o.dir === 'in').length, directionUnknown: offers.filter(o => o.dir !== 'out' && o.dir !== 'in').length,
    executed: trades.filter(t => myTid == null || (t.tids || []).map(String).includes(String(myTid))).length, rejected: 'unavailable: Yahoo does not say why an offer left the pending list' }; }

// ---- Stage 6b: trades. Only a complete executed deal is scored: every player in and out, the drops Yahoo required, linked adds ----
function evaluateTrade(tl, tr, opt) { opt = opt || {}; const asOf = opt.asOf || '9999-12-31';
  const base = { kind: 'trade', estimand: 'A-executed-vs-hold', policy: POLICY, give: tr.give, get: tr.get, linkedDrops: tr.linkedDrops || [], linkedAdds: tr.linkedAdds || [], checkpoints: {}, weeks: [], pending: [] };
  const grow = tr.get.length + (tr.linkedAdds || []).length - tr.give.length - (tr.linkedDrops || []).length; // players more on your roster after the deal
  if (!tr.effectiveDate) return Object.assign(base, { status: 'unscoreable', reason: 'effective-date-unknown' });
  if (tr.complete === false || grow > 0 && !(tr.openSpots >= grow)) return Object.assign(base, { status: 'pending', reason: 'incomplete-deal: required drop not linked' });
  const eff = tr.effectiveDate; const heldIn = []; for (const p of tr.give.concat(tr.linkedDrops || [])) { const h = knownBefore(tl, p, eff); if (!h) return Object.assign(base, { status: 'unscoreable', reason: 'given-player-facts-unknown' }); heldIn.push(h); }
  const outs = tr.get.concat(tr.linkedAdds || []); const cut = outs.map(p => rosterChange(tl, p, eff, true)).concat(heldIn.map(p => rosterChange(tl, p, eff, false))).filter(Boolean).sort()[0] || null;
  const lastData = Object.keys(tl.lineups).filter(d => tl.lineups[d].final && tl.stats[d]).sort().pop() || null;
  [7, 14, 28].forEach(n => { const to = addDay(eff, n - 1); const end = cut && addDay(cut, -1) < to ? addDay(cut, -1) : to;
    if (!lastData || to > lastData || to > asOf) { base.checkpoints[n] = { status: 'pending', due: to }; return; }
    const cf = substitute(tl, outs.map(p => Object.assign({}, p, { from: eff, to: end })), heldIn.map(p => Object.assign({}, p, { from: eff, to: end })));
    base.checkpoints[n] = { status: cf.complete ? 'complete' : 'partial', window: { from: eff, to: end }, truncated: end !== to, production: cf.delta, starts: cf.starts, note: 'production over a date range, not a Yahoo matchup score' }; });
  Object.keys(tl.weekDates).map(Number).sort((a, b) => a - b).forEach(w => { const W = tl.weekDates[w]; const end = cut ? addDay(cut, -1) : '9999-12-31'; if (W.end < eff || W.start > end) return; const m = tl.matchups[w];
    const a = W.start > eff ? W.start : eff, b = W.end < end ? W.end : end; if (!m || !m.complete || W.end > asOf) { base.pending.push({ week: w }); return; }
    base.weeks.push(scoreWeek(tl, w, substitute(tl, outs.map(p => Object.assign({}, p, { from: a, to: b })), heldIn.map(p => Object.assign({}, p, { from: a, to: b }))))); });
  base.status = base.weeks.length ? (base.weeks.every(x => x.status === 'complete') ? 'complete-to-date' : 'partial') : 'pending'; base.longHorizonVerdict = 'none before the rest of the season is observed';
  return base; }

const R = { same, scoreWeek, rosterChange, withDelta, official, POLICY, COLS, catsFromRules, dayIndex, lineOf, timeline, weekOf, actualTotals, reconcileWeek, catValue, score, substitute, knownBefore, evaluatePickup, evaluateSuggestion, evaluateJoint, evaluateChain, lineupStats, lineupEffect, lineupExecution, tradeLedger, evaluateTrade, addDay, days, isActive, hardOut };
if (typeof module !== 'undefined' && module.exports) module.exports = R;
root.REPLAY = R;
})(typeof window !== 'undefined' ? window : globalThis);
