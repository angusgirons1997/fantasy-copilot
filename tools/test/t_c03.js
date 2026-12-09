// C03 (overnight review, 10 Dec 2026): a failed Find Trades re-read must never file a player's old list under a new window. Each
// player's list keeps the window it was read on (periodBy); an old list is kept only when that window equals this read's, with its
// original read time; the Trades page shows a player's swaps (and any saved exact answer) only when his window matches the list's.
// Run: node tools/test/t_c03.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const { render } = require('./render.js'); const { fakeLeague, tmxCtx } = require('./fixtures/fake_league.js');
const IDS = ['5361', '6124', '7001'];
const page = extra => `<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>L</option></select>
  <input type="hidden" name="__VIEWSTATE" value="x">${IDS.map(i => `<select name="DD1${i}"><option value="">-</option></select>`).join('')}</form>${extra || ''}</body></html>`;
const ans = (id, t1) => `<div><div class="q-heading">Trade: P${id}</div><table><tbody><tr><td></td><td></td><td></td><td></td><td></td><td><a href="playerinfo.aspx?i=${id}">P</a></td><td></td></tr>
  <tr><td>1</td><td>2</td><td>3</td><td>${t1}</td><td>-0.5</td><td><a href="playerinfo.aspx?i=9${id}">Q</a></td><td>Team C (3)</td></tr></tbody></table></div>`;
let fail = new Set(), t1 = 4;
global.fetch = async (url, o) => { let extra = ''; if (o && o.method === 'POST') { const b = new URLSearchParams(String(o.body)); const id = IDS.find(i => b.get('DD1' + i) === 'Trade'); if (id && !fail.has(id)) extra = ans(id, t1); }
  return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => page(extra) }; };
const d0 = new w.DOMParser().parseFromString(page(), 'text/html');
const po = (start, end) => ({ mode: 'range', key: 'po', start, end, asked: start });
const run = (period, prev) => S.tradesOn(d0, {}, () => true, period, undefined, prev, {}, 'test');
(async () => {
  // a full read: every player carries the window he was read on
  fail = new Set(); const A = await run(po('2026-12-09', '2027-03-21'));
  assert.deepStrictEqual(IDS.map(i => A.periodBy[i].start), ['2026-12-09', '2026-12-09', '2026-12-09']);
  console.log('✓ valid fresh results: every player read is kept with his own window');
  // changed start date: a failed player's old list is dropped, never filed under the new window
  fail = new Set(['6124']); const B = await run(po('2026-12-10', '2027-03-21'), A);
  assert.ok(!B.by['6124'] && B.coverage.dropped.includes('6124') && B.by['5361'] && B.periodBy['5361'].start === '2026-12-10', 'changed start: ' + JSON.stringify(B.coverage));
  console.log('✓ changed start date: the old list is dropped, the fresh ones stay');
  // changed end date (Yahoo's playoffs moved): dropped
  const C = await run(po('2026-12-09', '2027-03-28'), A); assert.ok(!C.by['6124'] && C.coverage.dropped.includes('6124'));
  console.log('✓ changed end date: the old list is dropped');
  // missing date provenance: a range list saved without per-player windows is never kept; a Rest of Season list without them is
  const legacy = JSON.parse(JSON.stringify(A)); delete legacy.periodBy; const D = await run(po('2026-12-09', '2027-03-21'), legacy);
  assert.ok(!D.by['6124'] && D.coverage.dropped.includes('6124'), 'range list with no provenance kept');
  const nodates = JSON.parse(JSON.stringify(A)); nodates.periodBy['6124'] = { mode: 'range', key: 'po' }; const D2 = await run(po('2026-12-09', '2027-03-21'), nodates); assert.ok(!D2.by['6124'], 'window without dates kept');
  fail = new Set(); const rosOld = await run({ mode: 'ros' }); delete rosOld.periodBy; fail = new Set(['6124']); const D3 = await run({ mode: 'ros' }, rosOld); assert.ok(D3.by['6124'] && D3.periodBy['6124'].mode === 'ros');
  console.log('✓ missing date provenance: never kept for a date range (no windows, or a window without dates)');
  // same window: kept with its ORIGINAL read time, not today's
  const E = await run(po('2026-12-09', '2027-03-21'), A); assert.ok(E.by['6124'] && E.read['6124'] === A.read['6124'] && E.coverage.retained === 1);
  console.log('✓ same window: the old list is kept with its original read time');
  // repeated partial refreshes: same window keeps the same original time; a window change in between drops it for good
  const F1 = await run(po('2026-12-09', '2027-03-21'), E); assert.strictEqual(F1.read['6124'], A.read['6124']);
  const F2 = await run(po('2026-12-10', '2027-03-21'), F1); const F3 = await run(po('2026-12-10', '2027-03-21'), F2);
  assert.ok(!F2.by['6124'] && !F3.by['6124'] && F3.by['5361'] && F3.periodBy['5361'].start === '2026-12-10');
  // and the April (Rest of Season) list never feeds the playoff one
  fail = new Set(); const R0 = await run({ mode: 'ros' }); fail = new Set(['6124']); const G = await run(po('2026-12-09', '2027-03-21'), R0); assert.ok(!G.by['6124']);
  console.log('✓ repeated partial refreshes: never re-dated, and a Rest of Season list never fills a playoff one');
  // the Trades page: a player whose window doesn't match is not shown, and no saved exact answer stands in for him
  const get = async (mod, fn) => { const { at, store } = fakeLeague(); mod(store, at); let out; const r = await render(store, { now: at, after: async x => { out = fn(x.SIXTH, store, x); } }); assert.ok(!r.errors.length, r.errors.join('\n')); return out; };
  const base = fakeLeague().store; const lg = base.activeLeague; const give = Object.keys(base['bbmtm:1'].by)[0]; const tget = base['bbmtm:1'].by[give][0].id; const tts = base['bbmtm:1'].ts;
  const P = po('2026-11-23', '2027-03-21');
  const setup = (s, per, x) => { s['sset:' + lg].tpz = 'po'; const L = JSON.parse(JSON.stringify(s['bbmtm:1'])); L.period = P; L.periodBy = {}; Object.keys(L.by).forEach(i => L.periodBy[i] = P); L.periodBy[give] = per; L.by[give][0].t1 = 6; s['bbmtmH:1'] = { po: L };
    if (x) s['tmx:1'] = { [give + '>' + tget + '@po']: { ts: tts + 3600e3, you: 2.5, them: 1, u: 'pp', team: 'Team C', echo: true, period: x, ctx: tmxCtx(base, tget) } }; };
  const view = S => { const T = S.tmDeals(lg, S.modelFor(lg)); const d = T && T.by[give] && T.by[give].all.find(z => z.id === tget); return { shown: !!(T && T.by[give]), you: d ? d.you : null, n: T ? Object.keys(T.by).length : 0 }; };
  let o = await get(s => setup(s, po('2026-11-23', '2027-04-11'), po('2026-11-23', '2027-04-11')), view);
  assert.ok(!o.shown && o.n > 0, 'April-window player list hidden, others shown: ' + JSON.stringify(o));
  console.log('✓ an April list under a March playoff list is not shown, and its April exact answer does not stand in');
  o = await get(s => setup(s, po('2026-11-23', '2027-03-21'), po('2026-11-23', '2027-04-11')), view);
  assert.ok(o.shown && o.you === 6, 'rejected exact answer falls back to the matching list only: ' + JSON.stringify(o));
  o = await get(s => setup(s, null, P), view); assert.ok(!o.shown, 'no window recorded for him: not shown, even with a matching exact answer');
  console.log('✓ a rejected exact answer leaves the matching list number; a player with no recorded window shows nothing');
  o = await get(s => setup(s, P, P), view); assert.ok(o.shown && o.you === 2.5, 'valid matching exact answer used: ' + JSON.stringify(o));
  console.log('✓ a valid exact answer on the same window is still used');
})().catch(e => { console.error('✗', e.stack || e.message); process.exit(1); });
