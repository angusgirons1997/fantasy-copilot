// Trade readings, coverage and exact asks (GPT/Codex review, 1 Dec): one reading rule on every view, nothing Trade Monster returned
// hidden by a display cap, and Analyze Trade never asked about part of a deal or a roster you can't have. Made-up league.
// Run: node tools/test/t_trades.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
const setup = f => { const { at, store } = fakeLeague(); const lg = store.activeLeague, tm = store['bbmtm:1'];
  const g = Object.keys(tm.by)[0]; store['sset:' + lg] = Object.assign({}, store['sset:' + lg], { block: [g] });
  store['bbmstand:1'].teams.forEach((x, i) => { x.tot = { b: 100 - i }; if (!x.me) x.vcat = { b: 1 }; }); // so the Trades page opens
  if (f) f(store, tm, g); return { at, store, g }; };
const block = r => (r.pages['trades:block'] || {}).text || '', finder = r => (r.pages['trades:finder'] || {}).text || '';
const IN = { roster: 'R1', teams: 'T1', rules: 'S1' };
(async () => {
  // 1. an already-open Trade block redraws when a newer comparable Analyze Trade answer is saved (from the PC or the phone)
  { const { at, store, g } = setup((s, tm, g) => { tm.inputsBy = { [g]: IN }; }); const t = store['bbmtm:1'].by[g][0].id; let before = '', after = '';
    await render(store, { now: at, during: async (w, c) => { await c.click('#bnav [data-tab="trades"]'); await c.click('#out [data-stab="block"]'); before = c.text();
      await c.fire({ 'tmx:1': { [g + '>' + t]: { ts: store['bbmtm:1'].ts + 3600e3, you: 17, them: 4, team: 'Team C', inputs: IN } } }); after = c.text(); } });
    assert.ok(/Trade block/.test(before) && !/You \+17/.test(before), 'the block was open before the answer: ' + before.slice(0, 200));
    assert.match(after, /You \+17/, 'the open block shows the new answer without a click'); assert.match(after, /Trade Monster Analyze Trade, retrieved/);
    console.log('✓ an open Trade block redraws with a newer comparable Analyze Trade answer'); }
  // 2. an Analyze Trade answer read on different rosters never replaces the list's number: both are shown, each named
  { const { at, store, g } = setup((s, tm, g) => { tm.inputsBy = { [g]: IN }; s['tmx:1'] = { [g + '>' + tm.by[g][0].id]: { ts: tm.ts + 3600e3, you: 17, them: 4, inputs: Object.assign({}, IN, { roster: 'R2' }) } }; });
    const r = await render(store, { now: at }); const b = block(r); assert.ok(!r.errors.length, r.errors.join('\n'));
    assert.doesNotMatch(b, /You \+17/, 'not shown as the reading'); assert.match(b, /Also Trade Monster Analyze Trade \([^)]*read on different rosters or Yahoo settings\): you \+17/);
    console.log('✓ an answer on different rosters is shown beside the list number, named, not mixed in'); }
  // 3. a failed refresh keeps the player's own earlier retrieval time and says so
  { const { at, store, g } = setup((s, tm, g) => { tm.read = { [g]: tm.ts - 5 * 3600e3 }; tm.coverage = { pending: [g] }; });
    const b = block(await render(store, { now: at })); assert.match(b, /today's read failed, earlier read retrieved 6 h ago/); assert.match(b, /Today's read failed: this is the earlier read/);
    console.log("✓ a partial refresh keeps each player's own retrieval time and marks the earlier read"); }
  // 4. nothing is dropped for space: more swaps with one team than the three shown, more Finder players than twelve in a tier,
  //    swaps under the minimum, and rows without usable numbers
  { const { at, store, g } = setup((s, tm, g) => { const L = s['lgscan:1'].teams; const ids = t => Object.values(L[t].yids);
      const mine = Object.keys(tm.by); mine.forEach(m => { tm.by[m] = L.slice(1).flatMap((x, i) => ids(i + 1)).map(id => ({ id, t1: 4, t2: 1 })); });
      tm.by[g] = ids(2).slice(0, 8).map(id => ({ id, t1: 5, t2: 0 })).concat([{ id: ids(3)[0], t1: 1, t2: 0 }, { id: ids(3)[1], t1: null, t2: 1 }]); });
    const r = await render(store, { now: at }); const b = block(r), f = finder(r); assert.ok(!r.errors.length, r.errors.join('\n'));
    assert.match(b, /Show 5 more with this team/, 'all 8 swaps with one team are reachable'); assert.match(b, /Under your \+3 minimum \(1\)/); assert.match(b, /1 swap came back without usable numbers/);
    assert.match(f, /Stars: \d+.*Show \d+ more/, 'the Finder tier past 12 has the rest one tap away');
    console.log('✓ every swap Trade Monster returned is reachable: per team, per Finder tier, under the minimum, and unusable rows counted'); }
  // 5. one of their players paired with several of yours lists every pairing; no Yahoo Current rank = the comparison is unavailable
  { const { at, store } = setup(); const r = await render(store, { now: at }); const f = finder(r), all = Object.values(r.pages).map(p => p.text).join(' ');
    assert.match(f, /Also ?for your /, 'a second pairing for the same player'); assert.match(all, /Current rank comparison unavailable/);
    console.log('✓ several pairings for one player are all listed; a missing Yahoo Current rank is named, not judged'); }
  // 6–9. the exact card: an open spot, a named drop, a full roster, a player that can't be matched, the earlier answer while rechecking
  { const { at, store } = setup(); let out = {};
    await render(store, { now: at, during: async w => { const C = w.CTX; const calls = [];
      const M = o => Object.assign({ P: { a: { n: 'Al' }, b: { n: 'Bo' }, c: { n: 'Cy' }, d: { n: 'Di' } }, teamName: () => 'Team C', yrank: () => null, com: () => null, ctx: { cats: [] }, bar99: 3, themMin: -1,
        ana: (them, give, get, drop) => { calls.push([give.join(), get.join(), drop || null]); return { you: 5, them: 0, ts: Date.now(), waitMs: 6200 }; } }, o);
      out.room = C.tmVerdict(M({ open: 1 }), '3', ['a'], ['b', 'c']); out.full = C.tmVerdict(M({ open: 0 }), '3', ['a'], ['b', 'c']);
      out.drop = C.tmVerdict(M({ open: 0 }), '3', ['a'], ['b', 'c'], null, false, 'd');
      out.again = C.tmVerdict(M({ open: 1, ana: () => ({ pending: true, prev: { you: 7, them: 1, ts: Date.now() - 60e3 } }) }), '3', ['a'], ['b']);
      const teams = [{ tid: '1', ids: ['a', 'd'] }, { tid: '3', ids: ['b', 'c'] }];
      out.miss = C.tradeCard(M({ open: 1, L: { me: '1', teams }, ofYid: y => ({ y1: 'a', y2: 'b' })[y] || null }), { mid2: '3', give: ['y1'], get: ['y2', 'y3'], players: { y1: { n: 'Al' }, y2: { n: 'Bo' }, y3: { n: 'Zed' } } });
      out.calls = JSON.parse(JSON.stringify(calls)); } });
    const T = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.match(T(out.room), /Nobody dropped: uses 1 of your 1 open spot/); assert.match(T(out.room), /You \+5/); assert.match(T(out.room), /took 6 s/);
    assert.match(T(out.full), /Not asked: getting 1 more player than you give needs 1 open spot and you have 0/);
    assert.match(T(out.drop), /You drop Di to make room/); assert.match(T(out.again), /Checking this deal again.*You \+7/);
    assert.match(T(out.miss), /Not asked: Sixth Man couldn't match Zed/);
    assert.deepStrictEqual(out.calls, [['a', 'b,c', null], ['a', 'b,c', 'd']], 'asked only for the open spot and the named drop: never the full roster or the part deal');
    console.log('✓ exact asks: open spot used, full roster not asked, named drop sent, part deals never asked, earlier answer kept while rechecking'); }
  // 10. Basketball Monster's pages: Find Trades rows without numbers, and the Analyze Trade page checked against what was asked
  { const { at, store } = setup(); let o = {};
    await render(store, { now: at, during: async w => { o = {}; const S = w.SYNC, doc = h => new w.DOMParser().parseFromString(h, 'text/html'); const a = id => `<a href="playerinfo.aspx?i=${id}">p</a>`;
      const row = (c0, t1, t2, id) => `<tr><td>${c0}</td><td>1</td><td>1</td><td>${t1}</td><td>${t2}</td><td>${a(id)}</td><td>Team C (3)</td></tr>`;
      o.tm = S.parseTM(doc(`<div><div class="q-heading">Trade: Al</div><table><tbody>${row('', '', '', 11)}${row('0.5', '+3.1', '−0.4', 21)}${row('0.2', '—', '1.0', 22)}</tbody></table></div>`));
      const sel = (n, v) => `<select name="${n}"><option value="Keep">Keep</option><option value="Trade"${v === 'Trade' ? ' selected' : ''}>Trade</option><option value="5"${v === '5' ? ' selected' : ''}>5</option></select>`;
      const page = doc(sel('DD2', '5') + sel('DD111', 'Trade') + sel('DD221', 'Keep'));
      o.ok = S.dealOff(page, { DD2: '5', DD111: 'Trade' }); o.off = S.dealOff(page, { DD2: '5', DD111: 'Trade', DD221: 'Trade' }); o.unseen = S.dealOff(page, { DD299: 'Trade' });
      o.noAfter = S.parseAnalyze(doc('<div class="q-heading">Projected Standings - Before</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>A</td><td>0.5</td></tr></table>')); o = JSON.parse(JSON.stringify(o)); } }); // page arrays are another realm's
    assert.strictEqual(o.tm.give, '11'); assert.deepStrictEqual(o.tm.rows.map(r => [r.id, r.t1, r.t2]), [['21', 3.1, -0.4], ['22', null, 1]], 'a dash is no number, never a zero');
    assert.deepStrictEqual(o.ok, []); assert.deepStrictEqual(o.off, ['DD221'], 'a player not set to Trade on the returned page is caught'); assert.deepStrictEqual(o.unseen, [], "a select the page doesn't show can't be checked");
    assert.strictEqual(o.noAfter, null, 'no After table: no answer');
    console.log("✓ Basketball Monster's pages: missing numbers stay missing, and an Analyze Trade page set differently from the ask is caught"); }
})().catch(e => { console.error(e); process.exit(1); });
