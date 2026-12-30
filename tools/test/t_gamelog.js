// Recent games on the desktop player card (owner, 22 Dec 2026): Basketball Monster's daily box scores (pjday:), newest first, under
// the stat tiles, with minutes (28 Dec), beside the upcoming schedule; a run of missed games is one row; a game day not read yet is said so. Run: node tools/test/t_gamelog.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const ros = store['bx:1'].views.ros; const id = Object.keys(ros)[0]; const name = ros[id].n;
  const day = n => { const x = new Date(Date.parse(at)); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
  const line = (p, m) => [1, p, 2, 8, 4, 1, 1, 9, 18, 5, 6, 3].concat(m || []);
  store['pjday:' + day(1)] = { ts: 1, by: { [name]: line(31, 36.4) } };
  store['pjday:' + day(2)] = { ts: 1, by: { Somebody: line(5) } };
  store['pjday:' + day(4)] = { ts: 1, by: { [name]: line(12) } };
  const team = ros[id].t; const sch = store.nbasched || { by: {} }; store.nbasched = Object.assign({}, sch, { by: Object.assign({}, sch.by, { [team]: [day(5), day(4), day(3), day(2), day(1), day(0), day(-2), day(-20)] }) });
  const mk = Object.keys(store).find(k => k.startsWith('mmw:') && store[k].days.some(d => d.date === day(0))); const wk = store[mk], ix = wk.days.findIndex(d => d.date === day(0));
  const him = wk.players.find(x => x.bbm === id); him.team = team; him.games[ix] = { day: ix, opp: '@BOS', min: 34, fin: false, zero: false, on: true };
  let mins, note; let txt = '', up = '';
  await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { await settle(300); w.DESKUI.openCard(name); await settle(100);
    const h = [...w.document.querySelectorAll('#dsheet [data-cg]')].find(x => /Recent games/.test(x.textContent)); assert.ok(h, 'Recent games section on the card');
    const tiles = w.document.querySelector('#dsheet .x-stats'); assert.ok(tiles && (tiles.compareDocumentPosition(h) & 4), 'under the stat tiles');
    const rowsOf = () => [...w.document.querySelectorAll('#gameTab tbody tr')].map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim()));
    txt = rowsOf().map(r => r.join(' ')); mins = rowsOf().map(r => r[1]); w.document.querySelector('#dsheet [data-cg="next"]').click(); await settle(50); up = rowsOf(); note = w.document.querySelector('#gameTab').textContent; } });
  assert.strictEqual(txt.length, 4, 'two games, a missed game, a day not read: ' + JSON.stringify(txt));
  assert.ok(/31/.test(txt[0]), 'newest first');
  assert.ok(/Did not play/.test(txt[1]) && !/games/.test(txt[1]), 'one missed game');
  assert.ok(/Not read yet/.test(txt[2]), 'his team played, day not read');
  assert.ok(/12/.test(txt[3]));
  assert.ok(/\.500/.test(txt[0]), 'FG% from makes and attempts');
  assert.strictEqual(mins[0], '36', 'minutes beside the date'); assert.strictEqual(mins[3], '–', 'a day read before minutes were kept');
  assert.ok(up.length >= 2 && up[0][1] === 'at BOS' && up[0][2] === '34', 'upcoming: opponent and projected minutes: ' + JSON.stringify(up)); assert.ok(up[up.length - 1][1] === '–' && /Opponents show for this week and next/.test(note), 'later games have the date only');
  // the reader keeps minutes: from the totals when shown, else from the per-game view
  const { JSDOM } = require('jsdom'); global.window = global; global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } }; require('../../firefox/names.js'); require('../../firefox/sync.js'); const D = h => new JSDOM(h).window.document;
  const H = ['Name', 'g', 'pts', '3', 'reb', 'ast', 'stl', 'blk', 'fg%', 'fga', 'ft%', 'fta', 'to'], V = ['<a href="/playerinfo.aspx?i=1">Al Bo</a>', 1, 20, 1, 5, 5, 1, 0, .5, 10, 1, 2, 3]; const tb = (h, v) => '<table><tr>' + h.map(x => '<td>' + x + '</td>').join('') + '</tr><tr>' + v.map(x => '<td>' + x + '</td>').join('') + '</tr></table>';
  assert.strictEqual(global.SYNC.rangeTable(D(tb(H.concat('min'), V.concat(33)))).by['Al Bo'][12], 33); assert.strictEqual(global.SYNC.rangeTable(D(tb(H, V))).by['Al Bo'].length, 12); assert.deepStrictEqual(global.SYNC._minutes(D(tb(['Name', 'g', 'm/g'], [V[0], 1, '31.5']))), { 'Al Bo': 31.5 });
  console.log('t_gamelog: ok');
})().catch(e => { console.error(e); process.exit(1); });
