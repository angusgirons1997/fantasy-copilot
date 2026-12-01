// Trade readings, coverage and exact asks (GPT/Codex reviews, 1 Dec): one reading rule on every view that replaces Find Trades' number
// only with a newer Analyze Trade answer shown to be comparable, nothing Trade Monster returned hidden by a display cap, and Analyze
// Trade never asked about part of a deal, a roster you can't have, or saved when its page didn't confirm the whole deal.
// Made-up league. Run: node tools/test/t_trades.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
const IN = { roster: 'R1', teams: 'T1', rules: 'S1' };
const setup = f => { const { at, store } = fakeLeague(); const lg = store.activeLeague, tm = store['bbmtm:1'];
  const g = Object.keys(tm.by)[0]; store['sset:' + lg] = Object.assign({}, store['sset:' + lg], { block: [g] });
  store['bbmstand:1'].teams.forEach((x, i) => { x.tot = { b: 100 - i }; if (!x.me) x.vcat = { b: 1 }; }); // so the Trades page opens
  tm.inputsBy = { [g]: IN }; const t = tm.by[g][0].id;
  // an Analyze Trade answer for g's first swap, comparable on every count unless a test changes it
  const ans = o => ({ [g + '>' + t]: Object.assign({ ts: tm.ts + 3600e3, you: 17, them: 4, checked: true, team: 'Team C', inputs: IN }, o) });
  if (f) f(store, tm, g, ans); return { at, store, g, t, ans }; };
const block = r => (r.pages['trades:block'] || {}).text || '', finder = r => (r.pages['trades:finder'] || {}).text || '';
const T = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
(async () => {
  // 1. an already-open Trade block redraws when a newer comparable answer is saved (from the PC or the phone)
  { const { at, store, ans } = setup(); let before = '', after = '';
    await render(store, { now: at, during: async (w, c) => { await c.click('#bnav [data-tab="trades"]'); await c.click('#out [data-stab="block"]'); before = c.text();
      await c.fire({ 'tmx:1': ans({}) }); after = c.text(); } });
    assert.ok(/Trade block/.test(before) && !/You \+17/.test(before), 'the block was open before the answer: ' + before.slice(0, 200));
    assert.match(after, /You \+17/, 'the open block shows the new answer without a click'); assert.match(after, /Trade Monster Analyze Trade, retrieved/);
    assert.match(after, /Replaces Find Trades \([^)]*\): same opponent, rosters and Yahoo settings; Basketball Monster's projections and settings at each read can't be checked/);
    console.log('✓ an open Trade block redraws with a newer comparable answer, saying what the comparison covers'); }
  // 2. a newer answer that isn't shown to be comparable never replaces the list number: it's shown beside it, with the reason
  const cases = [
    ['read on different rosters', { inputs: Object.assign({}, IN, { roster: 'R2' }) }, /read on different rosters or Yahoo settings/],
    ['missing evidence', { inputs: { roster: 'R1', teams: 'T1' } }, /couldn't confirm it was read on the same rosters and Yahoo settings/],
    ['no evidence at all', { inputs: undefined }, /couldn't confirm it was read on the same rosters/],
    ['not confirmed as the whole deal', { checked: undefined }, /page didn't confirm the whole deal was analysed/],
    ["scored against another team (today's rosters match)", { team: 'Team E' }, /scored against a different team/],
    ['no recorded opponent', { team: undefined }, /opponent it was scored against wasn't recorded or doesn't match one team/]];
  for (const [what, o, why] of cases) { const { at, store } = setup((s, tm, g, ans) => { s['tmx:1'] = ans(o); });
    const r = await render(store, { now: at }); const b = block(r); assert.ok(!r.errors.length, r.errors.join('\n'));
    assert.doesNotMatch(b, /You \+17/, what + ': not shown as the reading'); assert.match(b, /You \+4 · them \+1 of 99.*Trade Monster Find Trades, retrieved/, what + ': Find Trades stays');
    assert.match(b, /Also Trade Monster Analyze Trade \([^)]*not used: /, what); assert.match(b, why, what); }
  console.log('✓ different, missing or unconfirmed evidence, or another team: Find Trades stays, the other reading is named with its reason');
  // 3. a replaced reading shows only its own numbers: no Find Trades percentage points under an Analyze Trade label
  { const { at, store } = setup((s, tm, g, ans) => { s['tmx:1'] = ans({ outlook: undefined }); }); const b = block(await render(store, { now: at }));
    const line = b.slice(b.indexOf('You +17') - 80, b.indexOf('You +17') + 260);
    assert.match(line, /Trade Monster Analyze Trade, retrieved/); assert.doesNotMatch(line, /Projected win rate change: you \+4/, "Find Trades' points never appear under Analyze Trade");
    console.log("✓ a replaced reading carries only Analyze Trade's own numbers"); }
  // 4. a failed refresh keeps the player's own earlier retrieval time and says so
  { const { at, store } = setup((s, tm, g) => { tm.read = { [g]: tm.ts - 5 * 3600e3 }; tm.coverage = { pending: [g] }; });
    const b = block(await render(store, { now: at })); assert.match(b, /today's read failed, earlier read retrieved 6 h ago/); assert.match(b, /Today's read failed: this is the earlier read/);
    console.log("✓ a partial refresh keeps each player's own retrieval time and marks the earlier read"); }
  // 5. nothing is dropped for space
  { const { at, store } = setup((s, tm, g) => { const L = s['lgscan:1'].teams; const ids = t => Object.values(L[t].yids);
      Object.keys(tm.by).forEach(m => { tm.by[m] = L.slice(1).flatMap((x, i) => ids(i + 1)).map(id => ({ id, t1: 4, t2: 1 })); });
      tm.by[g] = ids(2).slice(0, 8).map(id => ({ id, t1: 5, t2: 0 })).concat([{ id: ids(3)[0], t1: 1, t2: 0 }, { id: ids(3)[1], t1: null, t2: 1 }]); });
    const r = await render(store, { now: at }); const b = block(r), f = finder(r); assert.ok(!r.errors.length, r.errors.join('\n'));
    assert.match(b, /Show 5 more with this team/, 'all 8 swaps with one team are reachable'); assert.match(b, /Under your \+3 minimum \(1\)/); assert.match(b, /1 swap came back without usable numbers/);
    assert.match(f, /Stars: \d+.*Show \d+ more/, 'the Finder tier past 12 has the rest one tap away');
    console.log('✓ every swap Trade Monster returned is reachable: per team, per Finder tier, under the minimum, and unusable rows counted'); }
  // 6. one of their players paired with several of yours lists every pairing; no Yahoo Current rank = the comparison is unavailable
  { const { at, store } = setup(); const r = await render(store, { now: at }); const f = finder(r), all = Object.values(r.pages).map(p => p.text).join(' ');
    assert.match(f, /Also ?for your /, 'a second pairing for the same player'); assert.match(all, /Current rank comparison unavailable/);
    console.log('✓ several pairings for one player are all listed; a missing Yahoo Current rank is named, not judged'); }
  // 7. the exact card: spots empty now vs spots an injured-list move would free, a named drop, an unconfirmed answer, unmatched players
  { const { at, store } = setup(); let out = {};
    await render(store, { now: at, during: async w => { const C = w.CTX; const calls = [];
      const M = o => Object.assign({ P: { a: { n: 'Al' }, b: { n: 'Bo' }, c: { n: 'Cy' }, d: { n: 'Di' }, e: { n: 'Ed' } }, teamName: t => ({ 1: 'Team A', 3: 'Team C' })[t] || 'Team C', yrank: () => null, com: () => null, ctx: { cats: [] }, bar99: 3, themMin: -1,
        ana: (them, give, get, drop) => { calls.push([give.join(), get.join(), drop || null]); return { you: 5, them: 0, ts: Date.now(), waitMs: 6200, checked: true }; } }, o);
      const room = (now, after, moves) => ({ room: { now, after, moves: moves || [] } });
      out.room = C.tmVerdict(M(room(1, 1)), '3', ['a'], ['b', 'c']);
      out.il = C.tmVerdict(M(room(0, 1, ['Ed'])), '3', ['a'], ['b', 'c']);
      out.drop = C.tmVerdict(M(room(0, 0)), '3', ['a'], ['b', 'c'], null, false, 'd');
      out.again = C.tmVerdict(M(Object.assign(room(1, 1), { ana: () => ({ pending: true, prev: { you: 7, them: 1, ts: Date.now() - 60e3 } }) })), '3', ['a'], ['b']);
      out.unconf = C.tmVerdict(M(Object.assign(room(1, 1), { ana: () => ({ ts: Date.now(), unverified: '1 of the players you asked about' }) })), '3', ['a'], ['b']);
      const teams = () => [{ tid: '1', ids: ['a', 'd'] }, { tid: '3', ids: ['b', 'c'] }]; const ofYid = y => ({ y1: 'a', y2: 'b', y4: 'e' })[y] || null;
      out.miss = C.tradeCard(M(Object.assign(room(1, 1), { L: { me: '1', teams: teams() }, ofYid })), { mid2: '3', give: ['y1'], get: ['y2', 'y3'], players: { y1: { n: 'Al' }, y2: { n: 'Bo' }, y3: { n: 'Zed' } } });
      out.offer = C.tradeCard(M(Object.assign(room(1, 1), { L: { me: '1', teams: teams() }, ofYid })), { mid2: '1', offer: true, players: { y1: { n: 'Al' }, y2: { n: 'Bo' }, y3: { n: 'Zed' } } });
      out.offer2 = C.tradeCard(M(Object.assign(room(1, 1), { L: { me: '1', teams: teams() }, ofYid })), { mid2: '1', offer: true, players: { y1: { n: 'Al' }, y2: { n: 'Bo' }, y4: { n: 'Ed' } } });
      out.calls = JSON.parse(JSON.stringify(calls)); } });
    assert.match(T(out.room), /Nobody dropped: uses 1 of your 1 open spot now/); assert.match(T(out.room), /You \+5/); assert.match(T(out.room), /took 6 s/); assert.match(T(out.room), /confirmed both teams and every player as asked/);
    assert.match(T(out.il), /Not asked: .* you have 0 now\. Moving Ed to the injured list on Yahoo first would free 1 more; Sixth Man doesn't assume you've done it/);
    assert.match(T(out.drop), /You drop Di to make room/); assert.match(T(out.again), /Checking this deal again.*You \+7/);
    assert.match(T(out.unconf), /Not confirmed.*didn't show 1 of the players you asked about/); assert.doesNotMatch(T(out.unconf), /You \+/, 'no numbers for an unconfirmed answer');
    assert.match(T(out.miss), /Not asked: Sixth Man couldn't match Zed/); assert.match(T(out.offer), /Not asked: Sixth Man couldn't match Zed/, 'an offer with an unmatched player is not asked');
    assert.match(T(out.offer2), /Not asked: Sixth Man couldn't match Ed \(not on either roster\)/, 'an offer player on neither roster is not dropped quietly');
    assert.deepStrictEqual(out.calls, [['a', 'b,c', null], ['a', 'b,c', 'd']], 'asked only with a spot empty now or a named drop: never on an assumed injured-list move or part of a deal');
    console.log('✓ exact asks: spots empty now only, injured-list move named not assumed, named drop sent, unconfirmed answers not shown, part deals and offers never asked'); }
  // 8. Basketball Monster's pages: Find Trades rows without numbers; the Analyze Trade page checked against the deal asked
  { const { at, store } = setup(); let o = {};
    await render(store, { now: at, during: async w => { const S = w.SYNC, doc = h => new w.DOMParser().parseFromString(h, 'text/html'); const a = id => `<a href="playerinfo.aspx?i=${id}">p</a>`;
      const row = (c0, t1, t2, id) => `<tr><td>${c0}</td><td>1</td><td>1</td><td>${t1}</td><td>${t2}</td><td>${a(id)}</td><td>Team C (3)</td></tr>`;
      o.tm = S.parseTM(doc(`<div><div class="q-heading">Trade: Al</div><table><tbody>${row('', '', '', 11)}${row('0.5', '+3.1', '−0.4', 21)}${row('0.2', '—', '1.0', 22)}</tbody></table></div>`));
      const sel = (n, v) => `<select name="${n}">${['Keep', 'Trade', 'Drop', '1', '5'].map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
      const want = { DD1: '1', DD2: '5', DD111: 'Trade', DD221: 'Trade', DD112: 'Drop' };
      const page = (...s) => doc(s.join(''));
      o.ok = S.dealCheck(page(sel('DD1', '1'), sel('DD2', '5'), sel('DD111', 'Trade'), sel('DD221', 'Trade'), sel('DD112', 'Drop'), sel('DD113', 'Keep'), sel('DD222', 'Keep')), want);
      o.off = S.dealCheck(page(sel('DD1', '1'), sel('DD2', '5'), sel('DD111', 'Trade'), sel('DD221', 'Keep'), sel('DD112', 'Drop')), want);
      o.team = S.dealCheck(page(sel('DD1', '1'), sel('DD2', '1'), sel('DD111', 'Trade'), sel('DD221', 'Trade'), sel('DD112', 'Drop')), want);
      o.extra = S.dealCheck(page(sel('DD1', '1'), sel('DD2', '5'), sel('DD111', 'Trade'), sel('DD221', 'Trade'), sel('DD112', 'Drop'), sel('DD222', 'Trade'), sel('DD113', 'Drop')), want);
      o.unseen = S.dealCheck(page(sel('DD1', '1'), sel('DD2', '5'), sel('DD111', 'Trade'), sel('DD112', 'Drop')), want);
      o.noAfter = S.parseAnalyze(doc('<div class="q-heading">Projected Standings - Before</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>A</td><td>0.5</td></tr></table>'));
      o = JSON.parse(JSON.stringify(o)); } }); // page arrays are another realm's
    assert.strictEqual(o.tm.give, '11'); assert.deepStrictEqual(o.tm.rows.map(r => [r.id, r.t1, r.t2]), [['21', 3.1, -0.4], ['22', null, 1]], 'a dash is no number, never a zero');
    assert.deepStrictEqual(o.ok, { off: [], unseen: [], extra: [] }, 'exactly the deal asked');
    assert.deepStrictEqual(o.off.off, ['DD221'], 'a player not set as asked'); assert.deepStrictEqual(o.team.off, ['DD2'], 'another team selected');
    assert.deepStrictEqual(o.extra.extra.slice().sort(), ['DD113', 'DD222'], 'players not asked about, on either side');
    assert.deepStrictEqual(o.unseen.unseen, ['DD221'], 'a part of the deal the page does not show');
    assert.strictEqual(o.noAfter, null, 'no After table: no answer');
    console.log("✓ Basketball Monster's pages: missing numbers stay missing; the Analyze Trade page must show exactly the deal asked (team, sides, nobody extra)"); }
})().catch(e => { console.error(e); process.exit(1); });
