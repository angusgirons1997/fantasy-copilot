// "A free agent does more" (owner, 15 Dec): only on the player each free agent does most for (his best drop on Find Free Agents),
// and only above the pickup bar (Basketball Monster gives Win% in whole points, so a gain level with the bar is within its rounding).
// Found on Boomers: Coward, Dybantsa and Powell were marked because Thybulle / Reed reached +2 or +3 in their place, though every one
// of those free agents did more in place of Grayson Allen. Run: node tools/test/t_fa_label.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
(async () => {
  const { at, store } = fakeLeague(); const by = store['bbmfa:1'].by; const ids = Object.keys(by); const v = store['bx:1'].views.ros; const n = id => v[id].n;
  const [good, level, weak] = ids.slice(-3); const X = '1104', Y = '1105';
  // three streaming spots: only they can carry the label (owner, 28 Dec)
  // X: +3 in place of the good player, +5 in place of the weak one. Y: exactly +2 (the bar) and only for "level".
  ids.forEach(id => { by[id] = [{ id: X, d: -0.02 }, { id: Y, d: -0.04 }]; });
  by[good] = [{ id: X, d: 0.03 }, { id: Y, d: -0.04 }]; by[weak] = [{ id: X, d: 0.05 }, { id: Y, d: -0.04 }]; by[level] = [{ id: X, d: -0.02 }, { id: Y, d: 0.02 }];
  const r = await render(store, { now: at }); assert.ok(!r.errors.length, r.errors.join('\n'));
  const d = new JSDOM(r.pages['trades:players'].html).window.document;
  const lab = {}; d.querySelectorAll('details.tpr').forEach(row => { const b = row.querySelector('.l1 b'); const t = row.querySelector('.l1 .tfit'); if (b) lab[b.textContent] = { t: t ? t.textContent : '', all: row.textContent }; });
  assert.strictEqual(lab[n(weak)].t, 'A free agent does more', n(weak) + ' is the best drop for ' + n(X));
  console.log('✓ ' + n(weak) + ' (the free agent\'s best drop, +5) reads "A free agent does more"');
  assert.notStrictEqual(lab[n(good)].t, 'A free agent does more', n(good) + ' is not ' + n(X) + '\'s best drop');
  assert.match(lab[n(good)].all, new RegExp('does more in place of ' + n(weak)), n(good) + ' says the free agent does more elsewhere');
  console.log('✓ ' + n(good) + ' (+3, but +5 elsewhere) is not marked, and says where the free agent does more');
  assert.notStrictEqual(lab[n(level)].t, 'A free agent does more', n(level) + ': level with the bar');
  assert.match(lab[n(level)].all, /level with your bar/, n(level) + ' says the gain is only level with the bar');
  console.log('✓ ' + n(level) + ' (exactly +2, the bar) is not marked');
})().catch(e => { console.error(e); process.exit(1); });
