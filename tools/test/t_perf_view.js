/* eslint-env node */
// Performance phase, Stage 8: Season → Performance on the phone page and the desktop, on the made-up league with a synthetic report.
// Both show the report copy's numbers (the same as its JSON); no other page changes; Diagnostics offers the evidence archive.
// Run: node tools/test/t_perf_view.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const U = require('../../firefox/perfui.js');
  // a synthetic report copy, as the PC would keep it (one league, lid 1 = the made-up league)
  const W = (n, t) => ({ periods: [5], nPeriods: n, P01: { n: 1, partialOrPending: 0 }, P02: { total: t, perMatchup: t, matchups: 1, matchupsWithoutMoves: 0 }, P03: { n: 1, mean: t }, D04: { positive: 0, zero: 0, negative: 1 } });
  store.perfrep = { methodologyVersion: 'perf-1', asOf: '2026-12-01', appVersion: '9.5.0', fingerprint: 'x', version: 2, revisedFrom: 1, revisionReason: 'Yahoo result changed', builtAt: Date.parse(at), history: [{ version: 1, asOf: '2026-11-30', reason: 'first report' }, { version: 2, asOf: '2026-12-01', reason: 'Yahoo result changed' }], pooled: null, register: [{ id: 'IR-001', version: '9.5.0', measurementOnly: true, hypothesis: 'measurement only', decision: 'pending' }],
    leagues: [{ lid: '1', name: 'Made-up league', cats: 9, latest: 5, interpretation: 'insufficient evidence', uncertainty: { status: 'suppressed', reason: 'fewer than 8 matchup periods (1)' }, rollingCompare: { note: 'rolling 4 vs the 4 before: not enough periods' }, cumulative: [{ week: 5, matchupEffect: -1, cumulative: -1 }],
      periods: [{ week: 5, start: '2026-11-23', end: '2026-11-29', status: 'complete', yahoo: { w: 4, l: 5, t: 0 }, reconciliation: 'exact' }],
      windows: { latest: W(1, -1), previous: null, rolling4: W(1, -1), prior4: null, rolling8: W(1, -1), season: W(1, -1) }, versionCohorts: [], diagnostics: [{ pattern: 'repeated stale drop', investigate: 'the drop list', evidence: ['week 5'] }],
      metrics: { E02: { complete: 1, partial: 0, pending: 0, unscoreable: 0 }, D02: { executed: 1, viaLink: 1, displayedBefore: 1 }, S: { chains: [], unknownIntent: 1 }, F01: { brier: null, reason: 'no forecast matched' }, F03: { n: 0 }, L01: { attemptedDays: 3, verifiedDays: 3, unverifiedDays: 0 }, T01: { executed: 0, proposedOpen: 0, receivedOpen: 1 },
        C01: { situations: 0 }, Cbench: { summary: {} }, C02: { status: 'unavailable' }, C03: { n: 0 }, C04: { n: 0 }, C05: { audited: 0 }, C06: { n: 0 } },
      log: [{ id: 'd1', kind: 'pickup', date: '2026-11-24', add: ['Alpha Add'], drop: ['Beta Drop'], suggested: { state: 'other', add: 'Gamma Pick', drop: 'Beta Drop', pp: 4 }, yoursPp: 1.5, shown: 'pre-action', state: 'scored', result: -1, weeks: [5], note: null },
        { id: 'd2', kind: 'pickup', date: '2026-11-25', add: ['Late Add'], drop: [], suggested: { state: 'none' }, yoursPp: null, shown: 'none', state: 'blocked', result: null, weeks: [], note: 'player results are missing for 25 Nov' }],
      weekly: [{ monday: '2026-11-23', week: 5, pick: { add: 'Gamma Pick', drop: 'Beta Drop', pp: 4 }, bestPp: 4, bar: 2, own: { none: true }, ownUsable: true, did: [{ add: 'Alpha Add', drop: 'Beta Drop' }], vsDid: 2, vsOwn: 1, ownVsDid: 1, until: '2026-11-29', status: 'scored', reason: null }],
      decisions: [{ id: 'd1', add: 'Alpha Add', drop: 'Beta Drop', effective: '2026-11-24', status: 'complete', version: '9.4.0', weeks: [{ week: 5, status: 'complete', delta: -1, flips: ['PTS'] }] }] }] };
  const T = s => String(s || '').replace(/\s+/g, ' '); const out = {};
  const want = T(U.html(store.perfrep, '1')).replace(/<[^>]+>/g, ' ');
  await render(store, { now: at, after: async (w, settle) => { const $ = s => w.document.querySelector(s);
    const tab = $('[data-tab="season"]') || $('#tabs [data-t="season"]'); if (tab) { tab.click(); await settle(400); }
    const b = $('#out [data-stab="perf"]'); out.phoneTab = !!b; if (b) { b.click(); await settle(400); } out.phone = T($('#out').textContent); } });
  await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const $ = s => w.document.querySelector(s);
    $('#dnav [data-dtab="season"]').click(); await settle(400); $('#setBtn').click(); await settle(300); const b = $('#setPane [data-about="perf"]'); out.deskTab = !!b; if (b) { b.click(); await settle(400); } out.desk = T($('#out').textContent); } });
  assert.ok(out.phoneTab && out.deskTab, 'Performance sub-tab on both');
  ['Yahoo result: 4-5-0', '−1 category points against keeping the players you dropped (1 pickup scored)', 'report version 2', 'insufficient evidence', 'repeated stale drop'].forEach(x => { assert.ok(out.phone.includes(x), 'phone: ' + x); assert.ok(out.desk.includes(x), 'desktop: ' + x); assert.ok(T(want).includes(x), 'report copy: ' + x); });
  assert.ok(out.desk.includes('Alpha Add') && out.desk.includes('Set lineups: days confirmed by Yahoo') && !out.phone.includes('Your moves'), 'details on the desktop only');
  ['1 scored, 0 waiting for games, 1 blocked', 'Gamma Pick for Beta Drop, +4.0 · yours rated +1.5', 'You had seen him in Sixth Man first', 'Scored −1 category against keeping Beta Drop', 'Player results are missing for 25 Nov', 'Sixth Man\'s pick against what you did: +2 categories', 'Against your own pick: +1 category'].forEach(x => assert.ok(out.desk.includes(x), 'decision list: ' + x));
  assert.ok(/Open the full dashboard/.test(out.phone) && /Open the full dashboard/.test(out.desk));
  console.log('✓ A29 Season → Performance on phone and desktop shows the report copy\'s numbers; details on the desktop only');
  // the weekly question (16 Dec): one screen over the desktop page before the picks can be read, saved with its reveal in one press
  const ev = {}; await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const $ = q => w.document.querySelector(q); const A = w.EVID.Archive(w.EVID.memAdapter()); w.EVID.local = () => A;
    const mem = {}; Object.defineProperty(w, 'localStorage', { configurable: true, value: { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); }, clear: () => Object.keys(mem).forEach(k => delete mem[k]) } });
    await w.PERFUI.ask(false); await settle(100); ev.open = !!$('#pfask [role=dialog]'); const opts = [...$('#pfL0').children].map(o => o.getAttribute('value')); ev.n = opts.length; ev.mine = [...$('#pfD0').options].map(o => o.value).filter(Boolean)[0];
    const rostered = new Set(store['lgscan:1'].teams.flatMap(t => t.players)); ev.free = opts.every(n => !rostered.has(n));
    $('#pfA0').value = 'Nobody By That Name'; $('#pfask [data-pf="save"]').click(); await settle(100); ev.refused = /from the list/.test($('#pfE').textContent) && !$('#pfask [data-pf="save"]').disabled;
    ev.pick = opts[0]; $('#pfA0').value = opts[0]; $('#pfD0').value = ev.mine; $('#pfask [data-pf="save"]').click(); await settle(400); await w.JOURNAL.flush(); ev.closed = !$('#pfask');
    ev.again = await w.PERFUI.ask(false); ev.docs = (await A.all()).filter(d => d.type === 'event').map(d => Object.assign({ at: d.revs[0].observedAt }, d.revs[0].payload));
    $('#dnav [data-dtab="season"]').click(); await settle(300); $('#setBtn').click(); await settle(300); $('#setPane [data-about="perf"]').click(); await settle(300); ev.card = T($('#out').textContent); $('#out [data-pf="intent"]').click(); await settle(300); await w.JOURNAL.flush(); ev.intent = (await A.all()).some(d => d.type === 'event' && d.revs[0].payload.kind === 'owner-intent' && d.revs[0].payload.decisionId === 'd1');
    // suggestions already on screen this week: not asked; entered anyway, kept as not blind
    const B = w.EVID.Archive(w.EVID.memAdapter()); w.EVID.local = () => B; w.JOURNAL.bind(B); w.localStorage.clear(); await B.put([{ type: 'event', lid: '1', key: 'displayed|today|x', source: 'sixthman-ui', observedAt: w.Date.now() - 5000, payload: { kind: 'displayed', displayed: [] } }]);
    ev.seen = await w.PERFUI.ask(false); await w.PERFUI.ask(true); $('#pfask [data-pf="save"]').click(); await settle(400); await w.JOURNAL.flush(); ev.late = (await B.all()).filter(d => d.type === 'event').map(d => d.revs[0].payload).find(p => p.kind === 'owner-unaided');
    w.localStorage.clear(); await w.PERFUI.ask(true); $('#pfask [data-pf="skip"]').click(); await settle(200); ev.skip = !$('#pfask') && JSON.parse(mem['perfAudit:1']).skipped > 0; } });
  assert.ok(ev.open && ev.n > 0 && ev.free && ev.refused && ev.closed && ev.again === false, JSON.stringify(Object.assign({}, ev, { docs: 0, card: 0 })));
  const u = ev.docs.find(p => p.kind === 'owner-unaided'), r = ev.docs.find(p => p.kind === 'owner-reveal'); assert.ok(u && r && u.decisionId === r.decisionId && u.at < r.at && u.blind === true, JSON.stringify([u, r]));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(u.action)), { add: { name: ev.pick }, drop: { name: ev.mine } }); assert.ok(ev.card.includes('own pick is saved: ' + ev.pick + ' for ' + ev.mine)); assert.ok(ev.intent, 'a reason for a move');
  assert.ok(ev.seen === false && ev.late.blind === false && ev.late.action === null && ev.skip, 'already seen: not asked, and marked when entered anyway');
  console.log('✓ the weekly question: free agents only, saved before the reveal, asked once, marked when entered after seeing the picks');
  console.log('\nt_perf_view: all passed'); })().catch(e => { console.error(e); process.exit(1); });
// the full dashboard page (perf.html): same report copy, every league, a download for review
(async () => { const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path'); const FF = path.join(__dirname, '..', '..', 'firefox');
  const dom = new JSDOM(fs.readFileSync(path.join(FF, 'perf.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, ''), { runScripts: 'outside-only' }); const w = dom.window;
  global.window = global; require('../../firefox/names.js'); global.EVID = require('../../firefox/evidence.js'); ['journal', 'replay', 'forecast', 'bench'].forEach(m => require('../../firefox/' + m + '.js'));
  const rep = require('../../firefox/perfui.js').slim(require('../../firefox/perfreport.js').build([], { asOf: '2026-12-01', leagues: [{ lid: '1', name: 'League One' }, { lid: '2', name: 'League Two' }] }));
  w.browser = { storage: { local: { get: async () => ({ perfrep: rep }) } } };
  ['perfregister.js', 'perfui.js', 'perf.js'].forEach(f => w.eval(fs.readFileSync(path.join(FF, f), 'utf8'))); await new Promise(r => setTimeout(r, 50));
  const T = () => w.document.getElementById('out').textContent; assert.ok(/League One: week/.test(T()));
  w.document.querySelector('[data-l="2"]').click(); assert.ok(/League Two: week/.test(T()) && /No completed matchup period has the evidence/.test(T()));
  console.log('✓ the full dashboard page shows each league from the same report copy'); })().catch(e => { console.error(e); process.exit(1); });
