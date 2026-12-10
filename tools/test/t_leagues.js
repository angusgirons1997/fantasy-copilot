// Fresh install (10 Dec 2026, owner's Mac): one league seen from its Yahoo page used to stop the search for the others. Yahoo's
// fantasy home page is now re-read every 6 hours (or on Sync, at most every 10 minutes) even when some leagues are known.
// Run: node tools/test/t_leagues.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
let store = {}; global.browser = { storage: { local: { get: async k => (k == null ? store : typeof k === 'string' ? { [k]: store[k] } : Object.fromEntries(k.map(x => [x, store[x]]))), set: async o => { Object.assign(store, o); } } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
let hits = 0;
const home = '<a href="https://basketball.fantasysports.yahoo.com/nba/111/3" data-ylk="slk:My Team">A</a><a href="https://basketball.fantasysports.yahoo.com/nba/222/7" data-ylk="x navtray-fantasy">B</a>';
global.fetch = async url => { hits++; return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => home }; };
(async () => {
  const one = { ymine: { 111: '3' } };
  let ls = await S.leagues(Object.assign({}, one, { yFindTs: Date.now() - 7 * 36e5 }), false);
  assert.deepStrictEqual(ls.map(l => l.lid).sort(), ['111', '222'], 'second league not found: ' + JSON.stringify(ls));
  console.log('✓ one league known, home page over 6 hours old: the other league is found');
  hits = 0; ls = await S.leagues(Object.assign({}, one, { yFindTs: Date.now() - 60e3 }), false);
  assert.strictEqual(hits, 0); assert.strictEqual(ls.length, 1);
  console.log('✓ read a minute ago: not read again');
  hits = 0; ls = await S.leagues(Object.assign({}, one, { yFindTs: Date.now() - 20 * 60e3 }), true);
  assert.ok(hits > 0 && ls.length === 2);
  console.log('✓ Sync pressed, last read 20 minutes ago: read again, both found');
  hits = 0; ls = await S.leagues({ yFindTs: Date.now() - 20 * 60e3 }, false);
  assert.ok(hits > 0 && ls.length === 2);
  console.log('✓ nothing known: found as before');
})().catch(e => { console.error(e); process.exit(1); });
