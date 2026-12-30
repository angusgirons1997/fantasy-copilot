// Free agents side panel (owner, 22 Dec 2026): your whole roster is listed as drops, each with its Win% change for the picked free
// agent ("Not tested" without one); clicking a drop moves the category values and the Add button to it (the card on top since 28 Dec). Run: node tools/test/t_fadrop.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const out = {};
  await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { await settle(300); w.SIXTH.setTab('players'); await settle(300);
    const $$ = s => [...w.document.querySelectorAll(s)]; const M = w.SIXTH.modelFor(w.SIXTH.league()); const me = M.L.teams.find(t => t.tid === M.L.me);
    const b = $$('[data-fadrop]'); out.n = b.filter(x => x.dataset.fadrop).length; out.roster = me.ids.length;
    out.tested = b.filter(x => !/Not tested/.test(x.textContent)).length;
    const last = b[b.length - 1]; const name = M.P[last.dataset.fadrop].n; last.click(); await settle(200);
    const on = $$('[data-fadrop]').filter(x => x.querySelector('input').checked); out.on = on.length === 1 && on[0].dataset.fadrop === last.dataset.fadrop;
    out.cats = ($$('#swapDetail h3').find(x => /Category values/.test(x.textContent)) || {}).textContent || '';
    const btn = $$('#swapCard a[data-yahoo]').pop(); out.btn = btn ? btn.textContent.trim() : ''; out.name = name; } });
  assert.strictEqual(out.n, out.roster, 'every roster player is a drop choice');
  assert.ok(out.tested > 0, 'tested drops show their number');
  assert.ok(out.on, 'the clicked drop is the one picked');
  assert.ok(out.cats.includes(out.name), 'category values follow the picked drop: ' + out.cats);
  assert.ok(out.btn.includes('drop ' + out.name), 'the Add button carries the picked drop: ' + out.btn);
  console.log('t_fadrop: ok');
})().catch(e => { console.error(e); process.exit(1); });
