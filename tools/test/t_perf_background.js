// Background decision snapshots (owner, 10 Dec 2026: "move to background"): after a sync, what Find Free Agents tested is recorded
// from the stored lists with no page open. It is an 'evaluated' record, never a 'displayed' one, so it is never counted as exposure.
// Run: node tools/test/t_perf_background.js
'use strict';
const assert = require('assert'); global.window = global;
require('../../firefox/names.js'); const EVID = require('../../firefox/evidence.js'); const J = require('../../firefox/journal.js');
const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const { store } = fakeLeague(); const AR = EVID.Archive(EVID.memAdapter(), { appVersion: 'test' }); let clock = Date.parse('2026-11-23T15:00:00Z'); J.bind(AR, () => clock);
  const F = store['bbmfa:1']; const pairs = Object.values(F.by).reduce((n, r) => n + r.filter(x => Number.isFinite(x.d)).length, 0);
  await J.onBackground(store, '1'); await J.flush();
  let docs = await AR.all(); const cands = docs.filter(d => d.type === 'candidates'); const ev = docs.filter(d => d.type === 'event');
  assert.strictEqual(cands.length, 1, 'one snapshot'); const s = cands[0].revs[0].payload;
  assert.strictEqual(s.surfaceKind, 'pickup-background'); assert.ok(s.evaluated.length > 0 && s.evaluated.length <= pairs, 'every tested pair, from the stored list');
  assert.deepStrictEqual(s.displayed, [], 'nothing claimed as shown'); assert.ok(s.coverage.incomplete.includes('pool-from-league-rosters'));
  assert.ok(s.roster.length >= Object.keys(F.by).length, 'your roster'); assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].revs[0].payload.kind, 'evaluated');
  assert.strictEqual(J.exposures(docs), 0, 'never counted as exposure');
  console.log('✓ a background snapshot records every tested pair, shows nothing as displayed, and is not an exposure');
  clock += 9 * 60e3; await J.onBackground(store, '1'); await J.flush(); docs = await AR.all();
  assert.strictEqual(docs.filter(d => d.type === 'candidates').length, 1, 'an unchanged list is the same snapshot');
  const s2 = JSON.parse(JSON.stringify(store)); Object.values(s2['bbmfa:1'].by)[0][0].d += 0.001; clock += 9 * 60e3; await J.onBackground(s2, '1'); await J.flush();
  assert.strictEqual((await AR.all()).filter(d => d.type === 'candidates').length, 2, 'a changed native number is a new snapshot');
  console.log('✓ the same list every sync is one snapshot; a changed Basketball Monster number makes a new one');
  assert.strictEqual(J.onBackground({}, '1'), null, 'no Find Free Agents list: nothing recorded');
  J.bind({ put: async () => { throw new Error('disk full'); } }, () => clock); const e0 = J.errors(); await J.onBackground(store, '1'); await J.flush(); assert.ok(J.errors() > e0);
  console.log('✓ no list: nothing recorded; a storage failure is counted, never thrown into the sync');
  console.log('\nt_perf_background: all passed');
})().catch(e => { console.error('✗', e.stack || e.message); process.exit(1); });
