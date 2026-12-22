// A trade is scored whole or not at all (22 Dec 2026): before this, a player Sixth Man couldn't match was left out and the smaller deal scored.
// Yahoo's trade page as you build it, and as an offer. Made-up league. Run: node tools/test/t_trade_whole.js
'use strict';
const assert = require('assert'); const { render } = require('./render.js'), { fakeLeague } = require('./fixtures/fake_league.js');
(async () => { const { at, store } = fakeLeague(); await render(store, { now: at, page: 'desk.html', live: true, after: async w => { const S = w.SIXTH, M = S.modelFor(store.activeLeague), Y = store['yr:1'].rows, T3 = store['lgscan:1'].teams.find(t => String(t.tid) === '3'); let asked = []; M.ana = (...a) => { asked.push(JSON.parse(JSON.stringify(a))); return { you: 4, them: 1, echo: true, outlook: null }; };
    const mine = Y.slice(0, 2).map(r => ({ y: r.pid, n: r.name })), his = T3.players.slice(0, 2).map(n => ({ y: T3.yids[n], n })), ghost = { y: '999999', n: 'Nobody Known' }, loose = (() => { const held = new Set(M.L.teams.flatMap(t => t.ids)); const id = Object.keys(M.P).find(i => !held.has(i)); return { y: '888888', n: M.P[id].n }; })();
    const card = (give, get, o) => { asked = []; const h = w.CTX.tradeCard(M, Object.assign({ kind: 'trade', mid2: '3', give: give.map(p => p.y), get: get.map(p => p.y), players: Object.fromEntries(give.concat(get).map(p => [p.y, { n: p.n }])) }, o)); return h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
    let h = card(mine, his); assert.strictEqual(asked.length, 1); assert.deepStrictEqual([asked[0][1].length, asked[0][2].length], [2, 2]); assert.ok(!/isn't scored/.test(h));
    for (const [g, t] of [[mine.concat(ghost), his], [mine, his.concat(ghost)]]) { h = card(g, t); assert.strictEqual(asked.length, 0, 'nothing asked'); assert.match(h, /Not found in Basketball Monster: Nobody Known\..*isn't scored/); assert.doesNotMatch(h, /You \+4/); }
    h = card(mine, [his[0], Object.assign({}, his[0], { y: '777777' })]); assert.strictEqual(asked.length, 0, 'two Yahoo players matched to one: not scored as one'); assert.match(h, /isn't scored/);
    console.log('✓ building a trade: every player matched, or no score and who is missing');
    const offer = l => card([], [], { offer: true, mid2: null, players: Object.fromEntries(l.map(p => [p.y, { n: p.n }])) });
    h = offer([mine[0], his[0]]); assert.strictEqual(asked.length, 1); for (const x of [ghost, loose]) { h = offer([mine[0], his[0], x]); assert.strictEqual(asked.length, 0); assert.match(h, /isn't scored/); assert.ok(h.includes(x.n)); }
    console.log('✓ an offer: a player unknown, or on nobody’s roster, stops the score'); } });
  console.log('\nt_trade_whole: all passed'); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
