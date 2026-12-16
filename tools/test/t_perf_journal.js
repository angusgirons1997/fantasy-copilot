// Performance phase, Stage 2 (gate G2): the decision journal. A05-A07 on a made-up league (no owner data).
// Run: node tools/test/t_perf_journal.js
const assert = require('assert');
global.window = global;
require('../../firefox/names.js'); const EVID = require('../../firefox/evidence.js'); const J = require('../../firefox/journal.js');
let clock = Date.parse('2026-12-10T15:00:00Z'); const tick = ms => { clock += ms; };
const P = { 1: { n: 'Alpha One', t: 'AAA', ros: { lv: 0.5, g: 50 } }, 2: { n: 'Bravo Two', t: 'BBB', ros: { lv: 0.1, g: 50 } },
  10: { n: 'Charlie Ten', t: 'CCC', ros: { lv: 0.2, g: 40 } }, 11: { n: 'Delta Eleven', t: 'DDD', ros: { lv: 0.9, g: 30 } }, 12: { n: 'Echo Twelve', t: 'EEE', ros: { lv: 0.3, g: 0 } } };
const M = { P, yid: id => 'y' + id, trend: n => n === 'Echo Twelve' ? { net: 900 } : n === 'Charlie Ten' ? { net: 100 } : null };
const board = (d10 = 0.03) => ({ bbm: true, mine: [{ id: '1' }, { id: '2' }], keep: new Set(['1']), pool: new Set(['10', '11', '12']), open: 0,
  hz: { used: 'ros', F: { ts: 111, by: { 2: [{ id: '10', d: d10 }, { id: '11', d: 0.012 }] } } }, list: [{ id: '10', drop: '2' }, { id: '11', drop: '2' }] });
const shown = (B, surface) => J.onShown({ lid: '100', surface: surface || 'pickups-phone', M, B, bar: 2, sset: { protect: ['1'], pick: 'std' }, y: { lid: '100', adds: { used: 0, max: 3 } }, displayed: B.list.map(x => ({ id: x.id, drop: x.drop })) });

(async () => {
  const ad = EVID.memAdapter(); const AR = EVID.Archive(ad, { appVersion: 'test' }); J.bind(AR, () => clock);
  const docs = async t => (await AR.all()).filter(d => !t || d.type === t);

  // ---- A05: repeated renders of the same board are one exposure; a material change is a new snapshot ----
  { const B = board(); for (let i = 0; i < 5; i++) { shown(B); tick(1000); } await J.flush();
    assert.strictEqual((await docs('candidates')).length, 1, 'one snapshot'); assert.strictEqual(J.exposures(await docs()), 1, 'one exposure for five renders');
    shown(board()); await J.flush(); assert.strictEqual((await docs('candidates')).length, 1, 'same content in a new object = same snapshot');
    assert.strictEqual(J.exposures(await docs()), 1);
    shown(board(0.031)); await J.flush(); assert.strictEqual((await docs('candidates')).length, 2, 'native number changed = new snapshot');
    assert.strictEqual(J.exposures(await docs()), 2, 'and a new exposure');
    const s = (await docs('candidates')).map(c => c.revs[0].payload).find(p => p.evaluated[0][2] === 0.03); // archive order is by content hash
    assert.deepStrictEqual(s.evaluated.map(e => e.slice(0, 3)), [['2', '10', 0.03], ['2', '11', 0.012]], 'every evaluated pair, unrounded');
    assert.deepStrictEqual(s.displayed, [['10', '2'], ['11', '2']]); assert.deepStrictEqual(s.protect, ['1']);
    assert.ok(s.coverage.incomplete.includes('some-drops-not-tested') === false, 'the protected player is not an untested drop');
    assert.ok(s.coverage.incomplete.includes('free-agents-limited-to-native-top-lists'), 'never presented as an exhaustive search');
    assert.strictEqual(s.benchmarks.bbmTop.add, '11', 'BBM simple benchmark: highest value with games left (12 has no games)');
    assert.strictEqual(s.benchmarks.bbmTop.sameDrop, '2'); assert.strictEqual(s.benchmarks.bbmTop.sameDropD, 0.012);
    assert.strictEqual(s.benchmarks.yahooHot.add, '12', 'Yahoo benchmark: most added');
    assert.strictEqual(s.benchmarks.yahooHot.bestDrop, null, 'not tested by Basketball Monster: no invented drop or number');
    assert.strictEqual(s.players['10'][2], 'y10', 'Yahoo id kept for reconciliation');
    console.log('✓ A05 repeated renders do not inflate exposures; a material change makes a new snapshot'); }

  // ---- A06: clicks, Yahoo selections and transactions ----
  { const lid = '100'; const roster = { type: 'roster', lid, key: '2026-12-10', source: 't', payload: { tid: '7', rows: [] } };
    const tx = (pid, kind, date, mins, tid) => ({ type: 'transaction', lid, key: [tid || '7', pid, kind, date, mins].join('/'), source: 't', observedAt: clock, payload: { tid: tid || '7', pid, name: 'P' + pid, kind, listedDate: date, mins } });
    await AR.put([roster]);
    // 1) displayed -> clicked -> selected on Yahoo with drop y2 -> confirmed add/drop
    J.onClick(lid, { apid: 'y10', name: 'Charlie Ten', surface: 'pickups-phone' }); J.onClick(lid, { apid: 'y10' }); // double click
    J.onYahooPage({ kind: 'add', lid, apid: 'y10', dpid: 'y2', stage: 'confirm' }); await J.flush();
    // 2) a click that never became a transaction
    tick(60e3); J.onClick(lid, { apid: 'y11' }); await J.flush();
    // the transaction list read twice (two syncs): the same rows
    const rows = [tx('y10', 'add', '2026-12-10', 600), tx('y2', 'drop', '2026-12-10', 600), tx('y99', 'add', '2026-12-08', 300), tx('y5', 'add', '2026-12-10', 700, '9')];
    await AR.put(rows); await AR.put(rows);
    await AR.put([{ type: 'lineup', lid, key: '2026-12-11', source: 't', payload: { date: '2026-12-11', final: false, rows: [{ pid: 'y10', name: 'Charlie Ten', slot: 'BN' }] } }]);
    let R = J.reconcile(await AR.all());
    const ex = R.decisions.filter(d => d.status === 'executed' && d.add);
    assert.strictEqual(ex.filter(d => d.add.pid === 'y10').length, 1, 'duplicate transaction reconciled once');
    const d10 = ex.find(d => d.add.pid === 'y10'); assert.strictEqual(d10.origin, 'via-sixthman-link'); assert.strictEqual(d10.confidence, 'exact'); assert.strictEqual(d10.drop.pid, 'y2');
    assert.strictEqual(d10.effectiveDate, '2026-12-11', 'effective date from the first lineup he is in, not the click');
    assert.strictEqual(d10.displayedBefore, true);
    assert.strictEqual(ex.find(d => d.add.pid === 'y99').origin, 'owner-not-via-app', 'owner move without the app is tracked');
    assert.ok(!ex.some(d => d.add.pid === 'y5'), 'another team\'s move is not yours');
    assert.deepStrictEqual(R.unmatchedClicks.map(c => [c.apid, c.status]), [['y11', 'no-confirmed-transaction']], 'click without Yahoo confirmation is never executed');
    // ambiguous: Yahoo's add page showed two different drops for the same add before it went through
    J.onYahooPage({ kind: 'add', lid, apid: 'y11', dpid: 'y1', stage: 'confirm' }); tick(1000); J.onYahooPage({ kind: 'add', lid, apid: 'y11', dpid: 'y2', stage: 'confirm' }); await J.flush();
    await AR.put([tx('y11', 'add', '2026-12-10', 640)]); R = J.reconcile(await AR.all());
    assert.ok(R.ambiguous.some(a => a.add && a.add.pid === 'y11' && a.status === 'unknown'), 'ambiguous stays unknown');
    assert.ok(!R.decisions.some(d => d.add && d.add.pid === 'y11'), 'and is not counted as executed');
    // Yahoo's add page before a drop is ticked isn't a second choice; two drops tried and Yahoo's own list says which went through (16 Dec)
    J.onYahooPage({ kind: 'add', lid, apid: 'y20', dpid: null, stage: 'choose' }); tick(1000); J.onYahooPage({ kind: 'add', lid, apid: 'y20', dpid: 'y2', stage: 'confirm' }); await J.flush();
    await AR.put([tx('y20', 'add', '2026-12-10', 645)]); R = J.reconcile(await AR.all()); assert.ok(R.decisions.some(d => d.add && d.add.pid === 'y20' && d.status === 'executed'), 'no drop yet, then one: matched');
    J.onYahooPage({ kind: 'add', lid, apid: 'y21', dpid: 'y1', stage: 'confirm' }); tick(1000); J.onYahooPage({ kind: 'add', lid, apid: 'y21', dpid: 'y3', stage: 'confirm' }); await J.flush();
    await AR.put([tx('y21', 'add', '2026-12-10', 647), tx('y3', 'drop', '2026-12-10', 647)]); R = J.reconcile(await AR.all()); { const d = R.decisions.find(q => q.add && q.add.pid === 'y21'); assert.ok(d && d.drop.pid === 'y3', 'the drop Yahoo lists decides'); }
    // a selection on Yahoo with a different drop from the one executed = modified
    J.onClick(lid, { apid: 'y12' }); J.onYahooPage({ kind: 'add', lid, apid: 'y12', dpid: 'y2', stage: 'confirm' }); await J.flush();
    await AR.put([tx('y12', 'add', '2026-12-10', 650), tx('y1', 'drop', '2026-12-10', 650)]); R = J.reconcile(await AR.all());
    const m12 = R.decisions.find(d => d.add && d.add.pid === 'y12'); assert.strictEqual(m12.modified, true); assert.strictEqual(m12.confidence, 'add-matched-drop-differs');
    console.log('✓ A06 click is not execution, duplicates reconciled once, ambiguity stays unknown'); }

  // ---- A07: the decision-time snapshot never changes afterwards; no rejection from silence ----
  { const first = (await docs('candidates')).find(d => d.revs[0].payload.evaluated.some(e => e[2] === 0.03)); const before = JSON.stringify(first);
    tick(3600e3); shown(board(0.05), 'pickups-desk'); J.ownerEvent('100', 'influence', { decisionId: 'x', value: 'confirmed' }); await J.flush();
    await AR.ingest({ 'sset:Test': { protect: [] }, 'yr:100': { lid: '100', league: 'Test', tid: '7', rows: [] } });
    const after = (await docs('candidates')).find(d => d.key === first.key); assert.strictEqual(JSON.stringify(after), before, 'snapshot unchanged by refresh, settings change, later events');
    const R = J.reconcile(await AR.all()); assert.ok(!R.decisions.some(d => /reject|nomove/.test(d.status)), 'no rejection or no-move inferred');
    assert.throws(() => J.ownerEvent('100', 'influence', { value: 'probably' }), /unknown influence/);
    J.ownerEvent('100', 'nomove', { date: '2026-12-10' }); await J.flush();
    assert.strictEqual((await docs('event')).filter(d => d.revs[0].payload.kind === 'owner-nomove').length, 1, 'an explicit no-move is recorded as given');
    // capture failure never reaches the caller
    J.bind({ put: async () => { throw new Error('disk full'); } }, () => clock); const e0 = J.errors(); assert.doesNotThrow(() => shown(board(0.07), 'today')); await J.flush(); assert.ok(J.errors() > e0, 'counted, not thrown');
    console.log('✓ A07 decision-time records immutable, nothing inferred from silence, capture errors contained'); }
  // ---- AU-003 (10 Dec): advice shown before the move is pre-action exposure; shown after Yahoo already listed it is only a
  // retrospective association; a click after that is never linked to it ----
  { const lid = '100'; const A2 = EVID.Archive(EVID.memAdapter(), { appVersion: 'test' }); J.bind(A2, () => clock);
    const put = (pid, kind, date, mins, seenAt) => ({ type: 'transaction', lid, key: ['7', pid, kind, date, mins].join('/'), source: 't', observedAt: seenAt, payload: { tid: '7', pid, name: 'P' + pid, kind, listedDate: date, mins } });
    await A2.put([{ type: 'roster', lid, key: 'r', source: 't', payload: { tid: '7', rows: [] } }]);
    // y10 listed 12 Dec 10:00, first seen 12 Dec 15:10 UTC; shown only at 12 Dec 16:00 (after) then clicked at 16:01
    clock = Date.parse('2026-12-12T15:10:00Z'); await A2.put([put('y10', 'add', '2026-12-12', 600, clock), put('y2', 'drop', '2026-12-12', 600, clock)]);
    clock = Date.parse('2026-12-12T16:00:00Z'); shown(board(0.08)); await J.flush(); tick(60e3); J.onClick(lid, { apid: 'y10' }); await J.flush();
    let R = J.reconcile(await A2.all()); let d = R.decisions.find(x => x.add && x.add.pid === 'y10');
    assert.strictEqual(d.exposure, 'retrospective'); assert.strictEqual(d.displayedBefore, false); assert.strictEqual(d.origin, 'owner-not-via-app', 'a later click is not the route it came by');
    assert.ok(R.unmatchedClicks.some(c => c.apid === 'y10'), 'the after-the-fact click stays unmatched');
    // y11 listed 14 Dec 10:00; shown 12 Dec (well before the earliest moment it can have happened): pre-action
    const B11 = Object.assign(board(0.09), { list: [{ id: '11', drop: '2' }] }); shown(B11, 'today'); await J.flush();
    clock = Date.parse('2026-12-14T15:10:00Z'); await A2.put([put('y11', 'add', '2026-12-14', 600, clock)]);
    R = J.reconcile(await A2.all()); d = R.decisions.find(x => x.add && x.add.pid === 'y11'); assert.strictEqual(d.exposure, 'pre-action'); assert.strictEqual(d.displayedBefore, true);
    // y12 listed 16 Dec 10:00, seen 16 Dec 15:10; shown 16 Dec 02:00 UTC: inside the time-zone window, so unresolved, never claimed as before
    clock = Date.parse('2026-12-16T02:00:00Z'); shown(Object.assign(board(0.1), { pool: new Set(['10', '11', '12']), hz: { used: 'ros', F: { ts: 5, by: { 2: [{ id: '12', d: 0.02 }] } } }, list: [{ id: '12', drop: '2' }] }), 'today2'); await J.flush();
    clock = Date.parse('2026-12-16T15:10:00Z'); await A2.put([put('y12', 'add', '2026-12-16', 600, clock)]);
    R = J.reconcile(await A2.all()); d = R.decisions.find(x => x.add && x.add.pid === 'y12'); assert.strictEqual(d.exposure, 'timing-unresolved'); assert.strictEqual(d.displayedBefore, false);
    // the same show followed by the owner's click (before Yahoo listed it): the click orders it, so pre-action
    const A3 = EVID.Archive(EVID.memAdapter(), { appVersion: 'test' }); J.bind(A3, () => clock); await A3.put([{ type: 'roster', lid, key: 'r', source: 't', payload: { tid: '7', rows: [] } }]);
    clock = Date.parse('2026-12-16T02:00:00Z'); shown(Object.assign(board(0.1), { hz: { used: 'ros', F: { ts: 5, by: { 2: [{ id: '12', d: 0.02 }] } } }, list: [{ id: '12', drop: '2' }] }), 'x'); await J.flush(); tick(60e3); J.onClick(lid, { apid: 'y12' }); await J.flush();
    clock = Date.parse('2026-12-16T15:10:00Z'); await A3.put([put('y12', 'add', '2026-12-16', 600, clock)]);
    R = J.reconcile(await A3.all()); d = R.decisions.find(x => x.add && x.add.pid === 'y12'); assert.strictEqual(d.exposure, 'pre-action'); assert.strictEqual(d.origin, 'via-sixthman-link');
    console.log('✓ AU-003 shown before = pre-action; shown after Yahoo listed it = retrospective only; a later click is never linked; unclear timing stays unresolved'); }
  console.log('\nt_perf_journal: all passed');
})().catch(e => { console.error(e); process.exit(1); });
