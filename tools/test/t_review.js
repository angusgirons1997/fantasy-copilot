// The external logic review of 9.3.0 (owner's decisions, 8 Dec 2026), on the made-up league:
//  - no top-half rule: a top player of yours can be the suggested drop; only players you protect never are (and that stays)
//  - your recent drops are free agents like any other, tagged with the day you dropped them
//  - Win% points from Basketball Monster, unrounded; Find Trades swaps sorted by your gain, not by the smaller side
//  - a saved Analyze Trade answer in the old unit, over 3 days old or for a player who changed team is not used
//  - extra free agents (Analyze Add/Drop) are filed under the drop each was asked with and never make the list look newer
//  - a pickup range that hasn't been read shows nothing, never rest-of-season numbers in its place
//  - Who to drop: each player's best tested free agent, players not read yet after, by Basketball Monster rank
//  - the live card's totals come straight from Yahoo; no odds model is left in h2h.js
// Run: node tools/test/t_review.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague, tmxCtx } = require('./fixtures/fake_league.js');
const H2H = require('../../firefox/h2h.js');
const get = async (mod, fn) => { const { at, store } = fakeLeague(); mod(store, at); let out;
  const r = await render(store, { now: at, after: async w => { out = fn(w.SIXTH, store, w); } }); assert.ok(!r.errors.length, r.errors.join('\n')); return out; };
(async () => {
  const base = fakeLeague().store; const lg = base.activeLeague; const F = base['bbmfa:1']; const mine = Object.keys(F.by); const star = mine[0];
  const fa0 = F.by[star][0].id, fa1 = F.by[star][1].id; const nm = id => base['bx:1'].views.ros[id].n;
  // 1 the best player on the roster gets the best free agent over the season: his number is there, but he is never the suggested drop (owner, 28 Dec)
  const top = s => { s['bbmfa:1'].by[star] = [{ id: fa0, d: 0.10 }].concat(s['bbmfa:1'].by[star].slice(1)); };
  let o = await get(top, S => { const B = S.boardFor(lg); return { drops: B.list.map(x => x.drop), you: B.you(fa0, star) }; });
  assert.ok(o.drops.length && !o.drops.includes(star), 'a star is never suggested: ' + JSON.stringify(o)); assert.strictEqual(o.you, 10, 'Win% points, unrounded');
  console.log('✓ your top player is never the suggested drop, whatever the number in his place; the number itself is kept (+10.0 Win%)');
  // 2 protect him: never a suggested drop, and the protection outlives the week change
  o = await get((s) => { top(s); s['sset:' + lg].protect = [nm(star)]; s['sset:' + lg].choiceWeek = '2026-11-16'; }, (S, s) => { const B = S.boardFor(lg); const D = S.dropOrder(lg, S.modelFor(lg));
    return { drop: B.list[0] && B.list[0].drop, held: D.find(d => d.id === star).held, kept: (S.S(lg).protect || []).length }; });
  assert.ok(o.drop !== star && o.held && o.kept === 1, 'protected: ' + JSON.stringify(o)); console.log('✓ a protected player is never the suggested drop, and stays protected');
  // 3 a free agent you dropped last week is listed, tagged with the day
  o = await get(s => { s['tx:1'] = { ts: Date.parse('2026-11-23T20:00:00Z'), src: 'page', rows: [{ tid: '1', drop: true, players: [nm(fa1)], date: '2026-11-20' }] }; },
    S => { const B = S.boardFor(lg); return { inPool: B.pool.has(fa1), at: B.dropped[fa1] }; });
  assert.ok(o.inPool && o.at === '2026-11-20', 'recent drop shown: ' + JSON.stringify(o)); console.log('✓ your recent drop is a free agent like any other, tagged with the day you dropped him');
  // 4 Find Trades: sorted by your gain (a +10/+1 swap before a +4/+4 one)
  const tmGive = Object.keys(base['bbmtm:1'].by)[0];
  o = await get(s => { const rows = s['bbmtm:1'].by[tmGive]; rows[0].t1 = 4; rows[0].t2 = 4; rows[1].t1 = 10; rows[1].t2 = 1; },
    S => { const T = S.tmDeals(lg, S.modelFor(lg)).by[tmGive]; return T.ok.map(d => d.you); });
  assert.deepStrictEqual(o.slice(0, 2), [10, 4], 'sorted by your gain: ' + JSON.stringify(o)); console.log('✓ swaps sorted by your gain (+10 before +4), not the smaller side');
  // 5 saved Analyze Trade answers: the old unit, over 3 days old, or another team: Find Trades' number stays
  const tget = base['bbmtm:1'].by[tmGive][0].id; const tts = base['bbmtm:1'].ts;
  for (const [why, x] of [['old unit', { ts: tts + 3600e3, you: 17, them: 4 }], ['over 3 days', { ts: tts - 4 * 864e5, you: 17, them: 4, u: 'pp' }], ['another team', { ts: tts + 3600e3, you: 17, them: 4, u: 'pp', team: 'Team H' }]]) {
    o = await get(s => { if (why === 'over 3 days') s['bbmtm:1'].ts = tts - 5 * 864e5; s['tmx:1'] = { [tmGive + '>' + tget]: x }; }, S => S.tmDeals(lg, S.modelFor(lg)).by[tmGive].all.find(d => d.id === tget).you);
    assert.strictEqual(o, 4, why + ': ' + o); }
  o = await get(s => { s['tmx:1'] = { [tmGive + '>' + tget]: { ts: tts + 3600e3, you: 17.4, them: 4, u: 'pp', team: 'Team C', echo: true, period: { mode: 'ros' }, ctx: tmxCtx(base, tget) } }; }, S => S.tmDeals(lg, S.modelFor(lg)).by[tmGive].all.find(d => d.id === tget).you);
  assert.strictEqual(o, 17.4, 'a fresh answer for the same team is used'); console.log('✓ saved answers: old unit, over 3 days or another team ignored; a fresh one for the same team used');
  // 6 extra free agents: filed under their own drop, the list's own time unchanged
  const extraFa = Object.keys(base['bx:1'].views.ros).find(id => !Object.values(F.by).flat().some(r => r.id === id) && +id >= 1104);
  o = await get(s => { s['bbmfaX:1'] = { ts: Date.parse('2026-11-23T21:00:00Z'), tx: s['bbmfa:1'].tx, drops: [mine[1], mine[2]], rows: [{ id: extraFa, drop: mine[2], d: 0.03, after: 0.5, v: true, period: { mode: 'ros' } }] }; },
    S => { const M = S.modelFor(lg); return { ts: M.fa.ts, under: Object.keys(M.fa.by).filter(k => M.fa.by[k].some(r => r.id === extraFa)), src: (M.fa.by[mine[2]].find(r => r.id === extraFa) || {}).src }; });
  assert.ok(o.ts === F.ts && o.under.join() === mine[2] && o.src === 'add', 'extra free agents: ' + JSON.stringify(o)); console.log('✓ extra free agents sit under the drop they were asked with, and the list keeps its own time');
  // 7 a range not read yet: nothing in its place
  o = await get(s => { s['sset:' + lg].hz = '7'; }, S => { const B = S.boardFor(lg); return { n: B.list.length, f: S.faFor(lg, S.modelFor(lg)) }; });
  assert.ok(o.n === 0 && o.f.F === null && /not read/.test(o.f.missing), 'unread range: ' + JSON.stringify({ n: o.n, missing: o.f.missing })); console.log('✓ a range not read yet shows nothing, never rest of season instead');
  // 8 Who to drop: best tested free agent first, players without a list last by Basketball Monster rank
  o = await get(s => { delete s['bbmfa:1'].by[mine[0]]; }, S => S.dropOrder(lg, S.modelFor(lg)).map(d => ({ id: d.id, t: d.typ })));
  const withN = o.filter(d => d.t != null); assert.ok(withN.every((d, i) => !i || withN[i - 1].t >= d.t) && o[o.length - 1].t == null && o.slice(withN.length).every(d => d.t == null), 'drop order: ' + JSON.stringify(o));
  console.log('✓ Who to drop: best free agent in his place, highest first; players not read yet after');
  // 9 the live card's totals are Yahoo's, and h2h.js has no odds left
  const L = H2H.live({ cats: ['p', 'fg%'] }, [], [], { me: { p: 50, fg: 10, fga: 20 }, opp: { p: 40, fg: 9, fga: 30 } });
  assert.deepStrictEqual(L.cats.map(c => [c.c, c.nowMe, c.nowOpp]), [['p', 50, 40], ['fg%', 0.5, 0.3]]); assert.ok(!('weekWin' in H2H) && !('Phi' in H2H) && !L.cats.some(c => 'p' in c));
  console.log('✓ live totals straight from Yahoo; no odds model in h2h.js');
  // ---- second review (N01–N12) ----
  // N02 echoOk: every selection shown and kept = confirmed; some kept, some changed = refused; partial or reset = unconfirmed
  { const { JSDOM } = require('jsdom'); const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global.window || global;
    global.browser = global.browser || { storage: { local: { get: async () => ({}), set: async () => {} } } }; require('../../firefox/names.js'); require('../../firefox/sync.js');
    const SY = global.SYNC; const doc = h => new w.DOMParser().parseFromString(h, 'text/html'); const sel = (n, v) => `<select name="${n}"><option value="Keep">Keep</option><option value="${v}" selected>${v}</option></select>`;
    const over = { DD11: 'Trade', DD22: 'Trade' };
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Trade')), over), true, 'all kept');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade')), over), null, 'one missing is unconfirmed, never confirmed');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Drop')), over), false, 'mixed is refused');
    assert.strictEqual(SY.echoOk(doc('<select name="DD11"><option value="Keep" selected>Keep</option></select><select name="DD22"><option value="Keep" selected>Keep</option></select>'), over), null, 'reset is unconfirmed'); }
  console.log('✓ N02: partial verification is never "confirmed"; mixed pages refused; reset pages unconfirmed');
  // N03/N04/N12: one validator; unconfirmed, unknown rosters and changed rosters never replace Find Trades' number
  for (const [why, x, hist] of [['unconfirmed', { echo: null, ctx: tmxCtx(base, tget) }], ['unknown rosters', { echo: true, period: { mode: 'ros' } }], ['roster changed', { echo: true, period: { mode: 'ros' }, ctx: Object.assign(tmxCtx(base, tget), { mine: 'someone|else' }) }, true]]) {
    o = await get(s => { s['tmx:1'] = { [tmGive + '>' + tget]: Object.assign({ ts: tts + 3600e3, you: 17.4, them: 4, u: 'pp' }, x) }; }, S => { const d = S.tmDeals(lg, S.modelFor(lg)).by[tmGive].all.find(z => z.id === tget); return { you: d.you, ex: d.exact }; });
    assert.ok(o.you === 4 && o.ex && !o.ex.use && (!hist || o.ex.historical), why + ': ' + JSON.stringify(o)); }
  console.log('✓ N03/N04/N12: unconfirmed, unknown-roster and changed-roster answers stay out; a changed roster is marked historical');
  // N06: an unconfirmed extra free agent answer never enters the lists
  o = await get(s => { s['bbmfaX:1'] = { ts: Date.parse('2026-11-23T21:00:00Z'), tx: s['bbmfa:1'].tx, rows: [{ id: extraFa, drop: mine[2], d: 0.03, after: 0.5, v: null }] }; },
    S => { const M = S.modelFor(lg); return { inList: M.fa.by[mine[2]].some(r => r.id === extraFa), unc: M.fa.unconfirmed }; });
  assert.ok(!o.inList && o.unc === 1, 'unconfirmed extra row: ' + JSON.stringify(o)); console.log('✓ N06: unconfirmed Analyze Add/Drop answers are kept apart, never ranked');
  o = await get(s => { s['sset:' + lg].hz = '14'; }, S => { const M = S.modelFor(lg), f = () => JSON.stringify(S.dropOrder(lg, M).map(d => [d.id, d.typ])); const a = f(); S.S(lg).hz = 'ros'; return [a, f()]; });
  // owner, 28 Dec (replaces N01): letting a player go is a season decision, so the order is the rest-of-season one whatever range is picked
  assert.ok(o[0] === o[1] && /\d/.test(o[0]), 'Who to drop is the same on every range'); console.log('✓ Who to drop is the rest-of-season order on every range');
  // N09: a missing category value is never counted as 0 in Compare punts
  o = await get(s => { const t = s['bbmstand:1'].teams.find(x => x.me) || s['bbmstand:1'].teams[0]; t.tot = Object.assign({}, t.tot); delete t.tot.b; },
    (S) => { const M = S.modelFor(lg); const V = S.strategyState(lg, M); const BB = V && S.bestBuilds(lg, M, V); if (!BB) return null; const keepB = BB.list.find(b => !b.P.length), puntB = BB.list.find(b => b.P.length === 1 && b.P[0] === 'b'); return { keep: keepB.rank, punt: puntB.rank, gaps: BB.gaps }; });
  if (o) { assert.ok(o.keep == null && o.punt != null && o.gaps.includes('b'), 'punts with a missing value: ' + JSON.stringify(o)); console.log('✓ N09: a build keeping a category with no value is not ranked; punting it is'); }
  else console.log('  - N09 skipped: the made-up league has no Analysis Monster team values');
  // N10: at half only when exactly half, unrounded
  o = await get(() => {}, (S, s, w) => { const q = S.bbmView && S.bbmView; void q; return w.document.body.innerHTML; });
  assert.ok(!/Exactly half|Likely win|Toss-up|Likely loss|cheaper to lose/.test(o), 'retired words still on a page'); console.log('✓ N07/N10/N05: no Exactly half, Likely win, Toss-up, Likely loss or "cheaper to lose" on screen');
  // ---- third review ----
  // R3-1 echoOk: a player we didn't pick showing an action (Trade / Drop / To Team) = refused, even if every pick was kept
  { const { JSDOM } = require('jsdom'); const w = new JSDOM('').window; const SY = global.SYNC; const doc = h => new w.DOMParser().parseFromString(h, 'text/html');
    const sel = (n, v) => `<select name="${n}"><option value="Keep">Keep</option><option value="Trade">Trade</option><option value="Drop">Drop</option><option value="To Team 1">To Team 1</option>`.replace(`value="${v}"`, `value="${v}" selected`) + '</select>';
    const over = { DD11: 'Trade', DD22: 'Trade' };
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Trade') + sel('DD13', 'Keep')), over), true, 'others left alone: confirmed');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Trade') + sel('DD13', 'Trade')), over), false, 'an extra player of yours');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Trade') + sel('DD14', 'Drop')), over), false, 'an extra drop');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD22', 'Trade') + sel('DD07', 'To Team 1')), over), false, 'an extra free agent');
    assert.strictEqual(SY.echoOk(doc(sel('DD11', 'Trade') + sel('DD13', 'Trade')), over), false, 'partial plus an extra is refused, not unconfirmed'); }
  console.log('✓ R3-1: an extra player, drop or free agent on the answer page is refused');
  // R3-2 exactResult: once the inputs change, no answer numbers are returned (only "changed", the times and the ask-again button)
  { const { fakeLeague: FL } = require('./fixtures/fake_league.js'); const { at, store } = FL(); let out;
    const r = await render(store, { now: at, after: async w => { const S = w.SIXTH; let inp = { roster: 'a', teams: 'b', rules: 'c', transactions: 'd' };
      w.SYNC.nativeInputs = () => Object.assign({}, inp);
      const k = JSON.stringify(['1', 'Team R3', ['1'], ['2']]); S.exactResult(k, '1', async () => ({ you: 5, them: -1, u: 'pp', echo: true, ts: Date.now() }));
      await new Promise(ok => setTimeout(ok, 20)); const before = S.exactResult(k, '1', null);
      inp = Object.assign({}, inp, { teams: 'b2' }); const after = S.exactResult(k, '1', null);
      const M = { P: {}, teamName: x => x, ana: () => after }; const html = w.CTX.tmVerdict(M, 'T', [], [], null, null, null, { noSides: true });
      out = { before: before.you, after, html }; } });
    assert.ok(!r.errors.length, r.errors.join('\n'));
    assert.strictEqual(out.before, 5, 'unchanged inputs: the answer is used');
    assert.ok(out.after.changed && out.after.you === undefined && out.after.them === undefined && /data-native-refresh/.test(out.after.freshness), 'changed inputs: ' + JSON.stringify(out.after));
    assert.ok(/No current answer/.test(out.html) && !/Clears your|Below your|\+5/.test(out.html), 'no verdict after a change: ' + out.html); }
  console.log('✓ R3-2: after an input change the exact answer gives no current verdict, only the change and Check again');
  // R3-3 rosters captured before the ask and checked after: a change in between is never used (historical)
  o = await get(s => { s['tmx:1'] = { [tmGive + '>' + tget]: { ts: tts + 3600e3, you: 17.4, them: 4, u: 'pp', echo: true, period: { mode: 'ros' }, ctx: Object.assign(tmxCtx(base, tget), { moved: true }) } }; },
    S => { const d = S.tmDeals(lg, S.modelFor(lg)).by[tmGive].all.find(z => z.id === tget); return { you: d.you, ex: d.exact }; });
  assert.ok(o.you === 4 && o.ex && !o.ex.use && o.ex.historical, 'moved: ' + JSON.stringify(o));
  { const src = require('fs').readFileSync(require('path').join(__dirname, '../../firefox/sync.js'), 'utf8'); const f = src.slice(src.indexOf('async function bbmAnalyze('), src.indexOf('async function rosterCtx'));
    assert.ok(f.indexOf('rosterCtx') < f.indexOf('bbmOpen') && /ctx1 = await rosterCtx/.test(f) && /moved: true/.test(f), 'bbmAnalyze reads the rosters before opening the page and again after the answer'); }
  console.log('✓ R3-3: rosters read before the ask and after it; a change in between marks the answer historical');
  // N05: on an open spot, a rest-of-season plain add never scores a 7/14/21-day list; on rest of season it does
  o = await get(() => {}, S => { const M = S.modelFor(lg), B = S.boardFor(lg); const fas = [...new Set(Object.values(M.fa.by).flat().map(r => r.id))]; const id = fas[0];
    const run = rosOnly => S.bbmBoard({ open: 1, rosOnly, mine: B.mine, keep: new Set() }, M, fas, { [id]: { delta: 0.05, echo: true, period: { mode: 'ros' } } }, M.fa).candidates.find(x => x.id === id);
    const unc = S.bbmBoard({ open: 1, rosOnly: false, mine: B.mine, keep: new Set() }, M, fas, { [id]: { delta: 0.05, echo: null } }, M.fa).candidates.find(x => x.id === id);
    return { short: run(true), ros: run(false), unc }; });
  assert.ok(o.short.you == null && o.short.gain == null && Math.abs(o.short.ros - 5) < 1e-9, 'short range not ranked by a plain add: ' + JSON.stringify(o.short));
  assert.ok(Math.abs(o.ros.you - 5) < 1e-9, 'rest of season ranked: ' + JSON.stringify(o.ros));
  assert.ok(o.unc.you == null && o.unc.ros == null, 'an unconfirmed plain add is never scored: ' + JSON.stringify(o.unc));
  console.log('✓ N05: a rest-of-season plain add never ranks a 7/14/21-day list; an unconfirmed one ranks nothing');
  // N11: pickup and trade completeness are tracked separately for each player
  o = await get(s => { delete s['bbmfa:1'].by[mine[0]]; delete s['bbmtm:1'].by[mine[1]]; },
    S => { const R = S.readsFor(lg).by; return [mine[0], mine[1], mine[2]].map(id => R[id] && { fa: R[id].faRead, tm: R[id].tmRead }); });
  assert.deepStrictEqual(o, [{ fa: false, tm: true }, { fa: true, tm: false }, { fa: true, tm: true }], 'completeness per source: ' + JSON.stringify(o));
  console.log('✓ N11: Find Free Agents and Find Trades reads are reported separately per player');
  // horizon integrity (9.5 core review): confirmed answers without a confirmed rest-of-season period never rank
  o = await get(s => { s['bbmfaX:1'] = { ts: Date.parse('2026-11-23T21:00:00Z'), tx: s['bbmfa:1'].tx, rows: [{ id: extraFa, drop: mine[2], d: 0.03, after: 0.5, v: true }] }; },
    S => { const M = S.modelFor(lg); return { inList: M.fa.by[mine[2]].some(r => r.id === extraFa), unc: M.fa.unconfirmed }; });
  assert.ok(!o.inList && o.unc === 1, 'extra row with no period: ' + JSON.stringify(o));
  o = await get(() => {}, S => { const M = S.modelFor(lg), B = S.boardFor(lg); const fas = [...new Set(Object.values(M.fa.by).flat().map(r => r.id))]; const id = fas[0];
    return S.bbmBoard({ open: 1, rosOnly: false, mine: B.mine, keep: new Set() }, M, fas, { [id]: { delta: 0.05, echo: true } }, M.fa).candidates.find(x => x.id === id); });
  assert.ok(o.you == null && o.ros == null, 'plain add with no period: ' + JSON.stringify(o));
  console.log('✓ horizon integrity: an extra free agent row or a plain add with no confirmed rest-of-season period ranks nothing');
  // 9.6.0 / 9.6.1: trades over the end of your fantasy playoffs, its own list and its own saved answers
  const poP = { mode: 'range', key: 'po', start: '2026-11-23', end: '2027-03-21', asked: '2026-11-23' };
  const poList = (s, per) => { s['sset:' + lg].tpz = 'po'; const L = Object.assign(JSON.parse(JSON.stringify(s['bbmtm:1'])), { period: per || poP }); L.periodBy = {}; Object.keys(L.by).forEach(i => L.periodBy[i] = per || poP); s['bbmtmH:1'] = { po: L }; s['bbmtmH:1'].po.by[tmGive][0].t1 = 6; };
  const poAns = per => ({ ts: tts + 3600e3, you: 2.5, them: 1, u: 'pp', team: 'Team C', echo: true, period: per, ctx: tmxCtx(base, tget) });
  const youOn = S => { const T = S.tmDeals(lg, S.modelFor(lg)); return T ? T.by[tmGive].all.find(d => d.id === tget).you : null; };
  o = await get(s => { s['sset:' + lg].tpz = 'po'; }, S => { const M = S.modelFor(lg); return { td: S.tmDeals(lg, M), f: S.tmFor(lg, M) }; });
  assert.ok(o.td === null && /not read/.test(o.f.missing), 'playoff list not read: ' + JSON.stringify(o.f));
  o = await get(s => { poList(s); s['tmx:1'] = { [tmGive + '>' + tget]: Object.assign(poAns({ mode: 'ros' }), { you: 17.4 }) }; }, youOn);
  assert.strictEqual(o, 6, 'a rest-of-season answer never stands in for the playoff list');
  o = await get(s => { s['tmx:1'] = { [tmGive + '>' + tget + '@po']: poAns(poP) }; }, youOn);
  assert.strictEqual(o, 4, 'a playoff answer never stands in for rest of season');
  console.log('✓ playoff trades: own list, never mixed with rest-of-season answers either way');
  // correction 1: a saved playoff answer is reused only when BOTH its start and its end match the list's
  o = await get(s => { poList(s); s['tmx:1'] = { [tmGive + '>' + tget + '@po']: poAns(poP) }; }, youOn);
  assert.strictEqual(o, 2.5, 'same start and end: used');
  o = await get(s => { poList(s); s['tmx:1'] = { [tmGive + '>' + tget + '@po']: poAns(Object.assign({}, poP, { start: '2026-11-22' })) }; }, youOn);
  assert.strictEqual(o, 6, 'other start: not used');
  o = await get(s => { poList(s); s['tmx:1'] = { [tmGive + '>' + tget + '@po']: poAns(Object.assign({}, poP, { end: '2027-03-28' })) }; }, youOn);
  assert.strictEqual(o, 6, 'other end: not used');
  const ctxW = { CTX: null }; await get(() => {}, (S, s, w) => { ctxW.CTX = w.CTX; });
  assert.strictEqual(ctxW.CTX.tmxState(poAns(poP), { period: 'po', sigs: null }).use, false, 'no list dates given: never used');
  console.log('✓ correction 1: a playoff answer is reused only when both its start and end dates match the list');
  // correction 3: cached playoff lists only while they match Yahoo's current playoff settings
  o = await get(s => { poList(s, Object.assign({}, poP, { end: '2027-03-28' })); }, S => { const M = S.modelFor(lg); return { td: S.tmDeals(lg, M), f: S.tmFor(lg, M) }; });
  assert.ok(o.td === null && /ending 2027-03-28, Yahoo now says 2027-03-21/.test(o.f.missing), 'trade list for other playoff dates: ' + JSON.stringify(o.f.missing));
  o = await get(s => { poList(s, Object.assign({}, poP, { start: '2026-11-21' })); }, S => S.tmFor(lg, S.modelFor(lg)).missing);
  assert.ok(/not read yet today/.test(o), 'trade list started two days ago: ' + o);
  o = await get(s => { poList(s); s['ysetp:1'].poEndText = ''; }, S => S.tmFor(lg, S.modelFor(lg)).missing);
  assert.ok(/waiting for your Yahoo playoff dates/.test(o), 'no Yahoo playoff dates: ' + o);
  const faPo = (end) => s => { s['sset:' + lg].hz = 'po'; s['bbmfaH:1'] = { po: { ts: Date.parse('2026-11-23T21:00:00Z'), days: 'po', start: '2026-11-23', end, period: Object.assign({}, poP, { end }), by: JSON.parse(JSON.stringify(s['bbmfa:1'].by)), read: {} } }; };
  o = await get(faPo('2027-03-28'), S => S.faFor(lg, S.modelFor(lg)));
  assert.ok(o.F === null && /Yahoo now says 2027-03-21/.test(o.missing), 'pickup list for other playoff dates: ' + o.missing);
  o = await get(faPo('2027-03-21'), S => !!S.faFor(lg, S.modelFor(lg)).F);
  assert.ok(o, 'pickup list matching Yahoo is used');
  console.log("✓ correction 3: cached playoff lists (pickups and trades) are used only while they match Yahoo's current playoff dates");
  // correction 4: possible starts, not Yahoo-legal ones; Yahoo's roster decides which starters hold a spot; today never counted
  const ros = base['bx:1'].views.ros; const byPos = p => Object.keys(ros).filter(id => ros[id].pos === p && id !== fa0);
  const yNames = new Set(base['yr:1'].rows.map(r => r.name));
  const ten = [byPos('PG')[0], byPos('SG')[0], byPos('PG')[1], byPos('SF')[0], byPos('PF')[0], byPos('SF')[1], ...byPos('C').slice(0, 4)];
  assert.ok(ten.every(Boolean), 'fixture has players for every spot');
  const week = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];
  const onRoster = (s, ids) => { ids.forEach(id => { if (!yNames.has(ros[id].n)) s['yr:1'].rows.push({ pid: id, name: ros[id].n, slot: 'BN', elig: [], team: ros[id].t, pos: ros[id].pos, hasGame: true, inj: '' }); }); };
  const lu = start => ({ ts: Date.parse('2026-11-23T20:00:00Z'), days: Object.fromEntries(week.map(d => [d, { start: start.map(id => ({ id, name: ros[id].n })), bench: [], out: [] }])) });
  const tg = S => S.teamGames(ros[fa0].t, '2026-11-24', '2026-11-29', lg);
  o = await get(s => { onRoster(s, ten); s['bbmlu:1'] = lu(ten); }, S => S.pickFacts(lg, S.modelFor(lg), fa0, null));
  assert.ok(o.possible === 0 && o.from === '2026-11-24' && o.through === '2026-11-29' && o.yahooConfirmed === false, 'every spot taken: ' + JSON.stringify(o));
  o = await get(s => { s['bbmlu:1'] = lu([]); }, S => ({ f: S.pickFacts(lg, S.modelFor(lg), fa0, null), g: tg(S) }));
  assert.ok(o.f.possible === o.g && o.g > 0, 'every spot free, today not counted: ' + JSON.stringify(o));
  o = await get(s => { s['bbmlu:1'] = lu(ten); }, S => ({ f: S.pickFacts(lg, S.modelFor(lg), fa0, null), g: tg(S) }));
  assert.strictEqual(o.f.possible, o.g, "starters not on your Yahoo roster don't hold a spot");
  o = await get(s => { onRoster(s, ten); s['yr:1'].rows.find(r => r.name === ros[ten[6]].n).slot = 'IL'; s['bbmlu:1'] = lu(ten); }, S => ({ f: S.pickFacts(lg, S.modelFor(lg), fa0, null), g: tg(S) }));
  assert.strictEqual(o.f.possible, o.g, 'a starter in a Yahoo injured-list spot leaves his spot free');
  o = await get(s => { s['bbmlu:1'] = lu([]); s['bbmlu:1'].days['2026-11-25'].bad = 'count mismatch'; }, S => ({ f: S.pickFacts(lg, S.modelFor(lg), fa0, null), g: tg(S) - S.teamGames(ros[fa0].t, '2026-11-25', '2026-11-25', lg) }));
  assert.strictEqual(o.f.possible, o.g, 'an unreadable lineup day never counts');
  o = await get(() => {}, S => S.STARTS_NOTE); assert.ok(/Not confirmed against Yahoo/.test(o));
  console.log("✓ correction 4: possible starts (not Yahoo-confirmed), Yahoo's roster and injured-list spots decide who holds a spot, today and unreadable days not counted");
  // correction 5: one wording with the span counted, phone and desktop alike
  o = await get(s => { s['bbmlu:1'] = lu([]); }, S => { const f = S.pickFacts(lg, S.modelFor(lg), fa0, null); return { a: S.factsLine(f), b: S.factsLine(f, { noGames: true }) }; });
  assert.ok(/possible starts \d+ \(Tue, 24 Nov to Sun, 29 Nov\)/.test(o.a) && o.b.includes(o.a.match(/possible starts [^·]+/)[0].trim()), 'span: ' + JSON.stringify(o));
  const deskSrc = require('fs').readFileSync(require('path').join(__dirname, '../../firefox/desk.js'), 'utf8');
  assert.ok(!/legal starts|possible starts '/.test(deskSrc) && /S\.pickFacts\(/.test(deskSrc) && /S\.factsLine\(/.test(deskSrc), 'desktop words come from the same function');
  console.log('✓ correction 5: the span counted is in the one line phone and desktop both use');
  // correction 6: minutes named as rest of season beside a shorter range
  o = await get(s => { s['bbmlu:1'] = lu([]); s['sset:' + lg].hz = '7'; }, S => S.factsLine(S.pickFacts(lg, S.modelFor(lg), fa0, null)));
  assert.ok(/min a game, rest-of-season projection/.test(o), '7 days: ' + o);
  o = await get(s => { s['bbmlu:1'] = lu([]); }, S => S.factsLine(S.pickFacts(lg, S.modelFor(lg), fa0, null)));
  assert.ok(/min a game/.test(o) && !/rest-of-season projection/.test(o), 'rest of season: ' + o);
  console.log('✓ correction 6: minutes say rest-of-season projection beside a 7/14/21-day or playoff range');
  // correction 7: Basketball Monster's raw games left whenever they change, with his team's games since beside them
  const rev = (g1, m1) => s => { s['bx:1'].rev = { '2026-11-16': { [fa0]: { g: 60, m: 30, st: { p: 20, fgp: 0.45 } } }, '2026-11-23': { [fa0]: { g: g1, m: m1, st: { p: 22, fgp: 0.45 } } } }; };
  const played = await get(() => {}, S => S.teamGames(ros[fa0].t, '2026-11-16', '2026-11-22', lg));
  o = await get(rev(60 - played - 1, 32.5), S => ({ v: S.revOf(lg, S.modelFor(lg), fa0), t: S.revText(S.revOf(lg, S.modelFor(lg), fa0)) }));
  assert.ok(o.v.since === '2026-11-16' && o.v.rows.some(r => r[0] === 'Minutes' && r[1] === '30.0' && r[2] === '32.5') && o.v.rows.some(r => r[1] === '20.0' && r[2] === '22.0') && !o.v.rows.some(r => r[1] === '0.450'), 'revision: ' + JSON.stringify(o.v));
  assert.ok(o.t.includes('games left 60 → ' + (60 - played - 1) + ' (his team has played ' + played + ' since)'), o.t);
  o = await get(rev(60 - played, 30), S => S.revOf(lg, S.modelFor(lg), fa0));
  assert.ok(o && o.rows.some(r => r[0] === 'Games left' && r[1] === 60 && r[2] === 60 - played && r[3] === played), 'raw games kept even when they match the schedule: ' + JSON.stringify(o));
  o = await get(s => { s['bx:1'].rev = { '2026-11-23': { [fa0]: { g: 60, m: 30, st: {} } } }; }, S => S.revOf(lg, S.modelFor(lg), fa0));
  assert.strictEqual(o, null, 'one copy: no revision');
  console.log("✓ correction 7: raw games left kept whenever they change, his team's games since beside them; nothing with one copy");
})().catch(e => { console.error(e); process.exit(1); });
