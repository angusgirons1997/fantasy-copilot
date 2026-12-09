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
      decisions: [{ id: 'd1', add: 'Alpha Add', drop: 'Beta Drop', effective: '2026-11-24', status: 'complete', version: '9.4.0', weeks: [{ week: 5, status: 'complete', delta: -1, flips: ['PTS'] }] }] }] };
  const T = s => String(s || '').replace(/\s+/g, ' '); const out = {};
  const want = T(U.html(store.perfrep, '1')).replace(/<[^>]+>/g, ' ');
  await render(store, { now: at, after: async (w, settle) => { const $ = s => w.document.querySelector(s);
    const tab = $('[data-tab="season"]') || $('#tabs [data-t="season"]'); if (tab) { tab.click(); await settle(400); }
    const b = $('#out [data-stab="perf"]'); out.phoneTab = !!b; if (b) { b.click(); await settle(400); } out.phone = T($('#out').textContent); } });
  await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const $ = s => w.document.querySelector(s);
    $('#dnav [data-dtab="season"]').click(); await settle(400); const b = $('#out [data-stab="perf"]'); out.deskTab = !!b; if (b) { b.click(); await settle(400); } out.desk = T($('#out').textContent); } });
  assert.ok(out.phoneTab && out.deskTab, 'Performance sub-tab on both');
  ['Yahoo result: 4-5-0', '−1 category points against keeping the players you dropped (1 pickup scored)', 'report version 2', 'insufficient evidence', 'repeated stale drop'].forEach(x => { assert.ok(out.phone.includes(x), 'phone: ' + x); assert.ok(out.desk.includes(x), 'desktop: ' + x); assert.ok(T(want).includes(x), 'report copy: ' + x); });
  assert.ok(out.desk.includes('Alpha Add') && out.desk.includes('Set lineups: days confirmed by Yahoo') && !out.phone.includes('Pickups on record'), 'details on the desktop only');
  assert.ok(/Open the full dashboard/.test(out.phone) && /Open the full dashboard/.test(out.desk));
  console.log('✓ A29 Season → Performance on phone and desktop shows the report copy\'s numbers; details on the desktop only');
  // your input, on the PC (an archive present): the weekly own pick in three steps and a reason for a move, all as owner events
  const ev = {}; await render(store, { now: at, after: async (w, settle) => { const $ = q => w.document.querySelector(q); const A = w.EVID.Archive(w.EVID.memAdapter()); w.EVID.local = () => A; try { w.localStorage.clear(); } catch (e) { /* none in the test page */ }
    const open = async () => { const tab = $('[data-tab="season"]'); if (tab) { tab.click(); await settle(300); } const pb = $('#out [data-stab="perf"]'); if (pb) { pb.click(); await settle(300); } };
    await open(); ev.before = /Start this week's own pick/.test($('#out').textContent); ev.phoneNote = /recorded on the PC/.test($('#out').textContent);
    const step = async (k, fill) => { const b = $('#out [data-pf="' + k + '"]'); assert.ok(b, 'button ' + k); if (fill) fill(); b.click(); await settle(400); };
    await step('start'); ev.list = $('#pfAll') && $('#pfAll').children.length; const mine = [...$('#pfUd').options].map(o => o.value).filter(Boolean);
    await step('unaided', () => { $('#pfUa').value = 'Some Free Agent'; $('#pfUd').value = mine[0]; }); ev.s2 = /Step 2/.test($('#out').textContent);
    await step('reveal'); await open();
    await step('assisted', () => { $('#pfAa').value = ''; }); ev.done = /is recorded/.test($('#out').textContent);
    await step('intent'); await w.JOURNAL.flush();
    ev.kinds = (await A.all()).filter(d => d.type === 'event').map(d => d.revs[0].payload); ev.mine = mine[0]; } });
  assert.ok(ev.before && !ev.phoneNote && ev.list > 0 && ev.s2 && ev.done, JSON.stringify({ before: ev.before, list: ev.list, s2: ev.s2, done: ev.done }));
  const K = ev.kinds.map(p => p.kind); ['owner-unaided', 'owner-reveal', 'owner-assisted', 'owner-intent'].forEach(k => assert.ok(K.includes(k), k));
  const u = ev.kinds.find(p => p.kind === 'owner-unaided'), r = ev.kinds.find(p => p.kind === 'owner-reveal'), as = ev.kinds.find(p => p.kind === 'owner-assisted');
  assert.ok(u.decisionId === r.decisionId && r.decisionId === as.decisionId && /^audit-1-/.test(u.decisionId)); assert.deepStrictEqual(JSON.parse(JSON.stringify(u.action)), { add: { name: 'Some Free Agent' }, drop: { name: ev.mine } }); assert.strictEqual(as.action, null, 'no move');
  assert.ok(u.elapsedSec >= 0 && as.elapsedSec >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(u.from));
  const it = ev.kinds.find(p => p.kind === 'owner-intent'); assert.ok(it.decisionId === 'd1' && it.value === 'stream');
  console.log('✓ your input: own pick saved before the reveal, then what you did, and a move labelled a stream, all in the archive');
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
