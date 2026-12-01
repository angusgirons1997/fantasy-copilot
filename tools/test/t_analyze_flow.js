// Analyze Trade end to end against simulated Basketball Monster pages (no network): the whole deal is sent, the answer is saved only
// when the returned page confirms that exact deal, a part it can't confirm comes back unconfirmed and unsaved, a different deal fails,
// and Basketball Monster's selected league is put back afterwards. Run: node tools/test/t_analyze_flow.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
// a fake Trade Monster: league menu, team menus (DD1 = yours, DD2 = theirs), a Keep/Trade/Drop select per player, the Analyze results
function server(w, mode) { const st = { league: '7', team: '0' }, log = [];
  const sel = (n, opts, v) => `<select name="${n}">${opts.map(([val, t]) => `<option value="${val}"${val === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const KTD = [['Keep', 'Keep'], ['Trade', 'Trade'], ['Drop', 'Drop']];
  const page = (body, f) => `<html><body><a href="Logout.aspx">out</a><form id="form1">${sel('pageTitleRowLeague', [['7', 'Other League'], ['9', 'Test League']], st.league)}
    ${sel('DD1', [['1', 'Team A']], '1')}${sel('DD2', [['0', 'Pick'], ['3', 'Team C'], ['5', 'Team E']], st.team)}${body || ''}</form></body></html>`;
  const players = f => ['1001', '1009', '1017'].map(id => sel('DD1' + id, KTD, (f && f['DD1' + id]) || 'Keep')).join('') + ['1002', '1010'].map(id => sel('DD2' + id, KTD, (f && f['DD2' + id]) || 'Keep')).join('');
  const tables = '<div class="q-heading">Trade Summary</div><table><tr><th>Own</th><th>Name</th><th>pV</th></tr><tr><td></td><td>Gains</td><td>0.4</td></tr></table>' +
    '<div class="q-heading">Projected Standings - Before</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>Team A</td><td>0.500</td></tr><tr><td>Team C</td><td>0.500</td></tr></table>' +
    '<div class="q-heading">Projected Standings - After</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>Team A</td><td>0.560</td></tr><tr><td>Team C</td><td>0.490</td></tr></table>';
  w.fetch = async (url, opt) => { const f = opt && opt.body ? Object.fromEntries(new URLSearchParams(String(opt.body))) : null; if (!/trademonster/.test(String(url))) return { ok: false, status: 404, text: async () => '' }; log.push(f ? (f.AnalyzeChangesButton ? 'analyze' : f.__EVENTTARGET) : 'open');
    let body = '';
    if (f && f.__EVENTTARGET === 'pageTitleRowLeague') st.league = f.pageTitleRowLeague;
    else if (f && f.__EVENTTARGET === 'DD2') { st.team = f.DD2; body = players(); }
    else if (f && f.AnalyzeChangesButton) { const g = Object.assign({}, f);
      if (mode === 'off') g.DD21010 = 'Trade';            // Basketball Monster added a player nobody asked about
      body = (mode === 'unseen' ? players(g).replace(/<select name="DD21002">[\s\S]*?<\/select>/, '') : players(g)) + tables; }
    return { ok: true, status: 200, text: async () => page(body) }; };
  return { st, log }; }
(async () => {
  for (const mode of ['ok', 'unseen', 'off']) { const { at, store } = fakeLeague(); let out = null, srv = null; store['lgscan:1'].complete = true; // a complete league roster read
    await render(store, { now: at, during: async w => { srv = server(w, mode);
      try { out = await w.SYNC.bbmAnalyze({ lid: '1', league: 'Test League' }, 'Team C', ['1001'], ['1002'], '1009'); } catch (e) { out = { thrown: e.message }; }
      const saved = (await w.browser.storage.local.get('tmx:1'))['tmx:1'];
      // the evidence Find Trades records for the same moment (sync.js resultInputs calls the same nativeInputs on the same stored reads)
      const ev = await w.browser.storage.local.get(['yr:1', 'lgscan:1', 'ysetp:1', 'tx:1']); const list = w.SYNC.nativeInputs(ev['yr:1'], ev['lgscan:1'], ev['ysetp:1'], ev['tx:1']);
      out = JSON.parse(JSON.stringify({ out, saved: saved || null, list, cmp: saved ? w.CTX.sameInputs(saved['1001>1002-1009'].inputs, list) : null })); } });
    const { out: a, saved, list, cmp } = out;
    assert.deepStrictEqual(srv.log, ['open', 'pageTitleRowLeague', 'DD2', 'analyze', 'pageTitleRowLeague'], mode + ': league switched, team picked, analysed, league put back');
    assert.strictEqual(srv.st.league, '7', mode + ": Basketball Monster's selected league is back to what it was");
    if (mode === 'ok') { assert.ok(typeof list.teams === 'string' && list.teams.length > 20, 'a complete read records league rosters'); assert.strictEqual(cmp, 'same', 'both trade readings carry the same league-roster evidence');
      assert.strictEqual(a.you, 6); assert.strictEqual(a.them, -1); assert.strictEqual(a.checked, true);
      assert.ok(saved && saved['1001>1002-1009'] && saved['1001>1002-1009'].checked === true && saved['1001>1002-1009'].team === 'Team C' && saved['1001>1002-1009'].inputs, 'saved with its evidence');
      console.log('✓ the whole deal confirmed: answer saved with its team and evidence, league put back'); }
    if (mode === 'unseen') { assert.ok(a.unverified && a.you == null, 'unconfirmed, with no numbers'); assert.strictEqual(saved, null, 'never saved');
      console.log('✓ a part of the deal the page does not show: unconfirmed, no numbers, nothing saved, league put back'); }
    if (mode === 'off') { assert.match(a.thrown || '', /did not analyze the whole deal.*1 player\(s\) you did not ask about/); assert.strictEqual(saved, null, 'never saved');
      console.log('✓ a different deal on the page: a clear failure, nothing saved, league put back'); } }
})().catch(e => { console.error(e); process.exit(1); });
