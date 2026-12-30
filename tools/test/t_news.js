/* eslint-env node */
// Player news (owner, 31 Dec 2026: "ensure it's not picking up the comment section"): only Basketball Monster's official updates (a status and
// a source) are kept, read signed out; users' comments never are, not even ones stored before. A lineup alert comes only from a player's newest
// update, for today's game. Yahoo's notes are read through the real request. A day nobody could read again is rebuilt only when nothing was
// left to change. Made-up players. Run: node tools/test/t_news.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom'); const w = new JSDOM('').window; global.DOMParser = w.DOMParser;
let st = {}, asked = [], page = ''; global.browser = { storage: { local: { get: async k => k == null ? Object.assign({}, st) : typeof k === 'string' ? { [k]: st[k] } : Object.fromEntries((Array.isArray(k) ? k : Object.keys(k)).map(x => [x, st[x]])), set: async o => { Object.assign(st, o); } } } };
global.fetch = async (u, o) => { asked.push([String(u), o]); return { ok: true, status: 200, url: String(u), text: async () => page }; };
global.window = global; require('../../firefox/names.js'); const m = require('../../firefox/sync.js'); const S = m.SYNC || global.SYNC || m;
const card = (id, name, status, why, game, age, o) => { o = o || {}; return `<div class="news-card news-card--test"><div><span><span class="corner"><svg></svg><span>${status}</span></span><div>${status} - Injury - ${why}</div></span></div><div>${o.nosrc ? '' : '<a href="https://example.com/x" aria-label="Source"><svg></svg></a>'}<span><span class="time-since-badge"><span class="time-since">${age}</span></span></span></div><a href="/playerInfo.aspx?i=${id}">${name}</a><div class="news-card-test-game">${game}</div><span class="news-card-test-body">${why}</span>${o.tag ? `<div class="news-card-tag"><span>${o.tag}</span></div>` : ''}</div>`; };
const comment = '<div class="row"><a href="playerinfo.aspx?i=1">Sam Alpha</a><span>2h</span><div>his diet has to be a cop-out answer, no way he cannot hire a chef in this city</div></div>';
(async () => {
  const now = Date.now(), nyD = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()), wd = i => new Date(Date.parse(nyD + 'T12:00:00Z') + i * 864e5).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const html = t => new w.DOMParser().parseFromString('<body>' + t + '</body>', 'text/html');
  const N = S.parseNews(html(card(1, 'Sam Alpha', 'Out', 'finger sprain', 'Wed vs WAS', '3m') + comment + card(2, 'Bo Beta', 'Playing', 'hamstring', 'Wed @ DET', '1.5h', { tag: 'Limited Minutes' }) + card(3, 'Cy Gamma', 'Out', 'a comment dressed as a card', '', '1h', { nosrc: 1 })), now);
  assert.deepStrictEqual(N.map(x => [x.bbm, x.name, x.status, x.detail, x.text, x.game]), [['1', 'Sam Alpha', 'OUT', 'finger sprain', '', 'Wed vs WAS'], ['2', 'Bo Beta', 'PLAYING', 'hamstring', 'Limited Minutes', 'Wed @ DET']]); assert.strictEqual(now - N[1].ts, 5400e3);
  console.log('✓ only updates with a status and a source are news; comments are not');
  // the sync's own read: signed out, stored comments dropped; then the alert
  const row = (name, slot, o) => Object.assign({ name, slot, inj: '', hasGame: true, locked: false, elig: ['PG', 'Util'] }, o); const run = async cards => { page = cards; asked = []; st = { alerted: {}, alerts: [], bbmnews: { ts: 1, items: [{ bbm: '1', name: 'Sam Alpha', status: '', text: 'a stored comment about his chef', ts: now - 1000 }] }, 'yr:1': { league: 'L', lid: '1', date: nyD, ts: now, rows: [row('Sam Alpha', 'PG'), row('Bo Beta', 'BN')] } }; return S.newsCheck({ maxAgeMin: 1 }); };
  let out = await run(card(1, 'Sam Alpha', 'Out', 'finger sprain', wd(0) + ' vs WAS', '3m')); assert.ok(asked.length && asked.every(a => a[1].credentials === 'omit')); assert.deepStrictEqual(st.bbmnews.items.map(x => x.official), [true]); assert.strictEqual(out.length, 1); assert.ok(/Sam Alpha is out \(finger sprain\)\. Start Bo Beta/.test(out[0].msg), out[0].msg);
  out = await run(card(1, 'Sam Alpha', 'Out', 'finger sprain', wd(1) + ' vs WAS', '3m')); assert.strictEqual(out.length, 0, 'out tomorrow is not an alert today');
  out = await run(card(1, 'Sam Alpha', 'Playing', 'finger sprain', wd(0) + ' vs WAS', '3m') + card(1, 'Sam Alpha', 'Out', 'finger sprain', wd(0) + ' vs WAS', '2h')); assert.strictEqual(out.length, 0, 'his newest update says he plays');
  console.log('✓ read signed out, old comments dropped, alerts only from the newest update for today');
  page = JSON.stringify({ content: '<ul><li class="noteitem first"><p><span class="playernote-new">Player Note</span> <strong class="date">Today, 6:00 am</strong></p><p>Sam Alpha is starting tonight.</p></li></ul>' });
  const Y = await S.yNotes({ rows: [{ pid: '7' }] }, null); assert.strictEqual(Y.bad, 0); assert.strictEqual(Y.by[7].text, 'Sam Alpha is starting tonight.'); console.log('✓ Yahoo\'s note comes through the real request');
  // rebuilt days
  const r = (name, slot, g) => ({ name, slot, hasGame: !!g, locked: false, game: g ? '7:00 pm vs BOS' : '' }), D = '2026-12-25', t = h => Date.parse(D + 'T00:00:00Z') + h * 36e5; const later = { '2026-12-26': { ts: t(60), final: true, rows: [r('A', 'BN'), r('B', 'PG')] } };
  const go = (rows, ts, L) => (S.settleDays(Object.assign({ [D]: { ts, rows } }, L || later))[D] || null); const good = [r('A', 'PG', 1), r('B', 'BN')];
  assert.deepStrictEqual([go(good, t(-16)).final, go(good, t(-16)).rebuilt], [true, true]); assert.strictEqual(go([r('A', 'BN', 1), r('B', 'PG')], t(-16)), null, 'someone with a game was benched: it could have changed'); assert.strictEqual(go([r('A', 'PG', 1), r('C', 'BN')], t(-16)), null, 'the roster changed');
  assert.strictEqual(go(good, t(-40)), null, 'too old a copy'); assert.strictEqual(go(good, t(-16), {}), null, 'no finished day after it'); assert.strictEqual(go(good, t(-16), { '2026-12-26': Object.assign({ rebuilt: true }, later['2026-12-26']) }), null, 'never from another rebuilt day'); console.log('✓ a missed day is rebuilt only when nothing was left to change');
  console.log('t_news: ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
