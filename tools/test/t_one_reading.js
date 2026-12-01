// One Trade Monster reading per swap (owner, 1 Dec): an exact Analyze Trade answer newer than the Find Trades list replaces the
// list's number on every page; an older one doesn't. Made-up league. Run: node tools/test/t_one_reading.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
const run = async (ahead) => {
  const { at, store } = fakeLeague(); const tm = store['bbmtm:1']; const lg = store.activeLeague;
  const g = Object.keys(tm.by)[0], t = tm.by[g].find(r => Number.isFinite(r.t1));
  store['sset:' + lg] = Object.assign({}, store['sset:' + lg], { block: [g] });
  store['bbmstand:1'].teams.forEach((x, i) => { x.tot = { b: 100 - i }; if (!x.me) x.vcat = { b: 1 }; }); // so the Trades page opens
  // comparable on every count (GPT/Codex review): Basketball Monster confirmed the whole deal, same opponent, same rosters and settings
  const IN = { roster: 'R', teams: 'T', rules: 'S' }; tm.inputsBy = { [g]: IN };
  store['tmx:1'] = { [g + '>' + t.id]: { ts: (tm.ts || 0) + ahead, you: 17, them: 4, checked: true, team: t.team || 'Team C', inputs: IN, outlook: { you: { before: 0.5, after: 0.67 }, them: { before: 0.5, after: 0.54 } } } };
  const r = await render(store, { now: at }); assert.ok(!r.errors.length, r.errors.join('\n'));
  return Object.values(r.pages).map(p => p.text || '').join(' ');
};
(async () => {
  const newer = await run(3600e3); assert.match(newer, /You \+17/, 'the newer exact answer is shown'); assert.match(newer, /Trade Monster Analyze Trade/);
  console.log('✓ a newer Analyze Trade answer replaces the Find Trades number');
  const older = await run(-3600e3); assert.doesNotMatch(older, /You \+17/, 'an older exact answer is not shown'); assert.match(older, /Trade Monster Find Trades/);
  console.log('✓ an older one leaves the Find Trades number, and each line says which read it is');
})().catch(e => { console.error(e); process.exit(1); });
