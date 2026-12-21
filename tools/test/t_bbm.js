// Basketball Monster's Trade Monster pages against saved markup (tools/test/fixtures, trimmed, no league data): Find Free Agents
// (bbm-ff.html, real) and Analyze Trade / Add-Drop (bbm-analyze.html, its tables' layout). Run: node tools/test/t_bbm.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js');
const html = f => new w.DOMParser().parseFromString(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'), 'text/html');
assert.deepStrictEqual(global.SYNC.parseFF(html('bbm-ff.html')), [{ id: '6161', d: 0.051, after: 0.626 }, { id: '7194', d: 0.04, after: 0.616 }, { id: '5853', d: -0.01, after: 0.566 }]);
console.log('✓ Find Free Agents: each free agent and the Win% change, current row skipped, signs kept');
const a = global.SYNC.parseAnalyze(html('bbm-analyze.html'));
assert.deepStrictEqual(a.before, { 'Team A': 0.576, 'Team B': 0.384 }); assert.deepStrictEqual(a.after, { 'Team A': 0.606, 'Team B': 0.404 });
assert.deepStrictEqual(a.gains, { p: 0.42, 3: 0.72, r: -0.13, to: -0.43 });
console.log('✓ Analyze: Win% before and after for every team (with or without a leading column), and the Gains row');
{ // Team Lineup Schedule (bbm_teamschedule.html, real markup, trimmed): beige = active, unshaded = bench, pink = out; checked against its Active row
  const t = global.SYNC.parseTLS(html('bbm_teamschedule.html'), '2026-11-23'); const nm = (d, w) => t.days[d][w].map(p => p.name);
  assert.deepStrictEqual(Object.keys(t.days), ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
  assert.deepStrictEqual(nm('2026-11-23', 'start'), ['Donovan Clingan', "Ja'Kobe Walter"]); assert.deepStrictEqual(nm('2026-11-23', 'bench'), ['Isaiah Stewart', 'Cam Spencer']);
  assert.deepStrictEqual(nm('2026-11-23', 'out'), ['Jaylen Brown']); assert.deepStrictEqual(nm('2026-11-25', 'bench'), ['Cam Spencer']);
  assert.ok(Object.values(t.days).every(d => !d.bad), 'every day agrees with the Active row'); assert.strictEqual(t.order[0].id, '6940');
  const bad = html('bbm_teamschedule.html'); bad.querySelectorAll('tr td[style*="beige"]')[0].setAttribute('style', ''); // one shading lost
  assert.ok(global.SYNC.parseTLS(bad, '2026-11-23').days['2026-11-23'].bad, 'a day that disagrees with the Active row is marked unreadable');
  const jan = html('bbm_teamschedule.html'); jan.querySelectorAll('th').forEach(th => { th.innerHTML = th.innerHTML.replace(/^11\/(\d+)/, (x, dd) => (+dd > 26 ? '12/' + (+dd + 2) : '12/' + (+dd + 5))); });
  assert.ok(Object.keys(global.SYNC.parseTLS(jan, '2027-01-04').days).every(d => d.startsWith('2026-12')), 'December dates read against a January week stay in 2026');
  console.log("✓ Team Lineup Schedule: Basketball Monster's active, benched and out players each day, unreadable days marked, year boundary"); }
{ // Matchup Monster ticked to the planned lineup (7.53.0): started = ticked, benched = unticked; played days and unplanned players untouched
  const d = new w.DOMParser().parseFromString('<form>' + ['a1', 'a2', 'b1', 'b2', 'c1'].map(id => `<input type="checkbox" name="MD_${id}" id="${id}"${/1$/.test(id) || id === 'b2' ? ' checked' : ''}>`).join('') + '</form>', 'text/html');
  const days = [{ date: '2026-11-20' }, { date: '2026-11-21' }]; const G = (cb, day, fin) => ({ cb, day, fin: !!fin });
  const m = { days, players: [{ side: 0, type: 'cur', name: 'Ann Able', games: [G('a1', 0, true), G('a2', 1)] }, { side: 0, type: 'cur', name: 'Bo Bee', games: [G('b1', 0, true), G('b2', 1)] }, { side: 0, type: 'cur', name: 'Cy Sea', games: [null, G('c1', 1)] }] };
  const pl = { days: [{ date: '2026-11-20', open: false, start: ['Bo Bee'], bench: ['Ann Able'] }, { date: '2026-11-21', open: true, start: ['Ann Able'], bench: ['Bo Bee'] }] };
  const changes = new Map();
  const n = global.SYNC.tickPlan(d, m, pl, '2026-11-21', changes); const on = id => d.getElementById(id).hasAttribute('checked');
  assert.strictEqual(n, 2); assert.deepStrictEqual(['a1', 'a2', 'b1', 'b2', 'c1'].map(on), [true, true, true, false, true]);
  assert.equal(global.SYNC.confirmsPlan(d, changes), true);
  d.getElementById('a2').checked = false;
  assert.equal(global.SYNC.confirmsPlan(d, changes), false);
  assert.equal(global.SYNC.confirmsPlan(d, new Map()), false);
  const week = { league: 'Test League', start: '2026-11-16', end: '2026-11-22' };
  assert.equal(global.SYNC.matchupChecks(week, week).every(([, ok]) => ok), true);
  assert.equal(global.SYNC.matchupChecks({ ...week, end: '2026-11-23' }, week).find(([name]) => name === 'dates')[1], false);
  console.log('✓ Matchup Monster ticked to the planned lineup: started on, benched off, played days and unplanned players left as imported'); }

const vm = require('node:vm');
const sync = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'sync.js'), 'utf8');

const lookupStart = sync.indexOf('  const tn =');
const lookupEnd = sync.indexOf('  async function bbmAnalyze', lookupStart);
const outlook = vm.runInNewContext(sync.slice(lookupStart, lookupEnd) + '\ntradeOutlook', { sq: x => String(x).trim() });
const exact = outlook(a, 'Team A', 'Team B');
assert.equal(exact.outlook.you.before, 0.576);
assert.equal(exact.outlook.them.after, 0.404);
assert.equal(outlook({ ...a, after: { 'Team A': 0.606 } }, 'Team A', 'Team B'), null);
const percent = html('bbm-analyze.html');
const beforeWin = [...percent.querySelectorAll('td')].find(td => td.textContent === '0.576');
beforeWin.textContent = '57.6%';
assert.ok(Math.abs(global.SYNC.parseAnalyze(percent).before['Team A'] - 0.576) < 1e-12);
console.log('Trade analysis retains both rates, rejects a missing side, and accepts explicit percent units');

const start = sync.indexOf('  const FA_AGE');
const end = sync.indexOf('  // Trade Monster', start);
const now = Date.parse('2026-11-27T12:00:00Z');
const doc = html('bbm-ff.html');
const empty = html('bbm-ff.html');
const malformed = html('bbm-ff.html');
[...empty.querySelectorAll('tr')].filter(row => row.querySelector('a')).forEach(row => row.remove());
malformed.querySelector('a').closest('tr').children[1].textContent = 'Unknown';
assert.equal(global.SYNC.parseFF(empty).length, 0);
assert.equal(global.SYNC.parseFF(malformed), null);
const asked = [];
let retry = false;
global.SYNC._par({ w: 1, ts: Date.now() }); // one ask at a time here, so the order asked is fixed (side by side: t_sync_speed)
const collect = vm.runInNewContext(sync.slice(start, end) + '\nbbmFAs', { each: global.SYNC._each, echoOk: () => null,
  TM: 'fixture', trace: () => {}, parseFF: global.SYNC.parseFF, rosKept: () => true, ROS: () => ({ mode: 'ros' }), // fixture pages are rest-of-season answers
  Date: class extends Date { static now() { return now; } },
  bbmOpen: async () => ({ querySelectorAll: () => ['1', '2', '3'].map(id => ({ getAttribute: () => 'DD1' + id })) }),
  postAt: async (_url, _page, form) => {
    const id = Object.keys(form).find(k => k.startsWith('DD1')).slice(3);
    asked.push(id);
    if (id === '2' && !retry) throw Error('failed page');
    return id === '3' ? empty : doc;
  },
});
(async () => {
  const old = { ts: now - 3600e3, by: { 2: [{ id: 'previous', d: 0.02 }], 4: [] } };
  const partial = await collect({ league: 'Fixture' }, old, 'new transaction', false);
  assert.equal(partial.coverage.expected, 3);
  assert.equal(partial.coverage.fresh, 2);
  assert.equal(partial.coverage.retained, 1);
  assert.equal(partial.by[2][0].id, 'previous');
  assert.equal(partial.read[2], undefined);
  assert.equal(partial.batchRead[2], old.ts);
  assert.equal(partial.by[3].length, 0);
  assert.equal(partial.by[4], undefined);
  assert.equal(asked.join(','), '1,2,3');
  retry = true; asked.length = 0;
  const complete = await collect({ league: 'Fixture' }, partial, 'new transaction', true);
  assert.equal(asked.join(','), '2');
  assert.equal(complete.coverage.fresh, 3);
  assert.equal(complete.coverage.pending.length, 0);
  assert.equal(complete.read[2], now);
  assert.equal(complete.batchRead[2], undefined);
  console.log('Find Free Agents keeps earlier usable rows after partial sync and retries only missing rows');
  const tradeStart = sync.indexOf('  async function bbmTrades(');
  const tradeEnd = sync.indexOf('  // Trade Monster\'s "Analyze Trade" for one deal', tradeStart);
  const tradeLists = vm.runInNewContext(sync.slice(tradeStart, tradeEnd) + '\n' + 'bbmTrades', { each: global.SYNC._each,
    TM: 'fixture', trace: () => {}, parseTM: page => page, rosKept: () => true, ROS: () => ({ mode: 'ros' }),
    Date: class extends Date { static now() { return now; } },
    bbmOpen: async () => ({ querySelectorAll: () => ['1', '2', '3'].map(id => ({ getAttribute: () => 'DD1' + id })) }),
    postAt: async (_url, _page, form) => {
      if (form.DD11) return { give: '1', rows: [] };
      if (form.DD12) return { give: '3', rows: [{ id: 'wrong roster' }] };
      throw Error('failed page');
    },
  });
  const tradePartial = await tradeLists({ league: 'Fixture' }, undefined, old, { roster: 'new' });
  assert.equal(tradePartial.coverage.fresh, 1);
  assert.equal(tradePartial.coverage.pending.join(','), '2,3');
  assert.equal(tradePartial.coverage.retained, 1);
  assert.equal(tradePartial.by[2][0].id, 'previous');
  assert.equal(tradePartial.read[2], undefined);
  assert.equal(tradePartial.batchRead[2], old.ts);
  assert.equal(tradePartial.inputsBy[1].roster, 'new');
  assert.equal(tradePartial.by[3], undefined);
  console.log('Find Trades verifies the returned player, distinguishes failed and empty reads, and preserves the earlier batch time');
  console.log('all passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
