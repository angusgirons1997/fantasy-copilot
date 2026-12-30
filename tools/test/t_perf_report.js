/* eslint-env node */
// Performance phase, Stage 8 (gate G8): the weekly report. A25-A30 on made-up data (tools/test/fixtures/perf_league.js).
// Run: node tools/test/t_perf_report.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); const EVID = require('../../firefox/evidence.js'); global.EVID = EVID;
require('../../firefox/journal.js'); require('../../firefox/replay.js'); require('../../firefox/forecast.js'); require('../../firefox/bench.js'); const P = require('../../firefox/perfreport.js');
const { doc, row, L, build, LID } = require('./fixtures/perf_league.js');
// a collected league with nothing in it, to be filled per test
const blank = o => Object.assign({ lid: 'x', cats: ['p', 'r', 'fg%', 'to'], unsupported: [], periods: [], decisions: [], joint: {}, chains: {}, lineup: { execution: { runs: 0, attemptedDays: 0, verifiedDays: 0, failedDays: 0, unverifiedDays: 0, failures: [] }, stats: {}, effects: [] },
  trades: { ledger: { executed: 0, proposedOpen: 0, receivedOpen: 0 } }, forecast: { cohorts: {}, pending: [], excluded: [], stability: { n: 0, excluded: {}, note: '' } }, benchmarks: { summary: {}, rows: [] },
  audits: { summary: {}, rows: [], sameChoice: 0, timeSaved: { n: 0 } }, search: { expanded: { n: 0 }, latency: { n: 0 }, fidelity: { audited: 0, illegal: 0, mismatched: 0, stale: 0, ownerFiltered: 0, cases: [] } }, searchGap: { status: 'unavailable', reason: 'none' }, ambiguous: 0, unmatchedClicks: 0 }, o || {});
const per = (w, i) => ({ week: w, start: '2026-W' + w, end: '2026-W' + w + 'e', status: i ? 'complete' : 'pending', reconciliation: i ? 'exact' : null, yahoo: null });
const dec = (id, week, delta, ver) => ({ id, add: 'P' + id, version: ver || '9.4.0', status: 'complete', weeks: [{ week, status: 'complete', delta }], evidence: ['tx' + id] });
// eight completed periods and one pending. Weeks 1-4: 8 decisions at +0.5 each, joint +1 a week (cumulative +4).
// Weeks 5-8: 10 decisions worth +3 in all (+0.30 each); week 6 has no moves; joint +1, 0, +1 (cumulative +6).
const recentD = [[5, 1], [5, 0], [5, 0], [5, 1], [7, 0], [7, 0], [7, 1], [8, 0], [8, 0], [8, 0]];
const decs = [1, 1, 2, 2, 3, 3, 4, 4].map((w, i) => dec('a' + i, w, 0.5)).concat(recentD.map(([w, d], i) => dec('b' + i, w, d, '9.5.0'))).concat([{ id: 'p0', add: 'Pz', status: 'partial', reason: 'missing-lineup', weeks: [{ week: 8, status: 'partial', delta: null }], evidence: ['txp'] }]);
const big = blank({ periods: [1, 2, 3, 4, 5, 6, 7, 8].map(w => per(w, 1)).concat([per(9, 0)]), decisions: decs, joint: { 1: { n: 2, delta: 1 }, 2: { n: 2, delta: 1 }, 3: { n: 2, delta: 1 }, 4: { n: 2, delta: 1 }, 5: { n: 4, delta: 1 }, 7: { n: 3, delta: 0 }, 8: { n: 4, delta: 1 } } });

// ---- A25: rolling 4 vs the 4 before it: completed, non-overlapping; denominators visible; a week without moves is missing, not zero ----
{ const r = P.leagueReport(big, { since: '9.5.0' }); const W = r.windows;
  assert.deepStrictEqual(W.rolling4.periods, [5, 6, 7, 8]); assert.deepStrictEqual(W.prior4.periods, [1, 2, 3, 4]); assert.ok(!W.season.periods.includes(9), 'a pending matchup is never in a window');
  assert.deepStrictEqual(W.rolling4.P02.matchupsWithoutMoves, [6]); assert.ok(Math.abs(W.rolling4.P02.perMatchup - 2 / 3) < 1e-12, 'averaged over the 3 matchups with moves, not 4');
  assert.strictEqual(W.rolling4.P01.partialOrPending, 1, 'the partial decision is counted, not dropped'); assert.strictEqual(r.rollingCompare.comparable, true);
  assert.deepStrictEqual([W.latest.periods, W.previous.periods, W.rolling8.nPeriods], [[8], [7], 8]);
  console.log('✓ A25 rolling 4 vs prior 4, non-overlapping completed periods, denominators shown, no fake zeros'); }

// ---- A26: the cumulative line can rise while each decision does less: both shown ----
{ const r = P.leagueReport(big, {}); const c = r.cumulative;
  assert.strictEqual(c.find(x => x.week === 4).cumulative, 4); assert.strictEqual(c[c.length - 1].cumulative, 6, 'cumulative +4 to +6');
  assert.strictEqual(r.rollingCompare.prior.mean, 0.5); assert.ok(Math.abs(r.rollingCompare.recent.mean - 0.3) < 1e-12, 'per decision 0.50 to 0.30');
  assert.strictEqual(c.find(x => x.week === 6).matchupEffect, null, 'no moves in week 6: shown as none');
  const md = P.markdown({ methodologyVersion: P.METHOD, asOf: 'x', leagues: [Object.assign({ name: 'Test League' }, r)], pooled: { status: 'not-applicable', reason: 'one league' }, impactRegister: [] });
  assert.ok(/Season: cumulative 6, per decision /.test(md) && /per decision 0.3 \(n 10\) vs 0.5 \(n 8\)/.test(md), 'the Markdown shows both');
  console.log('✓ A26 cumulative +4 to +6 and per decision 0.50 to 0.30, both displayed'); }

// ---- A27: too few independent matchup periods: no interval, the blocks and the reason shown ----
{ const r = P.leagueReport(big, {}); assert.strictEqual(r.uncertainty.status, 'suppressed'); assert.strictEqual(r.uncertainty.blocks, 7); assert.ok(/insufficient/.test(r.uncertainty.reason));
  assert.strictEqual(r.interpretation, 'insufficient evidence');
  const u = P.uncertainty([1, 0, 1, 1, 0, 2, 1, 0, 1, 1, 0, 1]); assert.strictEqual(u.status, 'interval'); assert.strictEqual(u.blocks, 12); assert.ok(/block bootstrap/.test(u.method) && u.low <= u.high);
  assert.deepStrictEqual(P.uncertainty([1, 0, 1, 1, 0, 2, 1, 0, 1, 1, 0, 1]), u, 'reproducible');
  console.log('✓ A27 intervals suppressed below 8 matchup periods; method and blocks reported'); }

// ---- A28: pooled only when scored the same way; the same player in both leagues noted; headline numbers trace to records ----
{ const a = blank({ lid: 'a', decisions: [dec('1', 1, 1)], periods: [per(1, 1)], joint: { 1: { n: 1, delta: 1 } } }), b = blank({ lid: 'b', decisions: [dec('2', 1, 0)], periods: [per(1, 1)], joint: { 1: { n: 1, delta: 0 } } });
  b.decisions[0].add = a.decisions[0].add; const ra = P.leagueReport(a), rb = P.leagueReport(b);
  const same = P.pooled([ra, rb], [a, b]); assert.strictEqual(same.status, 'pooled'); assert.strictEqual(same.n, 2); assert.strictEqual(same.dependence.samePlayerAcrossLeagues, 1);
  const c = blank({ lid: 'c', cats: ['p', 'r', 'fg%', 'to', '2d'], decisions: [dec('3', 1, 1)], periods: [per(1, 1)] }); const rc = P.leagueReport(c);
  const diff = P.pooled([ra, rc], [a, c]); assert.strictEqual(diff.status, 'per-category-fraction-only'); assert.ok(Math.abs(diff.perCategoryFraction[1].perDecision - 1 / 5) < 1e-12);
  const r = P.leagueReport(big); const ids = new Set(r.decisions.map(d => d.id));
  assert.ok(r.windows.season.P01.rows.every(x => ids.has(x.id)) && r.decisions.every(d => d.evidence && d.evidence.length), 'every row links to a decision and its Yahoo transaction records');
  console.log('✓ A28 pooled only when compatible, same-player dependence noted, every headline row traceable'); }

// ---- A29: the archive end to end: empty state, JSON and Markdown agree, a changed Yahoo result makes a new report version ----
{ const D = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']; const K1 = L(30, 5, 12, 20, 2), A = L(20, 4, 8, 16, 1), H = L(23, 6, 9, 18, 3);
  const lu = d => [row('k1', 'Kilo One', 'PG'), row('a', 'Alpha Add', d < D[2] ? 'Util' : 'BN', { team: 'AAA' }), row('x', 'Xray Nogame', 'Util', { hasGame: false })];
  const docs = st => build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[3], tid: '1', rows: [] }],
    lineups: Object.assign({ '2026-11-22': [row('k1', 'Kilo One', 'PG'), row('h', 'Hal Held', 'C', { elig: ['C', 'Util', 'BN'], team: 'HHH' })] }, Object.fromEntries(D.map(d => [d, lu(d)]))),
    stats: Object.fromEntries(D.map((d, i) => [d, Object.assign({ 'Kilo One': K1, 'Alpha Add': A }, i < 3 ? { 'Hal Held': H } : {})])), sched: { HHH: D.slice(0, 3), AAA: D, Tk1: D },
    matchups: { 5: { 1: { st, opp: '2', games: { remaining: 0 } }, 2: { st: { p: 170, r: 30, fg: 60, fga: 110, to: 12 }, opp: '1', games: { remaining: 0 } } } },
    extra: [doc('transaction', LID, 'tx-add', { tid: '1', pid: 'a', name: 'Alpha Add', kind: 'add', listedDate: D[0], mins: 600 }), doc('transaction', LID, 'tx-drop', { tid: '1', pid: 'h', name: 'Hal Held', kind: 'drop', listedDate: D[0], mins: 600 })] });
  const reg = [{ id: 'IR-001', hypothesis: 'the measurement layer records evidence without changing advice', metric: 'E01 evidence completeness', baseline: '9.4.0', window: 'from install', version: '9.5.0', approval: 'pending', tests: 't_perf_*', decision: 'pending', measurementOnly: true }];
  const empty = P.build(build({}), { asOf: '2026-12-09' }); assert.ok(empty.empty && /Results start once/.test(empty.empty)); assert.ok(!/Replay vs hold/.test(P.markdown(empty)), 'no made-up figures when empty');
  const r1 = P.build(docs({ p: 160, r: 28, fg: 64, fga: 112, to: 10 }), { asOf: '2026-12-09', leagues: [{ lid: LID, name: 'Test League' }], register: reg }); const Lr = r1.leagues[0];
  assert.strictEqual(Lr.latest, 5); assert.strictEqual(Lr.decisions.length, 1); assert.strictEqual(Lr.decisions[0].weeks[0].delta, -1, 'the worked example: -1 category point');
  assert.strictEqual(Lr.windows.latest.P02.total, -1); const md = P.markdown(r1);
  assert.ok(md.includes('Replay vs hold (latest matchup, joint): -1 category points | 1 matched'), 'Markdown shows the JSON numbers'); assert.ok(md.includes('Actual Yahoo result: 2-2-0'));
  const v1 = P.revise(null, r1); assert.strictEqual(v1.version, 1); assert.strictEqual(P.revise(v1, P.build(docs({ p: 160, r: 28, fg: 64, fga: 112, to: 10 }), { asOf: '2026-12-09', leagues: [{ lid: LID, name: 'Test League' }], register: reg })), null, 'same evidence: no new version');
  const r2 = P.build(docs({ p: 175, r: 28, fg: 64, fga: 112, to: 10 }), { asOf: '2026-12-09', leagues: [{ lid: LID, name: 'Test League' }], register: reg });
  const v2 = P.revise(v1, r2); assert.strictEqual(v2.version, 2); assert.strictEqual(v2.revisedFrom, 1); assert.ok(/week 5: Yahoo result changed/.test(v2.revisionReason));
  // the phone summary and the desktop view draw the same numbers from the compact copy
  const U = require('../../firefox/perfui.js'); const s1 = U.slim(v1); s1.version = 1; const ph = U.html(s1, LID), dk = U.html(s1, LID, { full: true });
  [ph, dk].forEach(h => { assert.ok(/Yahoo result\s*:\s*2-2-0/.test(h.replace(/<[^>]+>/g, ' '))); assert.ok(h.includes('−1 category points against keeping the players you dropped (1 pickup scored)')); });
  assert.ok(dk.includes('Alpha Add') && dk.includes('−1 category against') && !ph.includes('Your moves'), 'the decision list is on the desktop only');
  assert.ok(/No report yet/.test(U.html(null, LID)) && !/[0-9]+ category points/.test(U.html(U.slim(empty), LID)), 'empty: says what is missing, no numbers');
  console.log('✓ A29 empty state honest, Markdown = JSON = phone = desktop, a corrected Yahoo result gives version 2 with the reason'); }

// ---- the PC rebuild: from the archive, at most every 6 hours, a new version only when the evidence changed ----
(async () => { const U = require('../../firefox/perfui.js'); const A = EVID.Archive(EVID.memAdapter()); let store = {};
  const D = ['2026-11-23']; await A.put(build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[0], tid: '1', rows: [] }], matchups: { 5: { 1: { st: { p: 1 }, score: 0, opp: '2', games: { remaining: 0 } }, 2: { st: { p: 2 }, score: 1, opp: '1', games: { remaining: 0 } } } } }).map(d => ({ type: d.type, lid: d.lid, key: d.key, payload: d.revs[0].payload, observedAt: 1, completeness: d.revs[0].completeness })));
  global.EVID.local = () => A; global.PERFREPORT = P; const get = () => Promise.resolve(store), set = o => { store = Object.assign({}, store, o); return Promise.resolve(); };
  const a = await U.refresh(get, set); assert.strictEqual(a.version, 1); assert.strictEqual(a.history.length, 1);
  const b = await U.refresh(get, set); assert.strictEqual(b.builtAt, a.builtAt, 'within 6 hours: not rebuilt');
  const c = await U.refresh(get, set, { force: true }); assert.strictEqual(c.version, 1, 'same evidence: same version'); assert.strictEqual(c.history.length, 1);
  await A.put([{ type: 'matchup', lid: LID, key: '5', payload: { week: 5, teams: { 1: { st: { p: 3 }, score: 1, opp: '2', games: { remaining: 0 } }, 2: { st: { p: 2 }, score: 0, opp: '1', games: { remaining: 0 } } } }, observedAt: 2, completeness: 'complete' }]);
  const d = await U.refresh(get, set, { force: true }); assert.strictEqual(d.version, 2); assert.strictEqual(d.history.length, 2); assert.ok(/Yahoo result changed/.test(d.history[1].reason));
  delete global.EVID.local; console.log('✓ A29 the PC rebuild keeps versions: unchanged evidence = same version, a corrected result = the next one'); })().catch(e => { console.error(e); process.exit(1); });

// ---- A30: every change in the impact register states hypothesis, baseline, window, approval and decision; versions are cohorts ----
{ assert.deepStrictEqual(P.registerProblems({ id: 'IR-1', hypothesis: 'h', metric: 'E01 evidence completeness', baseline: '9.4.0', window: 'w', version: '9.5.0', approval: 'owner', tests: 't', decision: 'pending', measurementOnly: true }), []);
  assert.ok(P.registerProblems({ id: 'IR-2', hypothesis: 'h' }).includes('missing baseline'));
  assert.ok(P.registerProblems({ id: 'IR-3', hypothesis: 'h', metric: 'P01 pickup impact', baseline: '9.4.0', window: 'w', version: '9.5.0', approval: 'o', tests: 't', decision: 'pending', measurementOnly: true }).some(p => /measurement-only/.test(p)),
    'measurement-only work cannot claim better basketball decisions');
  const r = P.leagueReport(big, { since: '9.5.0' }); assert.deepStrictEqual(Object.keys(r.versionCohorts).sort(), ['9.4.0', '9.5.0', 'unknown']);
  assert.strictEqual(r.windows.sinceVersion.P03.n, 10, 'since 9.5.0: only decisions recorded by 9.5.0 or later');
  require('../../firefox/perfregister.js').forEach(e => assert.deepStrictEqual(P.registerProblems(e), [], e.id));
  console.log('✓ A30 impact register complete, measurement-only changes kept apart, version cohorts'); }
console.log('\nt_perf_report: all passed');
// the shared review dashboard's tables come straight from the report: same numbers, one row per league / period / window
{ const X = require('../perf/review-export.js'); const rep = P.build([], { asOf: '2026-12-01', leagues: [{ lid: '1', name: 'League One' }] }); const T = X.tables(rep);
  assert.strictEqual(T.summary.length, 1); assert.strictEqual(T.summary[0].seasonCumulative, null, 'nothing scored stays blank, never 0'); assert.strictEqual(T.summary[0].interpretation, rep.leagues[0].interpretation);
  ['summary', 'periods', 'windows', 'decisions', 'metrics', 'diagnostics'].forEach(k => assert.ok(Array.isArray(T[k]), k));
  console.log('✓ review dashboard tables taken from the report as given'); }
