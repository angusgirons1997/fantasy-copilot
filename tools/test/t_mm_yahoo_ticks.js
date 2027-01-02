// Matchup Monster's games ticked from Yahoo's daily lineups (2 Jan 2027: its own Import Provider Selections ticks nothing since 31 Dec).
// The real reader (mm.js) on a made-up page and league. Run: node tools/test/t_mm_yahoo_ticks.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
const mem = {}; global.browser = { storage: { local: { get: async k => { const o = {}; [].concat(k || Object.keys(mem)).forEach(x => { if (mem[x] !== undefined) o[x] = JSON.parse(JSON.stringify(mem[x])); }); return o; }, set: async o => { Object.assign(mem, o); } } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC; global.MMPARSE = require('../../firefox/mm.js').parse;
const DAY = 864e5, t0 = S.usToday(), at = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const start = at(t0, -2), days = [0, 1, 2, 3, 4, 5, 6].map(i => at(start, i)), end = days[6]; // two days played, today, four to come
const lab = d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + +d.slice(8);
// every player plays every day; Sat Out has no stats on day 0
const TEAMS = { 11: ['Starter One', 'Şam Accent Jr.', 'Sat Out', 'Bench Guy'], 4: ['Their Starter', 'Their Bench'] };
const YAHOO = { 11: { 'Starter One': 'PG', 'Sam Accent': 'Util', 'Sat Out': 'C', 'Bench Guy': 'BN' }, 4: { 'Their Starter': 'SF', 'Their Bench': 'IL+' } };
function world(o) { const st = { ticks: new Set(), table: false, posts: [], yahoo: [] }; Object.keys(mem).forEach(k => delete mem[k]);
  const tbl = tid => '<h3>Team ' + tid + '</h3><table><thead><tr><th>Name</th><th>g</th>' + days.map(d => '<th>' + lab(d) + '</th>').join('') + '</tr></thead><tbody>' + TEAMS[tid].map((n, i) => '<tr class="matchup-current-player"><td><a href="playerinfo.aspx?i=' + tid + i + '">' + n + '</a></td><td>3</td>' +
    days.map((d, k) => { const id = 'MD_' + k + '_' + i + '_' + tid, fin = d < t0; return '<td class="' + (fin ? 'finished' : '') + '"><span class="matchup-game"><input type="checkbox" id="' + id + '" name="' + id + '"' + (st.ticks.has(id) ? ' checked' : '') + '><label>ABC</label></span>' + (fin && !(n === 'Sat Out' && k === 0) ? '<span class="small">0.50 30</span>' : '') + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
  const page = () => '<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>Made up league</option></select><select name="Team1DD" id="Team1DD"><option value="11" selected>Team 11</option></select><select name="Team2DD" id="Team2DD"><option value="4" selected>Team 4</option></select>' +
    '<input id="StartDateTB" name="StartDateTB" value="' + start + '"><input id="EndDateTB" name="EndDateTB" value="' + end + '"><input type="submit" name="SaveButton" value="Save Selections">' +
    (st.table ? '<div><h3>Final</h3><table><thead><tr><th>Team</th><th>g</th><th>p</th></tr></thead><tbody><tr><td>Team 11</td><td>1</td><td>100</td></tr><tr><td>Team 4</td><td>1</td><td>90</td></tr><tr><td>Win Probability</td><td></td><td>60%</td></tr></tbody></table></div>' : '') +
    '<div>' + tbl(11) + '</div><div>' + tbl(4) + '</div></form>' + 'x'.repeat(410e3) + '</body></html>';
  global.fetch = async (url, q) => { let body; const u = String(url);
    if (/yahoo/.test(u)) { const m = u.match(/nba\/5\/(\d+)\/team\?date=(.+)$/); st.yahoo.push(m[1] + ' ' + m[2]); const shown = o.wrongDay === m[2] ? at(m[2], 1) : m[2];
      body = '<html><body><a class="I Navtarget" href="/nba/5/3/team?date=' + shown + '&week=9">x</a><table>' + Object.entries(YAHOO[m[1]]).map(([n, s]) => '<tr><td><span class="pos-label" data-pos="' + s + '">' + s + '</span></td><td><div class="ysf-player-name"><a class="name" href="/nba/players/1" title="' + n + '">' + n + '</a></div></td></tr>').join('') + '</table></body></html>'; }
    else { if (q && q.method === 'POST') { const b = new URLSearchParams(String(q.body)); const k = b.has('SaveButton') ? 'save' : b.has('ImportButton') ? 'import' : b.has('SelectAllRemainingButton') ? 'all' : 'process'; st.posts.push(k);
        if (k === 'save') { st.ticks = new Set([...b.keys()].filter(x => /^MD_/.test(x))); st.table = st.ticks.size > 0; }
        if (k === 'import') { st.ticks = new Set(); st.table = false; }
        if (k === 'all') { st.ticks = new Set(days.flatMap((d, i) => d < t0 ? [] : [0, 1, 2, 3].map(x => 'MD_' + i + '_' + x + '_11').concat(['MD_' + i + '_0_4']))); st.table = false; } }
      body = page(); }
    return { ok: true, status: 200, url: u, headers: { get: () => 'text/html' }, text: async () => body }; };
  return st; }
const T = { lid: '5', league: 'Made up league', myTid: '11', oppTid: '4', start, end };
(async () => {
  let st = world({}); let m = await S.bbmWeek(T, 'This week');
  assert.deepEqual(st.posts, ['save'], 'ticked here, saved once, no import: ' + st.posts); assert.equal(m.selections, 'yahoo'); assert.equal(m.bbmWin.p, 0.6);
  const on = n => m.players.find(p => p.name === n).games.map(g => g.on ? 1 : 0).join('');
  assert.equal(on('Starter One'), '1111111'); assert.equal(on('Şam Accent Jr.'), '1111111', 'accents and Jr.'); assert.equal(on('Bench Guy'), '0000000'); assert.equal(on('Their Starter'), '1111111'); assert.equal(on('Their Bench'), '0000000', 'IL+ is not a start');
  assert.equal(on('Sat Out'), '0111111', 'a finished game with no stats is not ticked'); assert.equal(st.yahoo.length, 14);
  // read again straight away: nothing re-read from Yahoo; your own kept lineup is used when there is one
  st.yahoo.length = 0; mem['ylu:5'] = { [days[5]]: { ts: Date.now(), rows: [{ name: 'Bench Guy', slot: 'PG' }, { name: 'Starter One', slot: 'BN' }] } };
  m = await S.bbmWeek(T, 'This week'); assert.equal(st.yahoo.length, 0); assert.equal(on('Starter One'), '1111101'); assert.equal(on('Bench Guy'), '0000010');
  // a page showing another day is never used; with no lineups and the import broken, half a week isn't passed off as the week
  st = world({ wrongDay: days[3] }); await assert.rejects(S.bbmWeek(T, 'This week')); assert.ok(st.posts.includes('import')); assert.ok(!Object.keys((mem['oplu:5'] || {})['11'] || {}).includes(days[3]));
  console.log('t_mm_yahoo_ticks ok');
})().catch(e => { console.error(e); process.exit(1); });
