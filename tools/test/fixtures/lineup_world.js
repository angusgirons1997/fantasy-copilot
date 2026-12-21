// A pretend Yahoo with real Sixth Man code round it: yroster.js in any number of Yahoo tabs and autolu.js in the background, one shared
// browser store, and a clock 25 times faster. Yahoo keeps one lineup per league and day and takes the same form posts as the real one.
'use strict';
const fs = require('fs'), path = require('path'), { JSDOM } = require('jsdom'); const FF = path.join(__dirname, '..', '..', '..', 'firefox');
const NM = require(path.join(FF, 'names.js')) && (global.NAMES || require(path.join(FF, 'names.js'))); const J = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const src = f => fs.readFileSync(path.join(FF, f), 'utf8'), SPEED = 25, T0 = Date.now(), now = () => T0 + (Date.now() - T0) * SPEED;
class FDate extends Date { static now() { return now(); } } const later = (f, ms) => setTimeout(f, (ms || 0) / SPEED), sleep = ms => new Promise(z => later(z, ms));
const T = '2026-12-16', D2 = '2026-12-18', acts = ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'Util'];
const R = (name, slot, o) => Object.assign({ name, slot, pid: String(1000 + [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 1e6), elig: ['SF', 'Util', 'BN'], hasGame: true, locked: false, inj: '' }, o);
const lu = (...n) => ({ start: n.map(name => ({ name })) });
function world(o) { o = o || {}; const W = { ST: {}, notes: [], log: [], Y: {}, gets: 0, hook: {} }; const ls = [];
  const set = async x => { await sleep(5); const ch = {}; Object.entries(x).forEach(([k, v]) => { ch[k] = { oldValue: J(W.ST[k]), newValue: J(v) }; W.ST[k] = J(v); }); ls.slice().forEach(f => setTimeout(() => f(ch, 'local'), 0)); };
  const get = async k => { await sleep(5); return k == null ? J(W.ST) : J(Object.fromEntries([].concat(k).filter(x => W.ST[x] != null).map(x => [x, W.ST[x]]))); };
  const store = { get, set }; W.store = store;
  W.league = (lid, tid, rows) => { W.Y[lid] = { tid, days: { [T]: J(rows), [D2]: J(rows) }, empty: { [T]: [], [D2]: [] }, illegal: false }; W.ST['yr:' + lid] = { lid, tid, league: 'L' + lid, date: T, ts: 1, rows: J(rows) }; };
  const page = (lid, d) => { const y = W.Y[lid]; const row = r => `<tr><td><span class="pos-label" data-pos="${r.slot}"></span></td><td><div class="ysf-player-name"><a class="name" title="${r.name}" data-ys-playerid="${r.pid}">${r.name}</a> BOS - SF</div><span class="ysf-player-status">${r.inj}</span><div class="ysf-game-status">${r.hasGame ? '7:30 pm vs NY' : ''}</div></td><td>${r.locked ? '' : `<select name="${r.pid}">${[...new Set(r.elig.concat(r.slot))].map(e => `<option value="${e}">${e}</option>`).join('')}</select>`}</td></tr>`;
    return `<title>L${lid} - Me | x</title><form action="/nba/${lid}/${y.tid}/editroster"><input type="hidden" name="date" value="${d}"><table>${y.days[d].map(row).join('')}${y.empty[d].map(s => `<tr><td><span class="pos-label" data-pos="${s}"></span></td><td>(Empty)</td></tr>`).join('')}</table></form>`; };
  W.fetch = async (u, opt) => { await sleep(150); const m = String(u).match(/\/nba\/(\d+)\/(\d+)\/(team|editroster)/), lid = m[1]; const ans = h => ({ ok: true, status: 200, text: async () => h });
    if (m[3] === 'team') { W.gets++; const d = (String(u).match(/date=([\d-]+)/) || [])[1] || T; if (W.hook.get) await W.hook.get(lid, d); const h = page(lid, d); if (W.hook.got) await W.hook.got(lid, d); return ans(h); }
    const b = Object.fromEntries(new URLSearchParams(opt.body)), d = b.date; if (W.hook.post) await W.hook.post(lid, d); if (W.refuse) { W.log.push({ lid, d, refused: true }); return ans('<div class="Alert Alert-error"><div class="Message">Yahoo said no</div></div>'); }
    const y = W.Y[lid], was = y.days[d].filter(r => acts.includes(r.slot)).map(r => r.slot).concat(y.empty[d]); y.days[d].forEach(r => { if (!r.locked && b[r.pid]) r.slot = b[r.pid]; }); const left = was.slice(); y.days[d].forEach(r => { const i = left.indexOf(r.slot); if (i >= 0) left.splice(i, 1); }); y.empty[d] = left; W.log.push({ lid, d, st: W.starts(lid, d) }); if (W.hook.posted) await W.hook.posted(lid, d); return ans('<p>ok</p>'); };
  W.parse = require(path.join(FF, 'yroster.js')).parse; W.turn = require(path.join(FF, 'yroster.js')).turn; const doc = h => new JSDOM(h).window.document;
  W.read = (lid, d) => W.parse(doc(page(lid, d || T)));
  // a Yahoo tab; close() ends it at once, whatever it was doing
  W.tab = () => { let open = true; const guard = f => async (...a) => { if (!open) return new Promise(() => {}); const r = await f(...a); return open ? r : new Promise(() => {}); }; const mine = []; const dw = new JSDOM('<p>Yahoo</p>', { url: 'https://basketball.fantasysports.yahoo.com/nba' }).window;
    const b = { storage: { local: { get: guard(get), set: guard(set) }, onChanged: { addListener: f => { const g = (c, a) => open && f(c, a); ls.push(g); mine.push(g); } } } };
    new Function('browser', 'location', 'document', 'fetch', 'DOMParser', 'MutationObserver', 'URL', 'setTimeout', 'Date', 'module', 'globalThis', 'window', src('yroster.js'))(b, dw.location, dw.document, guard(W.fetch), dw.DOMParser, dw.MutationObserver, URL, (f, ms) => later(() => open && f(), ms), FDate, undefined, { NAMES: NM, browser: b }, dw);
    return { close: () => { open = false; mine.forEach(g => ls.splice(ls.indexOf(g), 1)); } }; };
  const tabs = new Map(); let tn = 0; const browser = { storage: { local: store }, windows: { getAll: async () => [{ id: 1 }], remove: async () => {} }, tabs: { create: async () => { const id = ++tn; await sleep(200); tabs.set(id, W.tab()); return { id }; }, remove: async id => { const t = tabs.get(id); if (t) t.close(); } } };
  W.move = false; const bg = { NAMES: NM, browser, NOTIFY: (i, a, b) => W.notes.push(a + ' | ' + b), YMOVE: { busy: () => W.move }, SYNC: { usToday: () => T, yTeam: async (lid, tid, l, d) => { W.gets++; await sleep(100); return Object.assign(W.read(lid, d), { ts: now() }); } } }; W.bg = bg;
  W.boot = () => { new Function('window', 'module', 'setTimeout', 'Date', src('autolu.js'))(bg, undefined, later, FDate); W.A = bg.AUTOLU; }; W.boot();
  const V = o.values || {}; W.bbm = (lid, a, b) => { W.ST['bx:' + lid] = { views: { ros: Object.fromEntries(Object.entries(V).map(([n, v], i) => [i, { n, lv: v }])) } }; W.ST['bbmlu:' + lid] = { ts: now(), days: { [T]: a, [D2]: b || a } }; };
  W.starts = (lid, d) => W.Y[lid].days[d || T].filter(r => acts.includes(r.slot)).map(r => r.name).sort().join();
  W.p = (lid, n, d) => W.Y[lid].days[d || T].find(r => r.name === n); W.mv = (lid, n, s, d) => { W.p(lid, n, d).slot = s; };
  W.drop = (lid, n, d) => { const y = W.Y[lid]; (d ? [d] : [T, D2]).forEach(x => { const r = y.days[x].find(q => q.name === n); y.days[x] = y.days[x].filter(q => q !== r); if (r && acts.includes(r.slot)) y.empty[x].push(r.slot); }); };
  W.add = (lid, r) => [T, D2].forEach(d => W.Y[lid].days[d].push(J(r)));
  // the sync's part: every day's lineup read again; then one automatic check
  W.sync = () => Object.entries(W.Y).forEach(([lid, y]) => { const row = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, inj: x.inj || '', elig: x.elig }); W.ST['ylu:' + lid] = Object.fromEntries([T, D2].map(d => { const r = W.read(lid, d); return [d, { ts: now(), rows: r.rows.map(row), empty: y.empty[d].slice() }]; })); });
  W.go = async () => { W.sync(); W.log.length = 0; W.notes.length = 0; return W.A.check(); };
  // the Set lineups button: the command season.js sends
  W.set = async (lid, names, days) => { await sleep(3); const id = now() | 0 || now(); const ts = Math.round(now()); const ds = (days || [T, D2]).map(d => ({ date: d, later: d > T, start: names, bench: W.Y[lid].days[d].map(r => r.name).filter(n => !names.includes(n)), il: [] }));
    await set({ yWeek: { id: ts, lid, lg: 'L' + lid, done: false, days: ds.map(d => d.date), results: [] }, yCmd: { cmd: 'week', lid, tid: W.Y[lid].tid, days: ds, ts } }); return ts; };
  W.done = async id => { for (let i = 0; i < 400; i++) { const w = W.ST.yWeek; if (w && w.id === id && w.done) return w; await sleep(250); } throw new Error('never finished: ' + JSON.stringify({ yWeek: W.ST.yWeek, yCmd: W.ST.yCmd && Object.assign({}, W.ST.yCmd, { days: undefined }), yLock: W.ST.yLock, yRun: W.ST.yRun, now: now(), posts: W.log.length })); };
  W.man = (lid, d) => ((W.ST['autolu:' + lid] || { days: {} }).days[d || T] || {}).man || null;
  return W; }
module.exports = { world, R, lu, T, D2, sleep, NM };
