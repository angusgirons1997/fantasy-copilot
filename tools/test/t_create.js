// Create a trade (owner, 7 Dec), on the made-up league: pick a team, tick players on both sides, a drop when you get more, and the
// one Trade Monster ask goes out with exactly that deal; its answer shows. Run: node tools/test/t_create.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const { at, store } = fakeLeague(); const calls = []; const out = {};
  const r = await render(store, { now: at,
    stub: w => { w.SYNC = w.SYNC || {}; w.SYNC.bbmAnalyze = async (l, them, give, get, drop) => { calls.push({ them, give, get, drop }); return { ts: Date.now(), you: 7, them: 2, gains: {} }; }; },
    after: async (w, settle) => { const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)]; const txt = () => $('#out').textContent.replace(/\s+/g, ' ');
      $('#bnav [data-tab="trades"]').click(); await settle(400); $('#out [data-stab="create"]').click(); await settle(400);
      out.teams = $$('[data-ctt]').length; out.noAsk = !$('[data-ctask]');
      $$('[data-ctt]')[0].click(); await settle(300); out.team = $('[data-ctt]') ? null : txt().match(/Trade with (.+?) ?Change team/);
      out.disabled0 = $('[data-ctask]').disabled;
      $$('[data-ctk="get"]')[0].click(); await settle(200); $$('[data-ctk="get"]')[1].click(); await settle(200); $$('[data-ctk="give"]')[0].click(); await settle(200);
      out.needDrop = $('[data-ctask]').disabled && $$('[data-ctk="drop"]').length > 0;
      // a fourth player on one side is refused (three a side)
      for (const b of $$('[data-ctk="give"]').filter(b => !b.classList.contains('on')).slice(0, 3)) { const id = b.dataset.ctid; const x = $$('[data-ctk="give"]').find(y => y.dataset.ctid === id); if (x) x.click(); await settle(150); }
      out.giveN = $$('[data-ctk="give"].on').length;
      while ($$('[data-ctk="give"].on').length > 1) { $$('[data-ctk="give"].on').pop().click(); await settle(150); }
      $$('[data-ctk="drop"]')[0].click(); await settle(200); const d = $('[data-ctk="drop"].on'); out.drop = d && d.dataset.ctid;
      out.label = $('[data-ctask]').textContent; $('[data-ctask]').click(); await settle(800); out.after = txt(); } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(out.teams >= 3 && out.noAsk, 'the page opens on the team list, with no ask yet'); console.log('✓ opens on the team list (' + out.teams + ' teams)');
  assert.ok(out.team && out.disabled0, 'a picked team collapses to one line; nothing to ask until both sides have a player: ' + out.dbg); console.log('✓ picked team on one line: ' + out.team[1]);
  assert.ok(out.needDrop, 'getting more than you give needs a drop first'); console.log('✓ 1-for-2 waits for a drop');
  assert.strictEqual(out.giveN, 3, 'at most three a side'); console.log('✓ three a side at most');
  assert.strictEqual(calls.length, 1, 'one Trade Monster ask'); const c = calls[0];
  assert.ok(c.give.length === 1 && c.get.length === 2 && c.drop === out.drop && !c.give.includes(c.drop), 'the ask is exactly the deal: ' + JSON.stringify(c));
  console.log('✓ one ask, exactly the deal (' + out.label.trim() + ', drop named)');
  assert.ok(/\+7/.test(out.after), "Trade Monster's answer shows (+7 of 99): " + out.after.slice(0, 600)); console.log("✓ Trade Monster's answer shows");
})().catch(e => { console.error(e); process.exit(1); });
