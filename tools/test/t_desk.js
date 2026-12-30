// The desktop dashboard's owner asks of 8 Dec, on the made-up league: the slate's day picker, the player card's periods (Basketball
// Monster's Player Rankings for 7, 14 and 21 days and the season), more free agents on Pickups, the player search on Build a trade,
// and the Stitch Your players and Finder pages. Run: node tools/test/t_desk.js
'use strict';
const assert = require('assert');
(async () => { const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
  const { at, store } = fakeLeague(); const ros = store['bx:1'].views.ros; const ids = Object.keys(ros); const want = ros[ids[1]].n;
  // Player Rankings periods for everyone: games grow with the period, values differ so the switch shows
  const per = (g, k) => Object.fromEntries(ids.map((id, i) => [id, { g, m: 30, rank: i + 1, st: { p: 10 + k, r: 5, a: 3, 3: 1, s: 1, b: 0.5, fgp: 0.5, fga: 10, ftp: 0.8, fta: 4, to: 2 }, cv: { p: k / 10, r: 0, a: 0, 3: 0, s: 0, b: 0, 'fg%': 0, 'ft%': 0, to: 0 } }]));
  store.bbmpast = { ts: Date.parse(at), l7: per(3, 1), l14: per(6, 2), l21: per(9, 3), season: per(15, 4) };
  store['yrk:1'] = { names: Object.fromEntries(ids.map((id, i) => ['y' + i, ros[id].n])), 7: { ts: Date.parse(at), by: Object.fromEntries(ids.map((id, i) => ['y' + i, i + 201])) }, 30: { ts: Date.parse(at), by: Object.fromEntries(ids.map((id, i) => ['y' + i, i + 301])) } };
  // every free agent scored: Analyze Add/Drop's answers for two free agents past Find Free Agents' lists, filed under one drop
  const F = store['bbmfa:1']; const listed = new Set(Object.values(F.by).flat().map(r => r.id)); const drop = Object.keys(F.by).slice(-1)[0];
  const rostered = new Set(store['lgscan:1'].teams.flatMap(t => t.players)); const extra = ids.filter(id => !listed.has(id) && !rostered.has(ros[id].n) && ros[id].g > 0).slice(0, 2);
  store['bbmfaX:1'] = { ts: Date.parse(at), tx: F.tx, drop, rows: extra.map((id, i) => ({ id, d: 0.04 - i * 0.05, after: 0.6, v: true, period: { mode: 'ros' } })) };
  const T = s => String(s || '').replace(/\s+/g, ' '); const out = {};
  const r = await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
    $('#dnav [data-dtab="week"]').click(); await settle(400);
    const slate = () => T(($$('#out section').find(x => /slate/.test(x.textContent)) || {}).textContent);
    out.s0 = slate(); const nx = $('#out [data-slate]:not([disabled])[aria-label="Day after"]'); if (nx) { nx.click(); await settle(300); out.s1 = slate(); }
    $('#out [data-slate]:not([disabled])[aria-label="Day before"]').click(); await settle(300); const pc = $('#out [data-pc]'); if (pc) { pc.click(); await settle(200); out.tabs = $$('#dsheet [data-cw]').map(b => b.dataset.cw);
      const b = $('#dsheet [data-cw="l21"]'); if (b) { b.click(); await settle(100); out.l21 = T($('#dsheet').textContent); } $('#dsheet [data-pcclose]:not(.dback)').click(); }
    $('#dnav [data-dtab="tx"]').click(); await settle(400); out.navs = $$('#dnav [data-dtab]').map(b => b.dataset.dtab); out.fa = $$('#out tr[data-dsel="fa"]').length; out.sorted = $$('#out [data-fasort]').map(b => b.dataset.fasort); out.lists = $$('#out table').length;
    out.gms = {}; for (const h of ['7', 'ros']) { const b = $('#out [data-hz="' + h + '"]'); if (b) { b.click(); await settle(300); } const tr = $('#out tr[data-dsel="fa"]'); out.gms[h] = tr ? +tr.children[3].textContent : null; }
    out.extra = extra.map(id => { const tr = $('#out tr[data-dsel="fa"][data-dv="' + id + '"]'); return tr ? T(tr.textContent) : null; });
    $('#out [data-txsec="trades"]').click(); await settle(400); out.rk = {}; for (const h of ['7', '21', 'ros']) { $('#out [data-tpz="' + h + '"]').click(); await settle(300); $('#out [data-stab="players"]').click(); await settle(200); const tr = $('#out tr[data-dsel="tp"]'); out.rk[h] = [$$('#out table thead th').slice(1, 3).map(x => x.textContent).join('|'), tr.dataset.dv, tr.children[1].textContent, tr.children[2].textContent]; }
    out.ranges = $$('#out [data-tpz]').map(b => b.dataset.tpz); $('#out [data-stab="players"]').click(); await settle(400); out.players = T($('#out').textContent);
    $('#out [data-stab="finder"]').click(); await settle(400); out.finder = T($('#out').textContent);
    $('#out [data-stab="create"]').click(); await settle(400); const q = $('#ctq');
    if (q) { q.value = want.split(' ')[1].slice(0, 4); q.dispatchEvent(new w.Event('input', { bubbles: true })); await settle(50); out.hits = T($('#ctqlist').textContent);
      const o = [...$$('#ctqlist [data-ctq]')].find(x => x.dataset.ctq === ids[1]); if (o) { o.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); await settle(400); }
      const tk = $('#out [data-ctid="' + ids[1] + '"]'); out.picked = tk && tk.getAttribute('aria-pressed'); }
    const all = []; for (const t of ['lgpage', 'week', 'team', 'season']) { $('#dnav [data-dtab="' + t + '"]').click(); await settle(400); all.push(T($('#out').innerHTML.replace(/<[^>]+>/g, ' '))); if (t === 'team') { out.bio = T(($('#dbio') || {}).textContent); out.bioTabs = $$('#dbio [data-cw]').length; } }
    out.tm = all[2]; out.lg = all[0]; out.wk = all[1]; out.sea = all[3]; out.long = [out.players, out.finder].concat(all).join(' ').match(/\d+\.\d{4,}/g);
    $('#setBtn').click(); await settle(300); out.set = T($('#setPane').textContent); } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(/(Tonight|Tomorrow|day)’s slate/.test(out.s0), 'slate title: ' + out.s0.slice(0, 120));
  if (out.s1) assert.ok(/’s slate/.test(out.s1) && out.s1 !== out.s0, 'the day after shows another day');
  console.log('✓ Matchup: the slate steps through the days ("Tonight’s", "Tomorrow’s", a weekday)');
  assert.deepStrictEqual(out.tabs, ['ros', 'l7', 'l14', 'l21', 'season'], 'card periods: ' + JSON.stringify(out.tabs));
  assert.ok(/last 21 days/.test(out.l21) && /Games9/.test(out.l21.replace(/\s/g, '')), 'the 21 days tab shows its own games: ' + (out.l21 || '').slice(0, 300));
  console.log('✓ Player card: Projection, 7, 14, 21 days and Season, each with its own numbers');
  assert.ok(out.fa >= 1, 'free agents listed');
  assert.ok(extra.length === 2 && out.extra.every(t => t && !/Not scored/.test(t) && /\+4|−1|-1/.test(t)), 'free agents past Find Free Agents are scored: ' + JSON.stringify(out.extra));
  assert.ok(out.gms['7'] >= 0 && out.gms.ros > out.gms['7'], 'games column follows the range: ' + JSON.stringify(out.gms));
  console.log('✓ Pickups: the games column counts the range picked (' + out.gms['7'] + ' in 7 days, ' + out.gms.ros + ' rest of season)');
  console.log('✓ Pickups: free agents past Find Free Agents’ lists carry Analyze Add/Drop’s number, not "Not scored"'); console.log('✓ Pickups: ' + out.fa + ' free agents');
  assert.ok(out.navs.join() === 'lgpage,week,team,tx,season' && out.lists === 1 && out.sorted.length === 7, 'Transactions in the bar, one free agent list: ' + JSON.stringify([out.navs, out.lists, out.sorted]));
  for (const [h, hd, base] of [['7', 'Yahoo7 days|BBM7 days', 201], ['21', 'Yahoo30 days|BBM21 days', 301]]) { const [a, id, y, b] = out.rk[h], i = ids.indexOf(id); assert.deepStrictEqual([a, y, b], [hd, '#' + (i + base), '#' + (i + 1)], h + ' days ranks'); }
  assert.strictEqual(out.rk.ros[0], 'Yahooseason|BBMprojected'); console.log('✓ ranks beside the names follow the range: last 7, 14, 21 days (Yahoo 30), season and projection');
  assert.deepStrictEqual(out.ranges, ['7', '14', '21', 'po', 'ros'], 'trades have the free agent ranges'); console.log('✓ Transactions: one section, one free agent list, the same time ranges for trades');
  const near = [out.players, out.finder, out.lg, out.wk, out.tm, out.sea].map(x => (x.match(/.{0,90}\d+\.\d{4,}.{0,30}/) || [])[0]).filter(Boolean);
  assert.deepStrictEqual(near, [], 'no raw decimals'); console.log('✓ no raw decimals on any page');
  assert.ok(/Standings.*matchups.*League movement.*League settings/.test(out.lg) && !/League pulse/.test(out.wk) && !/League activity/.test(out.sea), 'League, Matchup and Season sections');
  assert.ok(out.bioTabs === 5 && /Games this week/.test(out.bio) && /BBM rank/.test(out.bio), 'Roster player details: ' + out.bio.slice(0, 200)); console.log('✓ League, Matchup and Season sections; Roster shows the player card’s details');
  assert.ok(/Display.*What gets suggested.*Notifications.*Accounts.*Help/.test(out.set) && !/Your build/.test(out.set), 'Settings: ' + out.set.slice(0, 300)); console.log('✓ Settings: display, suggestions, notifications, accounts, help');
  assert.ok(/Your players · Trade & waiver scan/.test(out.players) && /Best *swap/.test(out.players) && /Free agents better than him/.test(out.players), 'Your players: ' + out.players.slice(0, 300));
  console.log('✓ Your players: the list, reads and best swaps, and the picked player’s panel');
  assert.ok(/Trade Finder ·/.test(out.finder) && /Passes filters/.test(out.finder), 'Finder: ' + out.finder.slice(0, 300)); console.log('✓ Finder: tiers and the picked deal');
  assert.ok(out.hits && out.hits.includes(want), 'search finds ' + want + ': ' + out.hits); assert.strictEqual(out.picked, 'true', 'picked player ticked on his team');
  console.log('✓ Build a trade: search finds a player and opens his team with him ticked');
})().catch(e => { console.error(e); process.exit(1); });
