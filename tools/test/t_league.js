// The desktop's League page and Season → Build / How it works (Stitch, 8 Dec), on the made-up league: every matchup's score this week
// (lglive:), the standings with last week's record, the league's moves with trades kept apart, the punt chips, Compare punts with the
// active build always listed, and your own bars on How it works. Run: node tools/test/t_league.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const wk = store['yr:1'].week; const pr = store['ysched:1'].weeks[wk];
  const team = (tid, opp, score) => ({ name: 'Team ' + tid, st: { p: 100 }, score, opp });
  store['lglive:1'] = { ts: Date.parse(at), week: wk, teams: Object.fromEntries(pr.flatMap(([a, b], i) => [[a, team(a, b, 5 + (i % 2))], [b, team(b, a, 3)]])) };
  store['lgweek:1:' + (wk - 1)] = { ts: Date.parse(at), week: wk - 1, teams: { 1: team('1', '2', 6), 2: team('2', '1', 2) } };
  store['tx:1'] = { ts: Date.parse(at), src: 'page', rows: [{ tid: '3', players: ['Free Guy'], add: true, drop: false, date: '2026-12-01', mins: 600, when: 'Dec 1, 10:00 am', src: 'Waivers' }],
    trades: [{ tids: ['4', '5'], players: [{ name: 'Player One' }, { name: 'Player Two' }], date: '2026-12-02', mins: 60, when: 'Dec 2, 1:00 am' }] };
  const T = s => String(s || '').replace(/\s+/g, ' '); const out = {};
  const r = await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
    $('#dnav [data-dtab="lgpage"]').click(); await settle(400); out.league = T($('#out').textContent); out.rows = $$('#out tbody tr').length;
    $('#out [data-txf="trade"]').click(); await settle(200); out.trades = $$('#out li[data-tx-type]').map(li => li.dataset.txType);
    const prev = $('#out [data-lgw][aria-label="Previous week"]'); if (prev) { prev.click(); await settle(300); out.prev = T($('#out').textContent); }
    $('#dnav [data-dtab="team"]').click(); await settle(400); out.lineup = T($('#out').textContent); $('#out [data-stab="build"]').click(); await settle(400); out.build = T($('#out').textContent);
    const c = $('#out [data-setp]'); out.cat = c && c.dataset.setp; if (c) { c.click(); await settle(400); } out.punt = (w.SIXTH.S('Test League').punt || []).slice();
    const cs = $$('#out [data-catsort]'); out.ct = [cs.length, $$('#out .ctb tbody tr').length]; cs[2].click(); await settle(300); out.sorted = $('#out .ctb [aria-sort="descending"] button').dataset.catsort;
    $('#dnav [data-dtab="season"]').click(); await settle(400); const T0 = $('#out'); out.stnTabs = !!T0.querySelector('.x-chd [data-stntab]') && !T0.querySelector('[data-stab]'); $('#setBtn').click(); await settle(300); $('#setPane [data-about="how"]').click(); await settle(400); out.how = T($('#out').textContent); } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(new RegExp('Week ' + wk + ' matchups').test(out.league) && /Live/.test(out.league) && /Standings/.test(out.league) && /League movement/.test(out.league), out.league.slice(0, 300));
  assert.ok(out.rows >= 8, 'standings rows: ' + out.rows); assert.ok(/6-2-1/.test(out.league), 'last week W-L-T from Yahoo\'s final week (6 won, 2 lost, 1 tied of 9)');
  console.log('✓ League: this week\'s matchups with scores, standings with last week, league movement');
  assert.deepStrictEqual(out.trades, ['trade'], 'Trades filter shows the trade only: ' + JSON.stringify(out.trades)); assert.ok(/Waiver claim/.test(out.league) && /Completed trade/.test(out.league));
  console.log('✓ League movement: waiver claims and trades labelled, filters work');
  assert.ok(out.prev && new RegExp('Week ' + (wk - 1) + ' matchups').test(out.prev) && /Final/.test(out.prev), 'previous week: ' + (out.prev || '').slice(0, 200)); console.log('✓ League: the week arrows show a finished week as Final');
  assert.ok(/Compare punts/.test(out.build) && /Try a different build/.test(out.build) && /Win \d+% of matchups/.test(out.build) && !/on kept categories/.test(out.build) && /This week.s lineup/.test(out.lineup), out.build.slice(0, 300));
  assert.ok(out.ct[0] === 10 && out.ct[1] === 8 && out.sorted, JSON.stringify([out.ct, out.sorted])); console.log('✓ Roster: the lineup and Build; every team in every category, sorted by a category on click');
  assert.ok(out.cat && out.punt.includes(out.cat), 'a punt chip punts at once: ' + out.cat + ' → ' + JSON.stringify(out.punt)); console.log('✓ Build: chips punt at once, Compare punts and Try a different build');
  assert.ok(out.stnTabs, 'Season is the standings, with its views inside the card'); assert.ok(/One measure, every page/.test(out.how) && /Win% bar/.test(out.how) && /Open Settings/.test(out.how)); console.log('✓ How it works: your bars and Open Settings');
})().catch(e => { console.error(e); process.exit(1); });
