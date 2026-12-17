// Automatic lineups (owner, 17 Dec 2026, after Jayson Tatum sat on the bench with 36 points): the background sets your Yahoo lineup by
// itself, with no Sixth Man window open. The only roster change it ever makes is who starts; never an add, a drop or an injured-list move.
//
// Who starts is the Roster page's own rule (resolveDay in season.js; t_autolu checks they agree): Basketball Monster's lineup for the
// day, nobody Yahoo has out today, and a spot left free goes to the best healthy player on the bench by Basketball Monster's
// rest-of-season value. A day Basketball Monster hasn't given keeps your Yahoo starters, with only an out player replaced.
//
// A lineup you change yourself on Yahoo stands: from then on only a player ruled out is replaced that day, until someone who was out when
// you changed it is cleared.
(function (root) {
  const NM = root.NAMES || require('./names.js'); const nk = NM.key;
  const HARD = /^(O|OUT|INJ|SUSP|NA|OFS)$/i, DOUBT = /^(GTD|DTD|Q|D)$/i;
  const tag = r => String((r && r.inj) || '').trim().split(/\s/)[0].toUpperCase(); const isOut = r => HARD.test(tag(r));
  const isAct = s => !!s && s !== 'BN' && !/^IL/.test(s), isIL = s => /^IL/.test(s || '');
  // as many as fit, first come first placed: a later player never pushes an earlier one out, only into another spot he's eligible for
  function fit(slots, cands) { const m = new Array(slots.length).fill(-1), list = [];
    const tryP = (i, seen) => { for (let j = 0; j < slots.length; j++) { if (seen[j] || !list[i].elig.includes(slots[j])) continue; seen[j] = true; if (m[j] < 0 || tryP(m[j], seen)) { m[j] = i; return true; } } return false; };
    cands.forEach(r => { list.push(r); if (!tryP(list.length - 1, new Array(slots.length).fill(false))) list.pop(); }); return list; }

  // one day: rows and empty spots as Yahoo has them, lu = Basketball Monster's lineup for the day ({ start } or null), lv(name) = its
  // rest-of-season value. later = a day after today (an out tag is about today). keep = your own change: only an out player is replaced.
  function decide(rows, empty, lu, lv, o) {
    o = o || {}; const given = lu && !lu.bad && (lu.start || []).length ? lu.start : null; const inBBM = r => !!(given && NM.pick(given, r.name));
    const out = r => isOut(r) && !(o.later && inBBM(r));
    const G = (rows || []).filter(r => r.hasGame && !isIL(r.slot)), locked = (rows || []).filter(r => r.locked && isAct(r.slot));
    const none = { start: [], bench: [], in: [], out: [] }; if (!G.length) return none;
    const free = G.filter(r => !r.locked), now = free.filter(r => isAct(r.slot)); const val = r => { const v = lv(r.name); return v == null ? -99 : v; };
    const by = (a, b) => val(b) - val(a), slots = (rows || []).filter(r => isAct(r.slot) && !r.locked).map(r => r.slot).concat(o.keep ? [] : (empty || []).filter(isAct));
    const base = free.filter(r => !out(r) && (o.keep || !given ? isAct(r.slot) : inBBM(r))).sort(by);
    const rest = free.filter(r => !out(r) && !base.includes(r)).sort((a, b) => (DOUBT.test(tag(a)) - DOUBT.test(tag(b))) || (o.keep ? inBBM(b) - inBBM(a) : 0) || by(a, b));
    let pick = fit(slots, base.concat(rest)); if (o.keep) { const room = base.length + now.filter(out).length; const fill = pick.filter(r => !base.includes(r)); pick = pick.filter(r => base.includes(r)).concat(fill.slice(0, Math.max(0, room - base.length))); }
    // an out player nobody can replace stays where he is: benching him gains nothing and would read as a change for nothing
    const nIn = pick.filter(r => !isAct(r.slot)), nOut = now.filter(r => !pick.includes(r)); if (!nIn.length && nOut.every(out)) return Object.assign(none, { start: locked.concat(now).map(r => r.name) });
    return { start: locked.filter(r => r.hasGame).concat(pick).map(r => r.name), bench: free.filter(r => !pick.includes(r)).map(r => r.name), in: nIn.map(r => r.name), out: nOut.map(r => r.name) }; }

  // ---- has the lineup been changed by you since the last look? ----
  const sigOf = rows => (rows || []).filter(r => r.hasGame && isAct(r.slot)).map(r => nk(r.name)).sort().join('|'), teamOf = rows => (rows || []).map(r => nk(r.name)).sort().join('|');
  // prev = what was kept for the day ({ sig, team, man }); ours = Sixth Man set it since (the button, or this). man = { out: [names out then] }
  function track(prev, rows, ours, want) { const sig = sigOf(rows), team = teamOf(rows); let man = (prev && prev.man) || null;
    if (ours || (prev && prev.team !== team)) man = null; else if (prev && prev.sig !== sig) man = { out: rows.filter(isOut).map(r => r.name) };
    if (man && !want.in.length && !want.out.length) man = null; // what you set is what it would set: nothing to protect
    if (man && man.out.some(n => { const r = rows.find(x => x.name === n); return r && !isOut(r) && want.in.includes(n); })) man = null; // a player out then is cleared now
    return Object.assign({}, prev, { sig, team, man }); }

  if (typeof module !== 'undefined' && module.exports) module.exports = { decide, track, sigOf };
  if (!root.browser || !root.SYNC) { root.AUTOLU = { decide, track, sigOf }; return; }
  const L = root.browser.storage.local, wait = ms => new Promise(z => setTimeout(z, ms));
  const on = u => !(u && u.autolu === false);
  const row = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });

  // send the days to Yahoo the way the Set lineups button does: a signed-in Yahoo page does it (one is opened in the background when none is)
  async function send(y, days) { const id = Date.now();
    await L.set({ yWeek: { id, lid: y.lid, lg: y.league, done: false, days: days.map(d => d.date), results: [], retry: true, auto: true }, yCmd: { cmd: 'week', lid: y.lid, tid: y.tid, days, ts: id } });
    await wait(2500); let tab = null, win = null; const c0 = (await L.get('yCmd')).yCmd;
    if (c0 && c0.ts === id && !c0.done) { const url = `https://basketball.fantasysports.yahoo.com/nba/${y.lid}/${y.tid}/team`;
      try { const w = (await root.browser.windows.getAll({ windowTypes: ['normal'] }))[0]; if (w) tab = await root.browser.tabs.create({ url, active: false, windowId: w.id }); else win = await root.browser.windows.create({ url, state: 'minimized' }); } catch (e) { /* reported below */ } }
    const t0 = Date.now(); let w = null, c = null;
    for (;;) { await wait(1000); const s = await L.get(['yWeek', 'yCmd']); w = s.yWeek; c = s.yCmd; if (!w || w.id !== id || w.done) break; if (Date.now() - t0 > (c && c.done ? 4 * 60e3 : 25e3)) break; }
    try { if (tab) await root.browser.tabs.remove(tab.id); if (win) await root.browser.windows.remove(win.id); } catch (e) { /* closed already */ }
    if (!w || w.id !== id) return { id, results: [], err: 'another lineup change started' };
    if (!w.done) { const err = c && c.done ? 'Yahoo stopped responding part-way' : 'could not open your Yahoo team page'; await L.set({ yWeek: Object.assign({}, w, { done: true, err: err + '.' }) }); return { id, results: w.results || [], err }; }
    return { id, results: w.results || [], err: w.err || null }; }

  const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  const dayW = (d, t) => d === t ? 'today' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' });
  const say = (d, t) => `${dayW(d.date, t).replace(/^./, c => c.toUpperCase())}: ${d.in.length ? list(d.in) + ' in' : ''}${d.in.length && d.out.length ? ', ' : ''}${d.out.length ? list(d.out) + ' out' : ''}`;

  async function league(lid) {
    const k = 'autolu:' + lid, all = await L.get(['yr:' + lid, 'ylu:' + lid, 'bbmlu:' + lid, 'bx:' + lid, k, 'yWeek']); let y = all['yr:' + lid]; if (!y || !y.rows || !y.tid) return null;
    const t = root.SYNC.usToday(), st = all[k] || { days: {}, log: [] }, seen = Object.assign({}, st.days); let ylu = Object.assign({}, all['ylu:' + lid]); const tagsWere = y.rows.filter(isOut).map(r => r.name).sort().join('|');
    // today, read again just before deciding, while one of today's games can still change (the other days come from the sync, and are read again before anything is sent)
    const td = ylu[t]; if (!td || td.rows.some(r => r.hasGame && !r.locked) || Date.now() - td.ts > 6 * 3600e3) { const f = await root.SYNC.yTeam(lid, y.tid, 'Yahoo lineup before tip-off'); if (!f) return null;
      y = Object.assign({}, y, f); ylu = Object.assign({}, (await L.get('ylu:' + lid))['ylu:' + lid]); if (f.date) ylu[f.date] = { ts: Date.now(), rows: f.rows.map(row), empty: f.empty || [] }; await L.set({ ['yr:' + lid]: y, ['ylu:' + lid]: ylu }); }
    const tagged = y.rows.filter(isOut).map(r => r.name).sort().join('|') !== tagsWere;
    const lu = all['bbmlu:' + lid], fresh = lu && lu.days && Date.now() - lu.ts < 24 * 3600e3 ? lu.days : {}; const ros = Object.values(((all['bx:' + lid] || {}).views || {}).ros || {}).map(p => ({ name: p.n, lv: p.lv })), lv = n => (NM.pick(ros, n) || {}).lv;
    const W = all.yWeek && all.yWeek.lid === lid ? all.yWeek : null; const todo = [];
    Object.keys(ylu).filter(d => d >= t && ylu[d] && ylu[d].rows).sort().forEach(d => { const later = d > t, e = ylu[d], b = fresh[d] || null, prev = seen[d];
      const ours = !!(W && prev && W.id > prev.ts && (W.days || []).includes(d)); let want = decide(e.rows, e.empty, b, lv, { later });
      const now = track(prev, e.rows, ours, want); if (now.man) want = decide(e.rows, e.empty, b, lv, { later, keep: true }); seen[d] = Object.assign(now, { ts: Date.now() });
      if (later && (!b || b.bad)) return; if (!want.in.length && !want.out.length) return;
      // the same change already sent and Yahoo still shows the old lineup: again only after a while, longer each time
      const sg = want.start.map(nk).sort().join('|'), f = now.sent && now.sent.sg === sg ? now.sent : null; if (f && Date.now() - f.ts < Math.min(60, 5 * Math.pow(2, f.n - 1)) * 60e3) return;
      now.sent = { sg, n: f ? f.n + 1 : 1, ts: Date.now(), said: f ? f.said : false }; todo.push(Object.assign({ date: d, later, il: [] }, want)); });
    Object.keys(seen).forEach(d => { if (d < t) delete seen[d]; });
    const S0 = { days: seen, log: st.log || [], checked: Date.now() }; await L.set({ [k]: S0 }); if (!todo.length) return { tagged };
    // Yahoo refuses every lineup change while the roster is over its limit: the Roster page says what to do; here it's said once a day
    if (y.illegal) { if (S0.illegal !== t) { S0.illegal = t; await L.set({ [k]: S0 }); root.NOTIFY('autolu|' + lid + '|illegal', y.league + ': lineup not set', 'Yahoo refuses lineup changes until your roster is back under its limit. Open Sixth Man, Roster.'); } return { tagged }; }
    const R = await send(y, todo.map(d => ({ date: d.date, later: d.later, start: d.start, bench: d.bench, il: [] })));
    const okd = d => R.results.some(r => r.date === d.date && r.ok), good = todo.filter(okd), bad = todo.filter(d => !okd(d)); const a2 = (await L.get('ylu:' + lid))['ylu:' + lid] || {};
    good.forEach(d => { const e = a2[d.date], x = S0.days[d.date]; if (!e) return; Object.assign(x, { sig: sigOf(e.rows), team: teamOf(e.rows), ts: Date.now() });
      if (!d.in.some(n => { const r = NM.pick(e.rows, n); return !r || !isAct(r.slot); })) delete x.sent; }); // done: the same change may be needed again later
    const tell = bad.filter(d => !S0.days[d.date].sent.said); bad.forEach(d => { S0.days[d.date].sent.said = true; });
    S0.log = S0.log.concat(todo.map(d => ({ ts: Date.now(), date: d.date, in: d.in, out: d.out, ok: okd(d), msg: okd(d) ? '' : (R.results.find(r => r.date === d.date) || {}).msg || R.err || '' }))).slice(-60); await L.set({ [k]: S0 });
    if (good.some(d => d.date === t)) { const f = await root.SYNC.yTeam(lid, y.tid, 'Yahoo lineup after setting').catch(() => null); if (f) await L.set({ ['yr:' + lid]: Object.assign({}, y, f) }); } // the pages and the alerts read this copy
    if (good.length) root.NOTIFY('autolu|' + lid + '|' + R.id, y.league + ': lineup set', good.map(d => say(d, t)).join('. ') + '.');
    if (tell.length) root.NOTIFY('autolu|' + lid + '|failed', y.league + ': lineup NOT set', tell.map(d => say(d, t)).join('. ') + '. ' + ((R.results.find(r => !r.ok) || {}).msg || R.err || 'Yahoo did not take it') + '. It tries again; or press Set lineups on Roster.');
    return { tagged, set: good.length, failed: bad.length }; }

  let busy = null;
  // every 5 minutes and after each sync (bg.js). Resolves { tagged } when an out tag changed, so Basketball Monster's lineup is read again
  function check() { if (busy) return busy; busy = (async () => { const o = await L.get(['uiprefs', 'yWeek']); if (!on(o.uiprefs)) return { off: true };
    if (o.yWeek && !o.yWeek.done && Date.now() - o.yWeek.id < 15 * 60e3) return { waiting: true }; // the button is at work
    if (root.YMOVE && root.YMOVE.busy()) return { waiting: true }; // a roster move is under way
    const keys = Object.keys(await L.get(null)).filter(k => k.startsWith('yr:')), res = { tagged: false };
    for (const k of keys) { try { const r = await league(k.slice(3)); if (r && r.tagged) res.tagged = true; } catch (e) { console.error('automatic lineups', k, e); } }
    return res; })().finally(() => { busy = null; }); return busy; }
  root.AUTOLU = { decide, track, sigOf, check, on };
})(typeof window !== 'undefined' ? window : globalThis);
