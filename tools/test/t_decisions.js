// Regressions for decision checks that use fresh Yahoo data and existing projections.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { assign } = require('../../firefox/yroster.js');
const { plan } = require('../../firefox/engine.js');
const { fakeLeague } = require('./fixtures/fake_league.js');

const row = { pid: '1', name: 'Player A', slot: 'BN', elig: ['PG', 'BN'], hasGame: true, inj: 'O' };
assert.deepEqual(assign([row], [row.name], [], [], ['PG']), { asg: { 1: 'BN' }, changes: 0, stale: [row.name] });
assert.equal(assign([{ ...row, inj: '' }], [row.name], [], [], ['PG']).asg['1'], 'PG');
assert.equal(assign([{ ...row, slot: 'PG', locked: true }], [row.name], [], [], []).asg['1'], 'PG');
console.log('Fresh Yahoo injury status blocks stale starters and preserves locked slots');

const { at, store } = fakeLeague();
const matchup = store['mm:Test League'];
// owner, 29 Nov: Basketball Monster chooses the lineup (Team Lineup Schedule, opts.bbmLu); a day it hasn't given keeps Yahoo's starters
// (opts.yStart). Nobody out starts, nobody is moved up into a free spot, and the pickup is placed on the first day he has a game.
const names = matchup.players.filter(p => p.side === 0 && p.type !== 'fa').map(p => p.name); const nm = n => ({ name: n });
const bbmStart = names.filter(n => !['Emery Hale', 'Indy Glenn', 'Avery Crane', 'Indy Crane'].includes(n)); // 9 listed, Avery Irwin (injured list) among them
const options = { today: at.slice(0, 10), slots: Array(10).fill('Util'), addsLeft: 1,
  bbmLu: { '2026-11-23': { start: bbmStart.map(nm), bench: ['Emery Hale', 'Indy Glenn', 'Avery Crane', 'Indy Crane'].map(nm), out: [] }, '2026-11-25': { start: [], bench: [], out: [], bad: 'Basketball Monster shows 10 active, 0 shaded' } },
  yStart: { '2026-11-25': names.slice(0, 10) } };
const p0 = plan(matchup, options); const mon = p0.days[0], wed = p0.days[2];
assert.deepEqual(mon.start.map(x => x.name).sort(), bbmStart.filter(n => n !== 'Avery Irwin').sort(), "Monday: exactly Basketball Monster's active players, less the injured-list one");
assert.equal(mon.src, 'bbm'); assert.ok(mon.bench.find(x => x.name === 'Avery Irwin').zero, 'Avery Irwin is out, so he sits though Basketball Monster lists him');
assert.equal(mon.start.length, 8, 'two spots stay free: Basketball Monster benched the others and Sixth Man ranks nobody');
assert.equal(mon.bench.find(x => x.name === 'Emery Hale').bbm, 'bench');
assert.equal(wed.src, 'yahoo'); assert.ok(wed.bad); assert.deepEqual(wed.start.map(x => x.name).sort(), names.slice(0, 10).filter(n => n !== 'Avery Irwin').sort(), "Wednesday (unreadable on Basketball Monster): Yahoo's starters kept");
assert.equal(p0.boardImpact, null); assert.equal(p0.streams, null);
const withPick = plan(matchup, { ...options, board: { picks: [{ add: 'Indy Irwin', drop: 'Avery Ashby' }] } });
assert.equal(withPick.moves[0].add, 'Indy Irwin'); assert.equal(withPick.moves[0].drop, 'Avery Ashby'); assert.equal(withPick.moves[0].date, '2026-11-23');
console.log("Basketball Monster's lineup starts as given, an unreadable day keeps Yahoo's, the pickup goes on his first day with a game");

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'season.js'), 'utf8');
const addStates = source.slice(source.indexOf('  function addConstraint('), source.indexOf('  function recentMoves('));
const constraint = vm.runInNewContext(addStates + '\naddConstraint');
assert.equal(constraint({ yahooLimit: 2, limit: 2, used: 2 }), 'Yahoo weekly add limit reached');
assert.equal(constraint({ yahooLimit: 3, limit: 3, used: 2 }), 'One add reserved for injuries');
assert.equal(constraint({ yahooLimit: 3, limit: 2, used: 2 }), 'Your planning limit is reached');
assert.equal(constraint({ yahooLimit: null, limit: 2, used: 2 }), 'No adds left under the current limit');
require('../../firefox/context.js');
const { tradeRankScreen, playoffSchedule, periodEvidence } = global.CTX;
const note = { by: 'Analyst A', tag: 'Watch', text: 'Minutes increased <after the injury>' };
const evidence = periodEvidence({ ctx: { cats: ['a', 'b'] }, P: { p: { n: 'Sample Player',
  form: { g: 5, m: 28, role: 'Starter', cv: { a: 0.32, b: null }, notes: [note] },
  season: { g: 20, m: 19, notes: [note] }, next: { g: 3, m: 27, opp: '@LAC' },
  po: { g: 12 }, poProjection: { g: 4 },
} } }, 'p');
assert.match(evidence, /Last two weeks · results.*5 games · 28.0 min\/game · Starter/);
assert.match(evidence, /Season so far · results.*20 games · 19.0 min\/game/);
assert.match(evidence, /Next week · projection.*@LAC/);
assert.match(evidence, /Playoffs Week 1 · projection.*4 games/);
assert.match(evidence, /Minutes increased &lt;after the injury&gt;/);
assert.equal(evidence.match(/Analyst A/g).length, 1);
assert.doesNotMatch(evidence, /b 0\.00|12 games/);
assert.equal(periodEvidence({ P: { p: { n: 'Old entry' } } }, 'p'), '');
// owner, 29 Nov: no draft-round exception (Clingan 27 for Kessler 21 fails at 80%, passes at 75%)
assert.equal(tradeRankScreen(27, 21, 0.8).pass, false);
assert.equal(tradeRankScreen(27, 21, 0.75).pass, true);
assert.equal(tradeRankScreen(105, 84, 0.8).note, null);
assert.equal(tradeRankScreen(null, 1, 0.8).pass, true); // owner, 7 Dec: no "unavailable" line
const postseason = playoffSchedule([
  { name: 'Alpha', team: 'NOP', slot: 'PG' }, { name: 'Beta', team: 'PHX', slot: 'BN' },
  { name: 'Gamma', team: 'PHX', slot: 'IL+' }, { name: 'Unknown', team: '' },
], { NOR: ['2027-03-12', '2027-03-14'], PHO: ['2027-03-12', '2027-03-15'] }, [
  { week: 21, start: '2027-03-10', end: '2027-03-13' }, { week: 22, start: '2027-03-14', end: '2027-03-22' },
], 1);
assert.equal(postseason.missing, 1);
assert.deepEqual(postseason.weeks.map(w => w.games), [2, 2]);
assert.deepEqual(postseason.weeks[0].busy, [['2027-03-12', 2]]);
assert.deepEqual(postseason.weeks[1].busy, []);
const takeStart = source.indexOf('  function bbmBoard('), takeEnd = source.indexOf('  const pick99', takeStart);
const pairsAt = source.indexOf('  function pairsOf('); const makeBoard = vm.runInNewContext('(() => {' + source.slice(pairsAt, takeStart) + '\n' + source.slice(takeStart, takeEnd) + '\nreturn bbmBoard; })()');
const pool = Array.from({ length: 35 }, (_, i) => ({ id: String(i + 1), d: 0.05 - i / 1000 }));
const board = makeBoard({ mine: [{ id: 'drop' }], keep: new Set() }, { fa: { by: { drop: pool } }, ctx: { cats: ['p'] } }, pool.map(x => x.id));
assert.equal(board.list.length, 30);
assert.equal(board.candidates.length, 35);
assert.equal(board.candidates[34].id, '35');
console.log('Trade rank exceptions, playoff date counts and the full available pickup list checked');
console.log('Uneven trade estimates require the extra add and drops to remain available');
const sync = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'sync.js'), 'utf8');
const from = sync.indexOf('  const RETRY = 12 * 3600e3;');
const to = sync.indexOf('  // ---- roster changes (owner, 10 Dec', from);
const fixed = Date.parse('2026-11-30T12:00:00Z');
const writes = {}, fetches = [], notes = [];
let result = { Player: [1, 12, 0, 1, 1, 0, 0, 5, 9, 2, 2, 1, 30] };
const { finishedLineupDates, dailyResultDates, dailyPlayerResults, weekGaps } = vm.runInNewContext(
  sync.slice(from, to) + '\n({ finishedLineupDates, dailyResultDates, dailyPlayerResults, weekGaps })',
  {
    Date: class extends Date { static now() { return fixed; } },
    addDay: (date, offset) => new Date(Date.parse(date) + offset * 864e5).toISOString().slice(0, 10),
    usToday: () => '2026-11-30',
    put: async values => Object.assign(writes, values),
    trace: (...a) => notes.push(a),
    bbmRange: async (start, end) => { fetches.push([start, end]); return { by: result, missing: [] }; },
  },
);
const plainList = x => [...x];
const daily = {
  'ylu:1': {
    '2026-11-29': { final: false }, '2026-11-28': { final: true, rows: [{ hasGame: true }] }, '2026-11-27': { final: true }, '2026-11-26': { final: true },
    '2026-10-01': { final: true }, '2026-11-30': { final: true },
  },
};
// Yahoo's finished lineups: every past day without a final copy, back to the first recorded day; a tried day goes to the back, 12 hours apart
assert.deepEqual(plainList(finishedLineupDates('2026-11-30', { '2026-11-25': { final: true }, '2026-11-28': { final: true }, '2026-11-29': { final: false } }, {}, fixed)), ['2026-11-29', '2026-11-27', '2026-11-26']);
assert.deepEqual(plainList(finishedLineupDates('2026-11-30', { '2026-11-25': { final: true }, '2026-11-28': { final: true } }, { '2026-11-29': fixed - 13 * 3600e3, '2026-11-27': fixed - 3600e3 }, fixed)), ['2026-11-26', '2026-11-29']);
// player results: any recorded day that is over and has none, whether or not its final lineup is in yet; 42 days back
assert.deepEqual(plainList(dailyResultDates('2026-11-30', daily, fixed)), ['2026-11-29', '2026-11-28', '2026-11-27', '2026-11-26']);
assert.deepEqual(plainList(dailyResultDates('2026-11-30', { ...daily, pjdayTries: { '2026-11-29': fixed - 14 * 3600e3, '2026-11-28': fixed - 20 * 3600e3 } }, fixed)), ['2026-11-27', '2026-11-26', '2026-11-28', '2026-11-29'], 'two failing days never starve the older ones');
assert.deepEqual(plainList(dailyResultDates('2026-11-30', daily, Date.parse('2026-11-30T05:00:00Z'))).includes('2026-11-29'), false, 'last night is not over yet at midnight New York time');
(async () => {
  await dailyPlayerResults(daily, () => {});
  assert.deepEqual(fetches.map(f => f[0]), ['2026-11-29', '2026-11-28', '2026-11-27'], 'three days a pass');
  assert.equal(writes['pjday:2026-11-28'].by.Player[1], 12); assert.deepEqual(Object.keys(writes.pjdayTries), []);
  await dailyPlayerResults({ ...daily, ...writes }, () => {});
  assert.equal(fetches.length, 3, 'not again within the hour');
  // a day kept without free throw attempts is read again (22 Dec), after days with nothing at all, and a worse read never replaces it
  { const noFta = { Player: [1, 12, 0, 1, 1, 0, 0, 5, 9, 2, null, 1, 30] }, held = { 'ylu:1': { '2026-11-28': { final: true }, '2026-11-27': { final: true } }, 'pjday:2026-11-28': { by: noFta }, 'pjday:2026-11-27': { by: result, again: 1 } };
    assert.deepEqual(plainList(dailyResultDates('2026-11-30', held, fixed)), ['2026-11-28']); assert.deepEqual(plainList(dailyResultDates('2026-11-30', { ...held, 'pjday:2026-11-28': { by: noFta, again: 5 } }, fixed)), []);
    const full = result; result = noFta; Object.keys(writes).forEach(k => delete writes[k]); await dailyPlayerResults(held, () => {}); assert.equal(writes['pjday:2026-11-28'].again, 1); assert.ok(writes.pjdayTries['2026-11-28']); result = full; await dailyPlayerResults(held, () => {}); assert.equal(writes['pjday:2026-11-28'].by.Player[10], 2); assert.ok(!writes.pjdayTries['2026-11-28']); }
  // an empty page: a day without games only when none of your players had one
  result = {}; const w2 = {}; Object.keys(writes).forEach(k => delete writes[k]); await dailyPlayerResults({ 'ylu:1': { '2026-11-28': { final: true, rows: [{ hasGame: true }] }, '2026-11-27': { final: true, rows: [{ hasGame: false }] } } }, () => {}); Object.assign(w2, writes);
  assert.ok(!w2['pjday:2026-11-28'] && w2.pjdayTries['2026-11-28'], 'kept for another try'); assert.deepEqual(Object.keys(w2['pjday:2026-11-27'].by), []);
  assert.equal(weekGaps({ teams: { 1: { st: { p: 900, r: 1 } }, 2: { st: { r: 2 } } } }), 1); assert.equal(weekGaps({ teams: { 1: { st: { p: 900, 'ft%': 0.8 } }, 2: { st: { p: 1, ft: 4, fta: 5 } } } }), 2);
  console.log('Finished days are caught up newest first, failures wait, and an empty page never stands for missing results');
})().catch(error => { console.error(error); process.exitCode = 1; });

const openStart = source.indexOf('  function pairsOf(');
const openEnd = source.indexOf('  const pick99', openStart);
const fillBoard = vm.runInNewContext(source.slice(openStart, openEnd) + '\nbbmBoard', {});
const protect = new Set(['protected']);
const roster = [{ id: 'protected' }];
const players = { first: { rank: 3 }, second: { rank: 14 } };
const fa = { by: { protected: [{ id: 'first', d: 0.09 }, { id: 'second', d: 0.01 }] } };
const rawBoard = { open: true, keep: protect, mine: roster, swap: () => ({}) };
fillBoard(rawBoard, { fa, ctx: { cats: Array(9) }, P: players }, ['first', 'second']);
assert.equal(rawBoard.list.length, 2);
assert.ok(rawBoard.list.every(row => row.drop === null && row.you === null));
const checkedBoard = { open: true, keep: protect, mine: roster, swap: () => ({}) };
fillBoard(checkedBoard, { fa, ctx: { cats: Array(9) }, P: players }, ['first', 'second'], { second: { delta: 0.025, echo: true, period: { mode: 'ros' } } });
assert.equal(checkedBoard.list[0].id, 'second');
assert.equal(checkedBoard.list[0].you, 2.5); // Win% points, unrounded (owner, 8 Dec)
assert.equal(checkedBoard.list[1].you, null);
const fullBoard = { open: false, keep: protect, mine: roster, swap: () => ({}) };
fillBoard(fullBoard, { fa, ctx: { cats: Array(9) }, P: players }, ['first','second']);
assert.equal(fullBoard.list.length, 0);
console.log('Open roster spots surface candidates independently from protected drops and use only exact add scores');
