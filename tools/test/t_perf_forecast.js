/* eslint-env node */
// Performance phase, Stage 5 (gate G5): Matchup Monster's own forecasts against Yahoo's results. A19-A20 on a made-up league.
// Run: node tools/test/t_perf_forecast.js
const assert = require('assert');
global.window = global; require('../../firefox/names.js'); require('../../firefox/replay.js'); const F = require('../../firefox/forecast.js');
const { build, LID } = require('./fixtures/perf_league.js');
const D0 = '2026-11-23', D3 = '2026-11-26'; const start = F.nyMidnight(D0), H = 3600e3;
const me = { p: 160, r: 28, fg: 64, fga: 112, to: 10 }, op = { p: 170, r: 30, fg: 60, fga: 110, to: 12 }; // me: PTS L, REB L, FG% W, TO W
const sides = [['Kilo One', 'Alpha Add'], ['Opp One', 'Opp Two']];
const rev = (at, W, o) => ({ observedAt: at, hash: 'h' + at, payload: Object.assign({ start: D0, end: D3, t1: { id: 'b9' }, t2: { id: 'b3' }, yahoo: { t1: '1', t2: '2' }, cats: Object.keys(W), bbmWin: W, sides, planned: null }, o || {}) });
const league = (revs, o) => build(Object.assign({ rosters: [{ date: D0, week: 5, weekStart: D0, weekEnd: D3, tid: '1', rows: [] }],
  matchups: { 5: { 1: { st: me, opp: '2', games: { remaining: 0 } }, 2: { st: op, opp: '1', games: { remaining: 0 } } } },
  extra: [{ type: 'mmforecast', lid: LID, key: D0, revs }] }, o || {}));

// ---- A19: Brier arithmetic, strict start cutoff, probability scale, ties not invented ----
{ assert.ok(Math.abs(F.brier([{ p: 0.7, y: 1, result: 'W', week: 1 }]).brier - 0.09) < 1e-12, '0.7 and a win: .09');
  assert.ok(Math.abs(F.brier([{ p: 0.7, y: 0, result: 'L', week: 1 }]).brier - 0.49) < 1e-12, '0.7 and a loss: .49');
  assert.strictEqual(F.brier([]).brier, null, 'nothing scored: no number'); assert.strictEqual(F.BASELINE, 0.25);
  const pre = { p: 0.7, r: 0.7, to: 0.3, 'fg%': 0.5 }, late = { p: 0.05, r: 0.1, to: 0.9, 'fg%': 0.9 };
  const E = F.evaluate(league([rev(start - 2 * H, { p: 0.4, r: 0.4, to: 0.4, 'fg%': 0.4 }), rev(start - H, pre), rev(start + 0, late), rev(start + 20 * H, late)]), LID);
  const c = E.cohorts['pre-matchup']; assert.strictEqual(c.n, 4); assert.strictEqual(c.blocks, 1);
  assert.ok(Math.abs(c.brier - (0.49 * 3 + 0.25) / 4) < 1e-12, 'the last reading before midnight New York time, never one at or after the start');
  assert.strictEqual(c.better, false, 'worse than the 0.25 baseline here, and said so');
  assert.deepStrictEqual(E.observations.filter(o => o.cohort === 'pre-matchup').map(o => o.p).sort(), [0.3, 0.5, 0.7, 0.7], 'native probabilities exactly as given');
  assert.ok(E.cohorts['in-progress-day-1'], 'the reading at the start is the first in-progress snapshot, its own cohort'); assert.strictEqual(E.cohorts['in-progress-day-1'].n, 4);
  assert.strictEqual(c.bins[7].n, 2); assert.strictEqual(c.bins[7].observed, 0); assert.strictEqual(c.bins[3].n, 1);
  // only readings after the start: no pre-matchup cohort, nothing borrowed
  const P = F.evaluate(league([rev(start + 2 * H, pre)]), LID); assert.ok(!P.cohorts['pre-matchup']); assert.strictEqual(P.weeks[0].noPreMatchupSnapshot, true);
  // a percent where a probability belongs: refused, never divided by 100
  const U = F.evaluate(league([rev(start - H, { p: 70, r: 0.7 })]), LID); assert.ok(!U.cohorts['pre-matchup']); assert.strictEqual(U.weeks[0].skipped[0].reason, 'probability-scale-invalid');
  // a tie: counted, not scored as a win or a loss
  const T = F.evaluate(league([rev(start - H, { p: 0.6, r: 0.6 })], { matchups: { 5: { 1: { st: Object.assign({}, me, { p: 170 }), opp: '2', games: { remaining: 0 } }, 2: { st: op, opp: '1', games: { remaining: 0 } } } } }), LID);
  assert.strictEqual(T.cohorts['pre-matchup'].ties, 1); assert.strictEqual(T.cohorts['pre-matchup'].n, 1); assert.ok(/not verified/.test(T.cohorts['pre-matchup'].tieHandling));
  assert.ok(/unavailable/.test(T.cohorts['pre-matchup'].expectedVsObservedPoints));
  // an unfinished matchup is pending; dates that match no Yahoo matchup are excluded with the reason
  assert.deepStrictEqual(F.evaluate(league([rev(start - H, pre)], { unfinished: [5] }), LID).pending, [D0]);
  const X = F.evaluate(league([{ observedAt: start - H, payload: Object.assign(rev(0, pre).payload, { start: '2026-11-24' }) }]), LID); assert.strictEqual(X.excluded[0].reason, 'matchup-dates-unmatched');
  // the opponent must be the one Yahoo paired
  const O = F.evaluate(league([rev(start - H, pre, { yahoo: { t1: '1', t2: '3' } })], { matchups: { 5: { 1: { st: me, opp: '2', games: { remaining: 0 } }, 3: { st: op, opp: '4', games: { remaining: 0 } } } } }), LID);
  assert.strictEqual(O.excluded[0].reason, 'opponent-mismatch');
  console.log('✓ A19 Brier .09/.49, strict start cutoff, scale checked, ties not invented, pending and mismatches excluded'); }

// ---- A20: stability only across compatible repeated readings ----
{ const r = (h, p, o) => rev(start - (48 - h) * H, { p }, o);
  const revs = [r(0, 0.6), r(2, 0.65), r(4, 0.7, { sides: [['Kilo One', 'New Guy'], sides[1]] }), r(6, 0.72, { sides: [['Kilo One', 'New Guy'], sides[1]], planned: { ts: 1, changed: 3 } }),
    r(8, 0.72, { sides: [['Kilo One', 'New Guy'], sides[1]], planned: { ts: 1, changed: 3 }, settings: { punt: ['to'] } }), rev(start + H, { p: 0.9 }, { sides: [['Kilo One', 'New Guy'], sides[1]], planned: { ts: 1, changed: 3 }, settings: { punt: ['to'] } })];
  const S = F.evaluate(league(revs), LID).stability;
  assert.strictEqual(S.n, 1, 'one compatible pair'); assert.ok(Math.abs(S.pairs[0].change - 0.05) < 1e-12); assert.strictEqual(S.pairs[0].hours, 2);
  assert.deepStrictEqual(S.excluded, { 'roster-changed': 1, 'planned-lineup-state-differs': 1, 'settings-differ': 1, 'in-progress': 1 });
  assert.strictEqual(S.settingsUnrecorded, 1, 'Basketball Monster settings not recorded: counted, not assumed equal'); assert.ok(/not a forecast error/.test(S.note));
  console.log('✓ A20 stability from compatible readings only (roster, planned lineup, settings, started excluded)'); }
console.log('\nt_perf_forecast: all passed');
