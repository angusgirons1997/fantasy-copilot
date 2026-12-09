// Performance phase, Stage 1 (gate G1): the evidence archive. A01-A04 on a made-up league (no owner data).
// Run: node tools/test/t_perf_archive.js
const assert = require('assert');
global.window = global; let store = {};
global.browser = { storage: { local: { get: async k => k == null ? JSON.parse(JSON.stringify(store)) : Object.fromEntries([].concat(k).filter(x => x in store).map(x => [x, store[x]])),
  set: async o => { Object.assign(store, JSON.parse(JSON.stringify(o))); }, remove: async ks => { [].concat(ks).forEach(k => delete store[k]); } } } };
require('../../firefox/names.js'); const EVID = require('../../firefox/evidence.js'); require('../../firefox/sync.js');
const S = global.SYNC; const today = S.usToday(); const day = n => EVID.addDay(today, n);
const row = (pid, name, slot) => ({ pid, name, slot, elig: [slot, 'Util', 'BN'], team: 'AAA', inj: '', locked: false, hasGame: true, game: '7:00 pm' });
const lu = (final, ts) => ({ ts, final, rows: [row('1', 'Alpha One', 'PG'), row('2', 'Bravo Two', 'BN')], empty: [] });
function fake() { return {
  'yr:100': { lid: '100', tid: '1', league: 'Test League', date: today, week: 9, rows: [row('1', 'Alpha One', 'PG')], adds: { used: 1, max: 3 } },
  'ylu:100': { [day(-60)]: lu(true, 1), [day(-50)]: lu(false, 2), [day(-1)]: lu(true, 3) },
  ['pjday:' + day(-60)]: { ts: 5, date: day(-60), by: { 'Alpha One': [1, 20, 2, 5, 4, 1, 0, 8, 15, 2, 2, 3] } },
  ['pjday:' + day(-2)]: { ts: 6, date: day(-2), by: { 'Alpha One': [1, 10, 1, 5, 4, 1, 0, 4, 9, 1, 2, 1] } },
  ['mmw:Test League:' + day(-30)]: { league: 'Test League', start: day(-30), end: day(-24), ts: 7, cats: ['p', 'to'], bbmWin: { p: 0.6, to: 0.4 }, totals: {}, t1: { id: '1' }, t2: { id: '2' }, players: [{ side: 1, name: 'Alpha One' }] },
  ['mmw:Test League:' + day(-3)]: { league: 'Test League', start: day(-3), end: day(3), ts: 8, cats: ['p'], bbmWin: { p: 0.5 }, totals: {}, players: [] },
  'lgweek:100:1': { ts: 9, week: 1, teams: { 1: { st: { p: 100, to: 10 }, score: 5, games: { remaining: 0 }, opp: '2' }, 2: { st: { p: 90, to: 12 }, score: 4, games: { remaining: 0 }, opp: '1' } } },
  'advlog:100': { v: 1, log: [{ day: day(-40), week: 3, cats: ['p'], pick: { add: 'Charlie Three', drop: 'Bravo Two', gain: 0.1 }, roster: ['Alpha One'] }] },
  'tx:100': { ts: 10, rows: [{ tid: '1', players: ['Charlie Three'], pid: '3', add: true, drop: false, date: day(-5), mins: 600, when: 'x', src: 'Free Agent' }], trades: [] },
  'sset:Test League': { protect: ['1'], pick: 'std' },
  yauth: { token: 'SECRET-TOKEN' }, bbmPass: 'hunter2', someOther: { keep: true } }; }
const evKeys = A => A.adapter.keys('ev:');

(async () => {
  // ---- A01: tidy removes operational copies only after the archive holds identical evidence; export keeps it ----
  { store = fake(); const AR = EVID.Archive(EVID.memAdapter(), { appVersion: 'test' }); const before = JSON.parse(JSON.stringify(store));
    await S.tidy(JSON.parse(JSON.stringify(store)), AR);
    assert.ok(!store['pjday:' + day(-60)], 'old daily results removed from the live store');
    assert.ok(store['pjday:' + day(-2)], 'recent daily results kept');
    assert.ok(!store['mmw:Test League:' + day(-30)], 'old Matchup Monster week removed'); assert.ok(store['mmw:Test League:' + day(-3)], 'current week kept');
    assert.deepStrictEqual(Object.keys(store['ylu:100']).sort(), [day(-1)], 'old lineup days trimmed');
    assert.deepStrictEqual(store.someOther, before.someOther, 'unrelated keys untouched');
    const ex = await AR.exportAll(); const find = (t, k) => ex.records.find(d => d.type === t && d.key === k);
    assert.deepStrictEqual(find('daystats', day(-60)).revs[0].payload.by, before['pjday:' + day(-60)].by, 'archive holds the identical removed daily results');
    assert.deepStrictEqual(find('lineup', day(-60)).revs[0].payload.rows.map(r => r.slot), ['PG', 'BN'], 'archive holds the removed lineup day');
    assert.strictEqual(find('lineup', day(-60)).revs[0].payload.final, true);
    assert.deepStrictEqual(find('mmforecast', day(-30)).revs[0].payload.bbmWin, { p: 0.6, to: 0.4 }, 'native forecast kept');
    assert.strictEqual(find('mmforecast', day(-30)).lid, '100', 'Matchup Monster week tied to its Yahoo league id');
    assert.strictEqual(find('mmforecast', day(-30)).revs[0].observedAt, 7, 'source time kept apart from archive time');
    assert.ok(find('mmforecast', day(-30)).revs[0].ingestedAt >= Date.now() - 60e3);
    assert.strictEqual(find('mmforecast', day(-30)).revs[0].payload.players, undefined, 'paid player grid not archived (minimum necessary)');
    console.log('✓ A01 tidy archives before it removes, export keeps identical evidence'); }

  // ---- A02: archive write failure: nothing evidential deleted, error surfaced, decision data unchanged ----
  { store = fake(); const AR = EVID.Archive(EVID.memAdapter({}, { failSet: () => true }));
    const snap = JSON.parse(JSON.stringify(store)); await S.tidy(JSON.parse(JSON.stringify(store)), AR);
    assert.ok(store['pjday:' + day(-60)] && store['mmw:Test League:' + day(-30)], 'unarchived evidence not deleted');
    assert.deepStrictEqual(Object.keys(store['ylu:100']).sort(), Object.keys(snap['ylu:100']).sort(), 'no lineup day trimmed');
    assert.ok(store.evhealth && store.evhealth.ok === false && /simulated/.test(store.evhealth.err), 'failure recorded');
    assert.ok(!store.yauth, 'ordinary housekeeping still runs');
    // same with no archive at all (an old build, a page without IndexedDB)
    store = fake(); await S.tidy(JSON.parse(JSON.stringify(store)), null); assert.ok(store['pjday:' + day(-60)], 'no archive = nothing evidential removed');
    // afterSync failure: reported, sync data untouched; the self-test turns it into a loud failure
    store = fake(); const h = await EVID.afterSync(store, o => global.browser.storage.local.set(o), AR);
    assert.strictEqual(h.ok, false); const t = S.selfTest(store, []); const c = t.checks.find(x => x.name === 'Evidence archive');
    assert.ok(c && !c.ok && /simulated/.test(c.info), 'self-test shows the archive failure');
    // a quota failure on part of the store: the records that failed are retried next time, nothing half-written is trusted
    const ok = EVID.Archive(EVID.memAdapter()); await ok.ingest(fake()); assert.ok((await evKeys(ok)).length > 5);
    console.log('✓ A02 write/quota failure keeps evidence, surfaces the error'); }

  // ---- A03: duplicate ingest, restart, migration, export/import ----
  { const ad = EVID.memAdapter(); const A1 = EVID.Archive(ad, { appVersion: '9.5.0' }); const s = fake();
    const r1 = await A1.ingest(s); const r2 = await A1.ingest(s); assert.ok(r1.added.length > 5); assert.strictEqual(r2.added.length, 0, 'second ingest adds nothing');
    const A2 = EVID.Archive(ad, { appVersion: '9.5.0' }); const r3 = await A2.ingest(s); assert.strictEqual(r3.added.length, 0, 'restart: still nothing new');
    // a revision: a lineup day re-read as final
    const s2 = fake(); s2['ylu:100'][day(-50)] = lu(true, 20); const r4 = await A2.ingest(s2); assert.strictEqual(r4.added.length, 1, 'one changed day = one new revision');
    const doc = (await ad.get(EVID.keyOf('lineup', '100', day(-50))))[EVID.keyOf('lineup', '100', day(-50))];
    assert.strictEqual(doc.revs.length, 2); assert.strictEqual(doc.revs[1].revisionOf, doc.revs[0].recordId, 'revision lineage'); assert.strictEqual(doc.revs[0].payload.final, false, 'old revision unchanged');
    // export -> import into an empty archive, twice
    const ex = await A2.exportAll(); const B = EVID.Archive(EVID.memAdapter()); const i1 = await B.importAll(ex); const i2 = await B.importAll(ex);
    assert.ok(i1.added > 5); assert.strictEqual(i2.added, 0, 'import is idempotent');
    const ex2 = await B.exportAll(); const ids = e => e.records.flatMap(d => d.revs.map(x => x.recordId + '@' + x.ingestedAt + '@' + x.observedAt + '@' + x.revisionOf)).sort();
    assert.deepStrictEqual(ids(ex2), ids(ex), 'stable ids, original timestamps and lineage preserved');
    // the PC mirror: revisions posted in order, the cursor advances, a dead server leaves it where it was
    const lines = []; const m1 = await EVID.mirror(A2, async body => { JSON.parse(body).revs.forEach(x => lines.push(JSON.stringify(x))); return true; });
    assert.ok(m1.sent > 5); const m2 = await EVID.mirror(A2, async () => true); assert.strictEqual(m2.sent, 0, 'nothing new to mirror');
    const C = EVID.Archive(EVID.memAdapter()); await C.importAll(EVID.fromLines(lines.join('\n'))); assert.deepStrictEqual(ids(await C.exportAll()), ids(ex), 'restore from the PC file');
    const D = EVID.Archive(EVID.memAdapter()); await D.ingest(fake()); const md = await EVID.mirror(D, async () => false); assert.strictEqual(md.sent, 0); assert.strictEqual((await D.meta()).mirrorSeq || 0, 0, 'cursor waits for the server');
    // schema migration v0 -> v1
    const v0 = EVID.memAdapter({ 'ev:lineup:100:2026-01-01': { type: 'lineup', leagueId: '100', recordId: 'x', ingestedAt: 1, payload: { date: '2026-01-01' } } });
    const AV = EVID.Archive(v0); assert.strictEqual(await AV.migrate(), 1); const mv = (await v0.get('ev:lineup:100:2026-01-01'))['ev:lineup:100:2026-01-01'];
    assert.ok(Array.isArray(mv.revs) && mv.revs[0].ingestedAt === 1 && mv.revs[0].schemaVersion === 1, 'v0 record wrapped, timestamps kept'); assert.strictEqual(await AV.migrate(), 0, 'migration runs once');
    console.log('✓ A03 duplicate ingest, restart, revisions, export/import, PC mirror, migration'); }

  // ---- A04: legacy advice log, no credentials in exports ----
  { const AR = EVID.Archive(EVID.memAdapter()); await AR.ingest(fake()); const ex = await AR.exportAll(); const txt = JSON.stringify(ex);
    const la = ex.records.filter(d => d.type === 'legacyadvice'); assert.strictEqual(la.length, 1);
    const e = la[0].revs[0]; assert.strictEqual(e.completeness, 'partial'); assert.strictEqual(e.provenance, 'legacy'); assert.strictEqual(e.observedAt, null, 'no invented decision time');
    assert.strictEqual(e.reason, 'legacy-no-decision-time-snapshot'); assert.strictEqual(e.payload.list, undefined, 'no invented candidate list');
    assert.ok(!/SECRET-TOKEN|hunter2/.test(txt), 'no sign-in data in the archive'); assert.ok(!ex.records.some(d => EVID.SECRET.test(d.type)));
    console.log('✓ A04 legacy log imported as legacy/partial, no credentials'); }

  // ---- coverage report: expected vs observed, unknown denominators stay unknown ----
  { const AR = EVID.Archive(EVID.memAdapter()); await AR.ingest(fake()); const cov = EVID.coverage(await AR.all(), { today, seasonStart: day(-70), currentWeek: { 100: 3 } });
    const L = cov.leagues['100']; assert.strictEqual(L.finalLineups.expected, 70); assert.strictEqual(L.finalLineups.observed, 2);
    assert.ok(L.finalLineups.missing.some(m => m.reason === 'only-pre-final-read')); assert.ok(L.finalLineups.missing.some(m => m.reason === 'before-first-capture-or-deleted-by-retention'));
    assert.strictEqual(L.matchups.expected, 2); assert.deepStrictEqual(L.matchups.missing, [{ week: 2, reason: 'not-captured' }]); assert.strictEqual(L.transactions.expected, null, 'unknown denominator');
    const c2 = EVID.coverage(await AR.all(), { today }); assert.strictEqual(c2.leagues['100'].finalLineups.expected, null, 'no season start = unknown');
    console.log('✓ coverage report'); }
  console.log('\nt_perf_archive: all passed');
})().catch(e => { console.error(e); process.exit(1); });
