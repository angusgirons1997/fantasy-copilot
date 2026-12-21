// The two-part sync (owner, 21 Dec: a sync took 15 minutes, with no way to tell how long was left). Checks: Basketball Monster asks run
// four at once only when the site really answers them side by side (else one at a time), every ask runs exactly once either way; the
// slow lists run free agents first with "N of M" progress and the time left, end with null, and a newer sync pauses them between asks
// with nothing stored; a league Basketball Monster doesn't have is never synced. Run: node tools/test/t_sync_speed.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
const DB = {}; global.browser = { storage: { local: { get: async k => { if (k == null) return Object.assign({}, DB); const ks = Array.isArray(k) ? k : [k]; const o = {}; ks.forEach(x => { if (x in DB) o[x] = DB[x]; }); return o; }, set: async o => { Object.assign(DB, o); } } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const sleep = ms => new Promise(z => setTimeout(z, ms));
(async () => {
  // 1. a site that answers side by side: four at once, every item once, much faster than one at a time
  S._par(null); let seen = [], live = 0, most = 0; let t0 = Date.now();
  await S._each([...Array(20).keys()], async i => { live++; most = Math.max(most, live); await sleep(40); seen.push(i); live--; });
  assert.equal(S._par().w, 4, 'four at once when the site answers side by side'); assert.deepStrictEqual(seen.slice().sort((a, b) => a - b), [...Array(20).keys()]); assert.equal(most, 4);
  assert.ok(Date.now() - t0 < 20 * 40 * 0.6, 'faster than one at a time: ' + (Date.now() - t0) + ' ms');
  console.log('✓ side by side: 20 asks, each once, four at a time, ' + (Date.now() - t0) + ' ms instead of about 800');
  // 2. a site that queues them (one answer at a time, whatever we send): back to one at a time, still every item once
  S._par(null); seen = []; let q = Promise.resolve(); live = 0; most = 0;
  await S._each([...Array(12).keys()], i => { const p = q.then(async () => { await sleep(30); seen.push(i); }); q = p; return p; });
  assert.equal(S._par().w, 1, 'one at a time when four at once is no faster'); assert.deepStrictEqual(seen.slice().sort((a, b) => a - b), [...Array(12).keys()]);
  // later lists use the measured width without measuring again
  live = 0; most = 0; await S._each([...Array(6).keys()], async () => { live++; most = Math.max(most, live); await sleep(5); live--; }); assert.equal(most, 1);
  console.log('✓ a site that answers one at a time: measured once, then one at a time; every ask once');
  // 3. the slow part: free agents first, progress with N of M and time left, null at the end, a task not due is skipped
  S._par({ w: 4, ts: Date.now() }); const order = [], prog = [];
  const task = (pri, key, label, n, due = true) => ({ pri, key, label, lid: '64669', league: 'Mad dogs and friends', due: async () => due,
    run: async () => { order.push(key); await S._each([...Array(n).keys()], async () => { await sleep(10); }); } });
  await S._runDeep([task(5, 'ft', 'Trades over your range', 4), task(4, 'tm', 'Trades', 8, false), task(1, 'fa', 'Free agents', 14), task(3, 'fax', 'More free agents', 12)], m => prog.push(m));
  assert.deepStrictEqual(order, ['fa', 'fax', 'ft'], 'free agents first, a task not due skipped: ' + order);
  assert.equal(prog[prog.length - 1], null, 'progress cleared at the end');
  const p = prog.filter(Boolean); assert.ok(p.every(x => x.deep === true && typeof x.left === 'number' && x.left >= 0));
  assert.ok(p.some(x => /^Free agents · Mad dogs and friends · \d+ of 14$/.test(x.msg)), p.map(x => x.msg).join(' | '));
  assert.ok(DB.deepTimes && DB.deepTimes['64669:fa'] > 0 && !('64669:tm' in DB.deepTimes), 'how long each task took, for the next estimate');
  assert.ok(DB['syncDeep:64669'] && Array.isArray(DB['syncDeep:64669'].trace));
  console.log('✓ slow lists: free agents first, "N of 14" progress with the time left, cleared at the end, durations kept for the next estimate');
  // 4. a newer sync pauses it between asks: the task in hand stores nothing and the later tasks don't run
  S._par({ w: 1, ts: Date.now() }); const stored = []; const order2 = [];
  const slow = { pri: 1, key: 'fa', label: 'Free agents', lid: '99377', league: 'Boomers vs Brits', due: async () => true,
    run: async () => { order2.push('fa'); const got = []; await S._each([...Array(50).keys()], async i => { await sleep(10); got.push(i); }); stored.push(got.length); } };
  const after = { pri: 2, key: 'fah', label: 'Free agents over your range', lid: '99377', league: 'Boomers vs Brits', due: async () => true, run: async () => { order2.push('fah'); } };
  const run = S._runDeep([slow, after], () => {}); await sleep(80); S._stopDeep(); await run;
  assert.deepStrictEqual(order2, ['fa'], 'the later task never ran'); assert.equal(stored.length, 0, 'the paused task stored nothing');
  assert.equal(DB['syncDeep:99377'].paused, 'Free agents'); assert.ok(!('99377:fa' in DB.deepTimes), 'a paused task leaves no duration');
  console.log('✓ a newer sync pauses the slow lists between asks: nothing stored, later lists wait for the next run');
  // 5. a league Basketball Monster doesn't have: never synced, never listed
  assert.equal(S.onBbm('Mad dogs and friends', ['Boomers vs Brits', 'Mad dogs and friends']), true);
  assert.equal(S.onBbm('Sixth Man Test', ['Boomers vs Brits', 'Mad dogs and friends']), false);
  assert.equal(S.onBbm('Sixth Man Test', null), true, 'no list seen yet: every league');
  assert.equal(S.onBbm('', ['Boomers vs Brits']), true, 'a league whose name is not read yet is kept until Yahoo names it');
  Object.keys(DB).forEach(k => delete DB[k]);
  Object.assign(DB, { yFindTs: Date.now(), bbmLeagues: { ts: 1, names: ['Boomers vs Brits', 'Mad dogs and friends'] },
    leagueList: [{ lid: '64669', tid: '11', league: 'Mad dogs and friends' }, { lid: '99377', tid: '9', league: 'Boomers vs Brits' }, { lid: '294444', tid: '1', league: 'Sixth Man Test' }] });
  const ls = await S.leagues(DB, false); assert.deepStrictEqual(ls.map(l => l.lid).sort(), ['64669', '99377'], 'the practice league is not synced');
  DB.notBbm = { '77777': { ts: Date.now(), league: 'Other' } }; DB.ymine = { '77777': '2' };
  assert.deepStrictEqual((await S.leagues(DB, false)).map(l => l.lid).sort(), ['64669', '99377'], 'a league found not to be on Basketball Monster waits a day');
  console.log('✓ a league Basketball Monster doesn\'t have is never synced (the practice league), and a newly found one is rechecked after a day');
})().catch(e => { console.error(e); process.exit(1); });
