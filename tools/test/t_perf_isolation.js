/* eslint-env node */
// Performance phase, every stage: A31 (no new automated Basketball Monster or Yahoo requests, no roster or settings changes) and A32
// (the advice never depends on the measurement layer). Static checks on the add-on's files; the full suite (tools/test/all.js) is the
// behavioural check that every approved 9.4.0 rule still holds.
// Run: node tools/test/t_perf_isolation.js
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..', '..', 'firefox'); const src = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const n = (s, p) => s.split(p).length - 1;
const PERF = ['evidence.js', 'journal.js', 'replay.js', 'forecast.js', 'bench.js', 'perfreport.js', 'perfregister.js', 'perfui.js', 'perf.js'];

// ---- A31: request and action calls in the live files are exactly as released in 9.4.0 (counted from the 9.4.0 commit) ----
{ const BASE = {
    'sync.js': { 'fetch(': 2, 'req(': 34, /* +1, 2 Jan: both teams' Yahoo lineups by day, for Matchup Monster */ /* +1, 31 Dec: Yahoo's newest note on each of your players */ /* +2 in 9.8.0: Yahoo's older transactions pages, a closed offer's page; +1: Yahoo's ranks by period */ 'bbmGet(': 7, /* +1 in 9.11.1: Matchup Monster reopened when a read comes back for the wrong teams */ 'postAt(': 42, /* +1 28 Dec: plain adds for an open roster spot (its free agent list) */ /* 22 Dec: the player results reader uses one helper to set and restore its page (fewer written calls) */ 'yCmd': 1, 'tabs.create(': 0, 'XMLHttpRequest': 0, 'setTimeout(': 3 },
    'bg.js': { 'fetch(': 4, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 1, 'XMLHttpRequest': 0, 'alarms.create': 2, 'periodInMinutes': 2, 'setInterval(': 2, 'setTimeout(': 3 },
    'season.js': { 'fetch(': 4, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 9, 'tabs.create(': 2, 'XMLHttpRequest': 0 },
    'desk.js': { 'fetch(': 0, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 0, 'XMLHttpRequest': 0 },
    'context.js': { 'fetch(': 0, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 0, 'XMLHttpRequest': 0 },
    'yroster.js': { 'fetch(': 3, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 11, 'tabs.create(': 0, 'XMLHttpRequest': 0 }, /* 19 Dec: a run checks it's still the newest command before each post; 21 Dec: a claim knocked out by an older one tries again; no new request */
    'content.js': { 'fetch(': 0, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 0, 'XMLHttpRequest': 0 },
    'autolu.js': { 'fetch(': 0, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 5, 'tabs.create(': 1, 'XMLHttpRequest': 0 }, /* 17 Dec: automatic lineups, the Set lineups job only */
    'ymove.js': { 'fetch(': 1, 'req(': 1, /* 22 Dec: a trade's or claim's own page, read after a move you confirmed, to prove it */ 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 1, 'XMLHttpRequest': 0 }, /* 17 Dec: an add or a swap you confirm */
    'mm.js': { 'fetch(': 0, 'req(': 0, 'bbmGet(': 0, 'postAt(': 0, 'yCmd': 0, 'tabs.create(': 0, 'XMLHttpRequest': 0 } };
  Object.entries(BASE).forEach(([f, pats]) => { const s = src(f); Object.entries(pats).forEach(([p, c]) => assert.strictEqual(n(s, p), c, f + ': ' + p + ' calls changed since 9.4.0')); });
  // the measurement modules make no request at all, except the evidence copy to the phone server on this PC
  PERF.forEach(f => { const s = src(f).replace(/fetch\('http:\/\/127\.0\.0\.1:8770\/evidence'/g, '');
    ['fetch(', 'XMLHttpRequest', 'basketballmonster', 'yahoo.com', 'tabs.create', 'tabs.update', 'yCmd', 'postAt(', 'bbmGet(', 'sendMessage('].forEach(p => assert.strictEqual(n(s, p), 0, f + ' must not use ' + p)); });
  assert.strictEqual(n(src('evidence.js'), "fetch('http://127.0.0.1:8770/evidence'"), 1, 'one localhost evidence copy');
  // nor do they write the live store, apart from the archive's own health line
  PERF.forEach(f => { const s = src(f); const sets = (s.match(/storage\.local\.set\(/g) || []).length; assert.strictEqual(sets, f === 'perfui.js' ? 1 : 0, f + ' writes browser storage'); });
  assert.ok(/set\(\{ \[KEY\]: out \}\)/.test(src('perfui.js')) && /const KEY = 'perfrep'/.test(src('perfui.js')), 'the Performance view writes only its own report copy');
  assert.ok(/evhealth/.test(src('evidence.js')), 'archive health is a value the sync stores');
  console.log('✓ A31 request, action and schedule calls exactly as in 9.4.0; measurement modules request nothing but the localhost copy'); }

// ---- A32: no advice file reads the measurement layer. Allowed links: the EVHOOK statement (write-only), the sync's archive calls
// (afterSync, the cleanup gate), the background's localhost mirror and the self-test's health line. ----
{ const live = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !PERF.includes(f));
  live.forEach(f => { const s = src(f);
    ['REPLAY', 'FORECAST', 'BENCH', 'PERFREPORT', 'JOURNAL'].forEach(g => assert.ok(!new RegExp('\\b' + g + '\\b').test(s), f + ' reads ' + g));
    (s.match(/EVHOOK[^;\n]*/g) || []).forEach(h => assert.ok(/^EVHOOK(\)|\('(shown|lineupSet)')/.test(h) || /window\.EVHOOK\)/.test(h) || /^EVHOOK &&/.test(h) || /^EVHOOK\(/.test(h), f + ': ' + h));
    const ev = s.match(/EVID\.\w+/g) || []; ev.forEach(x => assert.ok(['EVID.afterSync', 'EVID.mirror', 'EVID.local', 'EVID.extract', 'EVID.Archive', 'EVID.recordKeysFor', 'EVID.covers', 'EVID.coversLineupDate'].includes(x) || /EVID\.(stable|hash)/.test(x), f + ' uses ' + x));
    if (/evhealth/.test(s)) assert.ok(f === 'sync.js', f + ' reads evhealth'); });
  // the Performance view is called only to draw its own sub-tab, and only that call reads its report copy
  live.forEach(f => { const s = src(f);
    (s.match(/PERFUI[^;\n]{0,8}/g) || []).forEach(x => assert.ok(/^PERFUI (\?|\.html\()/.test(x) || /^PERFUI\.html\(/.test(x), f + ': ' + x));
    (s.match(/.{0,24}perfrep.{0,4}/g) || []).forEach(x => assert.ok(/PERFUI\.html\((S\.)?ST\.perfrep/.test(x) || /\^\(perfrep\|/.test(x), f + ' reads the report copy: ' + x)); });
  // the hook is a statement: its return value is never used
  live.forEach(f => (src(f).match(/[=(,:?]\s*window\.EVHOOK\(/g) || []).forEach(m => assert.fail(f + ' uses the hook\'s return value: ' + m)));
  // every EVHOOK call in the live pages hands over data only: nothing it returns can change what is shown
  const hooks = live.reduce((a, f) => a + n(src(f), "EVHOOK('"), 0); assert.strictEqual(hooks, 5, 'five hook statements (Today brief, phone Pickups, desktop Pickups, Set lineups, the background snapshot after a sync)');
  // sync.js: evhealth is read only by the self-test (its status line) and otherwise only written (the archive's own health)
  const lines = src('sync.js').split('\n').filter(l => /evhealth/.test(l));
  lines.forEach(l => assert.ok(/ck\('Evidence archive', all\.evhealth/.test(l) || /evhealth: \{/.test(l) || /\/\*[^*]*evhealth[^*]*\*\//.test(l), 'evhealth outside the self-test or a health write: ' + l.trim().slice(0, 80)));
  assert.ok(lines.length >= 2);
  console.log('✓ A32 no advice file reads the replay, forecast, benchmark, report or journal modules; hooks are write-only statements'); }
console.log('\nt_perf_isolation: all passed');
