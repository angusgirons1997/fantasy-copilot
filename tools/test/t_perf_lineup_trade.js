/* eslint-env node */
// Performance phase, Stage 6 (gate G6): Set lineups and trades. A21-A22 on made-up leagues (tools/test/fixtures/perf_league.js).
// Run: node tools/test/t_perf_lineup_trade.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); const R = require('../../firefox/replay.js');
const { doc, row, L, build, LID } = require('./fixtures/perf_league.js');
const K1 = L(30, 5, 12, 20, 2), B1 = L(10, 2, 4, 8, 1);

// ---- A21: the press against the lineup Yahoo had before it; locks kept; out at the press vs scratched later; Yahoo's per-day answer ----
{ const D = ['2026-11-23', '2026-11-24'];
  const fin = { [D[0]]: [row('k1', 'Kilo One', 'PG'), row('b1', 'Bravo One', 'Util', { team: 'TB' }), row('z', 'Zed Out', 'BN', { team: 'TZ', inj: 'O' })],
    [D[1]]: [row('k1', 'Kilo One', 'PG'), row('b1', 'Bravo One', 'BN', { team: 'TB', elig: ['SF', 'Util', 'BN'] }), row('z', 'Zed Out', 'BN', { team: 'TZ', inj: 'O' })] };
  const before = { [D[0]]: [row('k1', 'Kilo One', 'PG', { locked: true }), row('b1', 'Bravo One', 'BN', { team: 'TB', locked: false }), row('z', 'Zed Out', 'Util', { team: 'TZ', inj: 'O', locked: false })],
    [D[1]]: [row('k1', 'Kilo One', 'PG', { locked: false }), row('b1', 'Bravo One', 'BN', { team: 'TB', locked: false }), row('z', 'Zed Out', 'BN', { team: 'TZ', inj: 'O', locked: false })] };
  const ev = id => doc('event', LID, 'lineupset|' + id, { kind: 'lineup-set', runId: String(id), days: D.map(d => ({ date: d, before: before[d] })) });
  const res = (id, results) => doc('lineupresult', LID, String(id), { results });
  const official = { p: 40, r: 7, fg: 16, fga: 28, to: 3 }, opp = { p: 50, r: 6, fg: 10, fga: 30, to: 5 };
  const docs = build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[1], tid: '1', rows: [] }], lineups: fin,
    stats: { [D[0]]: { 'Kilo One': K1, 'Bravo One': B1 }, [D[1]]: { 'Bravo One': B1 } }, sched: { TB: D, TZ: D, Tk1: D },
    matchups: { 5: { 1: { st: official, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } },
    extra: [ev(1), res(1, [{ date: D[0], ok: true, changes: 2 }, { date: D[1], ok: true, changes: 0 }]),
      doc('event', LID, 'lineupset|2', { kind: 'lineup-set', runId: '2', days: [{ date: D[1], before: before[D[1]] }] }), res(2, [{ date: D[1], ok: false, msg: 'Yahoo now lists Kilo One as out. Review the updated lineup.' }]),
      doc('event', LID, 'lineupset|3', { kind: 'lineup-set', runId: '3', days: [{ date: D[1], before: before[D[1]] }] })] });
  const tl = R.timeline(docs, LID); assert.strictEqual(R.reconcileWeek(tl, 5).status, 'exact');
  const x = R.lineupExecution(docs, LID);
  assert.deepStrictEqual([x.runs, x.attemptedDays, x.verifiedDays, x.failedDays, x.unverifiedDays], [3, 4, 2, 1, 1], 'a run with no stored answer is unverified, not done');
  assert.strictEqual(x.failures[0].reason, 'stale-out-tag'); assert.strictEqual(x.rate, 0.5);
  const e = R.lineupEffect(tl, docs.find(d => d.key === 'lineupset|1').revs[0].payload, 5, docs.find(d => d.type === 'lineupresult' && d.key === '1').revs[0].payload);
  assert.strictEqual(e.starts.removed, 1, 'Bravo One started by the press'); assert.strictEqual(e.starts.inserted, 0, 'Zed Out back in his pre-press Util spot, out: no production'); assert.ok(e.log[0].inserted.some(t => /Zed Out out at decision/.test(t)));
  assert.ok(!e.log.some(l => /Kilo One/.test(JSON.stringify(l))), 'a player locked at the press is never part of its change');
  assert.deepStrictEqual(e.outTaggedAtSet, [D[0] + ' Zed Out'], 'out on Yahoo when pressed');
  assert.deepStrictEqual(e.laterScratches, [D[1] + ' Kilo One'], 'did not play after the press: a later scratch, not a press error');
  assert.strictEqual(e.alternative, 'lineup before the Set press'); assert.strictEqual(e.verification, 'yahoo-per-day-results');
  assert.strictEqual(e.prim.p, -10, 'the alternative loses Bravo One\'s 10 points');
  // a day Yahoo refused is not credited to the press
  const e2 = R.lineupEffect(tl, { days: before[D[0]] ? [{ date: D[0], before: before[D[0]] }] : [] }, 5, { results: [{ date: D[0], ok: false, msg: 'refused' }] });
  assert.strictEqual(e2.starts.removed, 0);
  const st = R.lineupStats(tl, 5); assert.strictEqual(st.credited, 2); assert.strictEqual(st.days, 2);
  console.log('✓ A21 press vs pre-press lineup, locks kept, out-at-press vs later scratch, verification tracked'); }

// ---- A22: an unequal trade: scored only with its required drop linked; checkpoints; a later move ends the window ----
{ const D = Array.from({ length: 8 }, (_, i) => R.addDay('2026-11-23', i)); const G = L(20, 4, 8, 16, 2), T1 = L(10, 2, 4, 8, 1);
  const pre = [row('k1', 'Kilo One', 'PG'), row('g', 'Golf Given', 'C', { elig: ['C', 'Util', 'BN'], team: 'GGG' }), row('dd', 'Delta Drop', 'BN', { team: 'DDD' })];
  const lu = d => [row('k1', 'Kilo One', 'PG'), row('t2', 'Tango Two', 'BN', { team: 'T2T', hasGame: false })].concat(d < D[4] ? [row('t1', 'Tango One', 'Util', { team: 'T1T' })] : []);
  const official = { p: 30 * 7 + 40, r: 35 + 8, fg: 84 + 16, fga: 140 + 32, to: 14 + 4 }, opp = { p: 260, r: 40, fg: 90, fga: 180, to: 20 };
  const docs = build({ rosters: [{ date: D[0], week: 5, weekStart: D[0], weekEnd: D[6], tid: '1', rows: [] }],
    lineups: Object.assign({ '2026-11-22': pre }, Object.fromEntries(D.map(d => [d, lu(d)]))),
    stats: Object.fromEntries(D.map((d, i) => [d, Object.assign({ 'Kilo One': K1 }, i < 4 ? { 'Tango One': T1, 'Golf Given': G } : {})])),
    sched: { GGG: D.slice(0, 4), T1T: D.slice(0, 4), DDD: [], T2T: [] }, matchups: { 5: { 1: { st: official, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } });
  docs.filter(d => d.type === 'lineup' && d.key >= D[4]).forEach(d => { d.revs[0].payload.empty = ['Util']; });
  const tl = R.timeline(docs, LID); assert.strictEqual(R.reconcileWeek(tl, 5).status, 'exact');
  const deal = { give: [{ pid: 'g', name: 'Golf Given' }], get: [{ pid: 't1', name: 'Tango One' }, { pid: 't2', name: 'Tango Two' }], effectiveDate: D[0] };
  const inc = R.evaluateTrade(tl, deal); assert.strictEqual(inc.status, 'pending', 'two for one with no linked drop: incomplete, never scored'); assert.ok(/required drop/.test(inc.reason));
  const t = R.evaluateTrade(tl, Object.assign({}, deal, { linkedDrops: [{ pid: 'dd', name: 'Delta Drop' }] }));
  assert.strictEqual(t.status, 'complete-to-date'); assert.strictEqual(t.checkpoints[7].window.to, D[3], 'Tango One dropped on day 5: the window ends the day before');
  assert.strictEqual(t.checkpoints[7].truncated, true); assert.strictEqual(t.checkpoints[7].production.p, 40, 'holding Golf: +10 a day for 4 days');
  assert.strictEqual(t.checkpoints[14].status, 'pending'); assert.strictEqual(t.checkpoints[28].status, 'pending');
  assert.strictEqual(t.weeks.length, 1); assert.strictEqual(t.longHorizonVerdict, 'none before the rest of the season is observed');
  assert.strictEqual(R.evaluateTrade(tl, Object.assign({}, deal, { linkedDrops: [{ pid: 'zz', name: 'Nobody Known' }] })).status, 'unscoreable');
  assert.strictEqual(R.evaluateTrade(tl, Object.assign({}, deal, { effectiveDate: null, linkedDrops: [{ pid: 'dd', name: 'Delta Drop' }] })).reason, 'effective-date-unknown');
  // proposed, received and executed kept apart; rejections not invented
  const led = R.tradeLedger(docs.concat([doc('offer', LID, 'o1', { dir: 'out' }), doc('offer', LID, 'o2', { dir: 'in' }), doc('trade', LID, 'x', { tids: ['1', '4'] }), doc('trade', LID, 'y', { tids: ['3', '4'] })]), LID, '1');
  assert.deepStrictEqual([led.proposedOpen, led.receivedOpen, led.executed], [1, 1, 1]); assert.ok(/unavailable/.test(led.rejected));
  console.log('✓ A22 unequal trade scored only with its drop linked, truncated at a later move, long horizons pending'); }
console.log('\nt_perf_lineup_trade: all passed');
