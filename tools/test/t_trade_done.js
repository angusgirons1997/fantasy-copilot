// An approved trade (owner, 10 Dec 2026): his own roster changed, but the league rosters stayed up to 6 hours old (Sync included) and
// Find Trades a day old, so the trade didn't show. Run: node tools/test/t_trade_done.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); require('../../firefox/context.js'); const S = global.SYNC; const { fakeLeague } = require('./fixtures/fake_league.js');
const now = Date.now(), min = 60e3, sc = o => Object.assign({ ts: now - 5 * min, rk: 'avg', rkTry: now - 5 * min, mySig: 'a', moveSig: 'm' }, o);
assert.ok(!S.scanDue(sc(), 'a', 'm', 'light') && !S.scanDue(sc(), 'a', 'm', 'full'));
assert.ok(S.scanDue(sc(), 'b', 'm', 'light'), 'own roster changed'); assert.ok(S.scanDue(sc(), 'a', 'n', 'light'), 'a new league move');
assert.ok(S.scanDue(sc({ ts: now - 20 * min }), 'a', 'm', 'full'), 'Sync pressed'); assert.ok(S.scanDue(sc({ ts: now - 61 * min }), 'a', 'm', 'light'), 'hourly');
assert.ok(S.txSigOf({ rows: [{ pid: '1', when: 'x' }], trades: [{ when: 't', players: [{ pid: '9' }] }] }) !== S.txSigOf({ rows: [{ pid: '1', when: 'x' }], trades: [] }));
console.log('✓ league rosters: re-read after a trade or any league move, on Sync, and hourly');
assert.ok(S.listDue({ sig: 'a', ts: now }, 'b') && !S.listDue({ sig: 'a', ts: now }, 'a') && S.listDue({ ts: now }, 'a'));
assert.ok(!S.listDue({ sig: 'a', trySig: 'b', attempt: now - 5 * min }, 'b') && S.listDue({ sig: 'a', trySig: 'b', attempt: now - 61 * min }, 'b'), 'a failed re-read waits an hour');
const { store } = fakeLeague(); const y = store['yr:1'], ros = store['bx:1'].views.ros, idOf = n => Object.keys(ros).find(i => ros[i].n === n);
const before = y.rows.map(r => r.name), gone = before[1], them = store['lgscan:1'].teams[3], got = them.players[1]; const ids0 = before.map(idOf);
y.rows[1] = Object.assign({}, y.rows[1], { name: got, pid: idOf(got), team: ros[idOf(got)].t }); y.ts = store['lgscan:1'].ts + min;
const by = l => Object.fromEntries(l.map(i => [i, []]));
const bad = S.markRoster({ by: by(ids0), ts: now - 61 * min }, y, 'b', store), ok = S.markRoster({ by: by(y.rows.map(r => idOf(r.name))), ts: now - 61 * min }, y, 'b', store);
assert.ok(bad.behind && S.listDue(bad, 'b') && !ok.behind && !S.listDue(ok, 'b'));
console.log('✓ Basketball Monster lists: re-read after a trade, again in an hour when it still had the old roster');
const M = global.CTX.model(store, '1', { yr: y, obj: 'cats', today: '2026-11-23' }); const has = (t, n) => M.L.teams.find(x => x.tid === t).ids.includes(idOf(n));
assert.ok(has('1', got) && !has(them.tid, got), 'the player you got is on your team only'); assert.ok(!has('1', gone) && !M.L.fas.includes(idOf(gone)), 'the player you gave is not a free agent');
store['tx:1'] = { rows: [{ tid: '1', drop: true, players: [gone] }] }; const M2 = global.CTX.model(store, '1', { yr: y, obj: 'cats', today: '2026-11-23' }); assert.ok(M2.L.fas.includes(idOf(gone)), 'a dropped player is');
console.log('✓ before the league is re-read: no player on two teams, a traded player is never a free agent, a dropped one is');

// ---- out-of-date swaps (owner, 10 Dec): green in Your players, negative in Build a trade, because the list was read on older rosters
{ const { store } = fakeLeague(); const y = store['yr:1'], key = global.NAMES.key; const M = global.CTX.model(store, '1', { yr: y, obj: 'cats', today: '2026-11-23' }); const sigs = global.CTX.rosterSigs(store, '1');
  const tm0 = store['bbmtm:1'], g = Object.keys(tm0.by)[0], N = tm => global.CTX.tradeListNow(M, y, tm, sigs);
  const good = S.markRoster(JSON.parse(JSON.stringify(Object.assign({}, tm0, { coverage: { expected: 3, fresh: 3, pending: [], dropped: [] } }))), y, S.rosterSig(y.rows), store, { prev: null, scan: store['lgscan:1'], moveSig: 'm' });
  assert.strictEqual(N(good).by[g].length, tm0.by[g].length); assert.ok(!N(good).stale);
  assert.ok(N(Object.assign({}, good, { sig: 'older' })).stale && !Object.keys(N(Object.assign({}, good, { sig: 'older' })).by).length, 'your roster changed: nothing shown');
  assert.ok(N(Object.assign({}, good, { behind: true })).stale, 'Basketball Monster had the old roster');
  const other = Object.assign({}, good, { teamSigs: Object.assign({}, good.teamSigs, { 3: 'older' }) }); assert.strictEqual(N(other).by[g].length, 0, 'their roster changed: no swap with them');
  assert.ok(!N(tm0).stale, 'a list from before this version, same players: shown');
  const y2 = Object.assign({}, y, { rows: y.rows.filter(r => key(r.name) !== key(M.P[g].n)) }); assert.ok(global.CTX.tradeListNow(M, y2, tm0, sigs).stale, 'and stale once it holds a player you no longer have');
  // a failed re-read never carries an old number across a roster change
  const part = p => S.markRoster({ by: { [g]: [1] }, ts: now, coverage: { expected: 3, fresh: 2, pending: [g], dropped: [] } }, y, 'b', store, { prev: p, scan: store['lgscan:1'], moveSig: 'm' });
  assert.ok(!part({ sig: 'a', moveSig: 'm' }).by[g] && !part({ sig: 'b', moveSig: 'l' }).by[g] && part({ sig: 'b', moveSig: 'm' }).by[g]);
  const none = S.markRoster({ by: {}, ts: now, attempted: now, coverage: { expected: 3, fresh: 0, pending: [g], dropped: [] } }, y, 'b', store, { prev: { sig: 'a' }, scan: store['lgscan:1'], moveSig: 'm' }); assert.ok(none.sig === 'a' && !S.listDue(none, 'b'), 'nothing read: still the old signature, tried again in an hour');
  console.log('✓ swaps read before a roster change (yours or theirs) are never shown, and a failed re-read never keeps them'); }
// a swap you asked about that no longer helps is named with both numbers
(async () => { const { render } = require('./render.js'); const { store, at } = fakeLeague(); const g = Object.keys(store['bbmtm:1'].by)[0], r = store['bbmtm:1'].by[g][0]; const { tmxCtx } = require('./fixtures/fake_league.js');
  store['bbmtm:1'].period = { mode: 'ros' }; store['tmx:1'] = { [g + '>' + r.id]: { ts: store['bbmtm:1'].ts + 60e3, you: -4, them: 1, u: 'pp', echo: true, team: 'Team C', period: { mode: 'ros' }, ctx: tmxCtx(store, r.id), outlook: null, gains: {} } };
  let out; const r0 = await render(store, { now: at, after: async w => { const A = w.SIXTH, lg = store.activeLeague; out = A.tmDeals(lg, A.modelFor(lg)).by[g].off.map(d => [d.id, d.you, d.was]); } }); assert.ok(!r0.errors.length, r0.errors.join('; '));
  assert.deepStrictEqual(out, [[r.id, -4, 4]]); console.log('✓ a swap you asked about that turned negative is named with both numbers'); })().catch(e => { console.error(e); process.exit(1); });
