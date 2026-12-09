// Horizon integrity (9.5 core review, 9 Dec 2026): every rest-of-season Trade Monster answer must come back on Rest of Season, is
// stored with its period, and nothing without a confirmed rest-of-season period is used as one. Owner's live finding: the same
// add/drop read -3.0 Win% on Rest of Season and +1.0 with an explicit fantasy playoff end date, so a period can never be swapped silently.
// A fake Trade Monster page (the real one's markup is matched by words, as in t_horizon). Run: node tools/test/t_period.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const doc = h => new w.DOMParser().parseFromString(h, 'text/html');
const box = on => `<span><input type="checkbox" id="RoS" name="RoS"${on ? ' checked' : ''}><label for="RoS">Rest of Season</label></span>`;
const range = '<input type="text" name="DStart" value="09/12/2026"> to <input type="text" name="DEnd" value="21/03/2027">';
(async () => {
  // 1 what a page says its period is
  assert.deepStrictEqual(S.tmPeriod(doc(box(true))), { mode: 'ros', start: null, end: null });
  assert.deepStrictEqual(S.tmPeriod(doc(box(false) + range)), { mode: 'range', start: '09/12/2026', end: '21/03/2027' });
  assert.strictEqual(S.tmPeriod(doc('<form></form>')).mode, 'unknown');
  assert.ok(S.rosKept(doc(box(true)), 't') && !S.rosKept(doc(box(false) + range), 't') && !S.rosKept(doc('<form></form>'), 't'));
  console.log('✓ the period an answer page shows: Rest of Season, a date range (with its dates) or unknown');

  // 2 Analyze Add/Drop through a fake page: on Rest of Season the answer carries its period; off it, nothing is returned as rest of season
  let ansRos = true;
  const tables = `<div class="q-heading">Projected Standings - Before</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>Me</td><td>0.500</td></tr></table>
    <div class="q-heading">Projected Standings - After</div><table><tr><th>Name</th><th>Win%</th></tr><tr><td>Me</td><td>0.510</td></tr></table>`;
  const page = (sel, ros, extra) => `<html><body><a href="Logout.aspx">Logout</a><form id="form1"><select name="pageTitleRowLeague"><option value="1" selected>Mad dogs and friends (Yahoo!)</option></select>
    <select name="DD1"><option selected>Me</option></select><select name="DD2"><option value="0" selected>-</option></select>
    <select name="DD15266"><option value=""></option><option value="Drop"${sel ? ' selected' : ''}>Drop</option></select>
    <select name="DD06545"><option value=""></option><option value="To Team 1"${sel ? ' selected' : ''}>To Team 1</option></select>
    ${box(ros)}${ros ? '' : range}</form>${extra || ''}</body></html>`;
  global.fetch = async (url, o) => { const post = o && o.method === 'POST'; const b = post ? new URLSearchParams(String(o.body)) : null;
    const answer = post && b.get('AnalyzeChangesButton'); const t = answer ? page(true, ansRos, tables) : page(false, true);
    return { ok: true, status: 200, url: String(url), headers: { get: () => 'text/html' }, text: async () => t }; };
  const y0 = { league: 'Mad dogs and friends', lid: '64669' };
  const a = await S.bbmAnalyzeAdd(y0, '6545', '5266');
  assert.ok(a.echo === true && a.period && a.period.mode === 'ros' && Math.abs(a.you - 1) < 1e-9, 'rest-of-season answer: ' + JSON.stringify(a));
  ansRos = false; let err = null; try { await S.bbmAnalyzeAdd(y0, '6545', '5266'); } catch (e) { err = e.message; }
  assert.ok(/not for the rest of the season/.test(err || ''), 'an answer on another period is refused: ' + err);
  console.log('✓ Analyze Add/Drop: a Rest of Season answer carries its period; an answer on a date range is refused, never filed as rest of season');

  // 3 consumers: a saved trade answer with no period, or a date-range period, is never used in place of Find Trades
  require('../../firefox/context.js'); const C = global.CTX;
  const base = { ts: Date.now(), you: 5, them: 1, u: 'pp', echo: true, ctx: { mine: 'a', theirs: 'b', tid: '7' } }; const o = { tid: '7', sigs: { mine: 'a', by: { 7: 'b' } } };
  assert.ok(C.tmxState(Object.assign({}, base, { period: { mode: 'ros' } }), o).use, 'a confirmed rest-of-season answer is used');
  assert.ok(!C.tmxState(base, o).use && /period/.test(C.tmxState(base, o).why), 'no period: not used');
  assert.ok(!C.tmxState(Object.assign({}, base, { period: { mode: 'range', start: 'x', end: 'y' } }), o).use, 'a date-range answer: not used');
  console.log('✓ saved trade answers: used only with a confirmed rest-of-season period');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
