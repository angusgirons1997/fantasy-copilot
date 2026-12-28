// The Finder's sifts (owner, 23 Dec): it offered an injured star, marked down for the games he misses, for a list of rotation players.
// Your injured-list players are left out unless included; a swap must beat the best free agent in that player's place; giving up the
// better Yahoo rank is said, never hidden; one of your players can be picked. Phone and desktop. Run: node tools/test/t_finder.js
'use strict';
const assert = require('assert'); const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const { at, store } = fakeLeague(); const lg = store.activeLeague, tm = store['bbmtm:1'], fa = store['bbmfa:1'], v = store['bx:1'].views.ros, n = id => v[id].n;
  const rows = store['yr:1'].rows, il = rows.find(r => r.slot === 'IL').pid, [a, b, c] = Object.keys(fa.by); const T3 = tm.by[Object.keys(tm.by)[0]].map(r => r.id), team = 'Team C';
  const deal = (id, t1, t2) => ({ id, diff: 0, give: 0, get: 0, t1, t2: t2 == null ? 1 : t2, team }); const f0 = Object.keys(v).find(id => fa.by[a].some(r => r.id === id));
  tm.by = { [il]: T3.map(id => deal(id, 11.1)), [a]: [deal(T3[0], 5.1), deal(T3[1], 6.1)], [b]: [deal(T3[0], 4)], [c]: [deal(T3[2], 3)] };
  fa.by[a] = [{ id: f0, d: 0.051 }]; fa.by[b] = [{ id: f0, d: 0.01 }]; fa.by[c] = [{ id: f0, d: -0.02 }]; fa.by[il] = [{ id: f0, d: 0.051 }];
  const R = store['lgscan:1'].teams; const rank = (id, r) => R.forEach(t => { if (n(id) in t.ranks) t.ranks[n(id)] = r; }); [a, b, c, il].forEach(x => rank(x, 100)); rank(T3[0], 100); rank(T3[1], 182); rank(T3[2], 110);
  store['lgscan:1'].rk = 'avg';
  const pick = (F, id) => F.tgt[id] && [F.tgt[id].give, F.tgt[id].you];
  const o = {}; const r = await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const S = w.SIXTH, $ = s => w.document.querySelector(s), t = () => $('#out').textContent.replace(/\s+/g, ' '); const F = g => S.finderDeals(lg, S.modelFor(lg), g);
    o.def = F(); o.b = F(b); $('#dnav [data-dtab="tx"]').click(); await settle(300); $('#out [data-txsec="trades"]').click(); await settle(300); $('#out [data-stab="finder"]').click(); await settle(300); o.page = t();
    const g = $('#dfGive'); g.value = b; g.dispatchEvent(new w.Event('change', { bubbles: true })); await settle(300); o.pageB = t(); $('#dfGive').value = ''; $('#dfGive').dispatchEvent(new w.Event('change', { bubbles: true })); await settle(200);
    const x = $('#dfIl'); x.checked = true; x.dispatchEvent(new w.Event('change', { bubbles: true })); await settle(300); o.il = F(); o.pageIl = t();
    $('#out [data-dfkind="all"]').click(); await settle(300); o.kept = S.S(lg).find;
    const M = S.modelFor(lg); delete M.fa.by[c]; o.unread = S.finderDeals(lg, M, c); } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(!o.def.givers.includes(il) && o.def.ilOut === 3 && !o.page.includes('For ' + n(il)), 'injured-list player left out'); assert.match(o.page, /3 swaps for your injured-list players left out/); console.log('✓ your injured-list player is left out, and the page says so');
  assert.deepStrictEqual(pick(o.def, T3[0]), [b, 4], 'level with the free agent (+5.1) is out, so the next player\'s +4 shows'); assert.deepStrictEqual(pick(o.def, T3[1]), [a, 6.1]); assert.strictEqual(o.def.faOut, 1); assert.match(o.page, /1 swap left out: a free agent does as much/); console.log('✓ a swap must beat the free agent in his place; the hidden one gives way to your next player');
  assert.match(o.def.tgt[T3[1]].giveUp, /better Yahoo rank \(100 for 182\)/); assert.ok(!o.def.tgt[T3[2]].giveUp && !o.def.tgt[T3[1]].why.length); assert.match(o.page, /You give up the better Yahoo rank \(100 for 182\)/); console.log('✓ giving up the better Yahoo rank is said, and hides nothing');
  assert.deepStrictEqual(Object.keys(o.b.tgt), [T3[0]]); assert.ok(o.pageB.includes('For ' + n(b)) && !o.pageB.includes('For ' + n(a))); console.log('✓ Giving: only the player picked');
  assert.deepStrictEqual(pick(o.il, T3[0]), [il, 11.1]); assert.ok(o.pageIl.includes('For ' + n(il))); assert.deepStrictEqual({ ...o.kept }, { il: true, kind: 'all' }); console.log('✓ the switch brings him back, and is kept with the other filter');
  assert.ok(o.unread.faRead === false && pick(o.unread, T3[2])[1] === 3, 'no free agent read: swaps stay, and it says so'); console.log('✓ no free agent read: nothing is hidden by it');
  const p = await render(store, { now: at, after: async (w, settle) => { const $ = s => w.document.querySelector(s); o.today = w.SIXTH.finderDeals(lg, w.SIXTH.modelFor(lg)); $('#bnav [data-tab="trades"]').click(); await settle(300); $('#out [data-stab="finder"]').click(); await settle(300);
    o.ph = $('#out').textContent; const x = $('#finIl'); x.checked = true; x.dispatchEvent(new w.Event('change')); await settle(300); o.phIl = $('#out').textContent; const g = $('#finGive'); g.value = b; g.dispatchEvent(new w.Event('change')); await settle(300); o.phB = $('#out').textContent; } });
  assert.ok(!p.errors.length, p.errors.join('\n')); assert.ok(!o.ph.includes('For ' + n(il)) && o.phIl.includes('For ' + n(il)) && o.phB.includes('For ' + n(b)) && !o.phB.includes('For ' + n(il)));
  const wk = p.pages.week.html; assert.ok(!wk.includes('data-blockadd="' + il + '"') && wk.includes('data-blockadd="' + a + '"'), 'Matchup\'s trade line follows the Finder'); console.log('✓ phone Finder and the Matchup trade line follow the same rules');
})().catch(e => { console.error(e); process.exit(1); });
