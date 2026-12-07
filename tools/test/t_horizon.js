// Short-term Find Free Agents (owner, 7 Dec): Trade Monster with "Rest of Season" unticked and a date range set. The real page's
// markup hasn't been saved yet (the add-on's own sync is the first to see it), so this fake Trade Monster behaves as the owner's
// screenshots show: the box ticked by default, two date fields once it's unticked, today's date as the start. Checks: the range we
// ask for is the one read, a page that drops the range is a failure (never a rest-of-season number filed under a horizon), and the
// box is ticked again afterwards. Run: node tools/test/t_horizon.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const today = S.usToday(); const [Y, M, D] = today.split('-'); const dm = iso => { const [a, b, c] = iso.split('-'); return c + '/' + b + '/' + a; };
function server(opt) { const st = { ros: true, start: dm(today), end: '11/04/2027', posts: 0 };
  const page = extra => `<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>Mad dogs and friends (Yahoo!)</option></select>
    <input type="hidden" name="__VIEWSTATE" value="x"><select name="DD15361"><option value="">-</option></select><select name="DD16124"><option value="">-</option></select>
    <span><input type="checkbox" id="RepP" name="RepP"><label for="RepP">Replacement Players</label></span>
    <span><input type="checkbox" id="RoS" name="RoS"${st.ros ? ' checked' : ''}><label for="RoS">Rest of Season</label></span>
    ${st.ros ? '' : `<input type="text" name="DStart" value="${st.start}"> to <input type="text" name="DEnd" value="${st.end}">`}</form>${extra || ''}</body></html>`;
  const ff = `<div class="q-heading">Drop: X</div><table><thead><tr><th>Rank</th><th>Win%</th><th>Player</th></tr></thead><tbody><tr><td>4</td><td>0.576</td><td>Current</td></tr><tr><td>1</td><td>0.626<small>+0.051</small></td><td><a href="playerinfo.aspx?i=6161">A</a></td></tr></tbody></table>`;
  global.fetch = async (url, o) => { let extra = '';
    if (o && o.method === 'POST') { st.posts++; const b = new URLSearchParams(String(o.body)); const tgt = b.get('__EVENTTARGET');
      if (tgt === 'RoS') st.ros = b.has('RoS');
      else { if (!st.ros) { if (b.get('DStart') && !opt.ignoreDates) st.start = b.get('DStart'); if (b.get('DEnd') && !opt.ignoreDates) st.end = b.get('DEnd'); } if (!b.has('RoS') && !st.ros) st.ros = false; }
      if (b.get('FINDFREEAGENTS')) extra = ff; }
    else if (opt.keepUnticked === false) { /* a fresh load keeps the saved setting */ }
    return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => page(extra) }; };
  return st; }
(async () => {
  // the range read: both drops checked over today to today + 6, and the box ticked again
  let st = server({}); const r = await S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 7);
  assert.equal(r.start, today); assert.equal(Object.keys(r.by).length, 2, 'both drops read: ' + JSON.stringify(r.coverage));
  assert.equal(st.end, dm(new Date(Date.UTC(+Y, +M - 1, +D + 6)).toISOString().slice(0, 10)), 'the end date sent: ' + st.end);
  assert.ok(st.ros, 'Rest of Season ticked again afterwards');
  console.log('✓ 7 days: both drops read over ' + r.start + ' to ' + r.end + ', Rest of Season ticked again');
  // a page that ignores the dates: nothing filed under the horizon
  st = server({ ignoreDates: true }); const r2 = await S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 14);
  assert.equal(Object.keys(r2.by).length, 0, 'a page that kept its own dates gives no horizon numbers'); assert.ok(st.ros, 'ticked again after a failed read');
  console.log('✓ a page that keeps its own dates: no numbers filed under 14 days, and the box ticked again');
  // dates written the page's way
  assert.equal(S.dateWriter(dm(today), today)('2026-12-20'), '20/12/2026'); assert.equal(S.dateWriter(today, today)('2026-12-20'), '2026-12-20');
  console.log('✓ dates written the way the page writes them (day/month, or ISO)');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
