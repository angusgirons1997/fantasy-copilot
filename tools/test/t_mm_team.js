// Matchup Monster showing another team's week (owner, 14 Dec, Mad dogs): its Team 1 menu still read "your team", but the results came
// back for Tall White and chopped v your opponent, so the sync rejected the week and the Matchup page had no numbers. The sync now sets
// both teams again after the dates and, when a read comes back for the wrong teams, forces Team 1, processes and reads once more.
// Fake Matchup Monster: changing the dates moves the processed team to 9 while the menu keeps 11. Run: node tools/test/t_mm_team.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const today = S.usToday(); const dt = new Date(today + 'T12:00:00Z'); const mon = new Date(dt - ((dt.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
const sun = new Date(Date.parse(mon + 'T12:00:00Z') + 6 * 864e5).toISOString().slice(0, 10); const prev = new Date(Date.parse(mon + 'T12:00:00Z') - 7 * 864e5).toISOString().slice(0, 10);
const prevEnd = new Date(Date.parse(mon + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
function server(opt) { const st = { menu1: '11', eff1: '11', t2: '4', start: prev, end: prevEnd, posts: [] };
  const sel = (n, v, ids) => `<select name="${n}" id="${n}">${ids.map(i => `<option value="${i}"${i === v ? ' selected' : ''}>Team ${i}</option>`).join('')}</select>`;
  const page = () => `<html><body><a href="Logout.aspx">Logout</a><form><input type="hidden" name="__VIEWSTATE" value="x"><select name="pageTitleRowLeague" id="pageTitleRowLeague"><option value="1" selected>Mad dogs and friends</option></select>
    ${sel('Team1DD', st.menu1, ['4', '9', '11'])}${sel('Team2DD', st.t2, ['4', '5', '9', '11'])}<input name="StartDateTB" value="${st.start}"><input name="EndDateTB" value="${st.end}"><input type="hidden" id="eff" value="${st.eff1}"></form>${'x'.repeat(410e3)}</body></html>`;
  global.fetch = async (url, o) => { if (o && o.method === 'POST') { const b = new URLSearchParams(String(o.body)); const tg = b.get('__EVENTTARGET'); st.posts.push(tg || [...b.keys()].find(k => /Buton|Button/.test(k)) || 'process');
      if (tg === 'Team1DD') { st.menu1 = st.eff1 = b.get('Team1DD'); }
      else if (tg === 'Team2DD') st.t2 = b.get('Team2DD');
      else if (b.has('ThisWeekButon') || b.has('SetDatesButon') || b.has('NextWeekButon')) { st.start = mon; st.end = sun; if (opt.drift) st.eff1 = '9'; } }
    return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => page() }; };
  return st; }
// MMPARSE stand-in: the processed team is the hidden "eff" field, the rest from the form
global.MMPARSE = d => { const v = n => { const e = d.querySelector('[name="' + n + '"], #' + n); return e.tagName === 'SELECT' ? e.querySelector('option[selected]').getAttribute('value') : e.getAttribute('value'); };
  const t1 = v('eff'), t2 = v('Team2DD'); return { league: 'Mad dogs and friends', me: 'Team ' + t1, opp: 'Team ' + t2, t1: { id: t1 }, t2: { id: t2 }, start: v('StartDateTB'), end: v('EndDateTB'), players: [], cats: [], days: [] }; };
const T = { league: 'Mad dogs and friends', myTid: '11', oppTid: '4', start: mon, end: sun, noImport: true };
(async () => {
  let st = server({}); let m = await S.bbmWeek(T, 'This week'); assert.equal(m.t1.id, '11'); assert.ok(!st.posts.includes('Team1DD'), 'nothing extra when the page behaves: ' + st.posts);
  st = server({ drift: true }); m = await S.bbmWeek(T, 'This week');
  assert.equal(m.t1.id, '11', 'your team after the fix'); assert.equal(m.t2.id, '4'); assert.equal(m.start, mon); assert.ok(st.posts.includes('Team1DD'), 'Team 1 forced: ' + st.posts);
  console.log('t_mm_team ok');
})().catch(e => { console.error(e); process.exit(1); });
// the page: a week whose newest read failed keeps Matchup Monster's last good read of the same week, with a line saying so (never blank)
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js'); const { at, store } = fakeLeague();
  const old = Date.parse(at) - 3 * 864e5; ['mm:Test League', 'mmw:Test League:2026-11-23'].forEach(k => { store[k] = Object.assign({}, store[k], { ts: old }); });
  store['sync:1'] = Object.assign({}, store['sync:1'], { mmOk: false, mmErr: 'Matchup Monster did not switch you' });
  for (const page of ['season.html', 'desk.html']) { let txt = '';
    await render(store, { now: at, page, after: async (w, settle) => { const b = w.document.querySelector('#dnav [data-dtab="week"], #bnav [data-tab="week"]'); if (b) { b.click(); await settle(400); } txt = w.document.querySelector('#out').textContent.replace(/\s+/g, ' '); } });
    assert.ok(/didn't work \(Matchup Monster did not switch you\)\. These are its numbers from/.test(txt), page + ': the notice: ' + txt.slice(0, 300));
    assert.ok(/of 9|\/ 9/.test(txt) && !/hasn't given/.test(txt), page + ': the numbers are shown'); }
  console.log('t_mm_team page ok'); })().catch(e => { console.error(e); process.exit(1); });
