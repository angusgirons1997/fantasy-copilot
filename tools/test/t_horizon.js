// Short-term Find Free Agents (owner, 7 Dec): Trade Monster with "Rest of Season" unticked and a date range set. The real page's
// markup hasn't been saved yet (the add-on's own sync is the first to see it), so this fake Trade Monster behaves as the owner's
// screenshots show: the box ticked by default, two date fields once it's unticked, today's date as the start. Checks: the range we
// ask for is the one read, a page that drops the range is a failure (never a rest-of-season number filed under a horizon), and the
// box is ticked again afterwards. Run: node tools/test/t_horizon.js
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const today = S.usToday(); const [Y, M, D] = today.split('-'); // 1 Jan, 2 Feb...: day and month can't be told apart, so those days use the format the real page sends (2027-01-01)
const dm = iso => { if (D === M) return iso; const [a, b, c] = iso.split('-'); return c + '/' + b + '/' + a; };
function server(opt) { const st = { ros: true, start: dm(today), end: dm('2027-04-11'), posts: 0 };
  const page = extra => `<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>Mad dogs and friends (Yahoo!)</option></select>
    <input type="hidden" name="__VIEWSTATE" value="x"><select name="DD15361"><option value="">-</option></select><select name="DD16124"><option value="">-</option></select>
    <span><input type="checkbox" id="RepP" name="RepP"><label for="RepP">Replacement Players</label></span>
    ${extra && opt.dropBoxOnAnswer ? '' : `<span><input type="checkbox" id="RoS" name="RoS"${st.ros ? ' checked' : ''}><label for="RoS">Rest of Season</label></span>`}
    ${st.ros || opt.noDates ? '' : `<input type="text" name="DStart" value="${st.start}"> to <input type="text" name="DEnd" value="${st.end}">`}</form>${extra || ''}</body></html>`;
  const ff = `<div class="q-heading">Drop: X</div><table><thead><tr><th>Rank</th><th>Win%</th><th>Player</th></tr></thead><tbody><tr><td>4</td><td>0.576</td><td>Current</td></tr><tr><td>1</td><td>0.626<small>+0.051</small></td><td><a href="playerinfo.aspx?i=6161">A</a></td></tr></tbody></table>`;
  global.fetch = async (url, o) => { let extra = '';
    if (o && o.method === 'POST') { st.posts++; const b = new URLSearchParams(String(o.body)); const tgt = b.get('__EVENTTARGET');
      if (tgt === 'RoS') st.ros = opt.stickyRos ? true : b.has('RoS');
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
  assert.equal(S.dateWriter('03/12/2026', '2026-12-03')('2026-12-20'), '20/12/2026'); assert.equal(S.dateWriter(today, today)('2026-12-20'), '2026-12-20');
  console.log('✓ dates written the way the page writes them (day/month, or ISO)');
  // to the end of your fantasy playoffs (owner, 9 Dec): the end date from Yahoo's settings, its own period, never Rest of Season
  assert.equal(S.poEndOf({ poEndText: 'Sunday, Mar 21', poWeeks: [18, 19, 20] }, '2026-12-09'), '2027-03-21'); assert.equal(S.poEndOf({ poEndText: '', poWeeks: [] }, '2026-12-09'), null);
  const poEnd = S.poEndOf({ poEndText: 'Sunday, Mar 21', poWeeks: [18, 19, 20] }, today);
  global.browser.storage.local.get = async k => (k === 'ysetp:64669' ? { 'ysetp:64669': { poEndText: 'Sunday, Mar 21', poWeeks: [18, 19, 20] } } : {});
  st = server({}); const r3 = await S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 'po');
  assert.equal(Object.keys(r3.by).length, 2); assert.equal(st.end, dm(poEnd), 'end of playoffs sent: ' + st.end); assert.ok(st.ros, 'ticked again');
  assert.deepStrictEqual([r3.period.mode, r3.period.key, r3.period.start, r3.period.end], ['range', 'po', today, poEnd]);
  st = server({ ignoreDates: true }); const r4 = await S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 'po'); assert.equal(Object.keys(r4.by).length, 0); assert.ok(st.ros);
  st = server({ ignoreDates: true }); const t4 = await S.bbmTrades({ league: 'Mad dogs and friends', lid: '64669' }, undefined, undefined, {}, 'po');
  assert.equal(Object.keys(t4.by).length, 0, 'Find Trades: a page that keeps its own dates files nothing'); assert.equal(t4.period.key, 'po'); assert.ok(st.ros, 'ticked again after Find Trades');
  global.browser.storage.local.get = async () => ({}); await assert.rejects(() => S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 'po'), /end date isn't known/);
  console.log('✓ to the end of your playoffs: Yahoo\'s end date sent, kept as its own period, refused when the page keeps other dates, box ticked again');
  // revisions: one copy a day, top 300 by value, 8 days kept, shooting volume left out
  const cur = {}; for (let i = 0; i < 10; i++) S.revSnap(cur, { 1: { g: 50 - i, m: 30, lv: 1, st: { p: 20, fga: 15 } } }, '2026-12-' + String(i + 1).padStart(2, '0'));
  assert.equal(Object.keys(cur.rev).length, 8); assert.ok(!cur.rev['2026-12-01'] && cur.rev['2026-12-10'][1].g === 41 && !('fga' in cur.rev['2026-12-10'][1].st));
  console.log('✓ projection copies: one a day, the last 8 days, no shooting volume');
  // correction 2 (9.6.1): onRange asks nothing until the page explicitly shows date-range mode, and every answer must still show it
  global.browser.storage.local.get = async k => (k === 'ysetp:64669' ? { 'ysetp:64669': { poEndText: 'Sunday, Mar 21', poWeeks: [18, 19, 20] } } : {});
  st = server({ stickyRos: true }); await assert.rejects(() => S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 'po'), /didn't switch to a date range .Rest of Season still ticked/);
  assert.equal(st.posts, 1, 'nothing asked after the page refused date-range mode');
  st = server({ noDates: true }); await assert.rejects(() => S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 7), /didn't switch to a date range .no date fields/); assert.ok(st.ros, 'box ticked again');
  st = server({ dropBoxOnAnswer: true }); const r5 = await S.bbmFAsRange({ league: 'Mad dogs and friends', lid: '64669' }, 'po');
  assert.equal(Object.keys(r5.by).length, 0, 'an answer page without the Rest of Season box (mode not shown) is refused');
  global.browser.storage.local.get = async () => ({});
  console.log('✓ correction 2: date-range mode must be shown explicitly before asking and on every answer, or nothing is filed');
  // an open roster spot (owner, 28 Dec): plain adds over the range picked, nobody dropped, the dates kept, the box ticked again
  { const sr = { ros: true, start: dm(today), end: dm('2027-04-11'), bodies: [] }; const L = id => '<select name="' + id + '"><option value="">-</option><option value="To Team 1">x</option></select>';
    const tbl = (h, v) => '<div class="q-heading">' + h + '</div><table><tr><th>Rank</th><th>Name</th><th>Win%</th></tr><tr><td>1</td><td>Me</td><td>' + v + '</td></tr></table>';
    global.fetch = async (url, o) => { let extra = ''; const b = o && o.method === 'POST' ? new URLSearchParams(String(o.body)) : null; if (b) { if (b.get('__EVENTTARGET') === 'RoS') sr.ros = b.has('RoS'); else { if (b.get('DStart')) sr.start = b.get('DStart'); if (b.get('DEnd')) sr.end = b.get('DEnd'); } if (b.get('DD01104') || b.get('DD01105')) { sr.bodies.push(b); extra = tbl('Projected Standings - Before', '0.500') + tbl('Projected Standings - After', b.get('DD01104') ? '0.560' : '0.520'); } }
      const sel = n => { let x = L(n); const v = b && b.get(n); return v ? x.replace('value="' + v + '"', 'value="' + v + '" selected') : x; };
      return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => '<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>Mad dogs and friends (Yahoo!)</option></select><input type="hidden" name="__VIEWSTATE" value="x"><select name="DD1"><option value="1" selected>Me</option></select>' + sel('DD01104') + sel('DD01105') + '<span><input type="checkbox" id="RoS" name="RoS"' + (sr.ros ? ' checked' : '') + '><label for="RoS">Rest of Season</label></span>' + (sr.ros ? '' : '<input type="text" name="DStart" value="' + sr.start + '"> to <input type="text" name="DEnd" value="' + sr.end + '">') + extra + '</form></body></html>' }; };
    const p = await S.bbmPlain({ league: 'Mad dogs and friends', lid: '64669' }, ['1104', '1105'], '14'); assert.deepEqual(p.rows.map(r => [r.id, Math.round(r.you * 10) / 10, r.echo, r.period.key]).sort(), [['1104', 6, true, '14'], ['1105', 2, true, '14']], JSON.stringify(p)); assert.ok(sr.ros, 'ticked again');
    assert.ok(sr.bodies.every(b => ![...b.values()].includes('Drop')), 'nobody dropped');
    const Y = (act, il, max, hurt) => ({ rows: Array(act).fill(0).map((_, i) => ({ slot: 'BN', elig: i < hurt ? ['BN', 'IL'] : ['BN'] })).concat(Array(il).fill({ slot: 'IL' })), il: { max } }), sp = { slots: Array(10).fill('X'), bench: 4 };
    assert.deepEqual([S.spotOpen(Y(13, 3, 3, 0), sp), S.spotOpen(Y(14, 3, 3, 2), sp), S.spotOpen(Y(14, 2, 3, 1), sp), S.spotOpen(Y(13, 3, 3, 0), null)], [true, false, true, false]);
    assert.deepEqual(S.plainIds({ a: [{ id: '1', d: 1 }, { id: '2', d: 5 }], b: [{ id: '1', d: 1 }] }), ['1', '2']); console.log('✓ an open roster spot: plain adds asked over 14 days, nobody dropped, dates kept, box ticked again'); }
})().catch(e => { console.error('✗', e.message); process.exit(1); });
