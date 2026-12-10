// Owner, 10 Dec: an injury tag opens Basketball Monster's estimate (games out, return date), and the Build page shows your roster's value
// under the punt on screen. Run: node tools/test/t_injury_punt.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
(async () => {
  // the Inj cell as Basketball Monster serves it (layout seen live 10 Dec; made-up player)
  const w0 = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' }).window; w0.eval(fs.readFileSync(path.join(__dirname, '../../firefox/bbmx.js'), 'utf8')); const B = w0.eval('BBMX');
  const head = ['Name', 'Team', 'Pos', 'Inj', 'g', 'PuntV', 'LeagV', 'p/g', 'pV']; const tr = (id, inj) => `<tr><td><a href="playerinfo.aspx?i=${id}">Ann ${id}</a></td><td>CHI</td><td>SG</td><td>${inj}</td><td>50</td><td>0.10</td><td>0.20</td><td>10</td><td>0.3</td></tr>`;
  const t = B.parseTable(new w0.DOMParser().parseFromString(`<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${tr(1, '<span data-toggle="tooltip" title="Injured - knee (Injury) - Est. Return 01/22"><span>INJ 21g</span></span>')}${Array.from({ length: 22 }, (_, i) => tr(i + 2, '')).join('')}</tbody></table>`, 'text/html'));
  assert.ok(t.rows[0].inj === 'INJ 21g' && t.rows[0].injd === 'Injured - knee (Injury) - Est. Return 01/22' && t.rows[1].injd === '', JSON.stringify(t.rows)); console.log('✓ the injury cell keeps the games out and the return date');
  const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js'); const { at, store } = fakeLeague(); const V = store['bx:1'].views, ros = V.ros;
  const team = Object.values(store).find(v => v && v.rows && v.teamName); const mine = team.rows.map(r => Object.keys(ros).find(i => ros[i].n === r.name)).filter(Boolean); const [a, b, c] = mine;
  for (const v of [ros, V.rest || {}]) { if (v[a]) Object.assign(v[a], { inj: 'INJ 21g', injd: 'Injured - knee (Injury) - Est. Return 01/22' }); if (v[b]) Object.assign(v[b], { inj: 'OUT', injd: 'Out - ankle (Injury)|Missed Practice' }); if (v[c]) Object.assign(v[c], { inj: 'Q' }); }
  const out = {};
  const r = await render(store, { now: at, page: 'desk.html', after: async (w, settle) => { const S = w.SIXTH, lg = S.league(), M = S.modelFor(lg); const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
    const J = x => JSON.parse(JSON.stringify(x)); out.i = J([a, b, c].map(id => Object.fromEntries(S.injInfo(lg, M, id).rows))); out.cats = J(M.ctx.cats); out.P = [out.cats[0]];
    out.n = J(S.puntRoster(lg, M, []).rows); out.p = J(S.puntRoster(lg, M, out.P).rows); out.cv = J(Object.fromEntries(out.p.map(x => [x.id, M.P[x.id].ros.cv])));
    $('#dnav [data-dtab="tx"]').click(); await settle(400); $('#out [data-txsec="trades"]').click(); await settle(400); $('#out [data-stab="players"]').click(); await settle(300);
    const el = $('#out tr[data-dsel="tp"][aria-selected="false"] [data-injid]') || $('#out tr [data-injid]'); const sel = () => $('#out tr[data-dsel="tp"][aria-selected="true"]').dataset.dv; const before = sel(); el.click(); await settle(50);
    const box = $('#injpop'); out.pop = [!!box && !box.hidden, sel() === before]; w.document.body.click(); out.closed = box.hidden;
    $('#dnav [data-dtab="team"]').click(); await settle(400); $('#out [data-stab="build"]').click(); await settle(400); const chip = $('#out [data-tryp]'); if (chip) { chip.click(); await settle(300); } out.card = ($('#pvr') || $('#out')).textContent; out.rows = $$('#pvr tbody tr').length; } });
  assert.ok(!r.errors.length, r.errors.join('\n'));
  assert.ok(out.i[0]['Games out'] === 'About 21 games' && /22 Jan/.test(out.i[0]['Estimated return']), JSON.stringify(out.i[0]));
  assert.ok(out.i[1]['Games out'] === 'No estimate given' && out.i[1].Practice === 'Missed Practice' && out.i[2]['Games out'] === 'No estimate given', 'never a guess: ' + JSON.stringify(out.i.slice(1)));
  assert.deepStrictEqual([out.pop, out.closed], [[true, true], true], 'a press opens the details, not the row; a press elsewhere closes them'); console.log('✓ injury tags: games out, return date; no estimate is said plainly');
  assert.ok(out.p.length >= 5 && out.rows === out.p.length && /Preview: nothing has changed yet/.test(out.card), 'Build shows the roster: ' + out.rows + ' ' + (out.card || '').slice(0, 200));
  const kept = out.cats.filter(x => !out.P.includes(x)); out.p.forEach(x => { const cv = out.cv[x.id] || {}; if (kept.every(k => Number.isFinite(cv[k]))) assert.ok(Math.abs(x.v1 - kept.reduce((s, k) => s + cv[k], 0) / kept.length) < 1e-9, x.n); else assert.strictEqual(x.v1, null, 'a missing category = no number'); });
  assert.ok(out.n.every(x => x.d === 0), 'no punt changes nothing'); console.log('✓ Build: your roster’s value under the punt = the average of Basketball Monster’s category values kept');
})().catch(e => { console.error(e); process.exit(1); });
