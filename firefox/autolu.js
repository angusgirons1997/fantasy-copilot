// Automatic lineups (owner, 17 Dec 2026, after Jayson Tatum sat on the bench with 36 points): the background sets your Yahoo lineup by
// itself, with no Sixth Man window open. The only roster change it ever makes is who starts; never an add, a drop or an injured-list move.
//
// Who starts is the Roster page's own rule (resolveDay in season.js; t_autolu checks they agree): Basketball Monster's lineup for the
// day, nobody Yahoo has out today, and a spot left free goes to the best healthy player on the bench by Basketball Monster's
// rest-of-season value. A day Basketball Monster hasn't given keeps your Yahoo starters, with only an out player replaced.
//
// A lineup you change yourself on Yahoo stands (owner, 19 Dec): a starter you put in keeps his spot until you press Set lineups, his injury
// status gets worse, he can't legally start, or he leaves your roster. Who else joins or leaves your bench changes nothing. Until then only a
// player ruled out is replaced, a spot left by someone who went is filled, and someone who was out when you changed it comes back once cleared.
(function (root) {
  const NM = root.NAMES || require('./names.js'); const nk = NM.key;
  const HARD = /^(O|OUT|INJ|SUSP|NA|OFS)$/i, DOUBT = /^(GTD|DTD|Q|D)$/i;
  const tag = r => String((r && r.inj) || '').trim().split(/\s/)[0].toUpperCase(); const isOut = r => HARD.test(tag(r));
  const isAct = s => !!s && s !== 'BN' && !/^IL/.test(s), isIL = s => /^IL/.test(s || '');
  const idOf = r => String(r.pid || nk(r.name)), sev = t => HARD.test(t) ? 2 : DOUBT.test(t) ? 1 : 0;
  // as many as fit, first come first placed: a later player never pushes an earlier one out, only into another spot he's eligible for
  function fit(slots, cands) { const m = new Array(slots.length).fill(-1), list = [];
    const tryP = (i, seen) => { for (let j = 0; j < slots.length; j++) { if (seen[j] || !list[i].elig.includes(slots[j])) continue; seen[j] = true; if (m[j] < 0 || tryP(m[j], seen)) { m[j] = i; return true; } } return false; };
    cands.forEach(r => { list.push(r); if (!tryP(list.length - 1, new Array(slots.length).fill(false))) list.pop(); }); return list; }

  // one day: rows and empty spots as Yahoo has them, lu = Basketball Monster's lineup for the day ({ start } or null), lv(name) = its
  // rest-of-season value. later = a day after today (an out tag is about today). keep = your own change ({ prot: ids
  // you started, back: ids cleared since, gap: spots you left empty }; true = replace out players only).
  function decide(rows, empty, lu, lv, o) {
    o = o || {}; const given = lu && !lu.bad && (lu.start || []).length ? lu.start : null; const inBBM = r => !!(given && NM.pick(given, r.name));
    const out = r => isOut(r) && !(o.later && inBBM(r));
    const G = (rows || []).filter(r => r.hasGame && !isIL(r.slot)), locked = (rows || []).filter(r => r.locked && isAct(r.slot));
    const none = { start: [], bench: [], in: [], out: [] }; if (!G.length) return none;
    const free = G.filter(r => !r.locked), now = free.filter(r => isAct(r.slot)); const val = r => { const v = lv(r.name); return v == null ? -99 : v; };
    const by = (a, b) => val(b) - val(a), open = (empty || []).filter(isAct);
    const KP = o.keep === true ? { gap: open.length } : o.keep || null, has = (l, r) => !!KP && (l || []).includes(idOf(r)) ? 1 : 0, extra = KP ? Math.max(0, open.length - KP.gap) : 0;
    const slots = (rows || []).filter(r => isAct(r.slot) && !r.locked).map(r => r.slot).concat(KP && !extra ? [] : open);
    const base = free.filter(r => !out(r) && (KP || !given ? isAct(r.slot) || has(KP && KP.back, r) : inBBM(r))).sort((a, b) => (KP ? has(KP.prot, b) - has(KP.prot, a) || has(KP.back, b) - has(KP.back, a) : 0) || by(a, b));
    const rest = free.filter(r => !out(r) && !base.includes(r)).sort((a, b) => (DOUBT.test(tag(a)) - DOUBT.test(tag(b))) || (o.keep ? inBBM(b) - inBBM(a) : 0) || by(a, b));
    let pick = fit(slots, base.concat(rest)); if (KP) pick = pick.slice(0, now.length + extra); // yours first, then replacements: never more than started before, plus spots left by someone who went
    // an out player nobody can replace stays where he is: benching him gains nothing and would read as a change for nothing
    const nIn = pick.filter(r => !isAct(r.slot)), nOut = now.filter(r => !pick.includes(r)); if (!nIn.length && nOut.every(out)) return Object.assign(none, { start: locked.concat(now).map(r => r.name) });
    return { start: locked.filter(r => r.hasGame).concat(pick).map(r => r.name), bench: free.filter(r => !pick.includes(r)).map(r => r.name), in: nIn.map(r => r.name), out: nOut.map(r => r.name) }; }

  // the same facts the Roster page decides on (22 Dec: one rule). A day's Yahoo lineup read before your newest roster read takes its injury tags and
  // injured-list spots, and a player no longer on your roster is gone, leaving his spot free (actualFor in season.js)
  function current(y, e) { if (!y || !y.rows || (y.ts || 0) <= (e.ts || 0)) return { rows: e.rows, empty: e.empty || [] }; const empty = (e.empty || []).slice(), rows = [];
    e.rows.forEach(r => { const c = NM.pick(y.rows, r.name), il = c && isIL(c.slot); if ((!c || il) && isAct(r.slot)) empty.push(r.slot); if (c) rows.push(Object.assign({}, r, { inj: c.inj || '', slot: il ? c.slot : isIL(r.slot) ? 'BN' : r.slot })); });
    return { rows, empty }; }
  // Basketball Monster's starters by Yahoo's names: a player spelt differently on each site goes through the saved id map (bbmName(Yahoo id))
  function joined(lu, rows, bbmName) { if (!lu || !lu.start) return lu; return Object.assign({}, lu, { start: lu.start.map(s => { if (NM.pick(rows, s.name)) return s; const r = rows.find(x => { const n = bbmName(x.pid); return n && NM.same(n, s.name); }); return r ? Object.assign({}, s, { name: r.name }) : s; }) }); }

  // this week's lineup for Matchup Monster (owner, 28 Dec): every day Yahoo's lineup was read for, by the rule above, so its totals and chances never
  // wait for the page to be opened (the page's own copy, plan:<league>, was days old and left whole players out). A day you changed yourself keeps your players.
  // Yahoo copies one day's lineup over every later day after an add or a drop (seen 28 Dec, both leagues). A later day whose starters sit in exactly
  // the spots of the day before is that copy, never your choice (it was kept as yours, so nobody set those days again)
  function copied(ylu, d, t) { if (!(d > t)) return false; const p = ylu[new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10)]; if (!p || !p.rows || !ylu[d] || !ylu[d].rows) return false;
    const k = e => e.rows.filter(r => isAct(r.slot)).map(r => idOf(r) + ':' + r.slot).sort().join(); return k(p) !== '' && k(p) === k(ylu[d]); }
  function weekPlan(all, lid, t) { const y = all['yr:' + lid], ylu = all['ylu:' + lid] || {}; if (!y || !y.rows) return null; const lu = all['bbmlu:' + lid], fresh = lu && lu.days && Date.now() - lu.ts < 24 * 3600e3 ? lu.days : {};
    const R0 = ((all['bx:' + lid] || {}).views || {}).ros || {}, idm = all.idmap || {}, bbmName = pid => (R0[idm[pid]] || {}).n || null; const ros = Object.values(R0).map(p => ({ name: p.n, lv: p.lv })), lv = n => { const p = NM.pick(ros, n); if (p) return p.lv; const r = NM.pick(y.rows, n); return r && (R0[idm[r.pid]] || {}).lv; };
    const kept = ((all['autolu:' + lid] || {}).days) || {}; const days = Object.keys(ylu).filter(d => d >= t && ylu[d] && ylu[d].rows).sort().map(d => { const e = current(y, ylu[d]); const nm = r => bbmName(r.pid) || r.name; const G = e.rows.filter(r => r.hasGame); let start;
      if (kept[d] && kept[d].man && !copied(ylu, d, t)) start = G.filter(r => isAct(r.slot)); else { const w = decide(e.rows, e.empty, joined(fresh[d] || null, e.rows, bbmName), lv, { later: d > t }); start = G.filter(r => w.start.includes(r.name) && !(isOut(r) && d === t)); }
      return { date: d, start: start.map(nm), bench: G.filter(r => !start.includes(r)).map(nm) }; });
    return days.length ? { ts: Date.now(), me: null, days } : null; }

  // ---- has the lineup been changed by you since the last look? ----
  // where each player is, by Yahoo id: A starts, B benched (both with a game that day), I injured list, N no game
  const mapOf = rows => Object.fromEntries((rows || []).map(r => [idOf(r), isIL(r.slot) ? 'I' : !r.hasGame ? 'N' : isAct(r.slot) ? 'A' : 'B']));
  const actKey = rows => (rows || []).every(r => r.pid) ? (rows || []).filter(r => r.hasGame && isAct(r.slot)).map(r => String(r.pid)).sort().join() : null;
  // prev = what was kept for the day ({ map, man, ts }); runs = lineup commands that reached Yahoo for this day since (yroster.js, `lurun:`:
  // { auto, ok, pre, act: ids starting before and after }), so only what changed outside them is yours; want = what it would set with nothing of yours.
  // man = { in: { id: his tag then } starters you put in, solo: players you benched with nobody in their place, off: all you benched,
  // tags: everyone's tag then, gap: starting spots you left empty }
  function track(prev, rows, runs, want, empty) { rows = rows || []; const map = mapOf(rows), open = (empty || []).filter(isAct).length, byId = new Map(rows.map(r => [idOf(r), r])), tagsNow = () => Object.fromEntries(rows.filter(tag).map(r => [idOf(r), tag(r)]));
    if (!prev) return { map, man: null };
    // kept by 9.16.0 or earlier: names only
    const old = !prev.map && prev.sig != null, was0 = old ? Object.fromEntries(rows.map(r => [idOf(r), prev.sig.split('|').includes(nk(r.name)) ? 'A' : (prev.team || '').split('|').includes(nk(r.name)) ? 'B' : undefined])) : prev.map || {};
    let man = prev.man ? JSON.parse(JSON.stringify(prev.man)) : null;
    if (man && !man.in) man = { in: Object.fromEntries(rows.filter(r => map[idOf(r)] === 'A').map(r => [idOf(r), tag(r)])), solo: {}, off: {}, tags: Object.fromEntries((man.out || []).map(n => rows.find(r => r.name === n)).filter(Boolean).map(r => [idOf(r), 'O'])), gap: open };
    const yours = (from, to) => { const ids = Object.keys(map).filter(i => to[i] && from[i] !== to[i]); const ins = ids.filter(i => to[i] === 'A' && from[i] !== 'N'), offs = ids.filter(i => to[i] === 'B' && from[i] === 'A'); if (!ins.length && !offs.length) return;
      man = man || { in: {}, solo: {}, off: {} }; const gone = Object.keys(from).filter(i => from[i] === 'A' && (!map[i] || map[i] === 'I')).length;
      offs.forEach(i => { delete man.in[i]; man.off[i] = 1; if (!ins.length) man.solo[i] = 1; }); ins.forEach(i => { man.in[i] = tag(byId.get(i)); delete man.off[i]; delete man.solo[i]; }); man.tags = tagsNow(); man.gap = Math.max(0, open - gone); };
    const after = (m, act) => Object.assign({}, m, Object.fromEntries(Object.keys(map).filter(i => map[i] === 'A' || map[i] === 'B').map(i => [i, act.includes(i) ? 'A' : 'B'])));
    let at = was0; (runs || []).forEach(x => { const pre = after(at, x.pre || []), post = after(at, x.act || []); yours(Object.assign({}, pre, at), pre); if (!x.auto && x.ok === true) man = null;
      at = x.ok == null && same(pre, map) ? pre : post; }); // sent but never seen to arrive: whichever Yahoo now shows
    yours(at, map);
    if (man) { const spots = rows.filter(r => isAct(r.slot)).map(r => r.slot).concat((empty || []).filter(isAct));
      Object.keys(man.in).forEach(i => { const r = byId.get(i); if (!r || map[i] !== 'A' || sev(tag(r)) > sev(man.in[i]) || (!r.locked && (r.elig || []).length && !spots.some(s => r.elig.includes(s)))) delete man.in[i]; });
      Object.keys(man.solo).forEach(i => { if (map[i] !== 'B') delete man.solo[i]; });
      const then = man.tags || {}, up = r => want.in.includes(r.name) && map[idOf(r)] === 'B' && sev(tag(r)) < sev(then[idOf(r)] || '');
      if (rows.some(r => man.off[idOf(r)] && up(r))) man = null; // the player you benched is cleared
      else if (!Object.keys(man.in).length && !Object.keys(man.solo).length) man = null;
      else man.back = rows.filter(r => up(r) && sev(then[idOf(r)]) === 2).map(idOf); } // someone else who was out then is cleared: he comes in, your starters stay
    return { map, man }; }
  const same = (a, b) => Object.keys(b).every(i => !['A', 'B'].includes(b[i]) || a[i] === b[i]);
  const keepOf = man => ({ prot: Object.keys(man.in), back: man.back || [], gap: man.gap || 0 });

  if (typeof module !== 'undefined' && module.exports) module.exports = { decide, current, joined, track, keepOf, actKey, copied };
  if (!root.browser || !root.SYNC) { root.AUTOLU = { decide, track, keepOf, actKey, weekPlan }; return; }
  const L = root.browser.storage.local, wait = ms => new Promise(z => setTimeout(z, ms));
  const on = u => !(u && u.autolu === false);
  const row = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });

  // send the days to Yahoo the way the Set lineups button does: a signed-in Yahoo page does it (one is opened in the background when none is)
  async function send(y, days) { const id = Date.now();
    // the button or a roster move may have started since this check began: they go first
    const b4 = (await L.get('yWeek')).yWeek; if ((b4 && !b4.done && Date.now() - b4.id < 15 * 60e3) || (root.YMOVE && root.YMOVE.busy())) return { id, results: [], over: true };
    await L.set({ yWeek: { id, lid: y.lid, lg: y.league, done: false, days: days.map(d => d.date), results: [], retry: true, auto: true }, yCmd: { cmd: 'week', lid: y.lid, tid: y.tid, days, ts: id, auto: true } });
    await wait(2500); let tab = null, win = null; const c0 = (await L.get('yCmd')).yCmd;
    if (c0 && c0.ts === id && !c0.done) { const url = `https://basketball.fantasysports.yahoo.com/nba/${y.lid}/${y.tid}/team`;
      try { const w = root.DESKWIN ? await root.DESKWIN.other() : (await root.browser.windows.getAll({ windowTypes: ['normal'] }))[0]; if (w) tab = await root.browser.tabs.create({ url, active: false, windowId: w.id }); else win = await root.browser.windows.create({ url, state: 'minimized' }); } catch (e) { /* reported below */ } }
    const t0 = Date.now(); let w = null, c = null;
    for (;;) { await wait(1000); const s = await L.get(['yWeek', 'yCmd']); w = s.yWeek; c = s.yCmd; if (!w || w.id !== id || w.done) break; if (Date.now() - t0 > (c && c.done ? 4 * 60e3 : 25e3)) break; }
    // Set lineups pressed meanwhile: this run stops, and the tab stays open until that one is done (it may be the one doing it)
    const over = !!w && w.id !== id; if (over && (tab || win)) { const t1 = Date.now(); while (Date.now() - t1 < 4 * 60e3) { const x = (await L.get('yWeek')).yWeek; if (!x || x.done) break; await wait(1000); } }
    try { if (tab) await root.browser.tabs.remove(tab.id); if (win) await root.browser.windows.remove(win.id); } catch (e) { /* closed already */ }
    if (!w || w.id !== id) return { id, results: [], over: true };
    if (!w.done) { const err = c && c.done ? 'Yahoo stopped responding part-way' : 'could not open your Yahoo team page'; await L.set({ yWeek: Object.assign({}, w, { done: true, err: err + '.' }) }); return { id, results: w.results || [], err }; }
    return { id, results: w.results || [], err: w.err || null }; }

  const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  const dayW = (d, t) => d === t ? 'today' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' });
  const say = (d, t) => `${dayW(d.date, t).replace(/^./, c => c.toUpperCase())}: ${d.in.length ? list(d.in) + ' in' : ''}${d.in.length && d.out.length ? ', ' : ''}${d.out.length ? list(d.out) + ' out' : ''}`;

  async function league(lid) {
    const k = 'autolu:' + lid, all = await L.get(['yr:' + lid, 'ylu:' + lid, 'bbmlu:' + lid, 'bx:' + lid, 'idmap', k]); let y = all['yr:' + lid]; if (!y || !y.rows || !y.tid) return null;
    const t = root.SYNC.usToday(), st = all[k] || { days: {}, log: [] }, seen = Object.assign({}, st.days); let ylu = Object.assign({}, all['ylu:' + lid]); const tagsWere = y.rows.filter(isOut).map(r => r.name).sort().join('|');
    // today, read again just before deciding, while one of today's games can still change (the other days come from the sync, and are read again before anything is sent)
    const td = ylu[t]; if (!td || td.rows.some(r => r.hasGame && !r.locked) || Date.now() - td.ts > 6 * 3600e3) { const f = await root.SYNC.yTeam(lid, y.tid, 'Yahoo lineup before tip-off'); if (!f) return null;
      y = Object.assign({}, y, f); ylu = Object.assign({}, (await L.get('ylu:' + lid))['ylu:' + lid]); if (f.date) ylu[f.date] = { ts: Date.now(), rows: f.rows.map(row), empty: f.empty || [] }; await L.set({ ['yr:' + lid]: y, ['ylu:' + lid]: ylu }); }
    const tagged = y.rows.filter(isOut).map(r => r.name).sort().join('|') !== tagsWere;
    const lu = all['bbmlu:' + lid], fresh = lu && lu.days && Date.now() - lu.ts < 24 * 3600e3 ? lu.days : {}; const R0 = ((all['bx:' + lid] || {}).views || {}).ros || {}, idm = all.idmap || {}, bbmName = pid => (R0[idm[pid]] || {}).n || null; const ros = Object.values(R0).map(p => ({ name: p.n, lv: p.lv })), lv = n => { const p = NM.pick(ros, n); if (p) return p.lv; const r = NM.pick(y.rows, n); return r && (R0[idm[r.pid]] || {}).lv; };
    const ran = (await L.get('lurun:' + lid))['lurun:' + lid] || {}; const todo = [];
    Object.keys(ylu).filter(d => d >= t && ylu[d] && ylu[d].rows).sort().forEach(d => { const later = d > t, e = Object.assign({}, ylu[d], current(y, ylu[d])), b = joined(fresh[d] || null, e.rows, bbmName), prev = seen[d];
      const runs = prev ? (ran[d] || []).filter(x => x.ts > prev.ts) : []; if (runs.some(x => x.ok == null && x.ts > e.ts)) return; // sent, and Yahoo not read again since: wait for that
      let want = decide(e.rows, e.empty, b, lv, { later }); const now = track(copied(ylu, d, t) ? null : prev, e.rows, runs, want, e.empty); if (now.man) want = decide(e.rows, e.empty, b, lv, { later, keep: keepOf(now.man) });
      if (prev && prev.sent) now.sent = prev.sent; seen[d] = Object.assign(now, { ts: Date.now() });
      if (later && (!b || b.bad)) return; if (!want.in.length && !want.out.length) return;
      // the same change already sent and Yahoo still shows the old lineup: again only after a while, longer each time
      const sg = want.start.map(nk).sort().join('|'), f = now.sent && now.sent.sg === sg ? now.sent : null; if (f && Date.now() - f.ts < Math.min(60, 5 * Math.pow(2, f.n - 1)) * 60e3) return;
      now.sent = { sg, n: f ? f.n + 1 : 1, ts: Date.now(), said: f ? f.said : false }; todo.push(Object.assign({ date: d, later, il: [], was: actKey(e.rows) }, want)); });
    Object.keys(seen).forEach(d => { if (d < t) delete seen[d]; });
    const S0 = { days: seen, log: st.log || [], checked: Date.now() }; await L.set({ [k]: S0 }); if (!todo.length) return { tagged };
    // Yahoo refuses every lineup change while the roster is over its limit: the Roster page says what to do; here it's said once a day
    if (y.illegal) { if (S0.illegal !== t) { S0.illegal = t; await L.set({ [k]: S0 }); root.NOTIFY('autolu|' + lid + '|illegal', y.league + ': lineup not set', 'Yahoo refuses lineup changes until your roster is back under its limit. Open Sixth Man, Roster.'); } return { tagged }; }
    const R = await send(y, todo.map(d => ({ date: d.date, later: d.later, start: d.start, bench: d.bench, il: [], was: d.was })));
    const okd = d => R.results.some(r => r.date === d.date && r.ok), good = todo.filter(okd), off = d => R.over || R.results.some(r => r.date === d.date && r.moved), bad = todo.filter(d => !okd(d) && !off(d));
    todo.filter(d => !okd(d) && off(d)).forEach(d => { delete S0.days[d.date].sent; }); // you, the button or a move got there first: nothing failed, it looks again next time
    const a2 = (await L.get('ylu:' + lid))['ylu:' + lid] || {};
    good.forEach(d => { const e = a2[d.date], x = S0.days[d.date]; if (!e) return; Object.assign(x, { map: mapOf(e.rows), ts: Date.now() });
      if (!d.in.some(n => { const r = NM.pick(e.rows, n); return !r || !isAct(r.slot); })) delete x.sent; }); // done: the same change may be needed again later
    const tell = bad.filter(d => !S0.days[d.date].sent.said); bad.forEach(d => { S0.days[d.date].sent.said = true; });
    S0.log = S0.log.concat(good.concat(bad).map(d => ({ ts: Date.now(), date: d.date, in: d.in, out: d.out, ok: okd(d), msg: okd(d) ? '' : (R.results.find(r => r.date === d.date) || {}).msg || R.err || '' }))).slice(-60); await L.set({ [k]: S0 });
    if (good.some(d => d.date === t)) { const f = await root.SYNC.yTeam(lid, y.tid, 'Yahoo lineup after setting').catch(() => null); if (f) await L.set({ ['yr:' + lid]: Object.assign({}, y, f) }); } // the pages and the alerts read this copy
    if (good.length) root.NOTIFY('autolu|' + lid + '|' + R.id, y.league + ': lineup set', good.map(d => say(d, t)).join('. ') + '.');
    if (tell.length) root.NOTIFY('autolu|' + lid + '|failed', y.league + ': lineup NOT set', tell.map(d => say(d, t)).join('. ') + '. ' + ((R.results.find(r => !r.ok) || {}).msg || R.err || 'Yahoo did not take it') + '. It tries again; or press Set lineups on Roster.');
    return { tagged, set: good.length, failed: bad.length }; }

  let busy = null;
  // every 5 minutes and after each sync (bg.js). Resolves { tagged } when an out tag changed, so Basketball Monster's lineup is read again
  function check() { if (busy) return busy; busy = (async () => { const o = await L.get(['uiprefs', 'yWeek']); if (!on(o.uiprefs)) return { off: true };
    if (o.yWeek && !o.yWeek.done && Date.now() - o.yWeek.id < 15 * 60e3) return { waiting: true }; // the button is at work
    if (root.YMOVE && root.YMOVE.busy()) return { waiting: true }; // a roster move is under way
    // never a league Basketball Monster doesn't have (owner, 21 Dec: the practice league)
    const all0 = await L.get(null), bn = (all0.bbmLeagues || {}).names, keys = Object.keys(all0).filter(k => k.startsWith('yr:') && (!root.SYNC || !root.SYNC.onBbm || root.SYNC.onBbm((all0[k] || {}).league, bn))), res = { tagged: false };
    for (const k of keys) { try { const r = await league(k.slice(3)); if (r && r.tagged) res.tagged = true; } catch (e) { console.error('automatic lineups', k, e); } }
    return res; })().finally(() => { busy = null; }); return busy; }
  root.AUTOLU = { decide, track, keepOf, actKey, weekPlan, check, on };
})(typeof window !== 'undefined' ? window : globalThis);
