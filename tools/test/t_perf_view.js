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
  assert.ok(/Details on the PC/.test(out.phone));
  console.log('✓ A29 Season → Performance on phone and desktop shows the report copy\'s numbers; details on the desktop only');
  console.log('\nt_perf_view: all passed'); })().catch(e => { console.error(e); process.exit(1); });
