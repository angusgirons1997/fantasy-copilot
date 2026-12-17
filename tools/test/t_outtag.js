// A one-day "O" never benches a player for the rest of the week (owner, 17 Dec 2026: Jayson Tatum, tagged O on 14 Dec, was benched on
// 16, 18 and 20 Dec and stayed there once healthy; the alert then named Duncan Robinson, not him). Made-up league.
// Run: node tools/test/t_outtag.js
'use strict';
const assert = require('assert'), path = require('path'); const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
const { assign } = require(path.join(__dirname, '..', '..', 'firefox', 'yroster.js'));
(async () => {
  // the Yahoo side: refused today, set on a later day
  const row = { pid: '1', name: 'Star', slot: 'BN', elig: ['PG', 'BN'], locked: false, hasGame: true, inj: 'O' };
  assert.deepStrictEqual(assign([row], ['Star'], [], [], ['PG']).stale, ['Star']); assert.strictEqual(assign([row], ['Star'], [], [], ['PG'], true).asg[1], 'PG');
  console.log('✓ Yahoo: a player out today is never started today, and can be set for a later day');
  // the plan: Basketball Monster's own lineup decides a later day, Yahoo's tag decides today
  const { at, store } = fakeLeague(); const y = store['yr:1'], lg = y.league; store.activeLeague = lg;
  const base = await render(JSON.parse(JSON.stringify(store)), { now: at }); const plan = base.writes['plan:' + lg]; assert.ok(plan, base.errors.join('\n'));
  const open = plan.days.filter(d => d.open && d.start.length), today = open[0].date; const star = open.slice(1).flatMap(d => d.start).find(n => open[0].start.includes(n)) || open[open.length - 1].start[0];
  const later = open.slice(1).filter(d => d.start.includes(star)).map(d => d.date); assert.ok(later.length, 'the made-up week needs a later game for him');
  const tid = async f => { const st = JSON.parse(JSON.stringify(store)); st['yr:1'].rows.find(r => r.name === star).inj = 'O';
    st['bbmlu:1'] = { ts: Date.parse(at), days: Object.fromEntries(open.map(d => [d.date, { start: d.start.map(name => ({ name })), bench: d.bench.map(name => ({ name })), out: [] }])) }; if (f) f(st['bbmlu:1'].days);
    const r = await render(st, { now: at }); assert.ok(!r.errors.length, r.errors.join('\n')); return r.writes['plan:' + lg].days; };
  const on = (days, d) => days.find(x => x.date === d).start.includes(star);
  let D = await tid(); assert.ok(!on(D, today), 'out today: benched today'); assert.ok(later.every(d => on(D, d)), 'Basketball Monster starts him later: so does the plan');
  D = await tid(days => later.forEach(d => { const b = days[d]; b.start = b.start.filter(x => x.name !== star); b.out.push({ name: star }); })); assert.ok(later.every(d => !on(D, d)), 'Basketball Monster has him out later: benched');
  D = await tid(days => later.forEach(d => { delete days[d]; })); assert.ok(later.every(d => !on(D, d)), "no Basketball Monster lineup for the day: Yahoo's tag stands");
  console.log('✓ plan: out today benches him today; later days follow Basketball Monster');
  // the alerts: the right name, and a healthy starter on the bench is an alert of his own
  let st; global.window = global; global.browser = { storage: { local: { get: async () => st, set: async o => { Object.assign(st, o); } } } }; require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC, t = S.usToday();
  const R = (name, slot, o) => Object.assign({ name, slot, elig: ['SF', 'Util', 'BN'], hasGame: true, locked: false, inj: '' }, o);
  const go = async (rows, start) => { st = { bbmnews: { ts: Date.now(), items: [] }, 'yr:1': { lid: '1', league: 'L', date: t, ts: Date.now(), rows }, 'bbmlu:1': { days: { [t]: { start: start.map(name => ({ name })), bench: [], out: [] } } }, 'bx:1': { views: { ros: { 1: { n: 'Role Player', lv: 0.1 }, 2: { n: 'Best Player', lv: 2 } } } } }; return (await S.newsCheck()).map(a => a.msg); };
  let m = await go([R('Hurt', 'Util', { inj: 'O' }), R('Role Player', 'BN'), R('Best Player', 'BN')], []); assert.ok(m.length === 1 && /Start Best Player instead/.test(m[0]), m.join());
  m = await go([R('Hurt', 'Util', { inj: 'O' }), R('Best Player', 'BN'), R('Role Player', 'BN')], ['Role Player']); assert.ok(/Start Role Player instead/.test(m[0]), 'Basketball Monster’s starter first: ' + m.join());
  m = await go([R('Other', 'SF'), R('Best Player', 'BN')], ['Best Player']); assert.ok(m.length === 1 && /Best Player is healthy and plays today, but he is on your bench/.test(m[0]), m.join());
  assert.strictEqual((await S.newsCheck()).length, 0, 'said once');
  m = await go([R('Other', 'SF', { locked: true }), R('Best Player', 'BN')], ['Best Player']); assert.strictEqual(m.length, 0, 'nothing left to change');
  m = await go([R('Other', 'SF'), R('Best Player', 'BN')], ['Other']); assert.strictEqual(m.length, 0, 'the lineup is as planned');
  console.log('✓ alerts: the best replacement, and "on your bench" before tip-off');
})().catch(e => { console.error(e); process.exit(1); });
