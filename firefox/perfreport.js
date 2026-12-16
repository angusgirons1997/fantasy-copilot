// Sixth Man Performance phase, Stage 8: the weekly performance report (metric dictionary E01-C06). One report object; the offline
// tool (tools/perf/report.js) writes it as JSON and Markdown, and the desktop and phone pages only display it. Measurement only:
// it reads the evidence archive and never feeds advice (tools/test/t_perf_isolation.js). No strategy change, no alarms.
(function (root) {
const R = root.REPLAY || require('./replay.js'); const J = root.JOURNAL || require('./journal.js');
const F = root.FORECAST || require('./forecast.js'); const BN = root.BENCH || require('./bench.js'); const EV = root.EVID || require('./evidence.js');
const METHOD = 'perf-1';
const MIN_BLOCKS = 8; // fewer independent matchup periods than this: no interval, "insufficient evidence" (declared before any data)
const latest = d => d.revs[d.revs.length - 1];
const mean = v => v.length ? v.reduce((a, x) => a + x, 0) / v.length : null;
const median = v => { const s = v.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const cmpVer = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

// ---- collect: run the evaluators on one league's evidence (no network, no live store) ----
function collect(docs, lid, opt) { opt = opt || {}; const tl = R.timeline(docs, lid, opt); const asOf = opt.asOf || '9999-12-31';
  const weeks = Object.keys(tl.weekDates).map(Number).sort((a, b) => a - b);
  const periods = weeks.map(w => { const W = tl.weekDates[w], m = tl.matchups[w]; const done = m && m.complete && W.end <= asOf;
    const rc = done ? R.reconcileWeek(tl, w) : null; const me = m && m.teams[tl.tid], op = me && m.teams[me.opp]; const res = me && op ? R.score(R.official(me.st || {}), R.official(op.st || {}), tl.cats) : null;
    // a result from totals with a category missing is never shown as Yahoo's: Yahoo's own score stands in (15 Dec: Boomers week 7 read 5-5-0, Yahoo 5-6)
    const ys = me && op && Number.isFinite(me.score) && Number.isFinite(op.score) && tl.cats.length ? { w: me.score, l: op.score, t: Math.max(0, tl.cats.length - me.score - op.score), from: 'yahoo-score' } : null;
    const yres = res && res.complete ? { w: res.w, l: res.l, t: res.t } : ys;
    return { week: w, start: W.start, end: W.end, datesFrom: W.source, status: done ? 'complete' : 'pending', yahoo: done ? yres : null, reconciliation: rc ? rc.status : null,
      missing: rc && rc.miss ? { lineup: rc.miss.lineup, results: rc.miss.results } : null, diffs: rc && rc.diffs && rc.diffs.length ? rc.diffs.map(d => d.prim) : null }; });
  // executed decisions: confirmed Yahoo transactions (never a click alone), with the version that recorded them
  const rec = J.reconcile(docs.filter(d => d.lid === lid || d.lid == null), opt);
  const txVer = key => { const d = docs.find(x => x.type === 'transaction' && x.key === key); return d ? d.revs[0].appVersion || null : null; };
  const snaps = Object.fromEntries(docs.filter(d => d.type === 'candidates' && d.lid === lid).map(d => [d.key, latest(d).payload]));
  const intents = {}; docs.filter(d => d.type === 'event' && d.lid === lid && /^owner\|intent\|/.test(d.key)).forEach(d => { const p = latest(d).payload; if (p.decisionId) intents[p.decisionId] = p.value || p.intent || null; });
  const decisions = rec.decisions.filter(d => d.lid === lid && (d.kind === 'add' || d.kind === 'add-drop')).map((d, i) => {
    const id = (d.tx.keys || [])[0] || 'd' + i; const snap = d.clicked && snaps[d.clicked.snapshot]; const hz = (snap && snap.horizon && snap.horizon.used) || 'ros';
    const native = snap ? (snap.evaluated || []).find(e => (snap.players[e[1]] || [])[2] === d.add.pid && (!d.drop || (snap.players[e[0]] || [])[2] === d.drop.pid)) : null;
    const ev = R.evaluatePickup(tl, { id, add: d.add, drop: d.drop, effectiveDate: d.effectiveDate, horizon: 'ros' }, { asOf });
    return { id, add: d.add.name, drop: d.drop ? d.drop.name : null, listed: d.tx.listedDate, effective: d.effectiveDate, origin: d.origin, displayedBefore: !!d.displayedBefore, exposure: d.exposure || null, horizonShown: hz,
      intent: intents[id] || 'unknown', version: txVer(id), nativePp: native ? native[2] * 100 : null, evidence: d.tx.keys, status: ev.status, reason: ev.reason || null,
      weeks: (ev.weeks || []).map(w => ({ week: w.week, status: w.status, reasons: w.reasons || [], delta: w.delta, flips: (w.flips || []).map(f => f.cat), starts: w.starts })), pending: (ev.pending || []).map(p => p.week), raw: d }; });
  // P02: all of a matchup's executed pickups replayed together against one baseline (never a sum of isolated effects)
  // CR-003: also every confirmed move listed in (or the day before) the matchup whose effective date is unknown, so none drops out unseen
  const joint = {}; periods.filter(p => p.status === 'complete').forEach(p => { const W = tl.weekDates[p.week] || {}; const ds = decisions.filter(d => d.weeks.some(w => w.week === p.week) || (!d.effective && W.start && d.listed >= R.addDay(W.start, -1) && d.listed <= W.end)).map(d => ({ id: d.id, add: d.raw.add, drop: d.raw.drop, effectiveDate: d.raw.effectiveDate, listed: d.listed }));
    if (!ds.length) return; const j = R.evaluateJoint(tl, ds, p.week); joint[p.week] = { n: ds.length, status: j.joint.status, delta: j.joint.status === 'complete' ? j.joint.delta : null, ids: ds.map(x => x.id), reasons: j.joint.reasons || [], coverage: j.coverage }; });
  // S: streaming chains, only moves the owner labelled as streams (unknown intent stays unknown)
  const chains = {}; periods.filter(p => p.status === 'complete').forEach(p => { const cs = decisions.filter(d => d.intent === 'stream' && d.weeks.some(w => w.week === p.week)).map(d => ({ id: d.id, add: d.raw.add, drop: d.raw.drop, effectiveDate: d.raw.effectiveDate, intent: 'stream' }));
    if (cs.length) chains[p.week] = R.evaluateChain(tl, cs, p.week, {}); });
  const lineup = { execution: R.lineupExecution(docs, lid), stats: Object.fromEntries(periods.filter(p => p.status === 'complete').map(p => [p.week, R.lineupStats(tl, p.week)])) };
  const lineupRuns = docs.filter(d => d.type === 'event' && d.lid === lid && /^lineupset\|/.test(d.key)).map(d => latest(d).payload);
  lineup.effects = lineupRuns.map(r => { const res = docs.find(d => d.type === 'lineupresult' && d.key === r.runId); const wk = periods.find(p => (r.days || []).some(x => x.date >= p.start && x.date <= p.end));
    if (!wk) return { runId: r.runId, status: 'unscoreable', reason: 'matchup-dates-unknown' }; const e = R.lineupEffect(tl, r, wk.week, res ? latest(res).payload : null);
    return { runId: r.runId, week: wk.week, status: e.status, delta: e.delta != null ? e.delta : null, verification: e.verification || null, outTaggedAtSet: (e.outTaggedAtSet || []).length, laterScratches: (e.laterScratches || []).length }; });
  const trades = { ledger: R.tradeLedger(docs, lid, tl.tid), note: 'executed trades are scored only when every player in and out, the required drops and linked adds are on record' };
  const weekly = BN.weekly(docs, lid, Object.assign({}, opt, { asOf, decisions: rec.decisions })).map(w => Object.assign(w, { note: w.status === 'blocked' ? plain(w.reason, periods.find(p => p.week === w.week)) : null }));
  return { lid, weekly, log: decisionLog(docs, lid, tl, rec, decisions, periods, asOf), cats: tl.cats, unsupported: tl.unsupported, tid: tl.tid, periods, decisions: decisions.map(d => { const x = Object.assign({}, d); delete x.raw; return x; }), joint, chains, lineup, trades,
    forecast: F.evaluate(docs, lid, opt), benchmarks: BN.simpleBenchmarks(docs, lid, { asOf }), audits: BN.auditPairs(docs, lid, { asOf }), search: BN.searchEvidence(docs, lid), searchGap: BN.searchGap(docs, lid),
    ambiguous: rec.ambiguous.filter(a => a.lid === lid).length, unmatchedClicks: rec.unmatchedClicks.filter(c => c.lid === lid).length }; }

// ---- the decision list (16 Dec): every move of yours on Yahoo, what Sixth Man had as its best tested swap just before it, and whether
// the move is scored, waiting for games, or blocked, with the reason in plain words. Facts and measured results only. ----
const PRIM = { p: 'points', r: 'rebounds', a: 'assists', s: 'steals', b: 'blocks', 3: 'threes', to: 'turnovers', '2d': 'double-doubles', fg: 'field goals made', fga: 'field goal attempts', ft: 'free throws made', fta: 'free throw attempts', 'fg%': 'field goal percentage', 'ft%': 'free throw percentage' };
const dayWords = ds => { const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const f = d => +d.slice(8) + ' ' + M[+d.slice(5, 7) - 1]; return ds.length > 3 ? ds.length + ' days from ' + f(ds[0]) + ' to ' + f(ds[ds.length - 1]) : ds.map(f).join(', '); };
function plain(reason, period) { const r = String(reason || ''); const p = period || {};
  if (/^actual-path-incomplete/.test(r) && p.missing) return [p.missing.lineup.length ? 'your final lineup is missing for ' + dayWords(p.missing.lineup) : '', p.missing.results.length ? 'player results are missing for ' + dayWords(p.missing.results) : ''].filter(Boolean).join('; ') + (p.missing.lineup.length || p.missing.results.length ? ' (the background sync keeps trying for six weeks)' : 'a day of the matchup is missing');
  if (/^actual-path-mismatch/.test(r)) return 'the rebuilt week doesn\'t match Yahoo\'s own totals' + (p.diffs ? ' (' + p.diffs.map(x => PRIM[x] || x).join(', ') + ')' : '');
  if (/^category-unscoreable/.test(r)) return 'a Yahoo category total wasn\'t read: ' + r.split(':')[1].split('|').map(x => PRIM[x] || x).join(', ') + ' (it is read again)';
  if (/^counterfactual-days-missing/.test(r)) return 'not every day could be replayed without the move';
  return { 'effective-date-unknown': 'the day he joined your roster isn\'t on record', 'dropped-player-facts-unknown': 'the dropped player isn\'t on any earlier roster on record', 'no-matchup-in-window': 'the matchup dates aren\'t known yet', 'matchup-dates-unknown': 'the matchup dates aren\'t known yet', 'given-player-facts-unknown': 'a traded player isn\'t on any earlier roster on record',
    'no-record-of-the-suggestion': 'no record of the suggestion that week', 'opponent-or-totals-missing': 'Yahoo\'s totals for the matchup weren\'t read', 'incomplete-deal: required drop not linked': 'you got more players than you gave, and the drop isn\'t linked', 'after-the-matchup': 'it would only have counted after the matchup' }[r] || r.replace(/-/g, ' ') || 'not known'; }
function decisionLog(docs, lid, tl, rec, decisions, periods, asOf) { const P = Object.fromEntries(periods.map(p => [p.week, p])); const snaps = docs.filter(d => d.type === 'candidates' && d.lid === lid).flatMap(d => d.revs.map(e => ({ at: e.observedAt, s: e.payload }))).filter(x => x.at != null).sort((a, b) => a.at - b.at);
  const yid = (s, id) => String(((s.players || {})[id] || [])[2] || '');
  // the last record from before the move: no later than the first sync that saw it, with the added player not yet on the roster
  const before = (add, drop, latestAt) => snaps.filter(x => x.at <= latestAt && ((x.s.horizon || {}).used || 'ros') === 'ros' && !(x.s.roster || []).some(id => yid(x.s, id) === String(add.pid)) && (!drop || (x.s.roster || []).some(id => yid(x.s, id) === String(drop.pid)))).pop() || null;
  const score = (status, reason, weeks, ids) => { const done = weeks.filter(w => w.status === 'complete'), open = weeks.filter(w => w.status !== 'complete'); const total = done.length ? done.reduce((a, w) => a + w.delta, 0) : null;
    const wait = (ids || []).map(w => P[w]).filter(Boolean)[0]; const why = open.map(w => 'week ' + w.week + ': ' + plain((w.reasons || []).find(r => !/^counterfactual/.test(r)) || (w.reasons || [])[0] || w.status, P[w.week]));
    return done.length ? { state: 'scored', result: total, weeks: done.map(w => w.week), note: [open.length ? 'Not counted yet: ' + why.join('; ') : '', wait ? 'Week ' + wait.week + ' still to come' : ''].filter(Boolean).join('. ') || null }
      : open.length ? { state: 'blocked', result: null, weeks: [], note: why.join('; ') } : status === 'pending' ? { state: 'waiting', result: null, weeks: [], note: wait ? 'Week ' + wait.week + ' ends ' + dayWords([wait.end]) : 'the matchup isn\'t finished' } : { state: 'blocked', result: null, weeks: [], note: plain(reason) }; };
  const rows = decisions.map(d => { const x = before(d.raw.add, d.raw.drop, d.raw.window ? d.raw.window.latest : Infinity); const t = x && BN.topPick(x.s); const pair = x && (x.s.evaluated || []).find(e => yid(x.s, e[1]) === d.raw.add.pid && (!d.raw.drop || yid(x.s, e[0]) === d.raw.drop.pid));
    const sug = !x ? { state: 'none' } : !t || !t.over ? { state: 'under', pp: t ? t.pp : null, bar: t ? t.bar : null } : { state: t.add.pid && String(t.add.pid) === String(d.raw.add.pid) ? (d.raw.drop && t.drop && String(t.drop.pid) === String(d.raw.drop.pid) ? 'same' : 'same-add') : 'other', add: t.add.name, drop: t.drop ? t.drop.name : null, pp: t.pp };
    return Object.assign({ id: d.id, kind: 'pickup', date: d.listed, add: [d.add], drop: d.drop ? [d.drop] : [], suggested: sug, yoursPp: pair ? pair[2] * 100 : null, shown: d.exposure }, score(d.status, d.reason, d.weeks, d.pending)); });
  rec.ambiguous.filter(a => a.lid === lid).forEach((a, i) => rows.push({ id: 'amb' + i, kind: 'pickup', date: a.tx.listedDate, add: a.add ? [a.add.name] : (a.tx.adds || []).map(p => p.name), drop: a.drop ? [a.drop.name] : (a.tx.drops || []).map(p => p.name), suggested: { state: 'none' }, shown: a.exposure || null, state: 'blocked', result: null, weeks: [], note: a.reason }));
  rec.decisions.filter(d => d.lid === lid && d.kind === 'drop-only').forEach((d, i) => rows.push({ id: 'drop' + i, kind: 'drop', date: d.tx.listedDate, add: [], drop: d.tx.drops.map(p => p.name), suggested: { state: 'none' }, shown: null, state: 'unscored', result: null, weeks: [], note: 'nobody came in, so there is nothing to compare' }));
  docs.filter(d => d.type === 'trade' && d.lid === lid).map(latest).map(e => e.payload).filter(t => tl.tid != null && (t.tids || []).map(String).includes(String(tl.tid))).forEach((t, i) => { const get = t.players.filter(p => String(p.to) === String(tl.tid)).map(p => ({ pid: String(p.pid), name: p.name })), give = t.players.filter(p => String(p.to) !== String(tl.tid)).map(p => ({ pid: String(p.pid), name: p.name }));
    const eff = get.length ? Object.keys(tl.lineups).sort().find(d => d >= t.listedDate && get.every(g => tl.lineups[d].rows.some(r => R.same(r, g)))) || null : null; const e = R.evaluateTrade(tl, { give, get, effectiveDate: eff }, { asOf });
    rows.push(Object.assign({ id: 'trade' + i, kind: 'trade', date: t.listedDate, add: get.map(p => p.name), drop: give.map(p => p.name), suggested: { state: 'none' }, shown: null }, score(e.status, e.reason, e.weeks || [], (e.pending || []).map(p => p.week)))); });
  return rows.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0); }

// ---- windows over completed matchup periods. A period without a complete result is shown as missing, never as zero ----
function windowOf(L, periods, label) { const wk = new Set(periods.map(p => p.week)); const ds = L.decisions.filter(d => d.weeks.some(w => wk.has(w.week)));
  const per = ds.flatMap(d => d.weeks.filter(w => wk.has(w.week) && w.status === 'complete').map(w => ({ id: d.id, week: w.week, delta: w.delta })));
  const partial = ds.flatMap(d => d.weeks.filter(w => wk.has(w.week) && w.status !== 'complete').map(w => ({ id: d.id, week: w.week, status: w.status })));
  const js = periods.map(p => ({ week: p.week, j: L.joint[p.week] }));
  const jointDone = js.filter(x => x.j && x.j.delta != null); const noMoves = periods.filter(p => !L.joint[p.week]).map(p => p.week);
  return { label, periods: periods.map(p => p.week), nPeriods: periods.length,
    P01: { n: per.length, rows: per, partialOrPending: partial.length, note: 'per decision and matchup; isolated effects, not additive' },
    P02: { total: jointDone.length ? jointDone.reduce((a, x) => a + x.j.delta, 0) : null, perMatchup: mean(jointDone.map(x => x.j.delta)), matchups: jointDone.length, matchupsWithoutMoves: noMoves, unscoredMatchups: js.filter(x => x.j && x.j.delta == null).map(x => x.week), note: 'joint replay per matchup against one baseline; estimate' },
    P03: { n: per.length, mean: mean(per.map(x => x.delta)), median: median(per.map(x => x.delta)) },
    D04: { positive: per.filter(x => x.delta > 0).length, zero: per.filter(x => x.delta === 0).length, negative: per.filter(x => x.delta < 0).length, n: per.length } }; }
// matchup-block bootstrap, only with enough independent periods; otherwise suppressed and said so
function uncertainty(values, opt) { opt = opt || {}; const v = values.filter(x => x != null); const min = opt.minBlocks || MIN_BLOCKS;
  if (v.length < min) return { status: 'suppressed', reason: 'insufficient independent matchup periods (' + v.length + ' of ' + min + ' needed)', blocks: v.length };
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; const B = 2000, ms = [];
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < v.length; i++) s += v[Math.floor(rnd() * v.length)]; ms.push(s / v.length); }
  ms.sort((a, b) => a - b); return { status: 'interval', method: 'matchup-period block bootstrap, 2000 resamples, 90% percentile, periods treated as independent blocks', level: 0.9, low: ms[Math.floor(0.05 * B)], high: ms[Math.floor(0.95 * B) - 1], blocks: v.length }; }

function leagueReport(L, opt) { opt = opt || {}; const done = L.periods.filter(p => p.status === 'complete'); const last = (n, skip) => done.slice(Math.max(0, done.length - n - (skip || 0)), done.length - (skip || 0));
  const W = { latest: windowOf(L, last(1), 'latest'), previous: windowOf(L, last(1, 1), 'previous'), rolling4: windowOf(L, last(4), 'rolling 4'), prior4: windowOf(L, last(4, 4), 'prior 4 (no overlap)'),
    rolling8: windowOf(L, last(8), 'rolling 8'), season: windowOf(L, done, 'season to date') };
  if (opt.since) { const ds = L.decisions.filter(d => d.version && cmpVer(d.version, opt.since) >= 0); const wk = [...new Set(ds.flatMap(d => d.weeks.map(w => w.week)))]; W.sinceVersion = Object.assign(windowOf({ decisions: ds, joint: {} }, done.filter(p => wk.includes(p.week)), 'since ' + opt.since), { version: opt.since }); }
  const versions = {}; L.decisions.forEach(d => { const v = d.version || 'unknown'; (versions[v] = versions[v] || []).push(d); });
  const cohorts = Object.fromEntries(Object.entries(versions).map(([v, ds]) => [v, windowOf({ decisions: ds, joint: {} }, done, 'version ' + v).P03]));
  const cum = []; let run = null; done.forEach(p => { const j = L.joint[p.week]; if (j && j.delta != null) run = (run || 0) + j.delta; cum.push({ week: p.week, matchupEffect: j ? j.delta : null, cumulative: run, moves: j ? j.n : 0 }); });
  const rollingCompare = { recent: W.rolling4.P03, prior: W.prior4.P03, recentPerMatchup: W.rolling4.P02.perMatchup, priorPerMatchup: W.prior4.P02.perMatchup, comparable: W.rolling4.nPeriods === 4 && W.prior4.nPeriods === 4,
    note: W.rolling4.nPeriods === 4 && W.prior4.nPeriods === 4 ? 'non-overlapping completed periods' : 'needs 8 completed periods: shown, not compared' };
  const u = uncertainty(done.map(p => L.joint[p.week] ? L.joint[p.week].delta : null), opt);
  const chains = Object.entries(L.chains).map(([w, c]) => ({ week: +w, acquisitions: c.acquisitions, activeStartsAdded: c.activeStartsAdded, heldStarts: c.heldStarts, netStarts: c.netStarts, perAcquisition: c.perAcquisition, benchAppearances: c.benchAppearances, categoryEffect: c.status === 'complete' ? c.categoryEffect : null, status: c.status }));
  const fc = L.forecast.cohorts['pre-matchup'] || null;
  const m = {
    E02: { matured: L.decisions.filter(d => d.status !== 'pending').length, complete: L.decisions.filter(d => d.status === 'complete').length, partial: L.decisions.filter(d => d.status === 'partial' || d.status === 'conditional').length,
      unscoreable: L.decisions.filter(d => d.status === 'unscoreable').length, pending: L.decisions.filter(d => d.status === 'pending').length, reasons: count(L.decisions.filter(d => d.reason).map(d => d.reason)) },
    D02: { executed: L.decisions.length, viaLink: L.decisions.filter(d => d.origin === 'via-sixthman-link').length, displayedBefore: L.decisions.filter(d => d.displayedBefore).length, timingUnresolved: L.decisions.filter(d => d.exposure === 'timing-unresolved').length, retrospectiveOnly: L.decisions.filter(d => d.exposure === 'retrospective').length, ambiguous: L.ambiguous, unmatchedClicks: L.unmatchedClicks, note: 'adoption is not a measure of quality' },
    S: { chains, unknownIntent: L.decisions.filter(d => d.intent === 'unknown').length, note: 'streaming = moves you labelled as streams; others stay unknown' },
    F01: fc ? { brier: fc.brier, baseline: fc.baseline, n: fc.n, blocks: fc.blocks, ties: fc.ties, tieHandling: fc.tieHandling } : { status: 'unavailable', reason: 'no scored pre-matchup forecast', pending: L.forecast.pending.length, excluded: count(L.forecast.excluded.map(x => x.reason)) },
    F02: fc ? fc.bins.filter(b => b.n || b.ties) : [], F03: { n: L.forecast.stability.n, medianAbs: L.forecast.stability.medianAbs, excluded: L.forecast.stability.excluded, note: L.forecast.stability.note },
    L01: { runs: L.lineup.execution.runs, attemptedDays: L.lineup.execution.attemptedDays, verifiedDays: L.lineup.execution.verifiedDays, failedDays: L.lineup.execution.failedDays, unverifiedDays: L.lineup.execution.unverifiedDays, failures: count(L.lineup.execution.failures.map(f => f.reason)) },
    L02: Object.entries(L.lineup.stats).map(([w, s]) => ({ week: +w, credited: s && s.credited, unfilledEligible: s && s.unfilled, capacity: s && s.capacity, missingDays: s ? s.missing.length : null })),
    L03: L.lineup.effects, T01: L.trades,
    C01: { summary: L.audits.summary, sameChoice: L.audits.sameChoice, situations: L.audits.rows.length, statuses: count(L.audits.rows.map(r => r.status)) },
    Cbench: { summary: L.benchmarks.summary, statuses: count(L.benchmarks.rows.map(r => r.benchmark + ':' + r.status)), dropPolicy: 'same drop as Sixth Man\'s suggestion' },
    C02: L.searchGap.status === 'available' ? { n: L.searchGap.n, meanGapPp: L.searchGap.meanGapPp } : { status: 'unavailable', reason: L.searchGap.reason },
    C03: { n: L.search.expanded.n, withGain: L.search.expanded.withGain, meanGainPp: L.search.expanded.meanGainPp, medianGainPp: L.search.expanded.medianGainPp },
    C04: { n: L.search.latency.n, medianLowerH: L.search.latency.medianLowerH, note: L.search.latency.note },
    C05: { audited: L.search.fidelity.audited, illegal: L.search.fidelity.illegal, mismatched: L.search.fidelity.mismatched, stale: L.search.fidelity.stale, ownerFiltered: L.search.fidelity.ownerFiltered },
    C06: L.audits.timeSaved };
  const interpretation = !done.length ? 'insufficient evidence: no completed matchup period yet' : u.status === 'suppressed' ? 'insufficient evidence' : (u.low > 0 || u.high < 0) ? 'evidence warrants investigation' : 'descriptive change';
  return { lid: L.lid, cats: L.cats, unsupported: L.unsupported, periods: L.periods, latest: done.length ? done[done.length - 1].week : null, windows: W, cumulative: cum, rollingCompare, uncertainty: u, versionCohorts: cohorts, metrics: m,
    decisions: L.decisions, log: L.log, weekly: L.weekly, diagnostics: diagnostics(L), interpretation }; }
const count = a => a.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});

// the weekly review order (no automatic change; each pattern names its evidence)
function diagnostics(L) { const out = [];
  const bad = L.periods.filter(p => p.status === 'complete' && p.reconciliation !== 'exact'); if (bad.length) out.push({ pattern: 'Missing records or poor reconciliation', investigate: 'archive, parsing, identities, final lineup and matchup totals', evidence: bad.map(p => 'week ' + p.week + ': ' + p.reconciliation) });
  const f = L.search.fidelity; if (f.illegal || f.mismatched || f.stale) out.push({ pattern: 'Illegal/stale opportunities', investigate: 'Yahoo facts, signatures, native verification', evidence: f.cases.slice(0, 10).map(c => c.snapshot + ': ' + c.why.join(', ')) });
  if (L.searchGap.status === 'available' && L.searchGap.rows.some(r => r.gapPp > 0)) out.push({ pattern: 'Better native options found in deeper audit', investigate: 'candidate pool, drop coverage, filters, time horizon', evidence: L.searchGap.rows.filter(r => r.gapPp > 0).map(r => r.snapshot) });
  Object.entries(L.chains).forEach(([w, c]) => { if (c.netStarts > 0 && c.status === 'complete' && c.categoryEffect < 0) out.push({ pattern: 'Extra starts but fewer categories', investigate: 'schedule, roster fit, opponent, actual category impact', evidence: ['week ' + w] }); });
  const pn = L.decisions.filter(d => d.nativePp > 0 && d.weeks.some(w => w.status === 'complete' && w.delta < 0)); if (pn.length) out.push({ pattern: 'Positive native gains but negative realised results', investigate: 'comparable horizon, injury/role changes, calibration', evidence: pn.map(d => d.id) });
  return out; }

// ---- pooled: only across leagues scored the same way; otherwise each league stands alone ----
function pooled(reports, collected) { if (reports.length < 2) return { status: 'not-applicable', reason: 'one league' };
  const sig = r => JSON.stringify(r.cats.slice().sort()); const same = reports.every(r => sig(r) === sig(reports[0]));
  const names = {}; collected.forEach(L => L.decisions.forEach(d => { (names[d.add] = names[d.add] || new Set()).add(L.lid); }));
  const shared = Object.keys(names).filter(n => names[n].size > 1);
  const dep = shared.length ? { samePlayerAcrossLeagues: shared.length, note: 'the same player added in more than one league: those results are not independent' } : null;
  if (!same) return { status: 'per-category-fraction-only', reason: 'the leagues score different categories', perCategoryFraction: reports.map(r => ({ lid: r.lid, cats: r.cats.length, perDecision: r.windows.season.P03.mean == null ? null : r.windows.season.P03.mean / r.cats.length })), dependence: dep };
  const rows = reports.flatMap(r => r.windows.season.P01.rows); return { status: 'pooled', n: rows.length, mean: mean(rows.map(x => x.delta)), median: median(rows.map(x => x.delta)), dependence: dep }; }

function build(docs, opt) { opt = opt || {}; const leagues = opt.leagues || [...new Set(docs.filter(d => d.type === 'matchup').map(d => d.lid))].map(lid => ({ lid, name: lid }));
  const collected = leagues.map(l => collect(docs, l.lid, opt)); const reports = collected.map((L, i) => Object.assign({ name: leagues[i].name }, leagueReport(L, opt)));
  const health = EV.coverage(docs, { today: opt.asOf || null, seasonStart: opt.seasonStart || null });
  const register = (opt.register || []).map(e => Object.assign({}, e, { problems: registerProblems(e) }));
  const r = { methodologyVersion: METHOD, asOf: opt.asOf || null, generatedAt: opt.now || null, appVersion: opt.appVersion || null, leagues: reports, pooled: pooled(reports, collected), evidenceHealth: health, impactRegister: register,
    empty: !reports.some(x => x.latest != null) ? 'No completed matchup period has the evidence a result needs yet: final lineups, daily results and Yahoo\'s totals for each day of the matchup. Results start once a whole matchup has been archived.' : null };
  r.fingerprint = EV.hash(Object.assign({}, r, { generatedAt: null })); return r; }

// development impact register (A30): every material change states its hypothesis, baseline and the evidence that will judge it
const REG_FIELDS = ['id', 'hypothesis', 'metric', 'baseline', 'window', 'version', 'approval', 'tests', 'decision'];
function registerProblems(e) { const p = REG_FIELDS.filter(f => e[f] == null || e[f] === '').map(f => 'missing ' + f);
  if (e.measurementOnly && e.metric && !/coverage|evidence|E0/.test(String(e.metric))) p.push('a measurement-only change may only expect evidence metrics to move');
  if (!['retain', 'revise', 'revert', 'pending'].includes(e.decision)) p.push('decision must be retain, revise, revert or pending'); return p; }

// a saved report and a new one for the same period: identical = no new version; different = a new version that says what changed
function revise(prev, next, reason) { if (!prev) return Object.assign({}, next, { version: 1, revisedFrom: null });
  if (prev.fingerprint === next.fingerprint) return null;
  const changed = []; next.leagues.forEach(L => { const P = (prev.leagues || []).find(x => x.lid === L.lid); if (!P) { changed.push(L.lid + ': new league'); return; }
    L.periods.forEach(p => { const q = P.periods.find(x => x.week === p.week); if (q && JSON.stringify(q.yahoo) !== JSON.stringify(p.yahoo)) changed.push(L.lid + ' week ' + p.week + ': Yahoo result changed'); if (q && q.status !== p.status) changed.push(L.lid + ' week ' + p.week + ': ' + q.status + ' to ' + p.status); });
    if (JSON.stringify(P.windows.season) !== JSON.stringify(L.windows.season)) changed.push(L.lid + ': season results changed'); });
  return Object.assign({}, next, { version: (prev.version || 1) + 1, revisedFrom: prev.version || 1, revisionReason: reason || (changed.length ? changed.join('; ') : 'evidence added') }); }

// ---- Markdown (the handoff's weekly format; numbers only from the report object) ----
const fx = (x, d) => x == null ? 'unavailable' : (Math.round(x * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toString();
function markdown(r) { const o = ['# Sixth Man weekly performance report', '', 'As of ' + (r.asOf || 'unknown') + ' · methodology ' + r.methodologyVersion + ' · app ' + (r.appVersion || 'unknown') + (r.version ? ' · report version ' + r.version + (r.revisedFrom ? ' (revised from ' + r.revisedFrom + ': ' + r.revisionReason + ')' : '') : ''), ''];
  if (r.empty) o.push('> ' + r.empty, '');
  r.leagues.forEach(L => { const p = L.periods.find(x => x.week === L.latest); const W = L.windows, M = L.metrics;
    o.push('## ' + L.name, '', 'Matchup: ' + (p ? 'week ' + p.week + ' (' + p.start + ' to ' + p.end + (/^matchup-monster|assumed/.test(p.datesFrom || '') ? '; dates assumed Monday to Sunday, Yahoo\'s own dates not logged' : '') + ')' : 'none completed'));
    o.push('Actual Yahoo result: ' + (p && p.yahoo ? p.yahoo.w + '-' + p.yahoo.l + '-' + p.yahoo.t + (p.yahoo.from === 'yahoo-score' ? ' (Yahoo\'s score; a category total was not read)' : '') : 'unavailable') + ' (context only, not attributed)');
    o.push('Replay vs hold (latest matchup, joint): ' + (W.latest.P02.total == null ? 'unavailable' : fx(W.latest.P02.total) + ' category points') + ' | ' + W.latest.P01.n + ' matched decision-weeks | ' + W.latest.P01.partialOrPending + ' incomplete');
    o.push('Replay vs manual Basketball Monster / your unaided choice: ' + (M.C01.summary['manual-bbm'] || M.C01.summary['owner-unaided'] ? Object.entries(M.C01.summary).map(([k, v]) => k + ' ' + (v.mean == null ? 'unavailable' : (v.mean > 0 ? '+' : '') + Math.round(v.mean * 100) / 100) + ' (n ' + v.n + ')').join('; ') : 'unavailable (no audit recorded)'));
    o.push('Simple benchmarks (same drop): ' + (Object.keys(M.Cbench.summary).length ? Object.entries(M.Cbench.summary).map(([b, s]) => b + ' ' + fx(s.mean) + ' per pair, n ' + s.n).join('; ') : 'no complete pair yet'));
    o.push('Recent 4 vs previous 4: per decision ' + fx(L.rollingCompare.recent.mean) + ' (n ' + L.rollingCompare.recent.n + ') vs ' + fx(L.rollingCompare.prior.mean) + ' (n ' + L.rollingCompare.prior.n + '); per matchup ' + fx(L.rollingCompare.recentPerMatchup) + ' vs ' + fx(L.rollingCompare.priorPerMatchup) + ' (' + L.rollingCompare.note + ')');
    o.push('Season: cumulative ' + fx((L.cumulative[L.cumulative.length - 1] || {}).cumulative) + ', per decision ' + fx(W.season.P03.mean) + ' (n ' + W.season.P03.n + '), ' + W.season.D04.positive + ' better / ' + W.season.D04.zero + ' same / ' + W.season.D04.negative + ' worse');
    o.push('Uncertainty: ' + (L.uncertainty.status === 'interval' ? fx(L.uncertainty.low) + ' to ' + fx(L.uncertainty.high) + ' (' + L.uncertainty.method + ')' : L.uncertainty.reason));
    o.push('Streaming: ' + (M.S.chains.length ? M.S.chains.map(c => 'week ' + c.week + ': ' + c.acquisitions + ' adds, starts ' + c.activeStartsAdded + ' vs ' + c.heldStarts + ' held, category effect ' + fx(c.categoryEffect)).join('; ') : 'no labelled streaming moves') + ' (' + M.S.unknownIntent + ' move' + (M.S.unknownIntent === 1 ? '' : 's') + ' with unknown intent)');
    o.push('Basketball Monster forecast: ' + (M.F01.brier != null ? 'Brier ' + fx(M.F01.brier, 3) + ' vs baseline ' + M.F01.baseline + ', n ' + M.F01.n + ', ' + M.F01.blocks + ' matchups, pre-matchup cutoff; ties ' + M.F01.ties + ' set apart' : 'unavailable (' + (M.F01.reason || '') + ')'));
    o.push('Lineup: ' + M.L01.verifiedDays + ' of ' + M.L01.attemptedDays + ' pressed days confirmed by Yahoo (' + M.L01.unverifiedDays + ' unverified); trades: ' + M.T01.ledger.executed + ' executed, ' + M.T01.ledger.proposedOpen + ' sent and ' + M.T01.ledger.receivedOpen + ' received open');
    o.push('Discovery: deeper search gap ' + (M.C02.status === 'unavailable' ? 'unavailable' : fx(M.C02.meanGapPp) + ' points') + '; expanded search adds ' + fx(M.C03.meanGainPp) + ' points on average (n ' + M.C03.n + '); time saved ' + (M.C06.n ? fx(M.C06.medianSec / 60, 1) + ' min median (n ' + M.C06.n + ')' : 'not recorded'));
    o.push('Evidence: ' + L.periods.filter(x => x.status === 'complete' && x.reconciliation !== 'exact').map(x => 'week ' + x.week + ' ' + x.reconciliation).join(', ') + (L.periods.some(x => x.status === 'complete' && x.reconciliation !== 'exact') ? '' : 'every completed matchup reconciles') + '; decisions: ' + M.E02.matured + ' matured, ' + M.E02.complete + ' complete, ' + M.E02.partial + ' partial, ' + M.E02.pending + ' pending, ' + M.E02.unscoreable + ' unscoreable');
    o.push('Interpretation: ' + L.interpretation);
    o.push('Next investigation: ' + (L.diagnostics.length ? L.diagnostics.map(d => d.pattern + ' (' + d.investigate + '): ' + d.evidence.slice(0, 5).join(', ')).join(' | ') : 'none'), ''); });
  o.push('## Pooled', '', r.pooled.status === 'pooled' ? 'Per decision ' + fx(r.pooled.mean) + ' (n ' + r.pooled.n + ')' : r.pooled.reason || r.pooled.status, r.pooled.dependence ? r.pooled.dependence.note + ': ' + r.pooled.dependence.samePlayerAcrossLeagues : '', '');
  o.push('## Development impact register', ''); (r.impactRegister || []).forEach(e => o.push('- ' + e.id + ' (' + e.version + ', ' + (e.measurementOnly ? 'measurement only' : 'behaviour change') + '): ' + e.hypothesis + ' → ' + e.decision + (e.problems.length ? ' [' + e.problems.join('; ') + ']' : '')));
  return o.join('\n') + '\n'; }

const P = { plain, dayWords, build, collect, leagueReport, windowOf, uncertainty, pooled, diagnostics, revise, markdown, registerProblems, METHOD, MIN_BLOCKS };
if (typeof module !== 'undefined' && module.exports) module.exports = P;
root.PERFREPORT = P;
})(typeof window !== 'undefined' ? window : globalThis);
