/* eslint-env node */
// Performance phase, Stage 7 (gate G7): benchmarks and search evidence. A23-A24 on a made-up league (tools/test/fixtures/perf_league.js).
// Run: node tools/test/t_perf_bench.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); require('../../firefox/replay.js'); const BN = require('../../firefox/bench.js');
const { row, L, build, LID } = require('./fixtures/perf_league.js');
const D = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']; const T = s => Date.parse(s);
const K1 = L(30, 5, 12, 20, 2), H = L(23, 6, 9, 18, 3), F1 = L(5, 3, 2, 4, 1), F2 = L(2, 1, 1, 3, 0);
const lu = () => [row('k1', 'Kilo One', 'PG'), row('h', 'Hal Held', 'C', { team: 'HHH' }), row('x', 'Xray Nogame', 'Util', { hasGame: false, team: 'XXX' })];
const players = { k1: ['Kilo One', 'Tk1', 'k1'], h: ['Hal Held', 'HHH', 'h'], x: ['Xray Nogame', 'XXX', 'x'], f1: ['Foxtrot One', 'F1T', 'yf1'], f2: ['Foxtrot Two', 'F2T', 'yf2'], f3: ['Foxtrot Three', 'F3T', 'yf3'], f4: ['Foxtrot Four', 'F4T', 'yf4'], f5: ['Foxtrot Five', 'F5T', 'yf5'] };
const snap = (over) => Object.assign({ lid: LID, horizon: { used: '7', readTs: T('2026-11-21T14:00:00Z') }, roster: ['h', 'k1', 'x'], protect: ['h'], pool: ['f1', 'f2', 'f3', 'f4'], players,
  evaluated: [['h', 'f1', 0.01, 'ffa', null], ['x', 'f1', 0.03, 'ffa', null], ['x', 'f2', 0.02, 'ffa', null], ['x', 'f3', 0.05, 'add', true], ['x', 'f4', 0.09, 'add', null]],
  displayed: [['f1', 'x'], ['f5', 'h']], benchmarks: { bbmTop: { add: 'f2', rule: 'highest BBM rest-of-season value free agent with games left', sameDropD: 0.02 }, yahooHot: null } }, over || {});
const cand = (key, at, p) => ({ type: 'candidates', lid: LID, key, revs: [{ observedAt: at, payload: p }] });
const own = (kind, sid, at, data) => ({ type: 'event', lid: LID, key: 'owner|' + kind + '|' + sid + '|' + at, revs: [{ observedAt: at, payload: Object.assign({ kind: 'owner-' + kind, decisionId: sid }, data) }] });
const mvF = (n, t) => ({ add: { name: n, team: t }, drop: { pid: 'x', name: 'Xray Nogame' } });
const shown = T('2026-11-22T20:00:00Z');
const base = extra => build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[3], tid: '1', rows: [] }], lineups: Object.fromEntries(['2026-11-22'].concat(D).map(d => [d, lu()])),
  stats: Object.fromEntries(D.map((d, i) => [d, Object.assign({ 'Kilo One': K1, 'Foxtrot One': F1 }, i < 3 ? { 'Hal Held': H } : {}, i < 2 ? { 'Foxtrot Two': F2 } : {})])),
  sched: { HHH: D.slice(0, 3), F1T: D, F2T: D.slice(0, 2), XXX: [], Tk1: D },
  matchups: { 5: { 1: { st: { p: 189, r: 38, fg: 75, fga: 134, to: 17 }, opp: '2', games: { remaining: 0 } }, 2: { st: { p: 200, r: 45, fg: 70, fga: 140, to: 20 }, opp: '1', games: { remaining: 0 } } } },
  extra: [cand('hash1', shown, snap()), cand('hash2', shown + 3600e3, snap({ evaluated: snap().evaluated.concat([['x', 'f2', 0.021, 'ffa', null]]) })),
    { type: 'fapool', lid: LID, key: 'ros', revs: [{ observedAt: T('2026-11-21T12:00:00Z'), payload: { adds: ['f2'] } }, { observedAt: T('2026-11-22T12:00:00Z'), payload: { adds: ['f1', 'f2'] } }] }].concat(extra || []) });

// ---- A23: same-drop benchmarks labelled; owner audits kept only when recorded before the reveal; a missing comparator is not a zero ----
{ const docs = base([own('unaided', 's1', shown - 600e3, { action: mvF('Foxtrot Two', 'F2T'), elapsedSec: 600, from: D[0], horizon: '7' }), own('reveal', 's1', shown, {}),
    own('assisted', 's1', shown + 120e3, { action: mvF('Foxtrot One', 'F1T'), elapsedSec: 120, from: D[0], horizon: '7' }),
    own('reveal', 's2', shown, {}), own('unaided', 's2', shown + 60e3, { action: mvF('Foxtrot Two', 'F2T') }), own('assisted', 's2', shown + 90e3, { action: mvF('Foxtrot One', 'F1T') }),
    own('unaided', 's3', shown, { action: mvF('Foxtrot Two', 'F2T') }), own('reveal', 's4', shown, {}), own('assisted', 's4', shown + 1, { action: mvF('Foxtrot One', 'F1T') })]);
  const S = BN.simpleBenchmarks(docs, LID);
  assert.strictEqual(BN.snapshots(docs, LID).length, 1, 'one snapshot a day per headline: the earliest, not the best');
  const bbm = S.rows.find(r => r.benchmark === 'bbmTop'), hot = S.rows.find(r => r.benchmark === 'yahooHot');
  assert.strictEqual(bbm.dropPolicy, 'same-drop-as-sixthman'); assert.strictEqual(bbm.status, 'paired');
  assert.deepStrictEqual(bbm.pairs.map(p => [p.sixthman, p.comparator, p.diff]), [[3, 2, 1]], 'Foxtrot One wins PTS, REB, FG%; Foxtrot Two only FG% and TO');
  assert.strictEqual(hot.status, 'unavailable'); assert.ok(!S.summary.yahooHot, 'a missing benchmark is never counted as a loss or a zero');
  assert.deepStrictEqual([S.summary.bbmTop.n, S.summary.bbmTop.mean, S.summary.bbmTop.blocks], [1, 1, 1]);
  const A = BN.auditPairs(docs, LID); const st = Object.fromEntries(A.rows.map(r => [r.situation, r.status]));
  assert.deepStrictEqual(st, { s1: 'paired', s2: 'excluded', s3: 'unscoreable', s4: 'unavailable' }, 'after the reveal = excluded; no reveal time = unscoreable; no unaided record = unavailable');
  assert.deepStrictEqual(A.rows.find(r => r.situation === 's1').pairs.map(p => p.diff), [1]); assert.strictEqual(A.timeSaved.medianSec, 480);
  assert.deepStrictEqual(A.summary['owner-unaided'].n, 1);
  console.log('✓ A23 same-drop benchmarks labelled, audits valid only before the reveal, missing comparators unavailable'); }

// ---- A24: expanded search gain only from confirmed rows and legal pairs; fidelity; latency bounded by reads; no deeper audit = unavailable ----
{ const docs = base(); const E = BN.searchEvidence(docs, LID);
  const e = E.expanded.rows[0]; assert.ok(Math.abs(e.base - 3) < 1e-9 && Math.abs(e.combined - 5) < 1e-9 && Math.abs(e.gain - 2) < 1e-9, 'base 3, with the confirmed extra free agent 5 (the unconfirmed 9 is left out)');
  assert.strictEqual(e.unconfirmedLeftOut, 1); assert.ok(/never the whole pool/.test(E.coverage));
  assert.deepStrictEqual([E.fidelity.audited, E.fidelity.illegal, E.fidelity.ownerFiltered, E.fidelity.stale], [2, 1, 1, 2]);
  const l = E.latency.rows.find(r => r.id === 'f1'); assert.deepStrictEqual([l.lowerH, l.upperH, l.leftCensored], [8, 32, false], 'between the bracketing reads, not an exact moment');
  assert.ok(!E.latency.rows.some(r => r.id === 'f5'), 'never seen available: no latency invented');
  assert.strictEqual(BN.searchGap(docs, LID).status, 'unavailable');
  const G = BN.searchGap(docs.concat([own('searchaudit', '', shown + 5, { snapshot: 'hash1', bestPp: 6, pages: 10, minutes: 15 })]), LID);
  assert.ok(Math.abs(G.rows[0].gapPp - 1) < 1e-9); assert.strictEqual(G.rows[0].pages, 10);
  console.log('✓ A24 expanded gain from confirmed legal rows, fidelity counted, latency bounded, deeper audit only when recorded'); }
// ---- the weekly comparison (16 Dec): Sixth Man's pick, the owner's blind pick and what they did, in the same matchup ----
{ const ros = snap({ horizon: { used: 'ros' }, evaluated: [['h', 'f1', 0.09, 'ffa', null], ['x', 'f1', 0.03, 'ffa', null], ['x', 'f2', 0.02, 'ffa', null], ['x', 'f4', 0.09, 'add', null]] });
  const one = (pre, extra, asOf) => { const docs = base([cand('hashR', shown - 60e3, ros)].concat(pre, [own('reveal', 'w1', shown, {})], extra || [])); const w = BN.weekly(docs, LID, { asOf: asOf || '2026-12-20' }); assert.strictEqual(w.length, 1); return w[0]; };
  const mine = over => [own('unaided', 'w1', shown - 30e3, Object.assign({ action: mvF('Foxtrot Two', 'F2T') }, over || {}))];
  const r = one(mine()); assert.deepStrictEqual([r.pick.add, r.pick.drop, r.week, r.from], ['Foxtrot One', 'Xray Nogame', 5, D[0]], 'the best confirmed swap that drops nobody you protect');
  assert.deepStrictEqual([r.status, r.own.add, r.vsDid, r.ownVsDid, r.vsOwn], ['scored', 'Foxtrot Two', 1, 0, 1], 'all three in one matchup: Foxtrot One wins PTS and REB and gives back TO, Foxtrot Two changes nothing; you made no move');
  const late = one(mine({ blind: false })); assert.deepStrictEqual([late.ownUsable, late.vsDid, late.vsOwn], [false, 1, null], 'a pick noted after seeing the suggestion is never compared');
  const wait = one(mine(), [], '2026-11-25'); assert.deepStrictEqual([wait.status, wait.vsDid], ['waiting', null], 'no score before the matchup ends');
  const none = one([own('unaided', 'w1', shown - 30e3, { action: null })]); assert.deepStrictEqual([none.own, none.ownVsDid], [{ none: true }, 0], 'your pick was no move, and you made none');
  console.log('✓ weekly: one matchup for all three, never compared after the reveal, never scored early'); }
console.log('\nt_perf_bench: all passed');
