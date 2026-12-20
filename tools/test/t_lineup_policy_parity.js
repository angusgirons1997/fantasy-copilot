// The Roster page (resolveDay in season.js) and the automatic lineup (decide in autolu.js) are two copies of one rule. Same inputs through
// both, then through the same Yahoo step (assign): same starters, same slots, or a difference listed here by name.
// Run: node tools/test/t_lineup_policy_parity.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'); const FF = path.join(__dirname, '..', '..', 'firefox');
const NM = require(path.join(FF, 'names.js')) && (global.NAMES || require(path.join(FF, 'names.js'))); const { decide } = require(path.join(FF, 'autolu.js')), { assign } = require(path.join(FF, 'yroster.js'));
const T = '2026-12-16', D2 = '2026-12-18', LV = {}, ST = {}; const src = fs.readFileSync(path.join(FF, 'season.js'), 'utf8'), a = src.indexOf('  const HARD_OUT = '), b = src.indexOf('  function yOut(y)'); assert.ok(a > 0 && b > a);
const M = { P: {}, find: n => M.P[n] ? n : null }; const resolveDay = new Function('NAMES', 'ST', 'usToday', 'modelFor', 'league', 'K', src.slice(a, b) + '\nreturn resolveDay;')(NM, ST, () => T, () => M, () => 'L', NM.key);
const act = s => s !== 'BN' && !/^IL/.test(s); const R = (name, slot, elig, o) => Object.assign({ pid: name, name, slot, elig: elig.split(',').concat('BN'), hasGame: true, locked: false, inj: '' }, o);
const P = (n, lv) => { M.P[n] = { n, ros: { lv } }; LV[n] = lv; };
// c = { rows, empty, lu: names Basketball Monster starts (null: not given), date, newer: rows of a later roster read }
function both(c) { const date = c.date || T, later = date > T, empty = c.empty || [], given = c.lu ? { start: c.lu.map(name => ({ name })) } : null; const now = Date.now(); ST['bbmlu:1'] = { days: given ? { [date]: given } : {} };
  const y = { lid: '1', ts: now - (c.newer ? 0 : 1000), rows: c.newer || c.rows }, actual = { ts: now - 500, rows: c.rows, empty };
  // the planner's day: Basketball Monster's starters, or Yahoo's on a day it hasn't given
  const on = r => c.lu ? !!NM.pick(c.lu.map(name => ({ name })), r.name) : act(r.slot), g = c.rows.filter(r => !/^IL/.test(r.slot) && r.hasGame); const d = { date, start: g.filter(on).map(r => ({ name: r.name })), bench: g.filter(r => !on(r)).map(r => ({ name: r.name })) };
  const slots = c.rows.filter(r => act(r.slot)).map(r => r.slot).concat(empty); resolveDay(d, y, actual, slots, {}, []);
  const w = decide(c.rows, empty, given, n => LV[n], { later }); const now2 = () => Object.fromEntries(c.rows.map(r => [r.name, r.slot]));
  const put = (s, bn) => { const { asg, changes } = assign(c.rows, s, bn, [], empty, later); if (!changes) return now2(); return Object.fromEntries(c.rows.map(r => [r.name, asg[r.pid] || r.slot])); };
  const page = put(d.start.map(x => x.name), d.bench.map(x => x.name)), auto = w.in.length || w.out.length ? put(w.start, w.bench) : now2(); const st = m => c.rows.filter(r => r.hasGame && act(m[r.name])).map(r => r.name).sort().join();
  return { page, auto, pageS: st(page), autoS: st(auto) }; }
const tagged = r => /^(O|OUT|INJ|SUSP|NA)$/.test(r.inj);
const agree = (m, c, want) => { const x = both(c); assert.strictEqual(x.autoS, x.pageS, m); assert.deepStrictEqual(x.auto, x.page, m + ': slots'); if (want) assert.strictEqual(x.pageS, want, m); };
[['A', 9], ['B', 1], ['C', 5], ['D', 4], ['E', 7]].forEach(x => P(...x));
const three = o => [R('A', 'BN', 'SF,Util', o && o.A), R('B', 'Util', 'SF,Util', o && o.B), R('C', 'SF', 'SF,Util', o && o.C)];
agree('today', { rows: three(), lu: ['A', 'C'] }, 'A,C'); agree('a later day', { rows: three(), lu: ['A', 'C'], date: D2 }, 'A,C'); agree('a later day, tagged out today', { rows: three({ A: { inj: 'O' } }), lu: ['A', 'C'], date: D2 }, 'A,C');
agree('no Basketball Monster lineup', { rows: three(), lu: null }, 'B,C'); agree('none, and a starter out', { rows: three({ B: { inj: 'O' } }), lu: null }, 'A,C'); agree('newer Yahoo status, read today', { rows: three({ C: { inj: 'O' } }), newer: three({ C: { inj: 'O' } }), lu: ['A', 'C'] }, 'A,B');
agree('injured list', { rows: [R('A', 'IL', 'SF,Util,IL'), R('B', 'BN', 'SF,Util'), R('C', 'SF', 'SF,Util')], empty: ['Util'], lu: ['A', 'C'] }, 'B,C'); agree('locked in', { rows: three({ B: { locked: true, elig: ['Util'] } }), lu: ['A', 'C'] }, 'A,B'); agree('locked on the bench', { rows: three({ A: { locked: true, elig: ['BN'] } }), lu: ['A', 'C'] }, 'B,C');
agree('no game', { rows: three({ C: { hasGame: false } }), lu: ['A'] }, 'A,B'); agree('several positions', { rows: [R('A', 'BN', 'PG,Util'), R('B', 'Util', 'C,Util'), R('C', 'PG', 'PG,SG,Util'), R('D', 'SG', 'SG')], lu: ['A', 'B', 'C'] }, 'A,B,C'); agree('empty slots', { rows: three(), empty: ['PF', 'SF'], lu: ['A', 'C'] }, 'A,B,C'); agree('questionable', { rows: three({ B: { inj: 'GTD' } }).concat(R('E', 'BN', 'SF,Util')), empty: ['Util'], lu: ['A', 'C'] }, 'A,C,E');
console.log('✓ the same starters and slots: today, later, no Basketball Monster lineup, injured list, locks, no game, positions, empty spots, questionable');
// ---- the listed differences ----
{ const x = both({ rows: [R('A', 'Util', 'Util', { inj: 'O' }), R('B', 'BN', 'C')], lu: ['A'] }); assert.deepStrictEqual([x.autoS, x.pageS], ['A', '']); console.log('✓ intended: an out starter nobody can replace stays put automatically; Set lineups benches him'); }
{ const w = decide(three(), [], { start: [{ name: 'A' }, { name: 'C' }] }, n => LV[n], { keep: { prot: ['B'], back: [], gap: 0 } }); assert.strictEqual(w.in.length + w.out.length, 0); console.log('✓ intended: a lineup you set yourself is held automatically; Set lineups replaces it'); }
// not intended, reported to the owner and not changed (19 Dec): the automatic run reads a later day's own copy, up to 2 hours old; the page lays
// the newest roster read over it
{ const rows = [R('A', 'Util', 'SF,Util'), R('B', 'BN', 'SF,Util'), R('C', 'SF', 'SF,Util')], newer = rows.map(r => r.name === 'A' ? Object.assign({}, r, { inj: 'O' }) : r); const x = both({ rows, newer, lu: ['C'], date: D2 }); assert.notStrictEqual(x.autoS, x.pageS); console.log('✓ known: a later day with a newer out tag on the roster differs until that day is read again (KNOWN-1)'); }
{ // Basketball Monster writes a name its own way: the page also goes through the saved id map, the automatic run only by name
  M.P.zed = { n: 'Zedrick Long', ros: { lv: 9 } }; M.find = n => n === 'Zedrick Long' ? 'zed' : M.P[n] ? n : null; ST.idmap = { q: 'zed' }; const given = { start: [{ name: 'Zedrick Long' }] }; const rows = [R('Boban Long-Smith', 'BN', 'Util', { pid: 'q' }), R('B', 'Util', 'Util')];
  ST['bbmlu:1'] = { days: { [T]: given } }; const d = { date: T, start: [{ name: 'Zedrick Long' }], bench: [{ name: 'B' }] }; resolveDay(d, { lid: '1', ts: Date.now(), rows }, { ts: Date.now() - 5, rows, empty: [] }, ['Util'], {}, []); const w = decide(rows, [], given, n => LV[n]);
  assert.deepStrictEqual([d.start[0].name, w.start[0]], ['Zedrick Long', 'B']); ST.idmap = {}; console.log('✓ known: a player the two sites spell so differently that only the saved id map joins them (KNOWN-2)'); }
// ---- and at random: any other difference fails ----
{ let seed = 7; const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }, POS = ['PG', 'SG', 'SF', 'PF', 'C'], ALL = ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'Util']; let n = 0, stay = 0; const N = ['Ab', 'Bo', 'Cy', 'Di', 'Ed', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lou']; N.forEach((x, i) => P(x, ((i * 7) % 12) + 0.5));
  for (let i = 0; i < 4000; i++) { const free = ALL.slice(); const rows = N.slice(0, 6 + rnd(7)).map(name => { const p = POS[rnd(5)], q = POS[rnd(5)], elig = [...new Set([p, q])]; if (elig.some(e => /G$/.test(e))) elig.push('G'); if (elig.some(e => /F$/.test(e))) elig.push('F'); elig.push('Util'); let slot = 'BN'; const fit = free.filter(s => elig.includes(s)); if (fit.length && rnd(10) < 7) { slot = fit[rnd(fit.length)]; free.splice(free.indexOf(slot), 1); } else if (rnd(12) === 0) slot = 'IL';
      const hasGame = rnd(4) > 0, locked = hasGame && rnd(8) === 0; return R(name, slot, locked ? slot : elig.join(), { locked, hasGame, inj: ['', '', '', '', '', 'O', 'INJ', 'GTD', 'DTD', 'P'][rnd(10)] }); });
    const can = rows.filter(r => r.hasGame && !tagged(r)), date = rnd(2) ? T : D2; const c = { rows, empty: free, date, lu: rnd(5) ? can.filter(() => rnd(3) > 0).map(r => r.name) : null }; if (c.lu && !c.lu.length) c.lu = null; const x = both(c); n++; if (x.autoS === x.pageS) { assert.deepStrictEqual(x.auto, x.page, 'slots ' + JSON.stringify(c)); continue; }
    const outOnly = rows.filter(r => r.hasGame && act(x.auto[r.name]) !== act(x.page[r.name])); assert.ok(outOnly.every(r => tagged(r) && act(x.auto[r.name])), JSON.stringify([c, x])); stay++; }
  console.log(`✓ ${n} made-up days: the same every time, apart from ${stay} where an out starter nobody can replace stays put`); }
console.log('\nt_lineup_policy_parity: all passed');
