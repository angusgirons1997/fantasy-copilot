/* eslint-env node */
// Performance phase, Stage 3 (gate G3): the pickup replay. A08-A17 on made-up leagues (tools/test/fixtures/perf_league.js).
// Run: node tools/test/t_perf_replay.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); const R = require('../../firefox/replay.js');
const { row, L, build, LID } = require('./fixtures/perf_league.js');
const D = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']; // a four-day (short) matchup period: never assumed Monday-Sunday
const W5 = { date: D[0], week: 5, weekStart: D[0], weekEnd: D[3], tid: '1', rows: [] };
// K1 starts every day; A (added) starts days 1-2 then sits on the bench with games days 3-4; X holds a Util spot with no game; Hal was
// dropped for A (last seen on the roster the day before, eligible C/Util, team HHH, which plays days 1-3)
const K1 = L(30, 5, 12, 20, 2), A = L(20, 4, 8, 16, 1), H = L(23, 6, 9, 18, 3);
const lineup = d => [row('k1', 'Kilo One', 'PG'), row('a', 'Alpha Add', d < D[2] ? 'Util' : 'BN', { team: 'AAA' }), row('x', 'Xray Nogame', 'Util', { hasGame: false }),
  row('il', 'India Injured', 'IL', { inj: 'INJ', hasGame: true }), row('bn', 'Bench Nogame', 'BN', { hasGame: false })];
const pre = { '2026-11-22': [row('k1', 'Kilo One', 'PG'), row('h', 'Hal Held', 'C', { elig: ['C', 'Util', 'BN'], team: 'HHH' })] };
const stats = Object.fromEntries(D.map((d, i) => [d, Object.assign({ 'Kilo One': K1, 'Alpha Add': A, 'India Injured': L(15, 3, 5, 9, 1) }, i < 3 ? { 'Hal Held': H } : {})]));
const official = { p: 160, r: 28, fg: 64, fga: 112, 'fg%': 0.571, to: 10 };
const opp = { p: 170, r: 30, fg: 60, fga: 110, 'fg%': 0.545, to: 12 };
const sched = { HHH: [D[0], D[1], D[2]], AAA: D, Tk1: D };
const base = o => build(Object.assign({ rosters: [W5], lineups: Object.assign({}, pre, Object.fromEntries(D.map(d => [d, lineup(d)]))), stats, sched,
  matchups: { 5: { 1: { st: official, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } }, o || {}));
const dec = { id: 'd1', add: { pid: 'a', name: 'Alpha Add' }, drop: { pid: 'h', name: 'Hal Held' }, effectiveDate: D[0], horizon: 'ros' };

// ---- A08: the actual path rebuilt from final lineups reconciles exactly with Yahoo's totals (bench, IL and no-game players excluded) ----
{ const tl = R.timeline(base(), LID); const rec = R.reconcileWeek(tl, 5); assert.strictEqual(rec.status, 'exact', JSON.stringify(rec)); assert.deepStrictEqual(rec.checked.sort(), ['fg', 'fga', 'p', 'r', 'to']);
  assert.strictEqual(tl.weekDates[5].end, D[3], 'the official four-day period');
  const bad = R.timeline(base({ matchups: { 5: { 1: { st: Object.assign({}, official, { p: 161 }), opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } }), LID);
  assert.strictEqual(R.reconcileWeek(bad, 5).status, 'mismatch'); const e = R.evaluatePickup(bad, dec);
  assert.notStrictEqual(e.weeks[0].status, 'complete', 'mismatched totals are excluded from the primary cohort'); assert.ok(e.weeks[0].reasons.includes('actual-path-mismatch'));
  console.log('✓ A08 final lineups reconcile exactly; a mismatch is excluded from primary'); }

// ---- A09: 4 NBA games but 2 active starts (40 points) vs 3 held starts (69): -29 points, not +11 ----
{ const tl = R.timeline(base(), LID); const e = R.evaluatePickup(tl, dec); const w = e.weeks[0];
  assert.strictEqual(e.status, 'complete'); assert.strictEqual(w.prim.p, 29, 'held path +29 points relative to assisted (69 - 40)');
  assert.strictEqual(w.starts.removed, 2); assert.strictEqual(w.starts.inserted, 3, 'Hal starts 3 times: two freed spots and the no-game Util spot');
  assert.strictEqual(w.bench.removed, 2, 'Alpha\'s two bench games are factual, not production');
  // assisted 160 vs 170 L, 28 vs 30 L, .571 vs .545 W, 10 vs 12 W = 2 points; hold 189 W, 38 W, 75/134=.560 W, 17 L = 3 points
  assert.deepStrictEqual([w.assisted.points, w.baseline.points, w.delta], [2, 3, -1]);
  assert.deepStrictEqual(w.flips.map(f => f.cat).sort(), ['p', 'r', 'to']);
  console.log('✓ A09 active starts only: -29 points, delta -1 category point'); }

// ---- A10: shooting from makes/attempts, lower turnovers win, ties and zero attempts ----
{ const st = R.withDelta({ fg: 40, fga: 80, 'fg%': 0.5 }, { fg: -4 + 8, fga: -10 + 12 }); assert.strictEqual(R.catValue(st, 'fg%'), 44 / 82);
  assert.notStrictEqual(R.catValue(st, 'fg%'), (0.5 + 8 / 12) / 2, 'not an average of percentages');
  const s1 = R.score({ to: 70 }, { to: 72 }, ['to']), s0 = R.score({ to: 73 }, { to: 72 }, ['to']); assert.strictEqual(s1.points - s0.points, 1, 'assisted 70, hold 73, opponent 72: +1');
  assert.strictEqual(R.score({ p: 5 }, { p: 5 }, ['p']).points, 0.5, 'a tie is half a point'); assert.strictEqual(R.score({ p: 5 }, { p: 5 }, ['p']).t, 1);
  const z = R.score({ fg: 0, fga: 0 }, { fg: 1, fga: 2 }, ['fg%']); assert.strictEqual(z.complete, false); assert.ok(/zero-attempts-rule-unverified/.test(z.unscoreable[0]), 'no-attempt rule not invented');
  const sens = R.score({ fg: 5001, fga: 10000 }, { fg: 5003, fga: 10000 }, ['fg%']); assert.strictEqual(sens.per['fg%'].sensitive, true, 'a result 3-decimal rounding would change is flagged');
  console.log('✓ A10 makes/attempts, turnovers, ties, zero attempts, rounding flagged'); }

// ---- A11: punted categories still count; an unknown custom category blocks the full result; missing results are not "no game" ----
{ const tl = R.timeline(base({ extra: [] }), LID, { rules: { cats: 'Points Scored (PTS), Total Rebounds (REB), Mystery Stat (MYS)' } });
  assert.deepStrictEqual(tl.unsupported, ['MYS']); const e = R.evaluatePickup(tl, dec); assert.strictEqual(e.weeks[0].status, 'partial'); assert.ok(e.weeks[0].reasons.some(r => /MYS/.test(r)));
  const t2 = R.timeline(base({ extra: [require('./fixtures/perf_league.js').doc('ownersettings', LID, 'sset', { punt: ['to', 'r'] })] }), LID);
  assert.deepStrictEqual(t2.cats, ['fg%', 'p', 'r', 'to'], 'punted categories are still scored (Yahoo scores them)');
  const s3 = Object.assign({}, stats); delete s3[D[1]]; const t3 = R.timeline(base({ stats: s3 }), LID);
  assert.strictEqual(R.reconcileWeek(t3, 5).status, 'incomplete', 'a day without results is missing, not zero'); assert.notStrictEqual(R.evaluatePickup(t3, dec).status, 'complete');
  // double-doubles only from a one-game line
  const dd = R.lineOf(R.dayIndex({ 'Big Man': [1, 12, 0, 11, 2, 0, 0, 5, 9, 2, 2, 1] }), 'Big Man'); assert.strictEqual(dd.line['2d'], 1);
  console.log('✓ A11 punts count, unknown category blocks the full result, missing results stay missing'); }

// ---- A12: a Friday add effective Saturday: no Friday credit; the official period, not Monday-Sunday ----
{ const F = ['2026-12-04', '2026-12-05', '2026-12-06']; const lu = d => [row('k1', 'Kilo One', 'PG'), row('x', 'Xray Nogame', 'Util', { hasGame: false })].concat(d >= F[1] ? [row('a', 'Alpha Add', 'SF', { team: 'AAA' })] : [row('h', 'Hal Held', 'SF', { team: 'HHH' })]);
  const st = Object.fromEntries(F.map(d => [d, { 'Kilo One': K1, 'Alpha Add': A, 'Hal Held': H }]));
  const off = { p: 30 * 3 + 23 + 40, r: 15 + 6 + 8, fg: 36 + 9 + 16, fga: 60 + 18 + 32, to: 6 + 3 + 2 };
  const tl = R.timeline(build({ rosters: [{ date: F[0], week: 7, weekStart: '2026-12-01', weekEnd: F[2], tid: '1', rows: [] }], lineups: Object.fromEntries(F.map(d => [d, lu(d)]).concat([['2026-12-01', lu(F[0])], ['2026-12-02', lu(F[0])], ['2026-12-03', lu(F[0])]])),
    stats: Object.assign({ '2026-12-01': {}, '2026-12-02': {}, '2026-12-03': {} }, st), sched: { HHH: F, AAA: F },
    matchups: { 7: { 1: { st: off, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } }), LID);
  const e = R.evaluatePickup(tl, { add: { pid: 'a', name: 'Alpha Add' }, drop: { pid: 'h', name: 'Hal Held' }, effectiveDate: F[1] });
  assert.deepStrictEqual(e.weeks[0].window, { from: F[1], to: F[2] }, 'Saturday to the official end'); assert.strictEqual(e.weeks[0].starts.removed, 2, 'no Friday credit');
  assert.strictEqual(R.reconcileWeek(tl, 7).status, 'exact', 'six-day period reconciles');
  console.log('✓ A12 Friday add effective Saturday, official six-day period'); }

// ---- A13: the alternative lineup never looks at the box score; eligibility decides ----
{ const t1 = R.timeline(base(), LID); const s2 = JSON.parse(JSON.stringify(stats)); s2[D[0]]['Hal Held'] = L(0, 0, 0, 1, 0); s2[D[2]]['Hal Held'] = L(50, 9, 20, 25, 0);
  const t2 = R.timeline(base({ stats: s2 }), LID); const a = R.substitute(t1, [{ pid: 'a', name: 'Alpha Add', from: D[0], to: D[3] }], [Object.assign(R.knownBefore(t1, { pid: 'h', name: 'Hal Held' }, D[0]), { from: D[0], to: D[3] })]);
  const b = R.substitute(t2, [{ pid: 'a', name: 'Alpha Add', from: D[0], to: D[3] }], [Object.assign(R.knownBefore(t2, { pid: 'h', name: 'Hal Held' }, D[0]), { from: D[0], to: D[3] })]);
  assert.deepStrictEqual(a.log, b.log, 'same spots whatever the realised outcomes'); assert.notDeepStrictEqual(a.delta, b.delta);
  // a C-only player cannot take a PG spot: with no eligible spot he sits
  const t3 = R.timeline(base({ lineups: Object.assign({}, { '2026-11-22': [row('h', 'Hal Held', 'C', { elig: ['C', 'BN'], team: 'HHH' })] }, Object.fromEntries(D.map(d => [d, lineup(d)]))) }), LID);
  const c = R.evaluatePickup(t3, dec); assert.strictEqual(c.weeks[0].starts.inserted, 0, 'not eligible for the Util spots'); assert.strictEqual(c.weeks[0].bench.inserted, 3);
  // out at decision time: never started
  const t4 = R.timeline(base({ lineups: Object.assign({}, { '2026-11-22': [row('h', 'Hal Held', 'C', { elig: ['C', 'Util'], team: 'HHH', inj: 'O' })] }, Object.fromEntries(D.map(d => [d, lineup(d)]))) }), LID);
  assert.strictEqual(R.evaluatePickup(t4, dec).weeks[0].starts.inserted, 0, 'tagged out when dropped: not started');
  console.log('✓ A13 no hindsight, eligibility and decision-time injury respected'); }

// ---- A14: a later move involving either player ends the window (never an illegal alternative) ----
{ const lu2 = Object.fromEntries(D.map(d => [d, d >= D[2] ? lineup(d).filter(r => r.pid !== 'a') : lineup(d)]));
  const st2 = JSON.parse(JSON.stringify(stats)); const off2 = Object.assign({}, official);
  const tl = R.timeline(base({ lineups: Object.assign({}, pre, lu2), stats: st2, matchups: { 5: { 1: { st: off2, opp: '2', games: { remaining: 0 } }, 2: { st: opp, opp: '1', games: { remaining: 0 } } } } }), LID);
  const e = R.evaluatePickup(tl, dec); assert.strictEqual(e.window.truncatedAt, D[2]); assert.strictEqual(e.window.to, D[1], 'ends the day before Alpha left the roster');
  const lu3 = Object.fromEntries(D.map(d => [d, d === D[3] ? lineup(d).concat([row('h', 'Hal Held', 'BN', { team: 'HHH' })]) : lineup(d)]));
  const e3 = R.evaluatePickup(R.timeline(base({ lineups: Object.assign({}, pre, lu3) }), LID), dec); assert.strictEqual(e3.window.to, D[2], 'Hal re-added: window ends before');
  console.log('✓ A14 later conflicting move truncates the window'); }

// ---- A15: an open-spot add is compared with the empty spot; missing facts = unavailable ----
{ const tl = R.timeline(base(), LID); const e = R.evaluatePickup(tl, { add: { pid: 'a', name: 'Alpha Add' }, drop: null, effectiveDate: D[0] });
  assert.strictEqual(e.weeks[0].prim.p, -40, 'empty spot: just Alpha\'s active points out'); assert.strictEqual(e.weeks[0].starts.inserted, 0, 'no fictitious drop');
  const u = R.evaluatePickup(tl, { add: { pid: 'a', name: 'Alpha Add' }, drop: { pid: 'zz', name: 'Zulu Unknown' }, effectiveDate: D[0] });
  assert.strictEqual(u.status, 'unscoreable'); assert.strictEqual(u.reason, 'dropped-player-facts-unknown');
  assert.strictEqual(R.evaluatePickup(tl, { add: { pid: 'a', name: 'Alpha Add' }, drop: null }).reason, 'effective-date-unknown');
  console.log('✓ A15 open spot vs empty spot, missing alternative unavailable'); }

// ---- A16: horizons are distinct windows; an unfinished matchup is pending, never zero; suggestion pairs share the dates ----
{ const tl = R.timeline(base(), LID); const e7 = R.evaluatePickup(tl, Object.assign({}, dec, { horizon: '7' })), e2 = R.evaluatePickup(tl, Object.assign({}, dec, { horizon: '14' }));
  assert.strictEqual(e7.window.to, '2026-11-29'); assert.strictEqual(e2.window.to, '2026-12-06'); assert.strictEqual(R.evaluatePickup(tl, dec).window.to, null, 'rest of season: open');
  const tu = R.timeline(base({ unfinished: [5] }), LID); const p = R.evaluatePickup(tu, dec); assert.strictEqual(p.status, 'pending'); assert.strictEqual(p.weeks.length, 0); assert.deepStrictEqual(p.pending.map(x => x.week), [5]);
  const s = R.evaluateSuggestion(tl, { add: { name: 'Hal Held', team: 'HHH' }, drop: { pid: 'x', name: 'Xray Nogame' }, from: D[0], horizon: '7' });
  assert.deepStrictEqual(s.weeks[0].window, { from: D[0], to: D[3] }, 'both sides of a suggestion use the same dates'); assert.strictEqual(s.estimand, 'B-hypothetical-suggestion');
  assert.ok(s.assumptions.some(a => /Util only/.test(a)));
  assert.strictEqual(s.weeks[0].prim.p, 69 + 20, 'adds, never subtracts: Hal\'s 69 in the freed Util spot, and on day 4 (no Hal game) the fill starts Alpha, the one benched player with a game');
  assert.strictEqual(s.weeks[0].delta, s.weeks[0].suggestion.points - s.weeks[0].actual.points); assert.strictEqual(s.weeks[0].actual.points, 2);
  console.log('✓ A16 horizons distinct, pending not zero, paired dates'); }

// ---- A17: two pickups that each flip rebounds: together it is one flip; isolated effects are labelled non-additive ----
{ const E = ['2026-11-23']; const b1 = L(5, 3, 2, 4, 0), b2 = L(5, 3, 2, 4, 0), k = L(30, 25, 12, 20, 2);
  const lu = [row('k1', 'Kilo One', 'PG'), row('b1', 'Bravo One', 'SF', { team: 'B1' }), row('b2', 'Bravo Two', 'PF', { team: 'B2' })];
  const prev = [row('k1', 'Kilo One', 'PG'), row('y1', 'Yank One', 'SF', { team: 'Y1' }), row('y2', 'Yank Two', 'PF', { team: 'Y2' })];
  const off = { p: 40, r: 31, fg: 16, fga: 28, to: 2 }, op = { p: 50, r: 30, fg: 10, fga: 30, to: 5 };
  const tl = R.timeline(build({ rosters: [{ date: E[0], week: 5, weekStart: E[0], weekEnd: E[0], tid: '1', rows: [] }], lineups: { '2026-11-22': prev, [E[0]]: lu },
    stats: { [E[0]]: { 'Kilo One': k, 'Bravo One': b1, 'Bravo Two': b2 } }, sched: { Y1: [], Y2: [] }, matchups: { 5: { 1: { st: off, opp: '2', games: { remaining: 0 } }, 2: { st: op, opp: '1', games: { remaining: 0 } } } } }), LID);
  const d1 = { id: 'one', add: { pid: 'b1', name: 'Bravo One' }, drop: { pid: 'y1', name: 'Yank One' }, effectiveDate: E[0] }, d2 = { id: 'two', add: { pid: 'b2', name: 'Bravo Two' }, drop: { pid: 'y2', name: 'Yank Two' }, effectiveDate: E[0] };
  const j = R.evaluateJoint(tl, [d1, d2], 5);
  assert.deepStrictEqual(j.isolated.map(x => x.delta), [1, 1], 'each alone flips rebounds'); assert.strictEqual(j.joint.delta, 1, 'together: one rebounds point, not two');
  assert.strictEqual(j.additive, false); assert.deepStrictEqual(j.joint.flips.map(f => f.cat), ['r']);
  // CR-003 (10 Dec): every confirmed transaction is included or excluded with a reason; one listed in the matchup with no known
  // effective date keeps the joint replay from being complete (it was silently left out before)
  const d3 = { id: 'three', add: { pid: 'q3', name: 'Quebec Three' }, drop: null, effectiveDate: null, listed: E[0] };
  const j2 = R.evaluateJoint(tl, [d1, d2, d3], 5);
  assert.strictEqual(j2.joint.status, 'incomplete', 'a confirmed move with an unknown date blocks a complete joint replay');
  assert.ok(j2.joint.reasons.some(r => /confirmed-transaction-not-replayed:three:effective-date-unknown/.test(r)));
  assert.deepStrictEqual([j2.coverage.confirmed, j2.coverage.included], [3, 2]); assert.deepStrictEqual(j2.coverage.ids.included.concat(j2.coverage.ids.excluded).sort(), ['one', 'three', 'two']);
  const d4 = { id: 'old', add: { pid: 'q4', name: 'Quebec Four' }, drop: null, effectiveDate: null, listed: '2026-11-01' }, d5 = { id: 'late', add: { pid: 'q5', name: 'Quebec Five' }, drop: null, effectiveDate: '2026-12-30', listed: '2026-12-29' };
  const j3 = R.evaluateJoint(tl, [d1, d2, d4, d5], 5);
  assert.strictEqual(j3.joint.status, 'complete', 'a move listed weeks before, or effective after, does not block'); assert.strictEqual(j3.joint.delta, 1);
  assert.deepStrictEqual(j3.coverage.excluded.map(x => [x.id, x.reason, x.blocks]), [['old', 'effective-date-unknown', false], ['late', 'effective-after-matchup', false]]);
  console.log('✓ CR-003 every confirmed transaction accounted for (included, or excluded with a reason); an undated one in the matchup blocks completeness');
  console.log('✓ A17 overlapping flips counted once jointly, isolated effects non-additive'); }
console.log('\nt_perf_replay: all passed');
