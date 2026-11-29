// Step 5 of retiring Sixth Man's own judgment (29 Nov): the overnight multi-player shortlist is gone. No Sixth Man value curve,
// screen or guess picks deals; a multi-player deal is scored only when the owner ticks it on Yahoo's trade page (bbmAnalyze).
// An old saved batch is ignored. Run: node tools/test/t_multi.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
  global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
  require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
  ['worthOf', 'fair', 'multiCands', 'bbmMulti'].forEach(k => assert.equal(S[k], undefined, k + ' is retired'));
  assert.equal(typeof S.bbmAnalyze, 'function', 'a ticked deal is still scored live by Analyze Trade');
  console.log('✓ no overnight shortlist; Analyze Trade for a ticked deal stays');

  const { at, store } = fakeLeague(); const tm = store['bbmtm:1'];
  const g = Object.keys(tm.by)[0], t = tm.by[g][0];
  store['bbmtm2:1'] = { ts: tm.ts, tried: 1, deals: [{ team: t.team, give: [g, Object.keys(tm.by)[1]], get: [t.id], you: 9, them: 2 }] };
  store['bbmstand:1'].teams.forEach((x, i) => { x.tot = { b: 100 - i }; if (!x.me) x.vcat = { b: 1 }; }); // so the Trades page opens
  const r = await render(store, { now: at }); assert.ok(!r.errors.length, r.errors.join('\n'));
  const txt = Object.values(r.pages).map(p => p.text || '').join(' ');
  assert.doesNotMatch(txt, /Multi-player deals|Analysed packages|lineup-value screen|You \+9/);
  assert.ok(!Object.values(r.pages).some(p => /data-native-row="package"/.test(p.html || '')));
  console.log('✓ an old saved batch shows nowhere (Finder, trade block, saved results)');
})().catch(e => { console.error(e); process.exit(1); });
