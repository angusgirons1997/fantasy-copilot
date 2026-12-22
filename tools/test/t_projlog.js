// The weekly forecast log (22 Dec 2026): both sites' forecasts are kept for every rostered player under one name, with the days Yahoo's count
// covers, and a week's results are read only once its last games are over. Run: node tools/test/t_projlog.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom'); const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
const store = {}; global.browser = { storage: { local: { get: async () => Object.assign({}, store), set: async o => { Object.assign(store, o); }, remove: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js'); const S = global.SYNC;
const RD = Date; let NOW = 0; global.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
const at = s => { NOW = RD.parse(s); };

{ const rows = ['Nikola Jokic', 'Luka Doncic', 'Shai Gilgeous-Alexander', 'Jalen Williams', 'Jaylin Williams', 'Nicolas Claxton', 'Trey Murphy'].map(n => ({ name: n, v: [n] }));
  const yh = { 'Nikola Jokić': [1], 'Luka Dončić': [2], 'S. Gilgeous-Alexander': [3], 'Jaylin Williams': [4], 'Jalen Williams': [5], 'Nic Claxton': [6], 'Trey Murphy III': [7], 'Nobody Known': [8] };
  const p = S.pairProj(yh, rows); assert.deepStrictEqual(Object.keys(p.bbm).sort(), rows.map(r => r.name).sort()); Object.keys(p.bbm).forEach(n => assert.strictEqual(p.bbm[n][0], n));
  assert.strictEqual(p.yh['Nikola Jokic'][0], 1); assert.strictEqual(p.yh['Shai Gilgeous-Alexander'][0], 3); assert.strictEqual(p.yh['Jalen Williams'][0], 5); assert.deepStrictEqual(p.miss, ['Nobody Known']); assert.strictEqual(p.yh['Nobody Known'][0], 8);
  const q = S.pairProj({ 'J. Williams': [1] }, rows); assert.deepStrictEqual(q.miss, ['J. Williams'], 'two players fit: never guessed'); assert.deepStrictEqual(q.bbm, {});
  const u = S.pairProj({ 'N. Claxton': [1], 'Nic Claxton': [2] }, rows); assert.strictEqual(u.yh['Nicolas Claxton'][0], 2, 'the full name wins over the initial'); assert.deepStrictEqual(u.miss, ['N. Claxton']);
  console.log('✓ names: accents, Jr/III and initials are matched; one that can\'t be told is listed, not guessed'); }

assert.deepStrictEqual(S.yahooNext7(RD.parse('2026-12-27T19:00:00Z')), { from: '2026-12-27', to: '2027-01-02' });
assert.deepStrictEqual(S.yahooNext7(RD.parse('2026-12-27T06:30:00Z')), { from: '2026-12-26', to: '2027-01-01' }, '1:30 am in New York: Yahoo is still on the day before');

at('2026-12-22T00:00:00Z');
{ const row = g => [g, 9, 1, 1, 1, 1, 1, 3, 6, 2, 3, 1]; const old = { ts: 1, start: 'x', by: { A: row(2), B: row(3) } }, full = { by: { A: row(3), B: row(3), C: row(1) } }, short = { by: { A: row(3) } };
  assert.strictEqual(S._better(old, full, { start: 'x' }).by, old.by, 'a good copy is not replaced'); const e = S._better(old, full, { start: 'x' }, true); assert.strictEqual(e.by, full.by, 'one taken too early is'); assert.strictEqual(e.ts, NOW);
  assert.strictEqual(S._better(old, short, {}, true).by, old.by, 'but never by a shorter read'); }

const yahoo = ns => `<table><thead><tr>${['Players', 'GP*', 'FGM/A*', 'FTM/A*', 'PTS', '3PTM', 'REB', 'AST', 'ST', 'BLK', 'TO'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${ns.map(n => `<tr><td><a class="name" href="#">${n}</a></td><td>3</td><td>24/48</td><td>9/12</td><td>60</td><td>6</td><td>30</td><td>15</td><td>3</td><td>3</td><td>9</td></tr>`).join('')}</tbody></table>`;
const extra = Array.from({ length: 34 }, (_, i) => 'Player ' + String.fromCharCode(65 + i % 26) + 'x'.repeat(1 + (i / 26 | 0)) + 'son'); const yNames = ['Nikola Jokić', 'S. Gilgeous-Alexander'].concat(extra);
let asked = []; global.fetch = async u => { u = String(u); asked.push(u); if (/basketballmonster/.test(u)) throw new Error('not in this test'); const c = +((u.match(/count=(\d+)/) || [])[1] || 0); const t = yahoo(yNames.slice(c, c + 25)); return { ok: true, status: 200, url: u, text: async () => t, headers: { get: () => null } }; };
(async () => {
  const st = { p: 25, 3: 1, r: 12, a: 9, s: 1, b: 1, fg: 10, fga: 18, ft: 5, fta: 6, to: 3 }; const next = {}; ['Nikola Jokic', 'Shai Gilgeous-Alexander'].concat(extra, ['Free Agent']).forEach((n, i) => { next[i + 1] = { n, g: 4, st }; });
  const y = { lid: '1' }, all = () => Object.assign({ 'bx:1': { views: { next, ros: {} } }, 'ystand:1': { teams: Array(12).fill({}) } }, store);
  at('2026-12-27T19:00:00Z'); await S._projLog(y, all(), () => {}); const L = store['pjlog:1:2026-12-28']; assert.ok(L, 'logged on the Sunday');
  assert.strictEqual(Object.keys(L.bbm).length, 36); assert.deepStrictEqual(Object.keys(L.bbm).sort(), Object.keys(L.yh).sort()); assert.ok(!L.bbm['Free Agent']); assert.deepStrictEqual(L.miss, []);
  assert.strictEqual(L.bbm['Nikola Jokic'][0], 4); assert.strictEqual(L.yh['Nikola Jokic'][0], 3); assert.strictEqual(L.yh['Nikola Jokic'][1], 20); assert.deepStrictEqual([L.start, L.end, L.yhFrom, L.yhTo], ['2026-12-28', '2027-01-03', '2026-12-27', '2027-01-02']);
  console.log('✓ the weekend log: every player from both sites, and the days each count covers');
  const rank = async t => { asked = []; at(t); await S._projLog(y, all(), () => {}).catch(() => {}); return asked.some(u => /basketballmonster/.test(u)); };
  assert.strictEqual(await rank('2027-01-04T05:10:00Z'), false, '12:10 am Monday in New York: a late game can still be on'); assert.strictEqual(await rank('2027-01-04T10:00:00Z'), true, '5 am: read');
  const by = { A: [3, 9, 1, 1, 1, 1, 1, 3, 6, 2, 3, 1] }; store['pjact:2026-12-28'] = { ts: RD.parse('2027-01-04T05:10:00Z'), start: '2026-12-28', by }; assert.strictEqual(await rank('2027-01-05T10:00:00Z'), true, 'an early copy is read again');
  store['pjact:2026-12-28'].ts = RD.parse('2027-01-04T10:00:00Z'); assert.strictEqual(await rank('2027-01-05T10:00:00Z'), false, 'a proper one is left alone');
  // the scorecard scores the players it used to leave out
  require('../../firefox/h2h.js'); try { require('../../firefox/context.js'); } catch (e) { assert.fail(e.message); }
  const res = {}; Object.keys(L.bbm).forEach(n => { res[n] = n === 'Nikola Jokic' ? [3, 300, 3, 36, 27, 3, 3, 30, 54, 15, 18, 9] : [3, 75, 3, 36, 27, 3, 3, 30, 54, 15, 18, 9]; });
  const s = global.CTX.projScore({ 'pjlog:1:2026-12-28': L, 'pjact:2026-12-28': { start: '2026-12-28', by: res } }); assert.strictEqual(s.weeks, 1); assert.ok(s.bbm.p > 5, 'Jokic counts'); console.log('✓ results wait for the last game; the comparison includes the players it used to drop');
  console.log('\nt_projlog: all passed'); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
