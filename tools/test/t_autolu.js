// Automatic lineups (owner, 17 Dec 2026): who starts, what you changed yourself, and a whole background run against a pretend Yahoo.
// With a store export as argument it also checks, on your real leagues, that it picks exactly what the Roster page plans.
// Run: node tools/test/t_autolu.js [store export.json]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'); const FF = path.join(__dirname, '..', '..', 'firefox');
const { decide } = require(path.join(FF, 'autolu.js')); const { assign } = require(path.join(FF, 'yroster.js')); const NM = require(path.join(FF, 'names.js')) && (global.NAMES || require(path.join(FF, 'names.js')));
const R = (name, slot, o) => Object.assign({ name, slot, pid: name, elig: ['SF', 'Util', 'BN'], hasGame: true, locked: false, inj: '' }, o); const V = { Star: 9, Good: 5, Role: 2, Joe: 1 }, lv = n => V[n];
const lu = (...n) => ({ start: n.map(name => ({ name })) }); const so = a => a.slice().sort().join();
(async () => {
  // ---- this week's case ----
  { const rows = [R('Joe', 'Util', { inj: 'O' }), R('Role', 'BN'), R('Star', 'BN')]; const d = decide(rows, [], lu('Star'), lv);
    assert.deepStrictEqual([d.in, d.out], [['Star'], ['Joe']], 'the out player leaves, the best player comes in, not the first on the bench');
    assert.deepStrictEqual(decide(rows, [], null, lv).in, ['Star'], 'no lineup from Basketball Monster: still the best');
    const t = [R('Star', 'Util', { inj: 'O' }), R('Role', 'BN')]; assert.deepStrictEqual(decide(t, [], lu('Star'), lv, { later: true }).in, [], 'an out tag today never benches him on a later day');
    assert.deepStrictEqual(decide(t, [], lu('Star'), lv).in, ['Role'], 'out today: replaced today');
    assert.deepStrictEqual(decide([R('Joe', 'Util', { inj: 'O', locked: true }), R('Star', 'BN')], [], lu('Star'), lv).in, [], 'a locked spot is left alone');
    assert.deepStrictEqual(decide([R('Role', 'Util'), R('Star', 'BN', { locked: true })], [], lu('Star'), lv).out, [], 'a starter locked on the bench costs nobody his spot');
    assert.deepStrictEqual(decide([R('Star', 'IL', {}), R('Role', 'BN')], ['Util'], lu('Star'), lv).in, ['Role'], 'nobody is taken off the injured list');
    assert.deepStrictEqual(decide([R('Joe', 'Util', { inj: 'O' }), R('Role', 'BN', { elig: ['C', 'BN'] })], [], null, lv).out, [], 'nobody can replace him: nothing is sent');
    assert.deepStrictEqual(decide([R('Joe', 'Util'), R('Role', 'SF', { locked: true }), R('Star', 'BN')], [], lu('Joe', 'Role', 'Star'), lv), { start: ['Role', 'Star'], bench: ['Joe'], in: ['Star'], out: ['Joe'] }, 'too few spots left: the best stays in');
    const k = decide([R('Role', 'Util'), R('Joe', 'SF', { inj: 'O' }), R('Star', 'BN'), R('Good', 'BN')], ['Util'], lu('Star', 'Good'), lv, { keep: true }); assert.deepStrictEqual([k.in, k.out], [['Star'], ['Joe']], 'your own lineup: only the out player is replaced');
    console.log('✓ who starts: out players leave, the best replacement comes in, locked and injured-list spots are left alone'); }

  // ---- a whole run in the background, with a pretend Yahoo ----
  const T = '2026-12-16', LATER = '2026-12-18'; const base = () => [R('Joe', 'Util'), R('Star', 'BN'), R('Role', 'SF')]; const yahoo = { [T]: base(), [LATER]: base() }; let refuse = false, posts = 0, notes = []; const ST = { 'yr:1': { lid: '1', tid: '2', league: 'L', date: T, ts: 1, rows: base() } }; const J = x => JSON.parse(JSON.stringify(x));
  const read = d => ({ lid: '1', tid: '2', league: 'L', date: d, ts: Date.now(), rows: J(yahoo[d]), empty: [] });
  const syncDays = () => { ST['ylu:1'] = { [T]: { ts: Date.now(), rows: J(yahoo[T]), empty: [] }, [LATER]: { ts: Date.now(), rows: J(yahoo[LATER]), empty: [] } }; };
  const get = async k => k == null ? J(ST) : J(Object.fromEntries([].concat(k).filter(x => x in ST).map(x => [x, ST[x]])));
  // the Yahoo page's part (yroster.js setWeek): picks the job up, uses the real assign, saves the day as Yahoo then has it
  const page = c => setTimeout(() => { posts++; const results = c.days.map(d => { if (refuse) return { date: d.date, ok: false, msg: 'Yahoo said no' }; const { asg, changes, stale } = assign(yahoo[d.date], d.start, d.bench, d.il, [], d.later); if (stale.length) return { date: d.date, ok: false, msg: 'out' };
    yahoo[d.date].forEach(r => { r.slot = asg[r.pid]; }); ST['ylu:1'][d.date] = { ts: Date.now(), rows: J(yahoo[d.date]), empty: [] }; return { date: d.date, ok: true, changes }; }); ST.yWeek = Object.assign({}, ST.yWeek, { done: true, results }); ST.yCmd.done = true; }, 50);
  const w = { NAMES: NM, SYNC: { usToday: () => T, yTeam: async () => read(T) }, NOTIFY: (id, a, b) => notes.push(a + ' | ' + b), browser: { storage: { local: { get, set: async o => { Object.assign(ST, J(o)); if (o.yCmd && !o.yCmd.done) page(o.yCmd); } } }, tabs: {}, windows: {} } };
  const quick = (f, ms) => setTimeout(f, Math.min(ms, 80)); new Function('window', 'module', 'setTimeout', fs.readFileSync(path.join(FF, 'autolu.js'), 'utf8'))(w, undefined, quick); const A = w.AUTOLU;
  const BM = (a, b) => { ST['bbmlu:1'] = { ts: Date.now(), days: { [T]: a, [LATER]: b } }; }; const starts = d => so(yahoo[d].filter(r => r.slot !== 'BN').map(r => r.name)); const go = async () => { syncDays(); notes = []; posts = 0; return A.check(); };
  ST['bx:1'] = { views: { ros: Object.fromEntries(Object.entries(V).map(([n, v], i) => [i, { n, lv: v }])) } };
  ST.uiprefs = { autolu: false }; BM(lu('Star', 'Role'), lu('Star', 'Role')); await go(); assert.strictEqual(posts, 0, 'off in Settings: nothing happens'); delete ST.uiprefs;
  await go(); assert.strictEqual(posts, 1, 'one run for both days'); assert.ok(starts(T) === 'Role,Star' && starts(LATER) === 'Role,Star', starts(T)); assert.ok(notes.length === 1 && /Today: Star in, Joe out\. Friday: Star in, Joe out\./.test(notes[0]), notes.join());
  await go(); assert.strictEqual(posts + notes.length, 0, 'set once: quiet afterwards'); console.log('✓ background: sets today and the later day with no page open, says so once, then stays quiet');
  // ruled out minutes before tip-off
  yahoo[T].find(r => r.name === 'Star').inj = 'O'; const r1 = await go(); assert.ok(r1.tagged, 'a new tag asks for a fresh Basketball Monster lineup'); assert.strictEqual(starts(T), 'Joe,Role'); assert.strictEqual(starts(LATER), 'Role,Star', 'Friday keeps him');
  // cleared again: back in
  yahoo[T].find(r => r.name === 'Star').inj = ''; await go(); assert.strictEqual(starts(T), 'Role,Star'); console.log('✓ ruled out: replaced at once, today only; cleared: straight back in');
  // you change it on Yahoo: it stays, and only an out player is replaced
  const mv = (n, s) => { yahoo[T].find(r => r.name === n).slot = s; }; mv('Star', 'BN'); mv('Joe', 'Util'); await go(); assert.strictEqual(starts(T) + posts, 'Joe,Role0', 'your own change stands'); await go(); assert.strictEqual(posts, 0);
  yahoo[T].find(r => r.name === 'Joe').inj = 'O'; await go(); assert.strictEqual(starts(T), 'Role,Star', 'the player you started is out: replaced'); console.log('✓ your own change stays, until a player in it is ruled out');
  // Tatum: you benched him while he was out, then he is cleared
  yahoo[T] = base(); yahoo[T].find(r => r.name === 'Star').inj = 'O'; delete ST['autolu:1']; await go(); mv('Role', 'BN'); await go(); assert.ok(ST['autolu:1'].days[T].man || starts(T) === 'Joe,Role'); yahoo[T].find(r => r.name === 'Star').inj = ''; await go(); assert.ok(starts(T).includes('Star'), 'cleared after you benched him: back in'); console.log('✓ a player you benched while he was out comes back once cleared');
  // Yahoo refuses: said once, tried again later, never every 5 minutes
  yahoo[T] = base(); delete ST['autolu:1']; refuse = true; await go(); assert.ok(notes.some(x => /NOT set/.test(x) && /Yahoo said no/.test(x)), notes.join()); await go(); assert.strictEqual(posts + notes.length, 0, 'waits before trying again');
  ST['autolu:1'].days[T].sent.ts -= 6 * 60e3; refuse = false; await go(); assert.strictEqual(starts(T), 'Role,Star', 'the retry works'); console.log('✓ a refusal is said once and tried again');
  ST['yr:1'].illegal = 'x'; w.SYNC.yTeam = async () => Object.assign(read(T), { illegal: 'You are over the max roster size' }); yahoo[T] = base(); delete ST['autolu:1']; await go(); assert.ok(posts === 0 && notes.length === 1 && /back under its limit/.test(notes[0])); console.log('✓ roster over its limit: nothing sent, said once');

  // ---- the real leagues: the same starters as the Roster page ----
  const f = process.argv[2]; if (f) { const { render } = require('./render.js'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); const store = j.store || j, at = j.at || j.exported || new Date(Math.max(...Object.keys(store).filter(k => k.startsWith('yr:')).map(k => store[k].ts))).toISOString(); let n = 0;
    for (const k of Object.keys(store).filter(x => x.startsWith('yr:'))) { const y = store[k], lid = y.lid; const s = Object.assign({}, store, { activeLeague: y.league }); const r = await render(s, { now: at }); const plan = r.writes['plan:' + y.league] || store['plan:' + y.league]; const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(at)); const vals = Object.values(store['bx:' + lid].views.ros).map(p => ({ name: p.n, lv: p.lv }));
      for (const d of plan.days.filter(x => x.open && x.date >= t)) { const e = (store['ylu:' + lid] || {})[d.date]; if (!e || !e.rows.some(x => x.hasGame)) continue; const b = ((store['bbmlu:' + lid] || {}).days || {})[d.date];
        const m = decide(e.rows.map(x => Object.assign({}, x, { inj: (y.rows.find(z => z.name === x.name) || x).inj })), e.empty, b, nm => (NM.pick(vals, nm) || {}).lv, { later: d.date > t }); const key = a => so(a.filter(x => { const z = NM.pick(e.rows, x); return z && z.hasGame; }).map(x => NM.key(NM.pick(e.rows, x).name))); n++;
        // the one intended difference: an out starter nobody can replace stays where he is (owner, 19 Dec)
        const page = key(d.start.map(x => x.name || x)), stays = x => !page.split(',').includes(NM.key(x)) && !m.in.length && !m.out.length && /^(O|OUT|INJ|SUSP|NA|OFS)$/i.test(((NM.pick(y.rows, x) || {}).inj || '').split(' ')[0]);
        const left = m.start.filter(stays); if (left.length) console.log('  ' + y.league + ' ' + d.date + ': out with nobody to replace him, left in: ' + left.join(', ')); assert.strictEqual(key(m.start.filter(x => !stays(x))), page, y.league + ' ' + d.date); } }
    assert.ok(n, 'no day to compare'); console.log(`✓ real leagues: the same starters as the Roster page on all ${n} days`); }
  console.log('\nt_autolu: all passed');
})().catch(e => { console.error(e); process.exit(1); });
