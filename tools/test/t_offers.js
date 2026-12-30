// Trade offers (owner, 8 Dec): Yahoo's team page links each pending trade to its own page; the reader finds those links by what
// they are and reads each offer's players, other team and direction. Then the desktop's Offers tab shows each offer with Trade
// Monster's Analyze Trade for exactly that deal (one ask each), and a received offer is in the inbox.
// The Yahoo pages here are made up (no live offer has been seen yet): when one is, save it trimmed in fixtures and test it here.
// Run: node tools/test/t_offers.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const SY = global.SYNC;
const doc = h => new w.DOMParser().parseFromString(h, 'text/html');
const YH = 'https://basketball.fantasysports.yahoo.com';

// 1 the team page: offer links found, other trade-ish links left out
const team = doc(`<div><a href="/nba/1/1/pendingtrade?trid=1.t.55">View trade</a><a href="${YH}/nba/1/1/viewtrade/56">Review</a>
  <a href="/nba/1/1/proposetrade?stage=1">Propose trade</a><a href="/nba/1/transactions?transactionsfilter=trade">Trades</a><a href="/nba/1/1/tradeblock">Block</a><a href="/nba/2/1/pendingtrade?trid=9">other league</a></div>`);
const links = SY.offerLinks(team, '1');
assert.deepStrictEqual(links, [YH + '/nba/1/1/pendingtrade?trid=1.t.55', YH + '/nba/1/1/viewtrade/56'], 'offer links: ' + JSON.stringify(links));
console.log('✓ team page: 2 offer links, not Propose / transactions / block / another league');

// 1b Yahoo's Pending Transactions box (owner's screenshot, 8 Dec): each line says who and which way; its link is "View Proposed Trade"
const pend = SY.pendingTrades(doc(`<section><h3>Pending Transactions</h3><ul>
  <li><span>You have proposed a trade to SlavicSlayer A BallBro Story</span><a href="/nba/1/1/viewtrade?trid=1.pt.7">View Proposed Trade</a></li>
  <li><span>Kumbucket! Yessir yessir has proposed a trade to you</span><a href="/nba/1/1/viewtrade?trid=1.pt.8">View Proposed Trade</a></li>
  <li><span>You have proposed a trade to The Hot Mic PodzCast</span><a href="/nba/2/1/viewtrade?trid=2.pt.9">View Proposed Trade</a></li></ul></section><a href="/nba/1/1/proposetrade">Propose trade</a>`), '1');
assert.strictEqual(pend.length, 2, JSON.stringify(pend));
assert.ok(pend[0].dir === 'out' && pend[0].team === 'SlavicSlayer A BallBro Story' && pend[1].dir === 'in' && pend[1].team === 'Kumbucket! Yessir yessir', JSON.stringify(pend));
console.log('✓ Pending Transactions: sent and received lines, the other team, Yahoo’s link; another league left out');

// 1c the transactions page: a completed trade is kept apart (rows.trades) and never counted as an add or drop
const txd = SY.parseTx(doc(`<table><tr><td><span title="Traded Player"></span><span title="Traded Player"></span></td>
  <td><div class="Pbot-xs"><a href="/nba/players/1">Player One</a><h6>To Team B</h6></div><div class="Pbot-xs"><a href="/nba/players/2">Player Two</a><h6>To Team A</h6></div></td>
  <td><a href="/nba/1/1">Team A</a> <a href="/nba/1/2">Team B</a><span class="F-timestamp">Dec 5, 9:15 pm</span></td></tr>
  <tr><td><span title="Added Player"></span></td><td><div class="Pbot-xs"><a href="/nba/players/3">Free Guy</a><h6>Free Agent</h6></div></td><td><a href="/nba/1/3">Team C</a><span class="F-timestamp">Dec 5, 8:00 pm</span></td></tr></table>`), '1');
assert.strictEqual(txd.length, 1, 'only the add is a row: ' + JSON.stringify(txd));
assert.ok(txd.trades.length === 1 && txd.trades[0].players.map(p => p.name).join() === 'Player One,Player Two' && txd.trades[0].tids.join() === '1,2', JSON.stringify(txd.trades));
console.log('✓ transactions: a trade is its own entry (both players, both teams), not an add or a drop');

// 1d the log of every trade you've sent: sides kept from your roster at the time; accepted only when the players really moved
{ const R = (...n) => n.map(name => ({ name })), of = (rows, links) => ({ ts: 1, rows, links: links == null ? rows.length : links }); const u = YH + '/nba/1/1/viewtrade?trid=7';
  const o7 = { url: u, dir: 'out', tid: '2', team: 'Team B View Proposed Trade', players: [{ name: 'My Guy' }, { name: 'Their Guy' }] }, oin = { url: YH + '/nba/1/1/viewtrade?trid=8', dir: 'in', players: [{ name: 'A B' }, { name: 'C D' }] };
  const a = SY.offerLog(null, of([o7, oin]), R('My Guy', 'Other'), 10); assert.deepStrictEqual(a.rows.map(r => [r.k, r.team, r.give, r.get, r.state, r.first]), [['7', 'Team B', ['My Guy'], ['Their Guy'], 'open', 10]]);
  assert.strictEqual(SY.offerLog(a, of([], 1), R('My Guy'), 20).rows[0].state, 'open', 'an unread link closes nothing'); assert.strictEqual(SY.offerLog(a, { err: 'x', rows: [] }, R('My Guy'), 20).rows[0].state, 'open');
  const no = SY.offerLog(a, of([]), R('My Guy', 'Other'), 20); assert.ok(no.rows[0].state === 'closed' && no.rows[0].closed === 20);
  assert.strictEqual(SY.offerLog(a, of([]), R('Their Guy', 'Other'), 20).rows[0].state, 'accepted'); assert.strictEqual(SY.offerLog(no, of([]), R('Their Guy', 'Other'), 30).rows[0].state, 'accepted', 'the roster caught up a sync later');
  console.log('✓ sent trades are logged with both sides, and marked accepted only when the players moved'); }

// 2 an offer page: players, the other team (not yours), direction from the buttons
const offerIn = doc(`<h1><a href="/nba/1/1">Team A</a> and <a href="/nba/1/2">Team B</a></h1>
  <table><tr><td><a href="https://sports.yahoo.com/nba/players/1000">Avery Ashby</a></td><td><a href="/nba/players/1001">Blake Ashby</a></td></tr></table>
  <p>This trade offer expires Dec 10, 11:00 pm.</p><button>Accept Trade</button><button>Reject Trade</button>`);
const o = SY.parseOffer(offerIn, '1', '1');
assert.ok(o && o.tid === '2' && o.dir === 'in' && o.players.length === 2 && /expires Dec 10/.test(o.expires), JSON.stringify(o));
const offerOut = SY.parseOffer(doc(`<a href="/nba/1/3">Team C</a><a href="/nba/players/1">A</a><a href="/nba/players/2">B</a><input type="submit" value="Cancel Trade">`), '1', '1');
assert.ok(offerOut && offerOut.dir === 'out' && offerOut.tid === '3', JSON.stringify(offerOut));
assert.strictEqual(SY.parseOffer(doc('<a href="/nba/1/2">Team B</a><a href="/nba/players/1">A</a>'), '1', '1'), null, 'one player is not an offer');
console.log('✓ offer page: players, other team, received (Accept/Reject) or sent (Cancel), expiry');

// what became of an offer: only Yahoo's plain statement counts, never a button, a condition or page code
const end = h => SY.offerEnd(doc(h));
assert.strictEqual(end('<p>This trade has been rejected.</p>'), 'rejected'); assert.strictEqual(end('<p>This trade proposal was withdrawn.</p>'), 'withdrawn'); assert.strictEqual(end('<p>Your trade offer has expired.</p>'), 'expired'); assert.strictEqual(end('<p>The trade was vetoed.</p>'), 'vetoed');
assert.strictEqual(end('<button>Reject Trade</button><p>If the trade is accepted it will be processed.</p><script>new Error("trade expired")</script>'), null);
{ const L = SY.offerLog(null, { rows: [{ url: YH + '/nba/1/1/viewtrade?trid=9', dir: 'out', team: 'Team B', players: [] }], links: 1 }, [], 5); assert.ok(L.rows[0].by === true && L.seen['9'].ts === 5, 'already open when first seen: "by" that day');
  const M = SY.offerLog(L, { rows: [{ url: YH + '/nba/1/1/viewtrade?trid=9', dir: 'out', players: [] }, { url: YH + '/nba/1/1/viewtrade?trid=10', dir: 'out', players: [], sent: 'Dec 11, 9:00 am' }], links: 2 }, [], 9); const n = M.rows.find(r => r.k === '10'); assert.ok(n.by === false && n.sent === 'Dec 11, 9:00 am', JSON.stringify(n)); }
console.log('✓ offers: the day sent, and rejected / withdrawn / expired / vetoed only when Yahoo says so');

// completed trades on Yahoo's transactions page: one row per team, the icon spanning them (layout from a real trade, 10 Dec)
const side = (ps, tid, icon) => `<tr>${icon ? '<td rowspan="2"><span class="F-icon Fz-xl F-trade"></span></td>' : ''}<td>${ps.map(([id, n]) => `<p><a href="https://sports.yahoo.com/nba/players/${id}">${n}</a> <a href="https://sports.yahoo.com/nba/players/${id}/news"></a></p>`).join('')}</td><td>Traded to</td><td><a href="${YH}/nba/1/${tid}">Team ${tid}</a><span class="F-timestamp">Dec 10, 12:27 am</span></td></tr>`;
const tp = SY.parseTx(doc('<table>' + side([['11', 'Ann One'], ['12', 'Ben Two']], '8', true) + side([['13', 'Cal Three']], '9') + '</table>'), '1').trades;
assert.ok(tp.length === 1 && tp[0].tids.join() === '8,9' && tp[0].players.map(p => p.pid + '>' + p.to).join() === '11>8,12>8,13>9', JSON.stringify(tp));
{ const a = SY.txMerge(null, [], tp), b = SY.txMerge(a.H, [], tp); assert.ok(a.fresh === 1 && b.fresh === 0 && b.overlap && b.H.trades.length === 1, 'a trade is kept once'); }
console.log('✓ completed trades: who went to which team, each kept once for the season');

// 3 the desktop: the Offers tab scores the received offer once, with the sides from the rosters; Matchup lists it as a to-do
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const sc = store['lgscan:1']; const mine = store['yr:1'].rows[0].name, theirs = sc.teams.find(t => t.tid === '2').players[0];
  store['yoffers:1'] = { ts: Date.parse(at), src: 'page', links: 1, rows: [{ url: YH + '/nba/1/1/pendingtrade?trid=1.t.55', tid: '2', dir: 'in', expires: 'expires Dec 10',
    players: [{ yid: '1', name: theirs }, { yid: '2', name: mine }] }] };
  const calls = []; const out = {};
  const r = await render(store, { now: at, page: 'desk.html',
    stub: w2 => { w2.SYNC = w2.SYNC || {}; w2.SYNC.bbmAnalyze = async (l, them, give, get, drop) => { calls.push({ them, give, get, drop }); return { ts: Date.now(), you: 4, them: 1, gains: {} }; }; },
    after: async (w2, settle) => { const $ = s => w2.document.querySelector(s); const txt = () => $('#out').textContent.replace(/\s+/g, ' ');
      $('#dnav [data-dtab="week"]').click(); await settle(400); $('#bellBtn').click(); await settle(100); out.todo = /Trade offer from/.test($('#inbox').textContent);
      const go = $('#inbox [data-ingo="trades:offers"]'); if (go) go.click(); await settle(800); out.page = txt(); const tb = $('#out a[data-tmopen]'); out.href = tb && tb.href; if (tb) { tb.addEventListener('click', ev => ev.preventDefault()); tb.click(); await settle(50); out.job = (await w2.browser.storage.local.get('tmopen')).tmopen; }
      w2.SIXTH.render(); await settle(600); out.again = txt(); } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(out.todo, 'a received offer is a to-do on Matchup'); console.log('✓ Inbox: "Trade offer from …" with Review');
  assert.ok(/Pending transactions/.test(out.page) && /proposed a trade to you/.test(out.page) && /Reject/.test(out.page), 'Offers tab shows the offer: ' + out.page.slice(0, 300));
  assert.ok(calls.length === 1 && calls[0].give.length === 1 && calls[0].get.length === 1, 'one ask, one player a side: ' + JSON.stringify(calls));
  assert.ok(/You \+4/.test(out.again), 'Trade Monster\'s answer shows: ' + out.again.slice(0, 400));
  console.log('✓ Offers: sides from the rosters, one Trade Monster ask, its answer shown, Reject');
  // 4 "Test in Trade Monster": the click leaves exactly that deal, and tmopen.js fills it in on Trade Monster's page one load at a time
  assert.ok(/trademonster\.aspx$/.test(out.href) && out.job.give.length === 1 && out.job.give[0].id === calls[0].give[0] && out.job.get[0].id === calls[0].get[0] && out.job.them === calls[0].them, JSON.stringify(out.job));
  const code = require('fs').readFileSync(require('path').join(__dirname, '../../firefox/tmopen.js'), 'utf8'); const job = { ts: Date.now(), league: 'League One', them: 'Team B', give: [{ id: '7', n: 'My Guy' }], get: [{ id: '8', n: 'Their Guy' }] };
  const opt = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`;
  const pg = s => `<form id="form1"><input type="hidden" name="__EVENTTARGET" value=""><select name="pageTitleRowLeague">${opt('a', 'Other (Yahoo!)', s.lg !== 'b')}${opt('b', 'League One (Yahoo!)', s.lg === 'b')}</select><input type="checkbox" id="r" name="FutureDateRangeROS"${s.ros ? ' checked' : ''}><label for="r">Rest of Season</label>
    <select name="DD2">${opt('0', 'All', s.t !== '2')}${opt('2', 'Team B (3)', s.t === '2')}</select><select name="DD17">${opt('', '')}${opt('Trade', 'Trade')}</select>${s.t === '2' && !s.gone ? `<select name="DD28">${opt('', '')}${opt('Trade', 'Trade')}</select>` : ''}<input type="submit" name="AnalyzeChangesButton" value="Analyze Trade"></form>`;
  const load = async (s, st, path) => { const d = new JSDOM('<body>' + pg(s) + '</body>', { url: 'https://basketballmonster.com/' + (path || 'trademonster.aspx'), runScripts: 'outside-only' }), v = d.window; let sent = null; const val = () => Object.fromEntries(new v.FormData(v.document.querySelector('form')));
    v.HTMLFormElement.prototype.submit = function () { sent = val(); }; v.document.querySelector('form').addEventListener('submit', e => { e.preventDefault(); sent = Object.assign(val(), { analyze: true }); });
    v.browser = { storage: { local: { get: async () => JSON.parse(JSON.stringify(st)), set: async o => { Object.assign(st, o); }, remove: async k => { delete st[k]; } } } }; v.eval(code); await new Promise(z => setTimeout(z, 20)); return { sent, note: (v.document.getElementById('sixthman-note') || {}).textContent || null }; };
  const st = { tmopen: JSON.parse(JSON.stringify(job)) };
  const a1 = await load({}, st), a2 = await load({ lg: 'b' }, st), a3 = await load({ lg: 'b', ros: 1 }, st), a4 = await load({ lg: 'b', ros: 1, t: '2' }, st), a5 = await load({ lg: 'b', ros: 1, t: '2' }, st);
  assert.deepStrictEqual([a1.sent.__EVENTTARGET, a1.sent.pageTitleRowLeague, a2.sent.__EVENTTARGET, a2.sent.FutureDateRangeROS, a3.sent.__EVENTTARGET, a3.sent.DD2], ['pageTitleRowLeague', 'b', 'FutureDateRangeROS', 'on', 'DD2', '2']);
  assert.ok(a4.sent.analyze && a4.sent.DD17 === 'Trade' && a4.sent.DD28 === 'Trade' && !st.tmopen, JSON.stringify(a4)); assert.ok(!a5.sent, 'done once: opening Trade Monster later fills nothing in');
  const s2 = { tmopen: Object.assign({}, job) }, b1 = await load({ lg: 'b', ros: 1, t: '2', gone: 1 }, s2); assert.ok(!b1.sent && /Their Guy isn’t on the roster/.test(b1.note) && !s2.tmopen, JSON.stringify(b1));
  const s3 = { tmopen: Object.assign({}, job, { ts: Date.now() - 11 * 60e3 }) }; assert.ok(!(await load({}, s3)).sent && !s3.tmopen, 'an old click is dropped');
  const s4 = { tmopen: Object.assign({}, job) }; let last; for (let i = 0; i < 6; i++) last = await load({}, s4); assert.ok(!last.sent && /didn’t keep/.test(last.note), 'a page that ignores a step is not asked forever'); assert.ok(!(await load({}, { tmopen: Object.assign({}, job) }, 'matchupmonster.aspx')).sent, 'only on Trade Monster');
  console.log('✓ Test in Trade Monster: league, Rest of Season, team, players, Analyze; once; says so when a player is missing');
})().catch(e => { console.error(e); process.exit(1); });
