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
const options = { today: at.slice(0, 10), slots: store['ysetp:1'].slots, addsLeft: 1 };
function pickup(drop, waitIfWorse) {
  return plan(matchup, { ...options, board: { picks: [{ add: 'Indy Irwin', drop, waitIfWorse }] } });
}
const better = pickup('Avery Ashby', true);
assert.equal(better.boardWait, false);
assert.ok(better.moves[0].week > 0);
const worse = pickup('Emery Brook', true);
assert.equal(worse.boardWait, true);
assert.equal(worse.moves.length, 0);
assert.ok(pickup('Emery Brook', false).moves[0].week < 0);
console.log('Pickup timing checks the matchup impact of eligible lineups');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'season.js'), 'utf8');
const start = source.indexOf('  function multiDeals(');
const end = source.indexOf('  // a block player', start);
assert.ok(start >= 0 && end > start);
const held = new Set();
const trades = vm.runInNewContext('(' + source.slice(start, end).trim() + ')', {
  bar99: () => 3, themMin: () => -1, yrFor: () => null, window: {}, esc: String,
  takenSet: () => held, K: n => n.toLowerCase(),
});
const teams = [{ tid: '1', ids: ['a', 'b', 'd'] }, { tid: '2', ids: ['c', 'e'] }, { tid: '3', ids: [] }];
const deal = { give: ['a', 'b'], get: ['c'], add: 'f', theirDrop: 'e', you: 5, them: 0 };
const model = { P: { f: { n: 'Free Agent' } }, L: { me: '1', teams }, tm2: { deals: [deal] } };
const count = () => trades('league', model, 'all').D.length;
assert.equal(count(), 1);
teams[2].ids.push('f');
assert.equal(count(), 0);
teams[2].ids.pop();
held.add('free agent');
assert.equal(count(), 0);
held.clear();
teams[1].ids.pop();
assert.equal(count(), 0);
teams[1].ids.push('e');
teams[0].ids.pop();
Object.assign(deal, { give: ['a'], get: ['c', 'e'], add: null, theirDrop: null, drop: 'd' });
assert.equal(count(), 0);
teams[0].ids.push('d');
assert.equal(count(), 1);
console.log('Uneven trade estimates require the extra add and drops to remain available');
const sync = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'sync.js'), 'utf8');
const from = sync.indexOf('  function finishedLineupDate');
const to = sync.indexOf('  async function syncLeague', from);
const fixed = Date.parse('2026-11-30T12:00:00Z');
const writes = {};
const fetches = [];
const { finishedLineupDate, dailyResultDate, dailyPlayerResults } = vm.runInNewContext(
  sync.slice(from, to) + '\n({ finishedLineupDate, dailyResultDate, dailyPlayerResults })',
  {
    Date: class extends Date { static now() { return fixed; } },
    addDay: (date, offset) => new Date(Date.parse(date) + offset * 864e5).toISOString().slice(0, 10),
    usToday: () => '2026-11-30',
    put: async values => Object.assign(writes, values),
    bbmRange: async (start, end) => { fetches.push([start, end]); return { Player: [1, 12] }; },
  },
);
const daily = {
  'ylu:1': {
    '2026-11-29': { final: false },
    '2026-11-28': { final: true },
    '2026-11-27': { final: true },
    '2026-10-01': { final: true },
    '2026-11-30': { final: true },
  },
};
assert.equal(finishedLineupDate('2026-11-30', daily['ylu:1']), '2026-11-29');
assert.equal(finishedLineupDate('2026-11-30', daily['ylu:1'], '2026-11-29'), '2026-11-26');
assert.equal(dailyResultDate('2026-11-30', daily), '2026-11-28');
assert.equal(dailyResultDate('2026-11-30', { ...daily, pjdayTry: fixed, pjdayTryDate: '2026-11-28' }), '2026-11-27');
(async () => {
  await dailyPlayerResults(daily, () => {});
  assert.deepEqual(fetches, [['2026-11-28', '2026-11-28']]);
  assert.equal(writes['pjday:2026-11-28'].by.Player[1], 12);
  await dailyPlayerResults({ ...daily, ...writes }, () => {});
  assert.equal(fetches.length, 1);
  console.log('Daily history uses finished dates, skips previews, and limits data requests');
})().catch(error => { console.error(error); process.exitCode = 1; });

const openStart = source.indexOf('  function bbmBoard(');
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
fillBoard(checkedBoard, { fa, ctx: { cats: Array(9) }, P: players }, ['first', 'second'], { second: { delta: 0.025 } });
assert.equal(checkedBoard.list[0].id, 'second');
assert.equal(checkedBoard.list[0].you, 2);
assert.equal(checkedBoard.list[1].you, null);
const fullBoard = { open: false, keep: protect, mine: roster, swap: () => ({}) };
fillBoard(fullBoard, { fa, ctx: { cats: Array(9) }, P: players }, ['first','second']);
assert.equal(fullBoard.list.length, 0);
console.log('Open roster spots surface candidates independently from protected drops and use only exact add scores');
