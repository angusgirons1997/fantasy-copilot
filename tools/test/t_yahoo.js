// Yahoo page reading against saved Yahoo markup (tools/test/fixtures). When Yahoo changes a page, save a fresh copy of it here
// (trimmed, no tokens or league links) and this test shows what broke. Run: node tools/test/t_yahoo.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js');
const html = f => new w.DOMParser().parseFromString(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'), 'text/html');

const t = global.SYNC.teamPage(html('yahoo-team.html'));
assert.deepStrictEqual(t.players, ['Cade Cunningham', 'Tyler Herro', 'Jalen Brunson'], 'players: ' + JSON.stringify(t.players));
assert.equal(t.slots, 3);
assert.deepStrictEqual(t.yids, { 'Cade Cunningham': '6512', 'Tyler Herro': '6175', 'Jalen Brunson': '6044' });
// owner's rule (25 Nov): never the Pre-Season rank. The saved page is from before the season (Pre-Season only): no ranks at all.
assert.deepStrictEqual(t.ranks, {}, 'a Pre-Season-only page gives no ranks: ' + JSON.stringify(t.ranks));
// in season Yahoo adds the Current rank beside Pre-Season in the "Rank" group: read that one, labelled Current or not
for (const label of ['Current', 'Curr']) { const d = html('yahoo-team.html'); const tb = [...d.querySelectorAll('table')].find(x => /Pre-Season/.test(x.querySelector('thead').textContent));
  const hr = [...tb.querySelectorAll('thead tr')]; const rk = [...hr[0].querySelectorAll('th')].find(th => /Rank/.test(th.textContent)); rk.setAttribute('colspan', '2');
  const pre = [...hr[1].querySelectorAll('th')].find(th => /Pre-Season/.test(th.textContent)); const th = d.createElement('th'); th.textContent = label; pre.after(th);
  const cur = { 'Cade Cunningham': 31, 'Tyler Herro': 223, 'Jalen Brunson': 12 };
  tb.querySelectorAll('tbody tr').forEach(tr => { const a = tr.querySelector('a.name, .ysf-player-name a'); if (!a) return; const td = d.createElement('td'); td.textContent = cur[(a.getAttribute('title') || a.textContent).trim()]; tr.querySelectorAll('td')[5].after(td); });
  const r = global.SYNC.teamPage(d).ranks; assert.deepStrictEqual(r, cur, label + ' column: ' + JSON.stringify(r)); }
console.log('✓ team page: 3 players, ids; ranks are Yahoo\'s Current only (never Pre-Season), labelled Current or not');
// Yahoo's API roster. shortcut: the fixture follows Yahoo's documented format, not a captured response; replace it with a real
// one (trimmed) after the first live connection.
const Y = require('../../firefox/yapi.js');
const api = Y.players(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'yahoo-api-roster.json'), 'utf8')));
assert.deepStrictEqual(api, [
  { id: '6512', name: 'Cade Cunningham', team: 'DET', pos: 'PG,SG', slot: 'PG', status: '' },
  { id: '6044', name: 'Jalen Brunson', team: 'NYK', pos: 'PG', slot: 'BN', status: 'GTD' },
  { id: '5638', name: 'Kawhi Leonard', team: 'LAC', pos: 'SF,PF', slot: 'IL', status: 'INJ' }], 'api: ' + JSON.stringify(api));
console.log('✓ API roster: names, ids, teams, slots and injury tags');

const vm = require('node:vm');
const seasonSource = fs.readFileSync(path.join(__dirname, '..', '..', 'firefox', 'season.js'), 'utf8');
const availabilitySource = seasonSource.slice(seasonSource.indexOf('  const yahooRosterClock'), seasonSource.indexOf('  const availOf'));
const now = Date.parse('2026-11-27T08:00:00Z');
const ST = {};
const takenSet = vm.runInNewContext(availabilitySource + '\ntakenSet', {
  ST, Date: class extends Date { static now() { return now; } },
  K: require('../../firefox/names.js').key, txDate: r => r.date,
});
const league = { tid: 1, lid: 1 };
const name = 'Nic Claxton';
const listed = () => takenSet(league).has('nicolas claxton');
const event = { tid: 2, date: '2026-11-27', mins: 150, add: true, players: ['Nicolas Claxton'] };
ST['tx:1'] = { rows: [event] };
const availability = ST['yavail:1'] = {};
const lookup = (st, minutesAgo) => { availability[name] = { st, ts: now - minutesAgo * 60000 }; };

lookup('FA', 120);
assert.equal(listed(), true, 'an older free-agent check cannot undo a newer add');
lookup('FA', 10);
assert.equal(listed(), false, 'a newer free-agent check can supersede an old add');
lookup('W', 30);
assert.equal(listed(), true, 'a lookup in the same recorded minute cannot undo an add');
event.add = false;
event.drop = true;
lookup('taken', 120);
assert.equal(listed(), false, 'an older taken check cannot undo a newer drop');
lookup('taken', 10);
assert.equal(listed(), true, 'a newer taken check can supersede an old drop');

ST['lgscan:1'] = { ts: now - 20 * 60000, teams: [{ tid: 2, players: [name] }] };
lookup('FA', 40);
assert.equal(listed(), true, 'a newer roster scan beats a stale lookup and same-day drop');
lookup('FA', 10);
assert.equal(listed(), false, 'a newer direct lookup wins over an older scan');
lookup('FA', 200);
assert.equal(listed(), true, 'an expired lookup is ignored');
ST['tx:1'] = { rows: [] };
ST['lgscan:1'] = { ts: now - 20 * 60000, started: now - 25 * 60000, complete: true, teams: [{ tid: 2, players: [] }] };
lookup('taken', 40);
assert.equal(listed(), false, 'absence from a complete scan clears an older taken lookup');
ST['lgscan:1'].complete = false;
assert.equal(listed(), true, 'a partial scan does not turn absence into evidence');
ST['lgscan:1'].complete = true;
lookup('taken', 15);
assert.equal(listed(), true, 'a lookup after the complete scan can show a new owner');
ST['tx:1'].rows = [{ ...event, add: true, drop: false, mins: 158 }];
lookup('FA', 40);
assert.equal(listed(), true, 'an add during the scan can explain a player missing from the roster pages');
const scanned = Array.from({ length: 4 }, (_, i) => {
  const players = Array.from({ length: 10 }, (_, j) => 'Player ' + i + ' ' + j);
  return { tid: i + 1, slots: 10, players, yids: Object.fromEntries(players.map((n, j) => [n, String(1 + i * 10 + j)])) };
});
const standings = scanned.map(({ tid }) => ({ tid }));
assert.equal(global.SYNC.completeRosterScan(scanned, standings, 1, 10), true);
assert.equal(global.SYNC.completeRosterScan(scanned.slice(1), standings, 1, 10), false);
assert.equal(global.SYNC.completeRosterScan(scanned, standings, 5, 10), false);
// 22 Dec: teams keep different numbers of players, and your own page (the editable one) has no roster table to count; no real scan ever passed before
{ const C = global.SYNC.completeRosterScan, cut = (k, o) => scanned.map((t, i) => i === k ? { ...t, ...o } : t), mine = Object.values(scanned[0].yids);
  assert.equal(C(cut(1, { slots: 9, players: scanned[1].players.slice(0, 8) }), standings, 1, 10, null, 6), true, 'open spots are fine');
  assert.equal(C(cut(0, { slots: 0 }), standings, 1, 10, mine, 6), true, 'your own team, matching your roster form');
  assert.equal(C(cut(0, { slots: 0 }), standings, 1, 10, null, 6), false); assert.equal(C(cut(0, { slots: 0 }), standings, 1, 10, mine.slice(1), 6), false); assert.equal(C(cut(0, { slots: 0 }), standings, 1, 10, mine.slice(1).concat('999'), 6), false);
  assert.equal(C(cut(1, { slots: 0 }), standings, 1, 10, mine, 6), false, 'another team without its table'); assert.equal(C(cut(1, { slots: 9 }), standings, 1, 10, mine, 6), false, 'a player outside the table'); assert.equal(C(cut(1, { slots: 5, players: scanned[1].players.slice(0, 5) }), standings, 1, 10, mine, 6), false, 'starting spots missing');
  assert.equal(C(cut(1, { players: [] }), standings, 1, 10, mine, 6), false); assert.equal(C(scanned, standings, 1, 9, mine, 6), false, 'over the league size'); assert.equal(C(cut(1, { err: 'x' }), standings, 1, 10, mine, 6), false); }
scanned[3].yids[scanned[3].players[0]] = '1';
assert.equal(global.SYNC.completeRosterScan(scanned, standings, 1, 10), false);
console.log('Yahoo pickup availability: timestamp, expiry, missing player and scan coverage checks passed');
// Yahoo's players list, Average Stats ranks by period (10 Dec; layout as on the team page, made-up players)
{ const list = rows => new DOMParser().parseFromString('<table><thead><tr><th></th><th colspan="2">Rankings</th></tr><tr><th>Players</th><th>Pre-Season</th><th>Current</th></tr></thead><tbody>' + rows.map(([id, n, p, c]) => `<tr><td><a href="/nba/players/${id}/news" class="playernote"></a><a class="name" href="https://sports.yahoo.com/nba/players/${id}">${n}</a></td><td>${p}</td><td>${c}</td></tr>`).join('') + '</tbody></table>', 'text/html');
  assert.deepStrictEqual(global.SYNC.rankRows(list([['5', 'Ann One', 90, 12], ['6', 'Ben Two', 8, '-']])), [{ name: 'Ann One', yid: '5', rank: 12 }], 'Current only, by Yahoo id; no Current = no rank');
  const by = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i, i + 1])); assert.throws(() => global.SYNC.yrkCheck(by, by), /season ranks/); global.SYNC.yrkCheck(Object.fromEntries(Object.keys(by).map(i => [i, 60 - i])), by);
  const now = 1e12, h = 3600e3; assert.deepStrictEqual(global.SYNC.yrkDue(null, ['14', 'season'], now).slice(0, 2).sort(), ['14', 'season'], 'the ranges on screen first');
  assert.deepStrictEqual(global.SYNC.yrkDue({ 7: { ts: now - h }, 14: { ts: now - 9 * h }, 30: { ts: now - h }, season: { ts: now - 9 * h }, tried: { season: now - h / 2 } }, ['7'], now), ['14'], 'every 8 hours, a failed one after an hour'); }
console.log('✓ Yahoo ranks by period: Current only, season ranks under another name refused, the picked range first');
console.log('\nall passed');
