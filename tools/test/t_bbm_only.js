// Step 2 of retiring Sixth Man's own judgment (owner, 29 Nov), on the made-up league: no anchors, bands, fit labels, "needs",
// in-play cut-off or top-half rule on screen; reads come from Basketball Monster's numbers. Run: node tools/test/t_bbm_only.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const { at, store } = fakeLeague(); const r = await render(store, { now: at }); assert.ok(!r.errors.length, r.errors.join('\n'));
  const T = k => (r.pages[k] || {}).text || ''; const all = Object.keys(r.pages).map(T).join(' ');
  for (const w of ['Anchor', 'Surplus in won', 'Value in lost', 'Best available punt', "You're built to win", 'Teams that need', 'Players who fit', 'Top half of the league', 'In play this week', 'drops from'])
    assert.ok(!all.includes(w), 'still on screen: ' + w);
  console.log('✓ none of the retired labels is on any page');
  const d = new JSDOM(r.pages['trades:players'].html).window.document;
  const groups = [...new Set([...d.querySelectorAll('details.tpr .l1 .tfit')].map(b => b.textContent))];
  assert.ok(groups.length && groups.every(g => ['A free agent does more', 'Trade Monster has a swap', 'Keep', 'Not read yet'].includes(g)), 'roster groups: ' + groups.join(', '));
  console.log('✓ roster groups are Basketball Monster reads only: ' + groups.join(', '));
  // his best category value, as Basketball Monster gives it
  const v = store['bx:1'].views.ros; const row = d.querySelector('details.pr'); const n = row.querySelector('.l1 b').textContent; const p = Object.values(v).find(q => q.n === n);
  assert.match(row.textContent, /Best in [a-z0-9 %-]+ [+−]\d\.\d/, n + ' shows his best category values as numbers'); assert.ok(p, n + ' in the fixture');
  console.log('✓ ' + n + ' shows his best Basketball Monster category values');
  // every punt of none, one or two categories is ranked
  const m = T('season:build').match(/Show all (\d+) punts/);
  assert.ok(m, 'the punt list has a "Show all N punts" fold');
  const c = r.pages['season:build'].html.match(/data-setp="/g).length; assert.strictEqual(+m[1], 1 + c + c * (c - 1) / 2, 'every pair is compared');
  console.log(`✓ ${m[1]} punts compared for ${c} categories (none, each one, every pair)`);
})().catch(e => { console.error(e); process.exit(1); });
