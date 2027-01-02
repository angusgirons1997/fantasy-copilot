// Matchup Monster gives its results table on Save Selections, not Process (owner, 2 Jan 2027: both leagues had no matchup numbers from
// 31 Dec). Run: node tools/test/t_mm_save.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const today = S.usToday(); const at = n => new Date(Date.parse(today + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const mon = at(-((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7)), sun = new Date(Date.parse(mon + 'T12:00:00Z') + 6 * 864e5).toISOString().slice(0, 10);
// save: has the Save button; works: which button gives the table. Process throws the unsaved ticks away, as the real page does
function server(o) { const st = { table: false, tick: { MD_1: true, MD_2: false }, posts: [] };
  const page = () => `<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague" id="pageTitleRowLeague"><option value="1" selected>Made up league</option></select>
    ${['Team1DD:11', 'Team2DD:4'].map(x => x.split(':')).map(([n, v]) => `<select name="${n}" id="${n}"><option value="${v}" selected>Team ${v}</option></select>`).join('')}
    <input name="StartDateTB" value="${mon}"><input name="EndDateTB" value="${sun}">${Object.entries(st.tick).map(([k, v]) => `<input type="checkbox" name="${k}" id="${k}"${v ? ' checked' : ''}>`).join('')}
    ${o.save ? '<input type="submit" name="SaveButton" value="Save Selections">' : ''}</form>${st.table ? '<h3>Final</h3>' : ''}${'x'.repeat(410e3)}</body></html>`;
  global.fetch = async (url, q) => { if (q && q.method === 'POST') { const b = new URLSearchParams(String(q.body));
      const k = b.has('SaveButton') ? 'save' : b.has('ImportButton') ? 'import' : b.has('SelectAllRemainingButton') ? 'all' : 'process'; st.posts.push(k);
      if (k === 'save') Object.keys(st.tick).forEach(id => { st.tick[id] = b.has(id); });
      st.table = k === o.works; }
    return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => page() }; };
  return st; }
global.MMPARSE = d => { if (![...d.querySelectorAll('h3')].some(h => h.textContent === 'Final')) return { error: 'No Final table: press Save Selections on Matchup Monster first.' };
  return { league: 'Made up league', me: 'Team 11', opp: 'Team 4', t1: { id: '11' }, t2: { id: '4' }, start: mon, end: sun, cats: [], days: [{ date: sun }],
    players: [{ side: 0, type: 'cur', name: 'Player One', games: [{ cb: 'MD_1', day: 0 }] }, { side: 0, type: 'cur', name: 'Player Two', games: [{ cb: 'MD_2', day: 0 }] }] }; };
const T = { league: 'Made up league', myTid: '11', oppTid: '4', start: mon, end: sun };
const plan = { ts: Date.now(), days: [{ date: sun, start: ['Player Two'], bench: ['Player One'] }] };
(async () => {
  let st = server({ save: true, works: 'save' }); let m = await S.bbmWeek(T, 'This week');
  assert.deepEqual(st.posts, ['import', 'save'], 'saves once, no retries: ' + st.posts); assert.equal(m.selections, 'yahoo');
  // your planned lineup is saved, not processed away
  st = server({ save: true, works: 'save' }); m = await S.bbmWeek(Object.assign({ planOf: () => plan }, T), 'This week');
  assert.deepEqual(st.posts, ['import', 'save', 'save']); assert.equal(m.planned.changed, 2); assert.deepEqual(st.tick, { MD_1: false, MD_2: true });
  // Process still works as the way back: no Save button, or Save gives no table
  st = server({ save: false, works: 'process' }); await S.bbmWeek(T, 'This week'); assert.deepEqual(st.posts, ['import', 'process']);
  st = server({ save: true, works: 'process' }); await S.bbmWeek(T, 'This week'); assert.deepEqual(st.posts, ['import', 'save', 'process']);
  // nothing works: still a failure, never made-up numbers
  server({ save: true, works: 'none' }); await assert.rejects(S.bbmWeek(T, 'This week'), /no results/);
  console.log('t_mm_save ok');
})().catch(e => { console.error(e); process.exit(1); });
