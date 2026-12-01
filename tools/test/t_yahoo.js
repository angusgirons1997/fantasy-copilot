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
console.log('Yahoo pickup availability: timestamp, expiry, missing player and scan coverage checks passed');
// League roster reads (GPT/Codex review, 1 Dec). Rules: 10 starting spots, 18 players at most (10 + 4 bench + 4 injured list).
// A team as teamPage reads it: n players in the roster table, e empty rows; your own team (1) has no table, as on Yahoo.
const tm4 = (tid, n, e, o) => { const players = Array.from({ length: n }, (_, j) => 'Player ' + tid + ' ' + j);
  return Object.assign({ tid, players, yids: Object.fromEntries(players.map((x, j) => [x, String(tid * 100 + j)])), table: true, playerRows: n, emptyRows: e || 0, oddRows: 0, tablePlayers: n, slots: n + (e || 0) }, o); };
const rules4 = { starting: 10, cap: 18 }, mine4 = tm4(1, 15).players;
const lg4 = () => [tm4(1, 15, 0, { table: false, playerRows: 0, tablePlayers: 0, slots: 0 }), tm4(2, 14), tm4(3, 18), tm4(4, 16, 1)];
const st4 = [1, 2, 3, 4].map(tid => ({ tid })); const sc4 = (T, m, r) => global.SYNC.completeRosterScan(T, st4, 1, r || rules4, m === undefined ? mine4 : m);
const yes = r => assert.deepStrictEqual(r, { complete: true, why: null }), no = (r, re) => { assert.strictEqual(r.complete, false); assert.match(r.why, re); };
yes(sc4(lg4()));                                                     // 14, 18 and 16 rows shown: all complete
yes(sc4(lg4().map(t => t.tid === 4 ? tm4(4, 16, 2) : t)));          // a genuine vacancy: an "(Empty)" row
no(sc4(lg4(), null), /team 1: no roster table/);                     // your page has no table and no roster read to check it against
no(sc4(lg4(), mine4.slice(1)), /your team's page doesn't match your roster read/);
no(sc4(lg4().map(t => t.tid === 2 ? tm4(2, 14, 0, { table: false, playerRows: 0, tablePlayers: 0, slots: 0 }) : t)), /team 2: no roster table/); // another team's page without one
no(sc4(lg4().slice(1)), /teams read \(3\) don't match/);              // a team missing
no(sc4(lg4().map(t => t.tid === 3 ? Object.assign(tm4(3, 18), { err: 'network error', players: [] }) : t)), /team 3: page didn't load/);
no(sc4(lg4().map(t => t.tid === 2 ? tm4(2, 14, 0, { oddRows: 1 }) : t)), /team 2: 1 unreadable roster row/);
no(sc4(lg4().map(t => t.tid === 2 ? tm4(2, 14, 0, { tablePlayers: 13 }) : t)), /team 2: players on the page and in the roster table don't match/);
no(sc4(lg4().map(t => t.tid === 2 ? tm4(2, 8) : t)), /team 2: fewer roster rows than starting spots/);
no(sc4(lg4().map(t => t.tid === 3 ? tm4(3, 19) : t)), /team 3: more players \(19\) than the league allows/);
no(sc4(lg4().map(t => t.tid === 4 ? Object.assign(tm4(4, 16), { yids: Object.assign({}, tm4(4, 16).yids, { 'Player 4 0': '200' }) }) : t)), /Yahoo id 200 read twice/);
no(sc4(lg4().map(t => t.tid === 4 ? Object.assign(tm4(4, 16), { yids: {} }) : t)), /team 4: Player 4 0 has no Yahoo id/);
no(sc4(lg4(), mine4, { starting: 10 }), /roster settings aren't known/);
no(global.SYNC.completeRosterScan(lg4(), st4, 5, rules4, mine4), /standings don't list each team once, with yours/);
// a complete read gives the trades a league-roster fingerprint; an incomplete one gives none (so no trade reading is replaced on it)
const fp = (complete, T) => global.SYNC.nativeInputs({ rows: mine4.map(name => ({ name, slot: 'BN' })) }, { complete, teams: T || lg4() }, { scoring: 'h', cats: 'c', slots: [], bench: 4 }, null);
const A = fp(true), B = fp(true), C = fp(true, lg4().map(t => t.tid === 2 ? tm4(2, 13) : t));
assert.ok(A.teams && A.roster && A.rules, 'a complete read records league rosters'); assert.strictEqual(fp(false).teams, null, 'an incomplete one records none');
require('../../firefox/context.js'); const same = global.CTX.sameInputs;
assert.strictEqual(same(A, B), 'same', 'Find Trades and Analyze Trade read on the same complete rosters: comparable');
assert.strictEqual(same(A, C), 'differ', 'a roster that changed between the two reads: kept apart');
assert.strictEqual(same(A, fp(false)), 'unknown', 'one read without complete rosters: kept apart');
console.log('✓ league roster reads: complete with different row counts, a vacancy and your own page checked against your roster; missing teams, failed or unreadable pages, duplicate ids and unknown settings are incomplete');
console.log('✓ a complete read gives both trade readings the same league-roster evidence; a changed or incomplete one keeps them apart');
// the saved Yahoo team page as teamPage reads it: every row a player, none unreadable; without its roster table (your own page's layout)
// the players are still found but the page can't vouch for itself; an unreadable row is counted
const rosterOf = d => [...d.querySelectorAll('table')].find(x => /^(Pos|Position)$/i.test(((x.querySelector('thead tr:last-child th') || {}).textContent || '').trim()));
{ const t0 = global.SYNC.teamPage(html('yahoo-team.html')); assert.deepStrictEqual([t0.table, t0.playerRows, t0.emptyRows, t0.oddRows, t0.tablePlayers], [true, 3, 0, 0, 3]);
  const d1 = html('yahoo-team.html'); const tb = rosterOf(d1);
  const odd = d1.createElement('tr'); odd.innerHTML = '<td>BN</td><td>something else</td>'; tb.querySelector('tbody').appendChild(odd); const t1 = global.SYNC.teamPage(d1);
  assert.strictEqual(t1.oddRows, 1, 'an unreadable row is counted');
  const d2 = html('yahoo-team.html'); rosterOf(d2).querySelector('thead').remove();
  const t2 = global.SYNC.teamPage(d2); assert.deepStrictEqual([t2.table, t2.players.length], [false, 3], 'no roster table: players found, table false'); }
// keeping the last good read: a complete read is never replaced by an incomplete one (unless that one brings Current ranks it lacks)
{ const ok = { ts: 1, complete: true, rk: 'current', teams: [{ players: [1] }] }, bad = { ts: 2, rkTry: 2, complete: false, incomplete: 'team 3: page didn\'t load', rk: 'current', teams: [{ players: [1] }] };
  const k = global.SYNC.nextScan(ok, bad, true); assert.strictEqual(k.ts, 1, 'the complete read and its own time are kept'); assert.strictEqual(k.complete, true); assert.deepStrictEqual(k.lastTry, { ts: 2, why: "team 3: page didn't load" });
  assert.strictEqual(global.SYNC.nextScan(ok, Object.assign({}, bad, { complete: true, incomplete: null }), true).ts, 2, 'a newer complete read replaces it');
  assert.strictEqual(global.SYNC.nextScan(Object.assign({}, ok, { rk: null }), bad, true).ts, 2, 'Current ranks the old read lacks come through');
  assert.strictEqual(global.SYNC.nextScan(Object.assign({}, ok, { complete: false }), bad, true).ts, 2, 'an incomplete read can replace another incomplete one');
  assert.strictEqual(global.SYNC.nextScan(Object.assign({}, ok, { complete: false }), bad, false).ts, 1, 'a read most teams came back short from never replaces the last one'); }
console.log('✓ team pages: unreadable rows counted, a page without its roster table found; the last complete read is kept through an incomplete one');
console.log('\nall passed');
