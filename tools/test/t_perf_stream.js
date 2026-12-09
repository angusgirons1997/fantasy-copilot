/* eslint-env node */
// Performance phase, Stage 4 (gate G4): streaming chains. A18 on a made-up league (tools/test/fixtures/perf_league.js).
// Run: node tools/test/t_perf_stream.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); const R = require('../../firefox/replay.js');
const { row, L, build, LID } = require('./fixtures/perf_league.js');
const D = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26'];
const K1 = L(30, 5, 12, 20, 2), S1 = L(10, 2, 4, 8, 1), S2 = L(12, 3, 5, 9, 1), H = L(23, 6, 9, 18, 3);
// Hal (C/Util) dropped for Sam One on day 1; Sam One dropped for Sam Two on day 3; Sam Two sits on day 4 with a game
const lu = d => [row('k1', 'Kilo One', 'PG')].concat(d < D[2] ? [row('s1', 'Sam One', 'Util', { team: 'S1T' })] : [row('s2', 'Sam Two', d === D[3] ? 'BN' : 'Util', { team: 'S2T' })]);
const official = { p: 152, r: 27, fg: 61, fga: 105, to: 11 }, opp = { p: 170, r: 30, fg: 60, fga: 110, to: 12 };
const docs = build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[3], tid: '1', rows: [] }],
  lineups: Object.assign({ '2026-11-22': [row('k1', 'Kilo One', 'PG'), row('h', 'Hal Held', 'C', { elig: ['C', 'Util', 'BN'], team: 'HHH' })] }, Object.fromEntries(D.map(d => [d, lu(d)]))),
  stats: Object.fromEntries(D.map((d, i) => [d, Object.assign({ 'Kilo One': K1 }, i < 2 ? { 'Sam One': S1 } : { 'Sam Two': S2 }, i < 3 ? { 'Hal Held': H } : {})])),
  sched: { HHH: [D[0], D[1], D[2]], S1T: [D[0], D[1]], S2T: [D[2], D[3]] },
  matchups: { 5: { 1: { st: official, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } });
const tl = R.timeline(docs, LID); assert.strictEqual(R.reconcileWeek(tl, 5).status, 'exact');
const chain = [{ id: 'c1', add: { pid: 's1', name: 'Sam One' }, drop: { pid: 'h', name: 'Hal Held' }, effectiveDate: D[0], intent: 'stream' },
  { id: 'c2', add: { pid: 's2', name: 'Sam Two' }, drop: { pid: 's1', name: 'Sam One' }, effectiveDate: D[2], intent: 'stream' }];

// ---- A18: one baseline (Hal held all matchup), acquisitions and starts counted, bench games factual, category effect from the joint path ----
{ const c = R.evaluateChain(tl, chain, 5, { addsMax: 4, addsUsed: 2 });
  assert.strictEqual(c.status, 'complete'); assert.strictEqual(c.acquisitions, 2);
  assert.strictEqual(c.activeStartsAdded, 3, 'Sam One twice, Sam Two once'); assert.strictEqual(c.heldStarts, 3, 'Hal starts days 1-3 on the hold path');
  assert.strictEqual(c.netStarts, 0); assert.strictEqual(c.perAcquisition, 0); assert.strictEqual(c.benchAppearances, 1, 'Sam Two\'s day-4 bench game is factual, not production');
  assert.strictEqual(c.unusedAcquisitions, 2); assert.deepStrictEqual(c.intent, ['stream', 'stream']);
  // the hold path is Hal all week (p189 r38 75/134 to17), never Sam One "held" on days 3-4
  assert.deepStrictEqual([c.joint.assisted.points, c.joint.baseline.points, c.categoryEffect], [2, 3, -1]);
  assert.strictEqual(c.joint.prim.p, 69 - 32, 'hold minus chain production: 69 - (20 + 12)');
  assert.strictEqual(c.additive, false);
  console.log('✓ A18 streaming chain: one hold baseline, starts 3 vs 3, bench game factual, category effect -1'); }
// zero acquisitions: per-acquisition is undefined, never 0
{ const c = R.evaluateChain(tl, [], 5); assert.strictEqual(c.acquisitions, 0); assert.strictEqual(c.perAcquisition, null); assert.strictEqual(c.netStarts, 0);
  console.log('✓ A18 no acquisitions: no per-acquisition rate'); }
// an unfinished matchup is pending
{ const t2 = R.timeline(build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[3], tid: '1', rows: [] }], lineups: {}, matchups: { 5: { 1: { st: official, opp: '2', games: { remaining: 0 } } } }, unfinished: [5] }), LID);
  assert.strictEqual(R.evaluateChain(t2, chain, 5).status, 'pending'); console.log('✓ A18 unfinished matchup pending'); }
console.log('\nt_perf_stream: all passed');
