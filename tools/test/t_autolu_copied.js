// Yahoo copies one day's lineup over every later day after an add or a drop (28 Dec 2026, both leagues). Those days aren't your choice: automatic
// lineups set them again. A day you did change yourself still stands. Run: node tools/test/t_autolu_copied.js
'use strict';
const assert = require('assert'), path = require('path'); const FF = path.join(__dirname, '..', '..', 'firefox'); global.NAMES = require(path.join(FF, 'names.js')) || global.NAMES; const { copied, track, decide } = require(path.join(FF, 'autolu.js'));
const { world, R, lu, T, D2 } = require('./fixtures/lineup_world.js'); const r = (n, s) => R(n, s); const day = (...x) => ({ rows: x.map(([n, s]) => r(n, s)) });
(async () => {
  const D1 = '2026-12-17'; const a = day(['A', 'Util'], ['S', 'SF'], ['B', 'BN']), b = day(['B', 'Util'], ['S', 'SF'], ['A', 'BN']);
  assert.strictEqual(copied({ [T]: a, [D1]: a }, D1, T), true); assert.strictEqual(copied({ [T]: a, [D1]: b }, D1, T), false, 'you changed it'); assert.strictEqual(copied({ [T]: a }, T, T), false, 'today is never a copy'); assert.strictEqual(copied({ [T]: a, [D2]: a }, D2, T), false, 'the day before is not known'); assert.strictEqual(copied({ [T]: { rows: [] }, [D1]: { rows: [] } }, D1, T), false);
  console.log('✓ a later day with exactly the day before\'s starters in the same spots is Yahoo\'s copy; a changed one, today and an unknown day before are not');
  // the whole background run: D1 and D2 were set for their own games, then a pickup copies today over both
  const W = world({ values: { A: 9, S: 6, B: 5 } }); W.league('1', '2', [R('A', 'Util'), R('S', 'SF'), R('B', 'BN', { hasGame: false })]); const Y = W.Y['1'];
  const later = [R('A', 'BN', { hasGame: false }), R('S', 'SF'), R('B', 'Util')]; Y.days[D1] = JSON.parse(JSON.stringify(later)); Y.empty[D1] = []; Y.days[D2] = JSON.parse(JSON.stringify(later)); W.bbm('1', lu('A', 'S'), lu('B', 'S')); W.ST['bbmlu:1'].days[D1] = lu('B', 'S'); W.tab();
  const sync = () => { W.sync(); const y = W.read('1', D1); W.ST['ylu:1'][D1] = Object.assign({}, W.ST['ylu:1'][D2], { rows: y.rows, empty: y.empty || [] }); }; const go = async () => { sync(); W.log.length = 0; return W.A.check(); };
  await go(); assert.strictEqual(W.starts('1', D2), 'B,S'); assert.ok(!W.log.length, 'nothing to do');
  [D1, D2].forEach(d => { W.mv('1', 'A', 'Util', d); W.mv('1', 'B', 'BN', d); }); await go(); assert.strictEqual(W.starts('1', D1), 'B,S', 'the copied day is set again'); assert.strictEqual(W.starts('1', D2), 'B,S', 'and the one after'); assert.ok(!W.man('1', D1) && !W.man('1', D2)); console.log('✓ a pickup that copies today over the week: every later day is set again');
  // a copy already kept as your choice (the 28 Dec state) is released too; your own change on one day stands
  [D1, D2].forEach(d => { W.mv('1', 'A', 'Util', d); W.mv('1', 'B', 'BN', d); }); [D1, D2].forEach(d => { W.ST['autolu:1'].days[d].map = {}; W.ST['autolu:1'].days[d].man = { in: {}, solo: { [W.p('1', 'B', d).pid]: 1 }, off: { [W.p('1', 'B', d).pid]: 1 }, tags: {}, gap: 0 }; }); await go(); assert.strictEqual(W.starts('1', D1), 'B,S', 'already stuck: released');
  Y.days[D2] = JSON.parse(JSON.stringify(later)); await go(); Y.days[D2].push(R('X', 'BN')); await go(); W.mv('1', 'B', 'BN', D2); W.mv('1', 'X', 'Util', D2); await go(); assert.strictEqual(W.starts('1', D2), 'S,X'); assert.ok(W.man('1', D2)); await go(); assert.strictEqual(W.starts('1', D2), 'S,X', 'your own change stands'); console.log('✓ days already stuck are released; a change you make yourself still stands');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
