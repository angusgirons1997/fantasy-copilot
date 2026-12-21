// Recent games on the desktop player card (owner, 22 Dec 2026): Basketball Monster's daily box scores (pjday:), newest first, under
// the stat tiles; a run of missed games is one row; a game day not read yet is said so. Run: node tools/test/t_gamelog.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const ros = store['bx:1'].views.ros; const id = Object.keys(ros)[0]; const name = ros[id].n;
  const day = n => { const x = new Date(Date.parse(at)); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };
  const line = p => [1, p, 2, 8, 4, 1, 1, 9, 18, 5, 6, 3];
  store['pjday:' + day(1)] = { ts: 1, by: { [name]: line(31) } };
  store['pjday:' + day(2)] = { ts: 1, by: { Somebody: line(5) } };
  store['pjday:' + day(4)] = { ts: 1, by: { [name]: line(12) } };
  const team = ros[id].t; const sch = store.nbasched || { by: {} }; store.nbasched = Object.assign({}, sch, { by: Object.assign({}, sch.by, { [team]: [day(5), day(4), day(3), day(2), day(1)] }) });
  let txt = '';
  await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { await settle(300); w.DESKUI.openCard(name); await settle(100);
    const h = [...w.document.querySelectorAll('#dsheet h3')].find(x => /Recent games/.test(x.textContent)); assert.ok(h, 'Recent games section on the card');
    const tiles = w.document.querySelector('#dsheet .grid'); assert.ok(tiles && (tiles.compareDocumentPosition(h) & 4), 'under the stat tiles');
    txt = [...h.parentNode.querySelectorAll('tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()); } });
  assert.strictEqual(txt.length, 4, 'two games, a missed game, a day not read: ' + JSON.stringify(txt));
  assert.ok(/31/.test(txt[0]), 'newest first');
  assert.ok(/Did not play/.test(txt[1]) && !/games/.test(txt[1]), 'one missed game');
  assert.ok(/Not read yet/.test(txt[2]), 'his team played, day not read');
  assert.ok(/12/.test(txt[3]));
  assert.ok(/\.500/.test(txt[0]), 'FG% from makes and attempts');
  console.log('t_gamelog: ok');
})().catch(e => { console.error(e); process.exit(1); });
