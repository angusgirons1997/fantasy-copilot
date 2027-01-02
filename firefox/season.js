// Season co-pilot panel: plans the week from Matchup Monster and carries the daily lineup to Yahoo.
if (!globalThis.browser && globalThis.chrome) globalThis.browser = chrome;
(function () {
  const DESK = document.body.classList.contains('desk'); // the desktop dashboard (desk.html): same data and logic, its own page drawing (desk.js)
  const E = window.SEASON; const K = E.key; const NAMES = window.NAMES; const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = x => x == null ? '–' : Math.round(x * 100) + '%';
  const usToday = window.SYNC.usToday; // today in New York (NBA days), one copy in sync.js
  const sur = n => { const w = String(n).split(' ').filter(x => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(x)); return w[w.length - 1] || n; };
  const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
  // plain words: NBA teams, lineup spots and how much a move helps (the panel shows no abbreviations)
  const TEAMN = window.STRAT ? window.STRAT.TEAMN : {};
  const teamN = c => TEAMN[String(c || '').trim().toUpperCase()] || c || '';
  const oppW = o => String(o || '').replace(/@\s?([A-Za-z]{2,4})\b/g, (a, c) => TEAMN[c.toUpperCase()] ? 'at ' + TEAMN[c.toUpperCase()] : a).replace(/\bvs\.?\s?([A-Za-z]{2,4})\b/g, (a, c) => TEAMN[c.toUpperCase()] ? 'vs ' + TEAMN[c.toUpperCase()] : a).replace(/^([A-Z]{2,4})$/, (a, c) => TEAMN[c] ? 'vs ' + TEAMN[c] : a);
  const SLOTN = { PG: 'Point guard', SG: 'Shooting guard', G: 'Guard', SF: 'Small forward', PF: 'Power forward', F: 'Forward', C: 'Centre', UTIL: 'Utility', BN: 'Bench', IL: 'Injured list', 'IL+': 'Injured list', NA: 'Not active' };
  const slotN = x => SLOTN[String(x || '').toUpperCase()] || (x === '–' ? '' : x || '');
  const lnm = (name, slot, opp) => `<span class="lnmw">${face(name, 36)}<span class="nm"><b>${esc(name)}</b><span class="sub">${esc([slotN(slot), oppW(opp)].filter(Boolean).join(' · '))}</span></span></span>`;
  // per-game projection for the pickup against the drop: the primitive numbers behind the call
  const statsVs = (add, drop) => { const M = modelFor(league()); if (!M) return ''; const a = M.P[M.find(add)], d = M.P[M.find(drop)]; if (!a || !a.ros || !a.ros.st) return '';
    const cats = M.ctx.cats; const v = (p, c) => { const st = p && p.ros && p.ros.st; if (!st) return '–'; if (c === 'fg%') return st.fga ? (st.fg / st.fga * 100).toFixed(1) : '–'; if (c === 'ft%') return st.fta ? (st.ft / st.fta * 100).toFixed(1) : '–'; return st[c] == null ? '–' : (+st[c]).toFixed(1); };
    const ab = { p: 'Points', 3: '3-pointers', r: 'Rebounds', a: 'Assists', s: 'Steals', b: 'Blocks', to: 'Turnovers', 'fg%': 'Field goal %', 'ft%': 'Free throw %', '2d': 'Double-doubles', fg: 'Field goals', ft: 'Free throws' };
    return `<table class="stt2 svs"><thead><tr><th>Per game, rest of season</th><th>${esc(sur(add))}</th><th>${esc(sur(drop))}</th></tr></thead><tbody>${cats.map(c => { const x = v(a, c), y = v(d, c); const better = x !== '–' && y !== '–' && (c === 'to' ? +x < +y : +x > +y);
      return `<tr><td>${ab[c] || esc(c)}</td><td class="${better ? 'plus' : ''}">${x}</td><td>${y}</td></tr>`; }).join('')}<tr><td>Games left</td><td>${a.ros.g != null ? a.ros.g : '–'}</td><td>${d && d.ros && d.ros.g != null ? d.ros.g : '–'}</td></tr></tbody></table>`; };
  // his team's games left this regular season, from the bundled NBA schedule
  const SCC = { NOP: 'NOR', NO: 'NOR', PHX: 'PHO', GS: 'GSW', SA: 'SAS', NY: 'NYK', UTAH: 'UTA', WSH: 'WAS', BRK: 'BKN', CHO: 'CHA' };
  const teamLeft = t => { const by = (ST.nbasched || window.NBA_SCHED || {}).by; if (!by || !t) return null; const u = String(t).toUpperCase(); const L = by[SCC[u] || u]; if (!L) return null; const d0 = usToday(); return L.filter(d => d >= d0).length; };
  // his team's games between two dates (inclusive), from the same schedule: the Pickups games column for 7, 14 and 21 days
  // Basketball Monster first: inside a week Matchup Monster has read (this week and next), a team's days are the days its players
  // have a game in that grid (team level, so full health; NBA Cup games included, which the shipped schedule lacks); other days
  // come from the schedule.
  const tcode = t => { const u = String(t || '').toUpperCase(); return SCC[u] || u; };
  function mmTeamDays(lg) { return memo('mmdays|' + lg + '|' + Object.keys(ST).filter(k => k.startsWith('mmw:' + lg + ':')).map(k => k + (ST[k] && ST[k].ts)).join(','), () => {
    const wk = []; Object.keys(ST).filter(k => k.startsWith('mmw:' + lg + ':')).forEach(k => { const m = ST[k]; if (!m || !m.players || !m.days) return; const by = {};
      m.players.forEach(p => { const t = tcode(p.team); if (!t) return; by[t] = by[t] || new Set(); (p.games || []).forEach((g, i) => { if (g && m.days[i]) by[t].add(m.days[i].date); }); });
      if (Object.keys(by).length >= 30) wk.push({ start: m.days[0].date, end: m.days[m.days.length - 1].date, by }); });
    return wk; }); }
  // his team's game days from..to (Matchup Monster's grid inside the weeks it has read, the NBA schedule elsewhere); null = no schedule
  const teamDays = (t, from, to, lg) => { const by = (ST.nbasched || window.NBA_SCHED || {}).by; if (!t) return null; const u = tcode(t); const L = by && by[u]; const W = lg ? mmTeamDays(lg) : [];
    if (!L && !W.length) return null; const inW = d => W.find(w => d >= w.start && d <= w.end); const out = new Set();
    W.forEach(w => (w.by[u] ? [...w.by[u]] : []).forEach(d => { if (d >= from && (!to || d <= to)) out.add(d); }));
    (L || []).forEach(d => { if (d >= from && (!to || d <= to) && !inW(d)) out.add(d); }); return out; };
  const teamGames = (t, from, to, lg) => { const s = teamDays(t, from, to, lg); return s ? s.size : null; };
  // recent games (owner, 22 Dec): Basketball Monster's own box score for each finished day (pjday:, read by the sync), newest first.
  // A day read without him while his team played = did not play; his team's game day not read yet = said so, never left out.
  const LOGC = ['g', 'p', '3', 'r', 'a', 's', 'b', 'fg', 'fga', 'ft', 'fta', 'to', 'min'];
  function gameLog(lg, name, team, n) { const today = usToday(); const read = Object.keys(ST).filter(k => k.startsWith('pjday:') && k.slice(6) < today).map(k => k.slice(6)).sort();
    if (!read.length) return null; const from = read[0]; const td = teamDays(team, from, addDayS(today, -1), lg) || new Set(); const days = [...new Set(read.concat([...td]))].sort().reverse(); const rows = [];
    // a run of missed games is one row ("Did not play · 4 games"), so an injured player's card still reaches his last games
    const miss = (d, why) => { const l = rows[rows.length - 1]; if (l && l.why === why) { l.n++; l.first = d; } else rows.push({ date: d, first: d, why, n: 1 }); };
    for (const d of days) { if (rows.filter(r => r.st).length + rows.filter(r => r.why).length >= (n || 10)) break; const by = (ST['pjday:' + d] || {}).by; const plays = td.has(d);
      if (!by) { if (plays) miss(d, 'Not read yet'); continue; }
      const k = by[name] ? name : Object.keys(by).find(x => window.NAMES.same(x, name)); const v = k && by[k];
      if (v) { const o = {}; LOGC.forEach((c, i) => { o[c] = v[i] == null ? null : +v[i]; }); o['fg%'] = o.fga ? o.fg / o.fga : null; o['ft%'] = o.fta ? o.ft / o.fta : null;
        o['2d'] = [o.p, o.r, o.a, o.s, o.b].filter(x => x >= 10).length >= 2 ? 1 : 0; rows.push({ date: d, st: o }); }
      else if (plays) miss(d, 'Did not play'); }
    return { rows, from }; }
  // upcoming games (owner, 28 Dec): his team's games from today. Opponent and home or away from Matchup Monster's grid (this week and next, any
  // teammate's row), his projected minutes from his own row; later dates from the NBA schedule, which has no opponents.
  function nextGames(lg, id, team, n) { const today = usToday(), u = tcode(team), opp = {}, min = {}, over = new Set();
    Object.keys(ST).filter(k => k.startsWith('mmw:' + lg + ':')).forEach(k => { const m = ST[k]; if (!m || !m.players || !m.days || m.days[m.days.length - 1].date < today) return;
      m.players.forEach(p => { if (tcode(p.team) !== u) return; (p.games || []).forEach((g, i) => { if (!g || !m.days[i]) return; const d = m.days[i].date; if (g.opp && (p.bbm === id || !opp[d])) opp[d] = g.opp; if (g.fin) over.add(d); if (p.bbm === id && g.min != null) min[d] = g.zero ? 0 : g.min; }); }); });
    const all = teamDays(team, today, null, lg); if (!all) return null;
    return [...all].filter(d => !over.has(d)).sort().slice(0, n || 10).map(d => ({ date: d, opp: opp[d] || null, min: min[d] == null ? null : min[d] })); }
  const fmtD = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  let ST = {};
  // league rules: read from each league's own Yahoo settings page (nothing about any particular league is built in).
  // Until that page has been read, only neutral defaults are used.
  const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  // the playoff dates: Yahoo's "ends <date>" and the number of playoff weeks
  function poDates(sp) { const m = String((sp && sp.poEndText) || '').match(/([A-Z][a-z]{2})\w*\.?\s+(\d{1,2})/); if (!m || MON[m[1]] == null || !(sp.poWeeks || []).length) return null;
    const t = usToday(); const y0 = +t.slice(0, 4), mo = MON[m[1]]; const yr = mo < 7 && +t.slice(5, 7) >= 8 ? y0 + 1 : y0; const end = yr + '-' + String(mo + 1).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
    const w = sp.poWeeks; return { start: addDay(end, -7 * w.length + 1), end, label: 'weeks ' + w[0] + (w.length > 1 ? '–' + w[w.length - 1] : '') }; }
  // late season, from Yahoo's settings: trades shut the day after Yahoo's trade end date ("March 4, 2027"); the season is over
  // the day after the playoffs end
  function seasonState(lg) { const y = yrFor(lg); const sp = (y && ST['ysetp:' + y.lid]) || {}; const t = usToday(); const pd = poDates(sp);
    const m = String(sp.tradeEnd || '').match(/([A-Z][a-z]{2})\w*\.?\s+(\d{1,2}),?\s+(\d{4})/); const dl = m && MON[m[1]] != null ? m[3] + '-' + String(MON[m[1]] + 1).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0') : null;
    return { tradesShut: !!dl && t > dl, tradeEnd: sp.tradeEnd, over: !!pd && t > pd.end, last: !!pd && t > addDay(pd.end, -7), poStart: pd && pd.start, poEnd: pd && pd.end }; }
  // your punt: set in Settings only. The first time, it starts from Basketball Monster's punt so nothing changes under you; after that BBM's punt settings are ignored
  function puntFor(lg) { const s = S(lg); if (Array.isArray(s.punt)) return s.punt;
    const y = yrFor(lg); const b = y && ST['bx:' + y.lid]; if (b && b.punt && !b.punt.unsure && b.punt.cats) { s.punt = b.punt.cats.slice(); s.puntCopied = Date.now(); browser.storage.local.set({ ['sset:' + lg]: s }); return s.punt; }
    return null; }
  function rulesFor(lg, y) { const base = { ilSlots: 0, waiverDays: 0, addLimit: 2 };
    const sp = y && ST['ysetp:' + y.lid]; if (sp) { if (sp.addLimit > 0) base.addLimit = sp.addLimit; if (sp.ilSlots > 0) base.ilSlots = sp.ilSlots; if (sp.waiverDays != null) base.waiverDays = sp.waiverDays; if (sp.poWeeks && sp.poWeeks.length) base.poWeeks = sp.poWeeks; const pd = poDates(sp); if (pd) base.playoffs = pd; if (sp.slots && sp.bench != null) base.spots = sp.slots.length + sp.bench; base.fromYahoo = true; }
    return base; }
  const txDate = r => { if (!r) return null; if (r.date) return r.date; const w = r.when; if (!w) return null; const m = w.match(/([A-Z][a-z]{2}) (\d{1,2})/); if (!m) return null; const mo = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3; if (mo < 0) return null; const t = usToday(); let yr = +t.slice(0, 4); if (mo > +t.slice(5, 7) - 1 + 1) yr--; return yr + '-' + String(mo + 1).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0'); };
  const S = lg => { const k = 'sset:' + lg; ST[k] = ST[k] || {}; return ST[k]; };
  const saveS = lg => { DV++; return browser.storage.local.set({ ['sset:' + lg]: S(lg) }); };
  function leaguesKnown() { const seen = {};
    Object.keys(ST).filter(k => k.startsWith('yr:') && ST[k] && ST[k].lid).map(k => ST[k]).forEach(y => { seen[y.lid] = { lid: y.lid, tid: y.tid, league: y.league }; });
    (ST.leagueList || []).forEach(l => { if (!seen[l.lid] && l.league) seen[l.lid] = { lid: l.lid, tid: l.tid, league: l.league }; });
    // never a league Basketball Monster doesn't have (owner, 21 Dec: the practice league)
    const bn = (ST.bbmLeagues || {}).names, ok = l => !window.SYNC || !window.SYNC.onBbm || window.SYNC.onBbm(l.league, bn);
    return Object.values(seen).filter(ok).sort((a, b) => a.league < b.league ? -1 : 1); }
  function league() { const ls = leaguesKnown(); if (ST.activeLeague && ls.some(l => l.league === ST.activeLeague)) return ST.activeLeague; const y = ST.yrLast && ST['yr:' + ST.yrLast]; if (y && y.league) return y.league; return ls[0] ? ls[0].league : ST.mmLast; }
  function weeks(lg) { return Object.keys(ST).filter(k => k.startsWith('mmw:' + lg + ':') && ST[k] && ST[k].start).map(k => ST[k]).sort((a, b) => a.start < b.start ? -1 : 1); }
  const addDay = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  function mmRaw() { const lg = league(); const ws = weeks(lg); const t = usToday(); const cover = ws.filter(w => w.start <= t && w.end >= t).sort((a, b) => b.ts - a.ts); return cover[0] || ws.find(w => w.end >= t) || ST['mm:' + lg] || ws[ws.length - 1]; }
  // when Matchup Monster couldn't be read for this week (no copy, or the copy is over a day old), the week is built from BBM's
  // rest-of-week projections, the NBA schedule and the Yahoo rosters instead, so the plan keeps working
  let synMemo = null;
  function mm() { const m = mmRaw(); const lg = league(); const t = usToday(); if (m && m.start <= t && m.end >= t && Date.now() - (m.ts || 0) < 24 * 3600e3) return m;
    try { const y = yrFor(lg); const l = leaguesKnown().find(x => x.league === lg); const bx = l && ST['bx:' + l.lid]; if (!y || !y.oppTid || !l || !bx || !bx.views || !bx.views.rest || !window.CTX || !window.CTX.weekModel) return m;
      const lv = ST['ylive:' + l.lid]; const dow = (new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7; const start = lv && lv.start && lv.start <= t && lv.end >= t ? lv.start : y.weekStart && y.weekStart <= t ? y.weekStart : addDay(t, -dow); const end = lv && lv.start === start && lv.end ? lv.end : y.weekEnd && y.weekStart === start ? y.weekEnd : addDay(start, 6);
      const key = [lg, t, start, y.ts, y.oppTid, JSON.stringify(bx.ts || {}), (ST['lgscan:' + l.lid] || {}).ts].join('|'); if (synMemo && synMemo.key === key) return synMemo.m;
      const cats = m && m.cats ? m.cats.filter(c => E.LBL[c]) : null; const M = window.CTX.model(ST, l.lid, { yr: y, obj: scoringOf(lg).mode, today: t, rules: rulesFor(lg, y), cats, weekEnd: end });
      const syn = M && window.CTX.weekModel(M, ST, y, { league: lg, me: y.teamName || (m && m.me) || 'You', cats: cats || M.ctx.cats }, { start, end, oppTid: y.oppTid, view: 'rest', today: t });
      // never a blank week (owner, 14 Dec): Matchup Monster's last good read of this same week stays the hero's source when the newest read failed
      if (syn) { syn.stale = m ? { start: m.start, ts: m.ts } : null; if (m && !m.synthetic && m.start <= t && m.end >= t && m.bbmWin && Object.keys(m.bbmWin).length) syn.lastGood = m; synMemo = { key, m: syn }; return syn; } } catch (e) { console.error(e); }
    return m; }
  function nextOf(m) { if (!m || !m.end) return null; const n = weeks(m.league).find(w => w.start === addDay(m.end, 1)); return n && n.players ? n : null; }
  function yrFor(lgName) { return Object.keys(ST).filter(k => k.startsWith('yr:')).map(k => ST[k]).filter(y => y && y.league && lgName && lgName.indexOf(y.league) === 0).sort((a, b) => b.ts - a.ts)[0]; }
  // your starting spots: the league's roster positions from Yahoo's settings page (an empty spot on the team page still counts),
  // else the filled spots plus any empty ones the team page shows
  function slotsFrom(y) { if (!y) return null; const sp = ST['ysetp:' + y.lid]; if (sp && sp.slots && sp.slots.length >= 5) return sp.slots.slice();
    return y.rows.filter(r => r.slot !== 'BN' && !/^IL/.test(r.slot)).map(r => r.slot).concat((y.empty || []).filter(x => x !== 'BN' && !/^IL/.test(x))); }

  // ---- move history from roster changes (backup when the Yahoo API isn't connected) ----
  function trackRoster(lg, src, keys, ts, weekStart) {
    const hk = 'hist:' + lg; const h = ST[hk] || { log: [] }; const prev = h[src]; let changed = false;
    if (prev && ts > prev.ts) {
      const P0 = new Set(prev.keys), N = new Set(keys); const adds = keys.filter(k => !P0.has(k)), drops = prev.keys.filter(k => !N.has(k));
      if (adds.length <= 4 && drops.length <= 4) { const d = usToday(); const dup = (t, k) => h.log.some(e => e.t === t && e.k === k && (Date.now() - e.ts) < 10 * 864e5);
        // last snapshot was before this week began: the move may have been made last week, so it isn't counted against this week
        const unsure = weekStart && new Date(prev.ts).toISOString().slice(0, 10) < weekStart;
        // a player who "comes back" right after a recorded drop was never really dropped (a page read missed him): undo, don't count an add
        const flick = k => { const i = h.log.findIndex(e => e.t === 'drop' && e.k === k && (Date.now() - e.ts) < 10 * 864e5); if (i < 0) return false; h.log.splice(i, 1); changed = true; return true; };
        adds.forEach(k => { if (flick(k)) return; if (!dup('add', k)) { h.log.push({ t: 'add', k, d, ts: Date.now(), unsure }); changed = true; } }); drops.forEach(k => { if (!dup('drop', k)) { h.log.push({ t: 'drop', k, d, ts: Date.now(), unsure }); changed = true; } }); }
    }
    // Yahoo roster is the truth: anyone on it now wasn't dropped (cleans up drops logged from incomplete page reads)
    if (src === 'y' && (!prev || ts >= prev.ts)) { const N = new Set(keys); const n0 = h.log.length; h.log = h.log.filter(e => !(e.t === 'drop' && N.has(e.k) && !h.log.some(a => a.t === 'add' && a.k === e.k && a.ts > e.ts))); if (h.log.length !== n0) changed = true; }
    if (!prev || ts > prev.ts) { h[src] = { keys, ts }; changed = true; }
    h.log = h.log.filter(e => Date.now() - e.ts < 30 * 864e5);
    if (changed) { ST[hk] = h; browser.storage.local.set({ [hk]: h }); }
    return h;
  }
  // adds used this week: Yahoo's own count (API) > league transactions (API) > roster changes the co-pilot saw
  function addsInfo(m, y, H, limit, spare) {
    const tx = y && ST['tx:' + y.lid]; const inWk = d => d && d >= m.start && d <= m.end;
    const mine = tx && tx.rows && y ? tx.rows.filter(r => String(r.tid) === String(y.tid)) : [];
    let used, src, done; const txOk = !!(tx && tx.rows && tx.src === 'page');
    if (txOk) done = mine.filter(r => inWk(txDate(r))).map(r => ({ t: r.add ? 'add' : 'drop', name: r.players[0] }));
    else done = H.log.filter(e => inWk(e.d) && !e.unsure).map(e => ({ t: e.t, k: e.k }));
    // Yahoo's own counter on your team page ("You have used 1 of your 2 player adds for this week") is the truth when it's this week's
    if (y && y.adds && (!y.date || inWk(y.date)) && Date.now() - y.ts < 12 * 3600e3) { used = y.adds.used; src = 'yahoo'; }
    else if (txOk) { used = done.filter(e => e.t === 'add').length; src = 'transactions';
      // pickups you've made since Yahoo's list was last read (seen on your roster) are added on top
      const inTx = new Set(done.filter(e => e.t === 'add').map(e => K(e.name))); used += H.log.filter(e => e.t === 'add' && !e.unsure && e.ts > tx.ts && inWk(e.d) && !inTx.has(e.k)).length; }
    else { used = H.log.filter(e => e.t === 'add' && inWk(e.d) && !e.unsure).length; src = 'seen'; }
    return { limit, used, spare, left: Math.max(0, limit - used - spare), src, done };
  }
  function addConstraint(A) {
    if (A.yahooLimit != null && A.used >= A.yahooLimit) return 'Yahoo weekly add limit reached';
    if (A.used >= A.limit && A.yahooLimit != null && A.limit < A.yahooLimit) return 'Your planning limit is reached';
    if (A.used >= A.limit) return 'No adds left under the current limit';
    return 'One add reserved for injuries';
  }
  function recentMoves(y, H) { const tx = y && ST['tx:' + y.lid]; const cut = addDay(usToday(), -14);
    if (tx && tx.rows && tx.src === 'page') { const mine = tx.rows.filter(r => String(r.tid) === String(y.tid) && (txDate(r) || '') >= cut); return { adds: mine.filter(r => r.add).map(r => r.players[0]), drops: mine.filter(r => r.drop).map(r => r.players[0]), dropAt: Object.fromEntries(mine.filter(r => r.drop).map(r => [K(r.players[0]), txDate(r)])) }; }
    const rec = t => H.log.filter(e => e.t === t && Date.now() - e.ts < 14 * 864e5).map(e => e.k); return { adds: rec('add'), drops: rec('drop'), dropAt: Object.fromEntries(H.log.filter(e => e.t === 'drop' && Date.now() - e.ts < 14 * 864e5).map(e => [K(e.k), new Date(e.ts).toISOString().slice(0, 10)])) }; }

  // next week: Matchup Monster's own week when it has one, else the same week built from BBM's Next Week projections
  // next week's opponent: from the sync, else from the Yahoo page you're on (a team-page date in a later week shows that week's
  // opponent in its matchup card; next week's matchup page shows both teams). Whatever is found is remembered.
  const thisWeekNo = y => { const lv = y && ST['ylive:' + y.lid]; return (lv && lv.week) || (y && y.src !== 'page' ? y.week : null) || null; };
  function ynextOf(y) {
    if (!y) return null; if (y.next && y.next.oppTid) return y.next; const m0 = mm(); const end = m0 && m0.end; const start = end ? addDay(end, 1) : null;
    const st = ST['ynext:' + y.lid]; if (st && (!end || st.start > end)) return st; if (!start) return st || null;
    let found = null;
    if (y.src === 'page' && y.date && y.date > end && y.date <= addDay(start, 6) && y.oppTid) found = { week: y.week || null, oppTid: String(y.oppTid), start, end: addDay(start, 6), from: 'team page' };
    const yp = ST.ypage; if (!found && yp && yp.kind === 'matchup' && yp.lid === y.lid && yp.teams && yp.teams.length === 2) { const wq = +((yp.url || '').match(/[?&]week=(\d+)/) || [])[1]; const tw = thisWeekNo(y);
      if (wq && tw && wq === tw + 1 && yp.teams.includes(String(y.tid))) found = { week: wq, oppTid: yp.teams.find(t => t !== String(y.tid)), start, end: addDay(start, 6), from: 'matchup page' }; }
    if (found) { found.ts = Date.now(); ST['ynext:' + y.lid] = found; browser.storage.local.set({ ['ynext:' + y.lid]: found }); return found; }
    return st || null; }
  function nextModel(m0) { const n = nextOf(m0); if (n) return n; const y = yrFor(m0.league); const wk = ynextOf(y); if (!wk || !window.CTX || !window.CTX.weekModel) return null;
    if (wk.start && m0.end && wk.start <= m0.end) return null; const M = modelFor(m0.league); if (!M) return null;
    try { return window.CTX.weekModel(M, ST, y, m0, wk); } catch (e) { console.error(e); return null; } }
  // how the league scores a week: 'cats' (Yahoo "Head-to-Head - Categories": every category won counts in the standings) or
  // 'win' (one win per week for taking the most categories). Read from the standings once a week has been played
  // (W+L+T per team is about the number of categories per week in a categories league, 1 in a one-win league), or set in Settings.
  function scoringOf(lg) { const s = S(lg); if (s.scoring === 'cats' || s.scoring === 'win') return { mode: s.scoring, src: 'set' };
    const y = yrFor(lg); const sp = y && ST['ysetp:' + y.lid]; if (sp && (sp.scoring === 'cats' || sp.scoring === 'win')) return { mode: sp.scoring, src: 'Yahoo settings' }; const sd = y && ST['ystand:' + y.lid]; if (sd && sd.teams && sd.teams.length) { const avg = sd.teams.reduce((t, x) => t + (x.w || 0) + (x.l || 0) + (x.t || 0), 0) / sd.teams.length;
      if (avg >= 2) return { mode: 'cats', src: 'standings' }; if (avg >= 0.5) return { mode: 'win', src: 'standings' }; }
    return { mode: 'cats', src: 'default' }; }
  // how many of their possible games managers actually play (final games played ÷ Yahoo's pre-week possible), from finished weeks
  function utilOf(lg) { let a = 0, b = 0; Object.keys(ST).filter(k => k.startsWith('track:' + lg + ':') && ST[k] && ST[k].final && ST[k].first).forEach(k => { const t = ST[k], F = t.final;
      [[t.first.oppPossible, F.opGames], [t.first.mePossible, F.meGames]].forEach(([pos, pl]) => { if (pos > 0 && pl && pl.played != null) { a += pl.played; b += pos; } }); });
    return b >= 30 ? Math.max(0.7, Math.min(1, a / b)) : 0.93; }
  function playoffWeek(lg, y) { const RL = rulesFor(lg, y); const wk = (RL.poWeeks || [])[0]; return wk || null; }
  function objFor(lg, y, isNext) { const sc = scoringOf(lg).mode; if (sc !== 'cats') return sc; const po = playoffWeek(lg, y); const tw = thisWeekNo(y); if (!po || !tw) return sc; return (tw + (isNext ? 1 : 0)) >= po ? 'win' : 'cats'; }
  // ---- availability: never recommend a player another team has. Three Yahoo sources, most direct last: every team's roster
  // (league scan), the transactions since that scan, and Yahoo's own roster status for each player the plan wants to add ----
  const yahooRosterClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  });
  function availabilityEvidence(y) {
    const taken = new Set();
    const me = String(y.tid), now = Date.now(), updated = new Map();
    const record = (name, owned, at) => {
      const key = K(name);
      if (owned) taken.add(key); else taken.delete(key);
      updated.set(key, at);
    };
    const scan = ST['lgscan:' + y.lid];
    const freshScan = scan && scan.teams && Number.isFinite(scan.ts) && now - scan.ts < 4 * 864e5;
    const complete = freshScan && scan.complete && Number.isFinite(scan.started) && scan.started <= scan.ts;
    // A scan takes multiple requests. Replay moves during it as well as after it.
    const scanTime = freshScan ? yahooRosterClock.format(complete ? scan.started : scan.ts) : '';
    const absentSince = complete ? scanTime : '';
    if (freshScan) {
      scan.teams.forEach(t => {
        const observed = Number.isFinite(t.observed) ? yahooRosterClock.format(t.observed) : scanTime;
        if (String(t.tid) !== me) (t.players || []).forEach(n => record(n, true, observed));
      });
    }
    const tx = ST['tx:' + y.lid];
    ((tx && tx.rows) || []).map(r => {
      const day = txDate(r), mins = r.mins || 0;
      const clock = String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
      return { r, at: day ? day + ' ' + clock : '' };
    }).filter(({ r, at }) => at && (at > scanTime || (complete && at === scanTime && r.add)) && String(r.tid) !== me && (r.add || r.drop))
      .sort((a, b) => a.at.localeCompare(b.at))
      .forEach(({ r, at }) => (r.players || []).forEach(n => {
        const seenAt = updated.get(K(n)) || '';
        if (at > seenAt || (r.add && at === seenAt)) record(n, !!r.add, at);
      }));

    return { taken, updated, absentSince };
  }
  const usableLookup = (v, name, evidence, hours) => {
    if (!v || !Number.isFinite(v.ts)) return false;
    const { updated, absentSince } = evidence;
    return Date.now() - v.ts < hours * 3600e3 && yahooRosterClock.format(v.ts) > (updated.get(K(name)) || absentSince);
  };
  function takenSet(y) {
    if (!y) return new Set();
    const evidence = availabilityEvidence(y);
    const out = evidence.taken;
    Object.entries(ST['yavail:' + y.lid] || {}).forEach(([name, v]) => {
      if (!v || !Number.isFinite(v.ts)) return;
      const taken = v.st === 'taken', free = v.st === 'FA' || v.st === 'W';
      if ((!taken && !free) || !usableLookup(v, name, evidence, taken ? 12 : 3)) return;
      if (taken) out.add(K(name)); else out.delete(K(name));
    });
    return out;
  }
  const availOf = (y, n) => {
    const v = y && (ST['yavail:' + y.lid] || {})[n];
    if (!v || !['taken', 'FA', 'W'].includes(v.st)) return null;
    const evidence = memo('availability|' + y.lid, () => availabilityEvidence(y));
    return usableLookup(v, n, evidence, v.st === 'taken' ? 12 : 1.5) ? v : null;
  };
  const availBusy = {};
  // ask Yahoo about the players the plan wants to add that haven't been checked lately (a few at a time; the panel re-plans when the answers land)
  function verifyAvail(y, names) { if (!y || !window.SYNC || !window.SYNC.yAvail) return; const need = [...new Set(names)].filter(n => !availOf(y, n) && !(availBusy[y.lid + '|' + n] > Date.now())).slice(0, 8); if (!need.length) return;
    need.forEach(n => availBusy[y.lid + '|' + n] = Date.now() + 10 * 60e3); window.SYNC.yAvail(y.lid, need).catch(e => console.error('co-pilot availability', e)); }
  // ---- speed: a plan or a player model is only rebuilt when the data behind it changed (DV counts data changes) ----
  let DV = 0; const MEMO = {}; const bucket = () => Math.floor(Date.now() / 600e3);
  const memo = (k, f) => { const key = k + '|' + DV + '|' + usToday() + '|' + bucket(); const c = MEMO[k]; if (c && c.key === key) return c.v; const v = f(); MEMO[k] = { key, v }; return v; };
  function compute(which) { return memo('plan|' + league() + '|' + (which || 'this'), () => computeRaw(which)); }
  // ---- self-check: every plan is checked against what Yahoo shows before you see it, and corrected where they disagree ----
  // (a pickup of someone already rostered, a drop of someone you no longer have, a starter Yahoo shows without a game, an empty
  // starting spot while someone with a game sits). Each fix is noted in Diagnostics; nothing is left for you to sort out.
  function selfCheck(p, y, isNext) { const fixes = []; if (!p || !y) { if (p) p.fixes = fixes; return; }
    const onRoster = new Set(y.rows.map(r => K(r.name))); const taken = takenSet(y); const slots = slotsFrom(y) || [];
    p.moves = p.moves.filter(x => { if (taken.has(K(x.add))) { fixes.push(x.add + ' is on another team: pickup removed'); return false; }
      if (onRoster.has(K(x.add))) { fixes.push(x.add + ' is already yours: pickup removed'); return false; }
      if (x.drop && !onRoster.has(K(x.drop)) && !p.moves.some(z => z !== x && K(z.add) === K(x.drop))) { fixes.push(x.drop + ' is no longer on your roster: that swap was removed'); return false; } return true; });
    p.moves.forEach(x => { if (x.alts) x.alts = x.alts.filter(a => !taken.has(K(a.add)) && !onRoster.has(K(a.add))); });
    if (!isNext) [p.nowDays, p.days].filter(Boolean).forEach((days, di) => days.forEach(d => { if (!d.open) return; const act = actualFor(y.lid, d.date); const seen = new Set();
      // no one twice, never both starting and benched, never more starters than spots
      d.start = d.start.filter(x => { const k = K(x.name); if (seen.has(k)) { fixes.push(x.name + ' listed twice on ' + d.date); return false; } seen.add(k); return true; });
      d.bench = d.bench.filter(x => !seen.has(K(x.name)));
      if (slots.length && d.start.length > slots.length) { fixes.push(d.date + ': more starters than spots, trimmed'); d.bench = d.start.slice(slots.length).map(x => Object.assign({}, x)).concat(d.bench); d.start = d.start.slice(0, slots.length); }
      if (di > 0) return; resolveDay(d, y, act, slots, p, fixes); }));
    p.fixes = [...new Set(fixes)]; if (p.fixes.length) { const k = 'selfcheck:' + y.lid; const prev = ST[k]; if (!prev || JSON.stringify(prev.fixes) !== JSON.stringify(p.fixes)) { ST[k] = { ts: Date.now(), fixes: p.fixes }; browser.storage.local.set({ [k]: ST[k] }); } } }
  // ---- Yahoo is the word on injuries and on each day's lineup ----
  // out (never starts, whatever Basketball Monster projects) and game-time decisions (start only into a spot no healthy player
  // with a game can fill). The status is Yahoo's tag on your team page, read from the newest of your roster and that day's page.
  const HARD_OUT = /^(O|OUT|INJ|SUSP|NA|OFS)$/i, DOUBTFUL = /^(GTD|DTD|Q|D)$/i;
  const tag = s => String(s || '').trim().split(/\s/)[0].toUpperCase();
  const sameName = (a, b) => NAMES.same(a, b);
  const rowIn = (rows, n) => NAMES.pick(rows, n); // the one name rule (names.js)
  // the injury tag shown on a player: Yahoo's whenever Yahoo lists him (no tag there = healthy, even if Basketball Monster's
  // status is older or different); Basketball Monster's only for a player Yahoo's roster doesn't show
  const injFor = (y, M, n) => { const r = y && y.rows && rowIn(y.rows, n); if (r) { const t = tag(r.inj); return HARD_OUT.test(t) || DOUBTFUL.test(t) || t === 'P' ? t : ''; }
    const id = M && M.find(n); const v = id && M.P[id] && M.P[id].inj; return v && /^(Q|D|GTD|O|OUT|DTD|P)\b/i.test(v) && !/^Off/i.test(v) ? v : ''; };
  const isStartSlot = s => !!s && s !== 'BN' && !/^IL/.test(s);
  // the most starters (in priority order) that fit the starting spots: each player only in a spot Yahoo lets him play. A player
  // locked in a spot (his game has started) keeps it. Returns { chosen, slotOf } with every chosen player matched to a spot.
  function fitStarters(slots, cands) { const chosen = []; let slotOf = {};
    const match = list => { const m = new Array(slots.length).fill(-1);
      const tryP = (i, seen) => { for (let j = 0; j < slots.length; j++) { if (seen[j] || !list[i].elig(slots[j])) continue; seen[j] = true; if (m[j] < 0 || tryP(m[j], seen)) { m[j] = i; return true; } } return false; };
      for (let i = 0; i < list.length; i++) if (!tryP(i, new Array(slots.length).fill(false))) return null;
      const out = {}; m.forEach((i, j) => { if (i >= 0) out[list[i].name] = slots[j]; }); return out; };
    cands.forEach(c => { if (chosen.length >= slots.length) return; const s = match(chosen.concat([c])); if (s) { chosen.push(c); slotOf = s; } });
    return { chosen, slotOf }; }
  // one open day of the plan, made to match Yahoo: nobody out starts, nobody Yahoo shows without a game starts, a game-time
  // decision only takes a spot nobody healthy can fill, every empty spot gets the best healthy player with a game, and a player
  // whose game has started stays where Yahoo has him. What's left on d.start is exactly what "Set lineups" sends to Yahoo.
  // Yahoo's out tag is about today. On a later day Basketball Monster's own lineup for that day decides: if it starts him, he starts (owner,
  // 17 Dec: a one-day "O" on 14 Dec benched Tatum on 16, 18 and 20 Dec too, and he stayed benched after he was cleared)
  const bbmStarts = (lid, date, n, alt) => { if (!(date > usToday())) return false; const lu = ST['bbmlu:' + lid], b = lu && lu.days && lu.days[date]; return !!(b && !b.bad && b.start && b.start.some(s => s.name === n || (alt && s.name === alt)) || (b && !b.bad && rowIn(b.start || [], n))); };
  function resolveDay(d, y, act, slots, p, fixes) {
    if (!slots.length || !y || !y.rows) return;
    const yInfo = !!(act && act.rows && act.rows.some(r => r.hasGame)); const dayRows = act && act.rows ? act.rows : null;
    const newer = act && act.ts > (y.ts || 0) ? act.rows : y.rows, older = newer === y.rows ? dayRows : y.rows;
    const alt = n => { const x = d.start.concat(d.bench).find(z => z.name === n); return x && x.bbmName; };
    const statusOf = n => { const r = rowIn(newer, n) || rowIn(older, n) || byId(newer, n) || byId(older, n); const t = tag(r && r.inj); return HARD_OUT.test(t) && bbmStarts(y.lid, d.date, n, alt(n)) ? '' : t; };
    // by name, else through the Yahoo id ↔ Basketball Monster id map the panel keeps (a name spelt differently on each site)
    const MI = modelFor(league()); const idm = ST.idmap || {};
    const byId = (rows, n) => MI ? (rows || []).find(r => { const id = idm[r.pid]; return id && MI.P[id] && sameName(MI.P[id].n, n); }) : null;
    const rowOf = n => rowIn(dayRows, n) || rowIn(y.rows, n) || byId(dayRows, n) || byId(y.rows, n);
    // a player only the id map joins goes by Yahoo's name from here on, so Set lineups finds him on Yahoo (22 Dec)
    const onY = x => { if (rowIn(dayRows, x.name) || rowIn(y.rows, x.name)) return x; const r = byId(dayRows, x.name) || byId(y.rows, x.name); return r ? Object.assign({}, x, { name: r.name, bbmName: x.name }) : x; }; d.start = d.start.map(onY); d.bench = d.bench.map(onY);
    const all = d.start.map(x => ({ x, was: 'start' })).concat(d.bench.map(x => ({ x, was: 'bench' })));
    // someone Yahoo shows playing that the plan doesn't know (no projection yet): a filler after the plan's own players
    if (yInfo) dayRows.filter(r => r.hasGame && !/^IL/.test(r.slot) && !all.some(a => sameName(a.x.name, r.name))).forEach(r => all.push({ x: { name: r.name, opp: (r.game || '').replace(/^\S+ \S+ /, ''), yahooOnly: true }, was: 'extra' }));
    // not on your Yahoo roster at all (Basketball Monster's copy still has a player you dropped): he can't be started
    const fresh = Date.now() - (y.ts || 0) < 6 * 3600e3;
    const info = all.map(a => { const r = rowOf(a.x.name); const st = statusOf(a.x.name); const gone = !r && a.was !== 'extra' && fresh; const noGame = !!(yInfo && r && !r.hasGame) || gone;
      const lockedIn = !!(r && r.locked && isStartSlot(r.slot)), lockedOut = !!(r && r.locked && !isStartSlot(r.slot)), ilY = !!(r && /^IL/.test(r.slot));
      // Yahoo shows him healthy, off the injured list and playing that day: that beats Basketball Monster calling him out
      const yPlays = !!(yInfo && fresh && r && r.hasGame && !ilY && !HARD_OUT.test(st));
      const kind = lockedIn ? 'locked' : ((a.x.zero && !yPlays) || noGame || HARD_OUT.test(st) || lockedOut || ilY) ? 'out' : a.x.protect ? 'protect' : DOUBTFUL.test(st) ? 'doubt' : 'ok';
      const el = r && r.elig && r.elig.length ? r.elig.filter(e => isStartSlot(e)) : null;
      return Object.assign(a, { r, st, noGame, gone, ilY, yPlays, kind, name: a.x.name, elig: lockedIn ? (s => s === r.slot) : el ? (s => el.includes(s)) : (s => s === a.x.slot || s === 'Util') }); });
    // the plan's starters are Basketball Monster's (or Yahoo's on a day it hasn't given): kept unless out, locked players stay where they
    // are. A spot they leave free (one of them is out on Yahoo, or none fits it) goes to a benched player with a game: healthy before
    // questionable, highest Basketball Monster rest-of-season value first (its own number, as on its rankings; owner, 1 Dec: a full lineup)
    const lvOf = i => { const id = MI && MI.find ? MI.find(i.x.bbmName || i.name) : null; const p = id && MI.P[id]; return p && p.ros && p.ros.lv != null ? p.ros.lv : -99; };
    const cands = info.filter(i => i.kind === 'locked').concat(info.filter(i => (i.kind === 'ok' || i.kind === 'doubt') && i.was === 'start').sort((a, b) => lvOf(b) - lvOf(a))); // when a locked spot leaves too few, the best stay in
    const fill = k => info.filter(i => i.kind === k && i.was !== 'start').sort((a, b) => lvOf(b) - lvOf(a));
    const { chosen, slotOf } = fitStarters(slots, cands.concat(fill('ok'), fill('doubt'))); const inS = new Set(chosen.map(i => i.name)); const filled = new Set(chosen.filter(i => !cands.includes(i)).map(i => i.name));
    const before = new Set(d.start.map(x => K(x.name)));
    d.start = chosen.map(i => Object.assign({}, i.x, { slot: slotOf[i.name] }, filled.has(i.name) ? { fill: true } : {}));
    d.bench = info.filter(i => !inS.has(i.name)).map(i => Object.assign({}, i.x, i.kind === 'out' ? { zero: true, injY: HARD_OUT.test(i.st) ? i.st : null, gone: i.gone, noGameY: (i.noGame && !i.gone) || i.x.noGameY || false, il: (i.x.il && !i.yPlays) || i.ilY, lockedOut: !!(i.r && i.r.locked) } : i.kind === 'doubt' ? { doubt: i.st } : {}));
    info.forEach(i => { const was = before.has(K(i.name)), now = inS.has(i.name); if (was === now) return;
      fixes.push(now ? `${i.name} starts on ${d.date}${i.was === 'extra' ? ' (Yahoo shows a game the plan didn\'t have)' : ''}: a spot was free`
        : `${i.name} sits on ${d.date}: ${i.gone ? 'not on your Yahoo roster' : HARD_OUT.test(i.st) ? 'out on Yahoo (' + i.st + ')' : i.noGame ? 'no game on Yahoo' : i.kind === 'doubt' ? 'a game-time decision (' + i.st + ') and a healthy player can take the spot' : i.ilY ? 'in an injured-list spot' : 'locked on the bench'}`); }); }
  // Yahoo's out tag for each of your players, by name (for marking his games before the week is planned)
  function yOut(y) { const m = new Map(); ((y && y.rows) || []).forEach(r => { const t = tag(r.inj); if (HARD_OUT.test(t)) m.set(K(r.name), t); }); return m; }
  function computeRaw(which) {
    const m0 = mm(); if (!m0) return null; const isNext = which === 'next'; const m = isNext ? nextModel(m0) : m0; if (!m) return null;
    const s = S(m.league); const y = yrFor(m.league); const idmap = ST.idmap || {};
    // skip / keep / pick choices are for one week: a new week starts clean so last week's choices don't hide good options
    if (!isNext && m.start && s.choiceWeek !== m.start) { if (s.choiceWeek) { s.exclude = []; s.pickAdds = {}; s.forceDrop = {}; } s.choiceWeek = m.start; browser.storage.local.set({ ['sset:' + m.league]: s }); }
    const bbmName = {}; m.players.forEach(p => { if (p.bbm) bbmName[p.bbm] = p.name; });
    if (!isNext) { if (y) trackRoster(m.league, 'y', y.rows.map(r => idmap[r.pid] && bbmName[idmap[r.pid]] ? K(bbmName[idmap[r.pid]]) : K(r.name)), y.ts, m.start);
      const meS = s.swap ? 1 : 0; trackRoster(m.league, 'b', [...new Set(m.players.filter(p => p.side === meS && p.type !== 'fa').map(p => K(p.name)))], m.ts, m.start); }
    const H = ST['hist:' + m.league] || { log: [] };
    const RL = rulesFor(m.league, y);
    const yahooLimit = (y && y.adds && y.adds.max) || (y && (ST['ysetp:' + y.lid] || {}).addLimit) || null;
    const limit = s.addLimit != null ? Math.min(s.addLimit, yahooLimit ?? Infinity) : yahooLimit ?? RL.addLimit;
    // adds reset Monday, so from Saturday the injury spare is released (an unused add would be wasted)
    const weekend = m.end && usToday() >= addDay(m.end, -1); const spare = s.spare === false || weekend ? 0 : 1;
    const A = addsInfo(m, y, H, limit, spare); A.yahooLimit = yahooLimit; A.weekend = weekend && s.spare !== false; const rm = recentMoves(y, H);
    const yNewer = y && y.ts > m.ts;
    const t0 = performance.now(); const p0src = { w: RL.waiverDays ? 'drops' : null };
    const RC = rosterCheck(y); const ilUsed = RC ? RC.nIL - RC.back.length : 0; const ilEligible = RC ? RC.movable.map(r => r.name) : []; if (RC) RL.ilSlots = RC.ilCap; // Yahoo's own IL count and marks (8.5.0)
    const tx = y && ST['tx:' + y.lid]; const waiverUntil = {};
    if (RL.waiverDays && tx && tx.rows) tx.rows.filter(r => r.drop).forEach(r => { const d = txDate(r); if (!d) return; const until = addDay(d, RL.waiverDays + 1); if (until > usToday()) r.players.forEach(n => waiverUntil[n] = until); });
    // Yahoo's Transaction Trends page shows the real waiver date for the most-added free agents: it wins over the estimate from drops
    { const tw = y && RL.waiverDays && ST['ytrend:' + y.lid]; if (tw && tw.src === 'page' && tw.players && Date.now() - tw.ts < 12 * 3600e3) Object.entries(tw.players).forEach(([n, v]) => { const wd = wvDate(v.wv); if (wd && wd > usToday()) waiverUntil[n] = wd; else if (v.fa) delete waiverUntil[n]; }); }
    const oppTid = (m.t2 && m.t2.id) || (y && y.oppTid);
    // Basketball Monster player news (injury status and notes) joins the analyst notes for each player
    const NW = (ST.bbmnews && ST.bbmnews.items || []).filter(n => n.official); const byId = {}; NW.forEach(n => { (byId[n.bbm] = byId[n.bbm] || []).push(n); });
    let model = NW.length ? Object.assign({}, m, { players: m.players.map(pl => { const ns = pl.bbm && byId[pl.bbm]; if (!ns) return pl;
      return Object.assign({}, pl, { notes: (pl.notes || []).concat(ns.map(n => ({ by: 'BBM news', text: [n.status && n.status !== 'NOTE' ? n.status.charAt(0) + n.status.slice(1).toLowerCase() + (n.detail ? ' (' + n.detail + ')' : '') + '.' : '', n.text].filter(Boolean).join(' '), age: (Date.now() - n.ts) / 3600e3, status: n.status }))) }); }) }) : m;
    // Yahoo is the truth for who's on your roster: anyone there that Matchup Monster doesn't list at all is filled in from BBM's
    // projections and the NBA schedule (otherwise he'd look like he has no games)
    let filled = []; if (y && y.rows && y.rows.length >= 8 && !m.synthetic && Date.now() - y.ts < 6 * 3600e3 && window.CTX && window.CTX.fillRows) { try { const meS = s.swap ? 1 : 0;
      const mineAll = model.players.filter(pl => pl.side === meS); const has = r => mineAll.some(pl => NAMES.same(pl.name, r.name, pl.team, r.team));
      const miss = y.rows.filter(r => !has(r)); const MI = miss.length && miss.length <= 4 ? modelFor(m.league) : null;
      if (MI) { filled = window.CTX.fillRows(MI, ST, model, miss, meS, usToday()); model = Object.assign({}, model, { players: model.players.concat(filled) }); } } catch (e) { console.error(e); } }
    // players another team already has are taken out before planning
    const taken = takenSet(y); if (taken.size) model = Object.assign({}, model, { players: model.players.filter(pl => !(pl.type === 'fa' && taken.has(K(pl.name)))) });
    const lvG = (() => { const l = y && ST['ylive:' + y.lid]; return l && l.start === m.start && l.opp && l.opp.games ? l.opp.games : null; })(); // Yahoo's games count for your opponent this week
    const lv = y && ST['ylive:' + y.lid]; const liveOk = lv && lv.me && lv.opp && lv.start === m.start && (Object.values(lv.me.st || {}).some(v => v > 0) || Object.values(lv.opp.st || {}).some(v => v > 0));
    const punt = puntFor(m.league) || [];
    const opts = { live: liveOk ? { me: lv.me.st, opp: lv.opp.st } : null, punt, slots: slotsFrom(y), yahooRows: y ? y.rows : [], addsLeft: A.left, roster: (yNewer || (y && Date.now() - y.ts < 2 * 3600e3)) && !m.synthetic ? y.rows.map(r => ({ name: r.name, team: r.team, pid: r.pid })) : null, idmap,
      rules: { ilSlots: RL.ilSlots, ilUsed, ilEligible, waiverUntil }, sched: ST.nbasched || window.NBA_SCHED || null, obj: objFor(m.league, y, isNext), oppGames: lvG && !isNext ? Object.assign({ util: utilOf(m.league) }, lvG) : null, actual: y ? Object.fromEntries(Object.entries(ST['ylu:' + y.lid] || {}).filter(([d, e]) => e && e.rows && e.rows.length && Date.now() - e.ts < 6 * 3600e3).map(([d, e]) => [d, e.rows.filter(r => r.slot !== 'BN' && !/^IL/.test(r.slot)).map(r => r.name)])) : null, playoffs: RL.playoffs || null, recentAdds: rm.adds, recentDrops: rm.drops, today: usToday(), dropRank: s.dropRank, protect: s.protect || [], exclude: s.exclude || [], allowDrop: s.allowDrop || [], swap: m.synthetic ? false : !!s.swap, forceDrop: s.forceDrop || {}, pickAdds: Array.isArray(s.pickAdds) ? {} : s.pickAdds || {}, test: s.test || null };
    // rest-of-season facts for every player (Basketball Monster's projected games left and per-game stats), the end of your
    // playoffs, and how many players the league rosters: what each drop is judged on
    { const MI = modelFor(m.league); const V1 = MI && strategyState(m.league, MI); const BR = (V1 && V1.brank) || {}; // rank by Basketball Monster's value with no punt (its own Rank column follows its site's punt settings)
      if (MI) { model = Object.assign({}, model, { players: model.players.map(pl => { const id = pl.bbm && MI.P[pl.bbm] ? pl.bbm : MI.find(pl.name, pl.team); const q = id && MI.P[id];
        return q && q.ros ? Object.assign({}, pl, { ros: { g: q.ros.g, st: q.ros.st }, sr: BR[id] || null }) : pl; }) }); }
      opts.playoffs = RL.playoffs || null; const sp = y && ST['ysetp:' + y.lid]; const nT = ((y && ST['ystand:' + y.lid]) || {}).teams; opts.rostered = sp && sp.slots ? (sp.slots.length + (sp.bench || 0)) * ((nT && nT.length) || (MI && MI.L.teams.length) || 0) : 0; }
    // the one measure decides who to add and who goes: the planner only picks the day and plans the lineup around it
    const bd = boardPick(m.league, isNext ? null : A); const BD = boardFor(m.league);
    const current = isNext && usToday() <= m0.end && compute();
    if (bd && current && current.bd && current.bd.conflict && current.bd.id === bd.id && current.bd.drop === bd.drop) bd.conflict = true;
    { const MI = modelFor(m.league); if (BD && MI) {
      const picks = bd && bd.worth && !bd.wait && !bd.conflict ? [{ add: bd.add, drop: bd.dropName, season: bd.season, picked: bd.chosen, reviewTiming: !isNext && !seasonState(m.league).last }] : [];
      // the board's pick must be plannable even when Matchup Monster's free-agent list doesn't carry him (otherwise Week and Team
      // would show no pickup while Players shows one): fill him in from Basketball Monster's projections and the NBA schedule
      if (picks.length && window.CTX && window.CTX.fillRows) { const meS = s.swap ? 1 : 0; if (!model.players.some(pl => pl.side === meS && pl.type === 'fa' && K(pl.name) === K(bd.add))) { try {
        const add = window.CTX.fillRows(MI, ST, model, [{ name: bd.add, team: (MI.P[bd.id] || {}).t || '' }], meS, usToday()).map(x => Object.assign(x, { type: 'fa' }));
        if (add.length) model = Object.assign({}, model, { players: model.players.concat(add) }); } catch (e) { console.error(e); } } }
      opts.board = { picks }; opts.pickAdds = {}; opts.forceDrop = {}; opts.exclude = []; } }
    // Yahoo is the word on who's out: a player of yours Yahoo tags out (O, INJ, SUSP, NA) has no game to start this week, whatever
    // Basketball Monster projects (its projections can lag Yahoo's injury news), so the planner picks who plays in his place
    if (!isNext && y) { const yo = yOut(y); const outIds = new Set((y.rows || []).filter(r => HARD_OUT.test(tag(r.inj)) && idmap[r.pid]).map(r => idmap[r.pid])); const meS = s.swap ? 1 : 0;
      if (yo.size) model = Object.assign({}, model, { players: model.players.map(pl => { if (pl.side !== meS || pl.type === 'fa') return pl; const t = yo.get(K(pl.name)) || (pl.bbm && outIds.has(pl.bbm) ? 'O' : null);
        return t ? Object.assign({}, pl, { inj: t, games: pl.games.map((g, i) => g && !bbmStarts(y.lid, (m.days[i] || {}).date, pl.name) ? Object.assign({}, g, { zero: true }) : g) }) : pl; }) }); }
    // who starts (owner, 29 Nov): Basketball Monster's Team Lineup Schedule (bbmlu:, its active players each day); a day it hasn't
    // given keeps Yahoo's starters for that day. Sixth Man ranks nobody.
    if (!isNext && y) { const lu = ST['bbmlu:' + y.lid]; opts.bbmLu = lu && lu.days ? lu.days : null; opts.yStart = {};
      (m.days || []).forEach(dd => { const a = dd.date && actualFor(y.lid, dd.date); if (a && a.rows) opts.yStart[dd.date] = a.rows.filter(r => isStartSlot(r.slot)).map(r => r.name); }); }
    else if (isNext && y) { const lu = ST['bbmlu:' + y.lid]; opts.bbmLu = lu && lu.days ? lu.days : null; }
    const p = E.plan(model, opts);
    if (bd && p.boardConflict) bd.conflict = true;
    p.bd = bd;
    // self-check: the plan must carry out exactly the pickup the one measure chose (kept in Diagnostics if it ever doesn't)
    if (!isNext && bd && bd.worth && !bd.wait && !bd.conflict) { const m0 = p.moves[0]; const ok = !m0 || (K(m0.add) === K(bd.add) && K(m0.drop || '') === K(bd.dropName)); const k = 'selfcheck:uni:' + m.league;
      if (!ok && (!ST[k] || ST[k].add !== bd.add)) { ST[k] = { ts: Date.now(), add: bd.add, drop: bd.dropName, planned: m0 ? m0.add + ' for ' + m0.drop : null }; browser.storage.local.set({ [k]: ST[k] }); } }
    // the lineup always follows the roster you actually have: planned pickups are step 1, and the lineup is re-planned once Yahoo shows them
    if (!isNext && p.moves.length) { try { const p0 = E.plan(model, Object.assign({}, opts, { addsLeft: 0, board: null })); p.nowDays = p0.days; p.nowSlots = p0.slots; } catch (e) { console.error(e); } }
    p.live = !!liveOk; p.filled = filled.map(x => x.name); p.punt = punt; p.ms = Math.round(performance.now() - t0); p.waiverSrc = p0src.w; p.newsN = NW.length; p.mmTs = m.ts; p.rules = RL; p.ilUsed = ilUsed; p.txRows = tx && tx.rows ? tx.rows.length : null; p.adds = A;
    if (p.recon && p.recon.pairs && p.recon.pairs.length) { const im = Object.assign({}, idmap); let ch = false; p.recon.pairs.forEach(x => { if (im[x.pid] !== x.bbm) { im[x.pid] = x.bbm; ch = true; } }); if (ch) { ST.idmap = im; browser.storage.local.set({ idmap: im }); } }
    { const tk = 'track:' + m.league + ':' + m.start; const tr = ST[tk] || { league: m.league, start: m.start, opp: p.opp, oppTid };
      const snap = { ts: Date.now(), Ecats: p.Ecats, obj: p.obj, oppPossible: lvG ? lvG.total : null, mePossible: (() => { const l = y && ST['ylive:' + y.lid]; return l && l.start === m.start && l.me && l.me.games ? l.me.games.total : null; })(), cats: Object.fromEntries(p.cats.map(c => [c.c, +c.p.toFixed(3)])) };
      if (!tr.first) tr.first = snap; if (!tr.last || Date.now() - tr.last.ts > 30 * 60e3) { tr.last = snap; ST[tk] = tr; browser.storage.local.set({ [tk]: tr }); } }
    p.playoffs = p.obj === 'win' && scoringOf(m.league).mode === 'cats';
    p.week = isNext ? 'next' : 'this'; p.synthetic = !!m.synthetic; p.start = m.start; p.end = m.end;
    selfCheck(p, y, isNext);
    if (isNext) return p;
    planNow[m.league] = p;
    const planRec = { league: m.league, me: p.me, opp: p.opp, days: (p.nowDays || p.days).map(d => ({ date: d.date, label: d.label, open: d.open, src: d.src, start: d.start.map(x => x.name), bench: d.bench.map(x => x.name), toStart: d.toStart, toBench: d.toBench })), moves: p.moves, ts: Date.now() };
    ST['plan:' + m.league] = planRec; browser.storage.local.set({ ['plan:' + m.league]: planRec });
    return p;
  }

  // Settings: which projections are closer (Basketball Monster, Yahoo, average), then whether the advice wins. Sixth Man's own forecast
  // check and its self-tuning were retired with its week model (owner, 29 Nov).
  function fieldAndProjections(lg) { const y = yrFor(lg); if (!y || !window.CTX.projScore) return ''; const ps = window.CTX.projScore(ST); const NM = c => window.STRAT ? window.STRAT.name(c) : c; let h = '';
    if (ps.weeks) { const C = Object.keys(ps.bbm).filter(c => ps.bbm[c] != null); const f = (src, c) => ps[src][c] == null ? '–' : /%/.test(c) ? (ps[src][c] * 100).toFixed(1) : ps[src][c].toFixed(2);
      h += `<div style="margin-top:8px"><b>Projection scorecard</b><div class="sub">${ps.weeks} week${ps.weeks === 1 ? '' : 's'}: typical miss per game (lower is better), Basketball Monster / Yahoo / the average of both.</div><div class="sub">${C.map(c => `${NM(c)} ${f('bbm', c)} / ${f('yh', c)} / <b>${f('blend', c)}</b>`).join(' · ')}</div><div class="sub">The average is ${ps.blendWins >= Math.ceil(ps.cats * 2 / 3) ? 'clearly' : 'not clearly'} better in ${ps.blendWins} of ${ps.cats} categories. Basketball Monster stays the base all season: this is tracked for review only.</div></div>`; }
    else h += `<div style="margin-top:8px"><b>Projection scorecard</b><div class="sub">Builds from next week: Basketball Monster's and Yahoo's projections are saved before each Monday and scored against what players did.</div></div>`;
    return h + adviceCheck(lg); }
  // the scorecard the whole tool answers to: did following the board's pickups win more categories than not? (advice.js)
  function adviceCheck(lg) { const y = yrFor(lg); const r = y && window.ADVICE ? window.ADVICE.score(ST, { weeks: 4 })[y.lid] : null;
    const f = x => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : '') + x.toFixed(2); const pc = x => Math.round(x * 100) + '%'; const cl = x => x > 0 ? 'plus' : x < 0 ? 'minus' : '';
    const h = '<div style="margin-top:8px"><b>Does the advice win?</b> <span class="sub">(exploratory, older method: the Performance report in Season → Performance replaces it)</span>';
    if (!r || !r.scored) return h + `<div class="sub">Waiting for finished league weeks and player results after the logged pickups${r && r.decisions ? ` (${r.decisions} week${r.decisions === 1 ? '' : 's'} of advice logged so far)` : ''}.</div></div>`;
    const vs = [['bbm', 'projected-value pick'], ['hot', 'most-added player']].filter(([k]) => r[k]).map(([k, n]) => `<div class="sub">Against ${n}: <span class="${cl(r[k].boardMinus)}">${f(r[k].boardMinus)}</span> a week, better in ${pc(r[k].boardBetter)} of ${r[k].n} decisions (${r[k].weeks} shared follow-up weeks).</div>`).join('');
    return h + `<div class="sub">The co-pilot's pickup: predicted ${f(r.pick.pred)} (${r.pick.predN} of ${r.scored} with comparable predictions), estimated <span class="${cl(r.pick.real)}">${f(r.pick.real)}</span> categories won a week against your league; better than holding in ${pc(r.pick.positive)} of ${r.scored} decisions.</div><div class="sub">${r.complete} with all ${r.horizonWeeks} follow-up weeks, ${r.partial} partial. Estimates use full-week player stats and do not account for starting slots.</div>${vs}${r.scored < 8 ? '<div class="sub">Too few weeks to judge yet: an early signal only.</div>' : ''}</div>`; }
  function trackHtml(lg) {
    const T = Object.keys(ST).filter(k => k.startsWith('track:' + lg + ':') && ST[k] && ST[k].actual).map(k => ST[k]).sort((a, b) => a.start < b.start ? 1 : -1); if (!T.length) return fieldAndProjections(lg) + '<div class="sub" style="margin-top:8px"><b>Track record</b>: builds from the end of week 1.</div>';
    const b = [[0, .4], [.4, .6], [.6, .8], [.8, 1.01]].map(r => ({ r, n: 0, w: 0 }));
    // judged on the forecast made before each week started (the honest test), not the end-of-week one
    T.forEach(t => { const pr = (t.first || t.last || {}).cats || {}; Object.entries(t.actual).forEach(([c, a]) => { const q = pr[c]; if (q == null) return; const bk = b.find(x => q >= x.r[0] && q < x.r[1]); bk.n++; bk.w += a; }); });
    const wk = T.slice(0, 6).map(t => { const won = Object.values(t.actual).reduce((x, y) => x + y, 0), n = Object.keys(t.actual).length; const f = t.first || t.last || {};
      const exp = f.Ecats != null ? f.Ecats : Object.values(f.cats || {}).reduce((a, b) => a + b, 0);
      return `${esc(t.start.slice(5))} vs ${esc(t.opp || '')}: forecast ${exp.toFixed(1)} of ${n} categories · result ${won}-${n - won} ${won > n / 2 ? '✓' : won < n / 2 ? '✗' : '='}`; }).join('<br>');
    return fieldAndProjections(lg) + `<div style="margin-top:8px"><b>Track record</b><div class="sub">${wk}</div><div class="sub" style="margin-top:4px">Categories forecast ${b.filter(x => x.n).map(x => Math.round(x.r[0] * 100) + '–' + Math.min(100, Math.round(x.r[1] * 100)) + '%: won ' + Math.round(x.w) + '/' + x.n).join(' · ')}. From the week of 30 Nov the forecast is Matchup Monster's expected categories before the week; earlier weeks were Sixth Man's retired model.</div></div>`;
  }
  function diagHtml(lg, p) {
    const y = leaguesKnown().find(l => l.league === lg); const st = y && ST['sync:' + y.lid];
    const lines = (st && st.trace || []).map(t => (t.ok ? '✓ ' : '✗ ') + esc(t.step) + (t.info ? ' — ' + esc(t.info) : '')).join('<br>');
    const extra = [p && p.recon && p.recon.unmatched && p.recon.unmatched.length ? 'Unmatched Yahoo names: ' + esc(p.recon.unmatched.join(', ')) : 'All Yahoo players matched to BBM',
      'Co-pilot version: ' + (browser.runtime && browser.runtime.getManifest ? browser.runtime.getManifest().version : '?'), ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3 ? 'A sync is running (' + esc(ST.syncLock.by) + ', started ' + ago(ST.syncLock.ts) + ')' : '', 'Adds count from: ' + (p && p.adds ? { yahoo: "Yahoo's own count", transactions: 'league transactions', seen: 'roster changes seen (estimate)' }[p.adds.src] + (p.adds.src === 'seen' ? ' · Yahoo\'s transactions page not read yet' : '') : '–'),
      'Waivers from: ' + (p && p.waiverSrc === 'yahoo' ? "Yahoo's waiver list" : p && p.waiverSrc ? 'recent drops (estimate)' : 'no waivers in this league'), 'BBM news items: ' + (p ? p.newsN : 0), (() => { const bx = y && ST['bx:' + y.lid]; const pu = bx && bx.punt; return 'BBM punt settings: ' + (!pu ? 'not read yet' : pu.unsure ? 'unclear (fit ' + pu.err + ')' : pu.cats.length ? pu.cats.map(c => E.LBL[c] || c).join(', ') : 'none'); })(), (() => { const M = modelFor(lg); return 'Model confidence: ' + (M && M.cal && M.cal.n >= 25 ? 'spread x' + M.cal.mul + ' from ' + M.cal.n + ' past category results' : 'learning (' + (M && M.cal ? M.cal.n : 0) + ' of 25 category results so far)'); })(), ST.selftest ? 'Self-test ' + ago(ST.selftest.ts) + ': ' + (ST.selftest.ok ? 'all passed' : ST.selftest.checks.filter(c => !c.ok).map(c => esc(c.name)).join(', ') + ' failed') : 'Self-test: after the next full sync', 'Live totals in the lineup plan: ' + (p && p.live ? 'yes' : 'not yet (needs games played this week)'), (() => { const bx = y && ST['bx:' + y.lid]; if (!bx || !bx.ts) return 'BBM projections: not fetched yet'; const L = { rest: 'this week', next: 'next week', ros: 'rest of season', po: 'playoffs', form: 'last 2 weeks', proj: 'projections file', com: 'Josh comments' };
      return 'BBM projections: ' + Object.keys(L).map(k => L[k] + ' ' + (bx.ts[k] ? ago(bx.ts[k]) : 'missing')).join(' · ') + (bx.err ? ' · <span class="minus">' + esc(bx.err) + '</span>' : ''); })(), 'Category weights: ' + (p && p.leagueFitInfo ? p.leagueFitInfo.src + ', ' + p.leagueFitInfo.teams + ' teams' : 'not yet'), 'Transactions read: ' + (p && p.txRows != null ? p.txRows : 'not yet'), 'NBA schedule: ' + (() => { const x = ST.nbasched || window.NBA_SCHED; return x ? Object.keys(x.by || {}).length + ' teams' + (x.src === 'nba' ? ', from NBA ' + ago(x.ts) : ', built in') : 'missing'; })(), 'Plan built in ' + (p ? p.ms : '–') + ' ms', p && p.fixes && p.fixes.length ? 'Self-check corrected: ' + p.fixes.map(esc).join('; ') : 'Self-check: plan agrees with Yahoo',
      ST.wiped ? '<span class="minus">The browser emptied the add-on\'s storage ' + ago(ST.wiped.ts) + '; your leagues and settings were put back from the safety copy</span>' : '',
      (() => { const y = yrFor(league()); if (!y) return ''; const lv = ST['ylive:' + y.lid], sd = ST['ystand:' + y.lid], tx = ST['tx:' + y.lid];
        return 'Live totals: ' + (lv ? 'week ' + lv.week + ', ' + ago(lv.ts) : 'not yet') + ' · Standings: ' + (sd ? sd.teams.length + ' teams, ' + ago(sd.ts) : 'not yet') + ' · Transactions: ' + (tx ? (tx.rows || []).length + ' moves, ' + ago(tx.ts) : 'not yet'); })()].filter(Boolean).join('<br>');
    const saved = nativeResultsHtml(lg, 'trades') + nativeResultsHtml(lg, 'players');
    return `<details data-k="diag" style="margin-top:8px"><summary>Diagnostics</summary>${saved}<div class="sub" style="margin-top:4px">${st ? (st.mode || '') + ' sync ' + ago(st.ts) + (st.err ? ' · <span class="minus">' + esc(st.err) + '</span>' : '') : 'No sync yet'}</div><div class="sub mono" style="margin-top:4px">${lines}</div><div class="sub" style="margin-top:4px">${extra}</div><button class="lnk" id="diagDl" style="margin-top:4px">Download report</button> <button class="lnk" id="fcDl" style="margin-top:4px">Download forecast data</button> <button class="lnk" id="testDl" style="margin-top:4px">Download test data</button>${window.EVID && window.EVID.local && window.EVID.local() ? ' <button class="lnk" id="evDl" style="margin-top:4px">Download evidence archive</button> <label class="lnk" style="margin-top:4px;cursor:pointer">Restore evidence archive<input type="file" id="evUp" accept=".json" hidden></label>' : ''}<div class="sub">Forecast data: projections, rosters, forecasts and weekly results for the forecast check. Test data: everything the panel shows, for checking every page offline before a release. Neither has passwords or sign-ins. Evidence archive: the private record the Performance report is built from (keep it outside the repo); restoring only adds records it lacks.</div></details>`;
  }
  // ---- Yahoo connection (official API, one-time) ----

  // ---- page-aware card: answers what you're doing on Yahoo right now (trade, add/drop, player lists) ----
  const ctxRefreshing = {}, tmAsk = {}; // tmAsk: Trade Monster's Analyze Trade answers for the deals ticked on Yahoo, this session
  function ypageNow() { const yp = ST.ypage; return yp && Date.now() - yp.ts < 30 * 60e3 && ['trade', 'add', 'players'].includes(yp.kind) && leaguesKnown().some(l => l.lid === yp.lid) ? yp : null; }
  // the model also carries what the trade tools need: regular-season weeks left, the bar a deal must clear, Trade Monster's results
  function modelFor(lg) { return memo('model|' + lg, () => { const M = modelForRaw(lg); if (!M) return M; const l = leaguesKnown().find(x => x.league === lg), y = yrFor(lg);
    const sp = (l && ST['ysetp:' + l.lid]) || {}; const po = (sp.poWeeks || [])[0] || null; const cw = l && window.CTX.curWeek(ST, l.lid, y);
    M.weeksLeft = cw && po ? Math.max(1, po - cw) : null; M.tmx = l ? ST['tmx:' + l.lid] || {} : {}; M.sigs = l ? window.CTX.rosterSigs(ST, l.lid) : null; M.tm = l ? window.CTX.tradeListNow(M, y, ST['bbmtm:' + l.lid] || null, M.sigs) : null; M.fa = l ? faMore(ST['bbmfa:' + l.lid] || null, ST['bbmfaX:' + l.lid]) : null; M.finish = null; return M; }); }
  // ---- Yahoo player photos on the phone (owner, 13 Dec): the desktop's source, Yahoo's own picture for his Yahoo id; initials without one ----
  function yidOf(name) { const lg = league(), M = modelFor(lg), id = M && M.find && M.find(name);
    const rev = memo('yidrev', () => { const r = {}; for (const [y, b] of Object.entries(ST.yidmap || {})) r[b] = y; return r; });
    if (id && rev[id]) return rev[id];
    const lid = (leaguesKnown().find(l => l.league === lg) || {}).lid; const sc = ST['lgscan:' + lid];
    if (sc) for (const t of sc.teams || []) { const y = (t.yids || {})[name]; if (y) return y; }
    const t = ((ST['ytrend:' + lid] || {}).players || {})[name]; return t && t.yid || null; }
  const face = (name, size) => { const y = yidOf(name); const ini = String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
    return `<span class="pface" style="--s:${size || 36}px" aria-hidden="true"><i>${esc(ini)}</i>${y ? `<img src="https://sports.yahoo.com/assets/og/player/nba/${esc(y)}/" alt="" width="${size || 36}" height="${size || 36}" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`; };
  document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('pface')) t.remove(); }, true);
  function modelForRaw(lg) { const l = leaguesKnown().find(x => x.league === lg); if (!l || !window.CTX) return null; const y = yrFor(lg); const m = mm(); const same = m && m.league === lg;
    try { return window.CTX.model(ST, l.lid, { punt: puntFor(lg), yr: y, obj: scoringOf(lg).mode, today: usToday(), rules: rulesFor(lg, y), cats: same ? m.cats.filter(c => E.LBL[c]) : null, weekEnd: same ? m.end : null }); } catch (e) { console.error(e); return null; } }
  // ---- the one measure (every page reads it): expected categories won a week over the rest of the season, against every other
  // team in your league, from Basketball Monster's rest-of-season projections. A player's value to you is what that number loses
  // without him; a pickup is what it gains when he replaces one of your players; a trade is what it gains after the swap. ----
  // every free agent scored (owner, 8 Dec): Analyze Add/Drop's answers for the free agents after Find Free Agents' lists (bbmfaX:, sync.js
  // bbmFAsMore) join the list of the drop each was asked with (tagged src 'add'), while the rosters are the ones they were read on and
  // for a day at most. They never change the list's own read time. Rest of season only.
  const faMoreMemo = new WeakMap();
  function faMore(F, X) { if (!F || !F.by || !X || !X.rows || !X.rows.length || X.tx !== F.tx || !(Date.now() - (X.ts || 0) < 24 * 3600e3)) return F; // same rosters, asked within a day
    const c = faMoreMemo.get(F); if (c && c.X === X) return c.out;
    const by = Object.assign({}, F.by); X.rows.forEach(r => { const dr = r.drop || X.drop; if (!by[dr] || r.v !== true || !(r.period && r.period.mode === 'ros')) return; // confirmed answers on a confirmed rest-of-season period only if (by[dr] === F.by[dr]) by[dr] = F.by[dr].slice();
      if (!by[dr].some(z => z.id === r.id)) by[dr].push(Object.assign({}, r, { src: 'add' })); });
    const out = Object.assign({}, F, { by, more: X, unconfirmed: X.rows.filter(r => r.v !== true || !(r.period && r.period.mode === 'ros')).length }); faMoreMemo.set(F, { X, out }); return out; }
  function boardKeep(lg, M) { const y = yrFor(lg); const s = S(lg); const rm = recentMoves(y, ST['hist:' + lg] || { log: [] }); const ids = ns => (ns || []).map(n => M.find(n)).filter(Boolean);
    // an injured player is never a suggested drop (owner, 28 Dec): anyone in an injured-list spot or with an injury tag on Yahoo. Before, a full
    // injured list with another injured player waiting made its players drops, and a short range gives them no games, so every free agent "gained".
    const hurt = new Set(ids(((y && y.rows) || []).filter(r => r.inj || /^IL/.test(r.slot || '')).map(r => r.name)).concat([...(M.ilIds || [])])); const hold = new Set(ids(s.protect));
    return { keep: new Set([...hurt, ...hold]), hold, hurt, recent: new Set(ids(rm.adds)), block: new Set(ids(rm.drops)), dropAt: Object.fromEntries((rm.drops || []).map(n => [M.find(n), (rm.dropAt || {})[K(n)] || null]).filter(x => x[0])), taken: takenSet(y) }; }
  // ---- who to drop (owner's review 25 Nov): every player of yours, least missed first. A dropped player usually isn't replaced
  // (over the limit, his spot goes to the player coming off the injured list), so each player is measured against the same
  // replacement: Basketball Monster's Find Free Agents numbers averaged over the free agents it tested against every one of your
  // players. That cancels the free agent out and leaves what the player himself is worth to your team. cost = what you'd lose,
  // Win% points (negative: your team is better off). best = his best free agent Pickups offers. held = why he isn't a drop:
  // protected by you (shown, never chosen for you). Owner, 8 Dec (review F10): each player's best tested free agent in his place, highest
  // first; players Find Free Agents hasn't read come after, by Basketball Monster rank (no mixed scales).
  // Owner, 28 Dec: suggested drops are your streaming spots only (SYNC.streamSpots: the bottom few on Basketball Monster's ranks and your
  // recent adds), worst first; then your other players; injured and protected players last, with the reason. pick = the first spot.
  const rankBest = (lg, M, id) => [ranksOf(lg, M, id, 'ros').b, ranksOf(lg, M, id, '21').b, ranksOf(lg, M, id, 'season').b];
  const spotsOf = (lg, M, k, ids) => window.SYNC.streamSpots(ids, id => { const r = rankBest(lg, M, id); return r.some(Boolean) ? r : [(M.P[id] || {}).rank]; }, id => !k.keep.has(id), k.recent);
  function dropRows(M, k, pool, lg) { const F = (M.fa && M.fa.by) || {}; const me = (M.L.teams.find(t => t.tid === M.L.me) || { ids: [] }).ids;
    const best = id => { const r = (F[id] || []).filter(x => pool.has(x.id)); if (!r.length) return null; const b = r.reduce((a, x) => x.d > a.d ? x : a); return { id: b.id, you: b.d * 100, add: b.src === 'add' }; };
    const why = id => k.hold.has(id) ? 'your keep' : k.hurt.has(id) ? 'injured' : null;
    const D = me.map(id => { const b = best(id); return { id, name: (M.P[id] || {}).n || id, il: !!(M.ilIds && M.ilIds.has(id)), typ: b ? b.you : null, cost: b ? -b.you : null, rk: (M.P[id] || {}).rank || null, best: b, held: why(id), recent: k.recent.has(id) }; });
    const sort = L => L.filter(d => d.typ != null).sort((a, b) => b.typ - a.typ).concat(L.filter(d => d.typ == null).sort((a, b) => (b.rk || 0) - (a.rk || 0)));
    const sp = spotsOf(lg, M, k, me), at = new Map(sp.map((x, i) => [x.id, i])); D.forEach(d => { d.spot = at.has(d.id); });
    const out = D.filter(d => d.spot).sort((a, b) => at.get(a.id) - at.get(b.id)).concat(sort(D.filter(d => !d.held && !d.spot)), sort(D.filter(d => d.held)));
    out.common = D.filter(d => d.typ != null).length; out.unread = D.length - out.common; out.pick = out[0] && !out[0].held ? out[0] : null; return out; }
  function dropOrder(lg, M) { const k = boardKeep(lg, M); return dropRows(M, k, new Set(M.L.fas.filter(id => !k.taken.has(K(M.P[id].n)))), lg); }
  // empty roster spots outside the injured list: Yahoo's roster size (starting spots + bench) less the players not on the injured
  // list; else the empty non-injured-list spots Yahoo's team page shows. A pickup into one needs no drop.
  // ---- your roster against Yahoo's limits (8.5.0, owner's review 24 Nov): one count for the injured-list card, Pickups and the
  // planner. Spots outside the injured list: the league settings (starting spots + bench). Injured-list spots: Yahoo's own counter
  // on your team page ("used 3 of 4 IL positions", read every few minutes), over the weekly settings read, so a league change shows
  // at once. Who may go on the injured list: Yahoo's own mark (IL in his position choices on your team page), not a status guess.
  // A player already on the IL who's healthy again (no injury status Yahoo allows there) has to come off it.
  function rosterCheck(y) { if (!y || !y.rows || !y.rows.length) return null; const sp = ST['ysetp:' + y.lid] || {};
    const isIL = r => /^IL/.test(r.slot || ''); const st = r => String(r.inj || '').trim().toUpperCase();
    const okIL = r => /^(INJ|O|OUT|IL|NA|SUSP)$/.test(st(r)) || (/\+/.test(r.slot) && /^(GTD|DTD|D|Q)$/.test(st(r)));
    const activeCap = sp.slots && sp.slots.length && sp.bench != null ? sp.slots.length + sp.bench : null;
    const ilCap = y.il && y.il.max != null ? y.il.max : (sp.ilSlots || 0);
    const il = y.rows.filter(isIL), active = y.rows.filter(r => !isIL(r)); const back = il.filter(r => !okIL(r));
    const movable = active.filter(r => !r.locked && (r.elig || []).some(e => /^IL/.test(e))); // Yahoo lets him go on the IL now
    const ilLeft = il.length - back.length, nAct = active.length + back.length; const ilOpen = Math.max(0, ilCap - ilLeft);
    const moves = movable.slice(0, ilOpen); const after = nAct - moves.length; // first fill open IL spots with injured players
    const drops = activeCap == null ? 0 : Math.max(0, after - activeCap); const open = activeCap == null ? (y.empty || []).filter(x => !/^IL/.test(x)).length : Math.max(0, activeCap - after);
    const need = activeCap == null ? 0 : Math.max(0, nAct - activeCap); // over the limit as things stand: IL moves (then drops) needed now
    return { activeCap, ilCap, nActive: active.length, nIL: il.length, total: y.rows.length, back, movable, moves, need, fix: moves.slice(0, need), ilOpen, drops, open, freeNow: activeCap == null ? open : Math.max(0, activeCap - nAct), illegal: !!y.illegal }; }
  // spots a pickup can use without a drop (after moving injured players into open IL spots); none while the roster is over the limit
  function openSpots(lg) { const rc = rosterCheck(yrFor(lg)); return rc && !rc.drops && !rc.illegal ? rc.open : 0; }
  const plainAddChecks = {};
  let plainAddBusy = false;
  function plainAddResults(lg, y, fa) {
    const roster = y && y.rows ? y.rows.map(r => K(r.name) + ':' + (/^IL/.test(r.slot) ? 'IL' : 'active')).sort().join('|') : '';
    const key = (y && y.lid) + '/' + (fa && fa.ts) + '/' + roster;
    if (!plainAddChecks[lg] || plainAddChecks[lg].key !== key) plainAddChecks[lg] = { key, by: {} };
    return plainAddChecks[lg].by;
  }
  // plain adds the sync asked Trade Monster about for an open spot (bbmfaP:, over the range picked), under your own checks; same roster, under a day old
  function plainFor(lg, y, M, hz) { const X = (y && ST['bbmfaP:' + y.lid]) || {}; const sig = ((y && y.rows) || []).map(r => K(r.name)).sort().join('|'); const o = (X.by || {})[hz]; const out = {};
    if (o && X.sig === sig && Date.now() - o.ts < 24 * 3600e3) (o.rows || []).forEach(r => { out[r.id] = r; });
    Object.entries(plainAddResults(lg, y, M.fa)).forEach(([id, r]) => { const p = r && r.period; if (!p || (hz === 'ros' ? p.mode === 'ros' : p.key === hz)) out[id] = r; }); return out; }
  // one add against one drop (or none), asked of Trade Monster on the range picked and on the rest of the season (owner, 28 Dec: "a test thing").
  // Kept while the page is open and your roster is the same.
  const pairTests = {}; let pairBusy = false;
  const pairKey = (lg, add, drop, hz) => { const y = yrFor(lg); return [lg, add, drop || '', hz, usToday(), ((y && y.rows) || []).map(r => K(r.name)).sort().join(',')].join('|'); };
  const pairTest = (lg, add, drop, hz) => pairTests[pairKey(lg, add, drop, hz)] || null;
  async function testPair(lg, add, drop) { const y = yrFor(lg), M = modelFor(lg); if (!y || !M || pairBusy || !add || !window.SYNC || !window.SYNC.bbmAnalyzeAdd || window.PHONE_V) return;
    pairBusy = true; const hz = hzOf(lg), L = { lid: y.lid, league: y.league };
    try { for (const h of hz === 'ros' ? ['ros'] : [hz, 'ros']) { const k = pairKey(lg, add, drop, h); pairTests[k] = { pending: true }; DV++; render();
      try { const r = await window.SYNC.bbmAnalyzeAdd(L, add, drop || null, h); pairTests[k] = r; if (!drop && h === hz && !r.miss) plainAddResults(lg, y, M.fa)[add] = r; } catch (e) { pairTests[k] = { err: e.message }; } } }
    finally { pairBusy = false; DV++; render(); } }
  async function checkPlainAdd(lg, id) {
    const y = yrFor(lg), M = modelFor(lg), B = boardFor(lg);
    if (!y || !M || !B || !B.open || !(B.candidates || B.list).some(x => x.id === id) || plainAddBusy || syncing ||
        (ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3) || window.PHONE_V || !window.SYNC.bbmAnalyzeAdd) return;
    const by = plainAddResults(lg, y, M.fa);
    plainAddBusy = true;
    by[id] = { pending: true }; DV++; render();
    const inputs = nativeInputs(y.lid);
    try { by[id] = { ...await window.SYNC.bbmAnalyzeAdd({ lid: y.lid, league: y.league }, id, null, hzOf(lg)), inputs }; }
    catch (e) { by[id] = { err: e.message }; }
    finally { plainAddBusy = false; DV++; render(); }
  }
  // ---- pickup horizon (owner, 7 Dec): Find Free Agents over the next 7, 14 or 21 days (bbmfaH:, Trade Monster with Rest of Season
  // unticked and the dates set) or the rest of the season (bbmfa:). One switch a league, on the Pickups page; every page reads the same
  // list (Pickups, Do this today, Lineup, Who to drop, the roster labels). A horizon not read yet (or read for another start day) falls
  // back to the rest of the season, and the switch says so. ----
  // 'po' (owner, 9 Dec): today to the end of your fantasy playoffs, its own range (Basketball Monster's Rest of Season runs to the end of
  // the NBA regular season, so it is never used in its place)
  const HZ = [['7', '7 days'], ['14', '14 days'], ['21', '21 days'], ['po', 'To end of playoffs'], ['ros', 'Rest of season']];
  const hzOf = lg => { const h = S(lg).hz; return HZ.some(x => x[0] === h) ? h : 'ros'; };
  function faFor(lg, M, range) { const hz = range || hzOf(lg); if (hz === 'ros') return { F: M.fa, hz, used: 'ros' };
    const l0 = leaguesKnown().find(x => x.league === lg); const h = l0 && (ST['bbmfaH:' + l0.lid] || {})[hz];
    const fresh = h && h.by && Object.keys(h.by).length && h.start && h.start >= addDayS(usTodayS(), -1);
    // 9.6.1 review: a playoff list counts only while its end is your fantasy playoffs' end in Yahoo's current settings
    if (fresh && hz === 'po') { const pe = seasonState(lg).poEnd; if (!pe || h.end !== pe) return { F: null, hz, used: hz, missing: pe ? 'read for playoffs ending ' + h.end + ', Yahoo now says ' + pe : 'waiting for your Yahoo playoff dates' }; }
    return fresh ? { F: h, hz, used: hz } : { F: null, hz, used: hz, missing: h && h.err ? 'not read: ' + h.err : 'not read yet' }; }
  const usTodayS = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  const addDayS = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  // the dates of the range picked on Pickups: today to the range's end (its read dates when read), the end of your fantasy playoffs, or
  // the end of the regular season (to = null)
  function rangeOf(lg, M) { const hz = hzOf(lg), f = faFor(lg, M), from = usTodayS(); if (hz === 'ros') return { hz, from, to: null };
    if (f.F && f.F.end) return { hz, from, to: f.F.end }; if (hz === 'po') return { hz, from, to: seasonState(lg).poEnd || null };
    return { hz, from, to: addDayS(from, +hz - 1) }; }
  // pickup facts (owner, 9 Dec, decisions C and D; corrected 9.6.1): his team's games in the range, possible starts and Basketball Monster's
  // rest-of-season minutes. A possible start = a day with a game for his team and an active spot left free by Basketball Monster's own lineup
  // for that day (Team Lineup Schedule, bbmlu:), as Yahoo's roster stands: starters no longer on your Yahoo roster or in an injured-list spot
  // leave their spot free, your players fill spots by Yahoo's eligibility, the drop's spot counts as free. It is NOT a confirmed Yahoo-legal
  // start: Yahoo's positions for a free agent aren't read (his are Basketball Monster's), and today isn't counted (his game may be locked,
  // and an add may not be in place in time). Only days that lineup covers count; the line always gives the span counted.
  const START_SLOT = s => s && !/^(BN|IL)/.test(s);
  const eligOf = pos => { const e = new Set(['Util']); pos.forEach(p => { e.add(p); if (p === 'PG' || p === 'SG') e.add('G'); if (p === 'SF' || p === 'PF') e.add('F'); }); return e; };
  function fitsAll(players, slots) { const m = new Array(slots.length).fill(-1);
    const tryP = (i, seen) => { for (let j = 0; j < slots.length; j++) { if (seen[j] || !players[i].has(slots[j])) continue; seen[j] = true; if (m[j] < 0 || tryP(m[j], seen)) { m[j] = i; return true; } } return false; };
    for (let i = 0; i < players.length; i++) if (!tryP(i, new Array(slots.length).fill(false))) return false; return true; }
  function pickFacts(lg, M, id, drop) { const P = M && M.P[id]; if (!P) return null; const R = rangeOf(lg, M); const days = teamDays(P.t, R.from, R.to, lg);
    const out = { games: days ? days.size : null, min: P.ros && Number.isFinite(P.ros.m) ? P.ros.m : null, minRos: R.hz !== 'ros', possible: null, from: null, through: null, past: false, yahooConfirmed: false };
    const l0 = leaguesKnown().find(x => x.league === lg); const lu = l0 && ST['bbmlu:' + l0.lid]; const sp = l0 && ST['ysetp:' + l0.lid]; const y = yrFor(lg);
    const slots = ((sp && sp.slots) || []).filter(START_SLOT); if (!lu || !lu.days || !slots.length || !days || !y || !y.rows) return out;
    const yrow = {}; y.rows.forEach(r => { yrow[K(r.name)] = r; });
    const posOf = x => String((M.P[x] || {}).pos || '').toUpperCase().split(/[\s,/]+/).filter(Boolean);
    const dropN = drop && M.P[drop] ? K(M.P[drop].n) : null; const first = addDayS(R.from, 1); let n = 0, last = null, from = null;
    Object.keys(lu.days).sort().filter(d => d >= first && (!R.to || d <= R.to)).forEach(d => { const day = lu.days[d]; if (!day || day.bad) return; from = from || d; last = d; if (!days.has(d)) return;
      const st = (day.start || []).filter(x => String(x.id) !== String(drop) && K(x.name) !== dropN).map(x => ({ x, r: yrow[K(x.name)] })).filter(o => o.r && !/^IL/.test(o.r.slot || ''))
        .map(o => { const el = (o.r.elig || []).filter(START_SLOT); return el.length ? new Set(el) : eligOf(posOf(o.x.id)); });
      if (fitsAll(st.concat([eligOf(posOf(id))]), slots)) n++; });
    if (!last) return out; out.possible = n; out.from = from; out.through = last; out.past = !R.to || R.to > last; return out; }
  // one wording for phone and desktop (9.6.1): the span counted always shown; minutes named as rest of season beside a shorter range
  const startsTxt = f => f && f.possible != null ? 'possible starts ' + f.possible + ' (' + fmtD(f.from) + (f.through !== f.from ? ' to ' + fmtD(f.through) : '') + ')' : '';
  const minTxt = f => f && f.min != null ? f.min.toFixed(1) + (f.minRos ? ' min a game, rest-of-season projection' : ' min a game') : '';
  const STARTS_NOTE = "Possible starts: days from tomorrow with an active spot Basketball Monster's lineup leaves free, on his Basketball Monster positions. Not confirmed against Yahoo's positions for him or game locks.";
  const factsLine = (f, o) => !f ? '' : [!(o && o.noGames) && f.games != null ? f.games + ' game' + (f.games === 1 ? '' : 's') : '', startsTxt(f), minTxt(f)].filter(Boolean).join(' · ');
  // trades over (owner, 9 Dec): Rest of season (Find Trades, bbmtm:) or to the end of your fantasy playoffs (bbmtmH:<lid>.po), its own
  // list; asks from the deal builder and Create a trade go to Trade Monster on the period picked. Yahoo's own trade page stays on Rest of season.
  // ranks over the range picked (owner, 10 Dec): beside every name on Transactions and on the player card. 7, 14 and 21 days = results so
  // far over the LAST 7, 14, 21 days (Basketball Monster's Player Rankings; Yahoo's Average Stats ranks, which have 30 days, not 21).
  // Playoffs and rest of season = Basketball Monster's rest-of-season projection and Yahoo's season average. Display only, never advice.
  const RKT = { 7: ['7', 'l7', '7 days', '7 days'], 14: ['14', 'l14', '14 days', '14 days'], 21: ['30', 'l21', '30 days', '21 days'], season: ['season', 'season', 'season', 'season'] };
  const yrkMemo = new WeakMap();
  function ranksOf(lg, M, id, k) { const t = RKT[k], l = leaguesKnown().find(x => x.league === lg), X = (l && ST['yrk:' + l.lid]) || {}; const yk = t ? t[0] : 'season', src = X[yk];
    let m = yrkMemo.get(M); if (!m || m.X !== X) yrkMemo.set(M, m = { X }); if (src && !m[yk]) { m[yk] = {}; Object.entries(src.by).forEach(([y, r]) => { const i = M.ofYid(y, { n: (X.names || {})[y] }); if (i) m[yk][i] = r; }); }
    return { y: (yk === 'season' && M.yrank && M.yrank(id)) || (m[yk] || {})[id] || null, b: t ? ((((ST.bbmpast || {})[t[1]] || {})[id]) || {}).rank || null : (M.brank && M.brank(id)) || null }; }
  const rankHead = k => { const t = RKT[k]; return { y: t ? t[2] : 'season', b: t ? t[3] : 'projected', yt: t ? (k === 'season' ? "Yahoo's average-stats rank this season" : "Yahoo's average-stats rank over the last " + t[2] + (k === '21' ? ' (Yahoo has no 21 days)' : '')) : "Yahoo's average-stats rank this season", bt: t ? (k === 'season' ? "Basketball Monster's rank this season" : "Basketball Monster's rank over the last " + t[3]) : "Basketball Monster's rank on its rest-of-season projection" }; };
  const TPZ = HZ; // the same ranges as free agents (owner, 10 Dec)
  const tpzOf = lg => { const z = S(lg).tpz; return TPZ.some(x => x[0] === z) ? z : 'ros'; };
  function tmFor(lg, M) { const pz = tpzOf(lg); if (pz === 'ros') return { tm: M && M.tm, pz };
    const l0 = leaguesKnown().find(x => x.league === lg); const H = l0 && (ST['bbmtmH:' + l0.lid] || {})[pz];
    if (!(H && H.by && Object.keys(H.by).length)) return { tm: null, pz, missing: H && H.err ? 'not read: ' + H.err : 'not read yet' };
    // 9.6.1 review: only while its dates still match: started yesterday or today, ending on Yahoo's current playoff end
    const pe = seasonState(lg).poEnd, p = H.period || {}; const days = pz !== 'po';
    if (days) { if (p.key !== pz || !p.end || !(p.start >= addDayS(usTodayS(), -1))) return { tm: null, pz, missing: 'not read yet today' }; }
    else if (!pe || p.key !== 'po' || p.end !== pe || !(p.start >= addDayS(usTodayS(), -1))) return { tm: null, pz, missing: !pe ? 'waiting for your Yahoo playoff dates' : p.end !== pe ? 'read for playoffs ending ' + p.end + ', Yahoo now says ' + pe : 'not read yet today' };
    return { tm: M ? window.CTX.tradeListNow(M, yrFor(lg), H, M.sigs) : H, pz }; }
  const TM_STALE = 'A roster changed since these swaps were read, so the old numbers are hidden. Trade Monster is asked again on the next sync.';
  function tpzSwitch(lg, M) { const f = tmFor(lg, M), p = f.tm && f.tm.period;
    return `<div class="card hzc"><div class="hzh"><b>Trades over</b>${f.missing ? `<span class="sub">${esc((TPZ.find(x => x[0] === f.pz) || [])[1])} ${esc(f.missing)}: no swaps shown for it until it is</span>` : f.pz !== 'ros' && p ? `<span class="sub">${esc(fmtD(p.start))} to ${esc(fmtD(p.end))}</span>` : ''}</div><div class="seg pickseg hzseg">${TPZ.map(([k, t]) => `<button data-tpz="${k}" class="${f.pz === k ? 'on' : ''}" aria-pressed="${f.pz === k}">${t}</button>`).join('')}</div></div>`; }
  // projection revisions (owner, 9 Dec, decision E: a time reference is fine): Basketball Monster's rest-of-season numbers today against
  // its oldest daily copy (up to a week back, bx rev). Games left are Basketball Monster's raw numbers, with his team's scheduled games since
  // beside them (games left fall as his team plays). Shown as Basketball Monster's two numbers; never used in advice. null = nothing changed or one copy.
  function revOf(lg, M, id) { const l0 = leaguesKnown().find(x => x.league === lg); const R = l0 && (ST['bx:' + l0.lid] || {}).rev; if (!R) return null;
    const days = Object.keys(R).sort(); if (days.length < 2) return null; const d0 = days[0], d1 = days[days.length - 1]; const a = R[d0][id], b = R[d1][id]; if (!a || !b) return null;
    const out = []; const P = M && M.P[id]; const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
    if (Number.isFinite(a.m) && Number.isFinite(b.m) && r1(a.m) !== r1(b.m)) out.push(['Minutes', r1(a.m).toFixed(1), r1(b.m).toFixed(1)]);
    const played = P ? teamGames(P.t, d0, addDayS(d1, -1), lg) : null;
    // 9.6.1 review: Basketball Monster's raw games left whenever they changed, with his team's games since as context (never adjusted away)
    if (Number.isFinite(a.g) && Number.isFinite(b.g) && a.g !== b.g) out.push(['Games left', a.g, b.g, played]);
    (M ? M.ctx.cats : Object.keys(b.st)).forEach(c => { const x = a.st[c], y = b.st[c]; if (!Number.isFinite(x) || !Number.isFinite(y)) return; const pc = /p$/.test(c) && c !== 'p';
      const f = pc ? r3 : r1; if (f(x) !== f(y)) out.push([NN(c), pc ? f(x).toFixed(3) : f(x).toFixed(1), pc ? f(y).toFixed(3) : f(y).toFixed(1)]); });
    return out.length ? { since: d0, to: d1, rows: out } : null; }
  const revText = v => !v ? '' : 'Basketball Monster since ' + fmtD(v.since) + ': ' + v.rows.map(r => r[0].toLowerCase() + ' ' + r[1] + ' → ' + r[2] + (r[0] === 'Games left' ? (r[3] != null ? ' (his team has played ' + r[3] + ' since)' : ' (his team schedule since unknown)') : '')).join(', ');
  function hzSwitch(lg, M) { const f = faFor(lg, M), lab = k => (HZ.find(x => x[0] === k) || [])[1];
    return `<div class="card hzc"><div class="hzh"><b>Pickups over</b>${f.missing ? `<span class="sub">${esc(lab(f.hz))} ${esc(f.missing)}: nothing shown for this range until it is</span>` : f.used !== 'ros' ? `<span class="sub">${esc(f.F.start)} to ${esc(f.F.end)}</span>` : ''}</div><div class="seg pickseg hzseg">${HZ.map(([k, t]) => `<button data-hz="${k}" class="${f.hz === k ? 'on' : ''}" aria-pressed="${f.hz === k}">${t}</button>`).join('')}</div></div>`; }
  function boardFor(lg, punt) { const M = modelFor(lg); if (!M || !M.ctx.has.ros) return null; const k = boardKeep(lg, M); const FX = faFor(lg, M);
    const fas = M.L.fas.filter(id => !k.taken.has(K(M.P[id].n)));
    const pu = punt === undefined ? M.ctx.punt : (punt && punt.length ? punt : null); const open = openSpots(lg);
    const sig = [...k.keep].sort().join(',') + '|' + fas.join(',').length + '|' + fas.length + '|' + (pu || []).join(',') + '|' + open + '|' + (FX.F ? FX.F.ts : 0) + '|' + (M.fa ? M.fa.ts : 0) + '|' + FX.used + '|' + Object.keys(k.dropAt || {}).join(',') + '|' + [...k.recent].join(',') + '|' + (ST.bbmpast || {}).ts + '|' + pick99(lg);
    return memo('board|' + lg + '|' + sig, () => { try { const me = M.L.teams.find(t => t.tid === M.L.me); if (!me) return null;
      // your players as they stand, with no value of our own: Find Free Agents fills the list (bbmBoard)
      const b = { mine: me.ids.map(id => ({ id, keep: k.keep.has(id) })), keep: k.keep, dropped: k.dropAt || {}, punt: pu, open: open > 0 ? open : 0, weeks: (M.ctx.days.ros || 140) / 7 };
      // owner, 8 Dec (review F01): no top-half rule. Only the players you protect (and injured-list spots) are never a suggested drop
      b.lvOf = id => { const r = (M.P[id] || {}).ros; return r && r.lv != null ? r.lv : null; };
      // each free agent has his own best drop among your streaming spots (owner, 28 Dec). Anyone else healthy only when he ranks behind that free
      // agent both over the last 14 days and on the rest-of-season projection, and the swap beats the best spot's by your pickup bar
      const sp = spotsOf(lg, M, k, me.ids); b.spots = new Set(sp.map(x => x.id)); b.drop = sp[0] ? sp[0].id : null; b.bar = pick99(lg);
      b.behind = (fa, id) => ['14', 'ros'].every(z => { const x = ranksOf(lg, M, fa, z).b, y = ranksOf(lg, M, id, z).b; return x && y && x < y; });
      b.hz = FX; b.rosOnly = FX.used !== 'ros'; return bbmBoard(b, M, fas, open ? plainFor(lg, yrFor(lg), M, FX.used) : {}, FX.F || null); } catch (e) { console.error(e); return null; } }); }
  // ---- pickups start from Basketball Monster (7.52.0): Trade Monster's "Find Free Agents" with each of your players as the drop
  // (bbmfa:<lid>, every 2.5 hours and after any league add/drop). Your Win% change x 99 = category matchups won out Win% points over the rest of the season. The
  // board keeps its drop rules (never an injured-list spot or a player you protect) and only sifts BBM's lists. ----
  // free agent -> the drops he may be suggested with, from a Find Free Agents list (the rule above)
  function pairsOf(b, by, ok) { const mine = new Set(b.mine.map(x => x.id)), A = {}; Object.entries(by || {}).forEach(([drop, rows]) => { if (!mine.has(drop) || b.keep.has(drop)) return; rows.forEach(r => { if (ok.has(r.id)) (A[r.id] = A[r.id] || []).push({ drop, d: r.d, after: r.after }); }); });
    if (b.spots) Object.keys(A).forEach(id => { const s = A[id].filter(x => b.spots.has(x.drop)); const top = Math.max(0, ...s.map(x => x.d)); const o = A[id].filter(x => !b.spots.has(x.drop) && x.d * 100 >= top * 100 + b.bar - 1e-9 && b.behind(id, x.drop)); const L = s.concat(o); if (L.length) A[id] = L; else delete A[id]; });
    return A; }
  function bbmBoard(b, M, fas, plain = {}, FX) { const F = FX === undefined ? M.fa : FX; b.coverage = F && F.coverage; b.bbm = !!(F && F.by && (Object.keys(F.by).length || b.coverage)); if (!b.bbm) { b.list = []; b.you = () => null; return b; }
    const ok = new Set(fas), mine = new Set(b.mine.map(x => x.id)), pair = {}; const nc = M.ctx.cats.length; const best = pairsOf(b, F.by, ok); const any = {};
    Object.entries(F.by).forEach(([drop, rows]) => { if (!mine.has(drop)) return; rows.forEach(r => { if (!ok.has(r.id)) return; pair[r.id + '|' + drop] = r.d; any[r.id] = 1; }); });
    if (b.open) {
      // A swap list can suggest whom to inspect, but only an exact plain-add answer can score the move.
      const candidates = Object.keys(any).map(id => {
        const result = plain[id];
        const good = result && Number.isFinite(result.delta) && result.echo === true && result.period; const exact = good && result.period.mode === 'ros' ? result.delta : null;
        const delta = !b.rosOnly ? exact : good && result.period.mode === 'range' && b.hz && result.period.key === b.hz.used ? result.delta : null; // only an answer over the range picked scores it
        return { id, drop: null, you: delta == null ? null : delta * 100,
          gain: delta == null ? null : delta * nc, ros: exact == null ? null : exact * 100, alt: null, check: result };
      }).sort((a, b) => (b.gain ?? -Infinity) - (a.gain ?? -Infinity) ||
        (M.P[a.id].rank || Infinity) - (M.P[b.id].rank || Infinity));
      b.unscored = candidates.filter(x => x.gain == null).length;
      b.candidates = candidates;
    } else b.candidates = Object.entries(best).map(([id, ds]) => {
      ds.sort((x, y) => y.d - x.d);
      return { id, drop: ds[0].drop, after: ds[0].after, you: ds[0].d * 100, gain: ds[0].d * nc,
        alt: ds[1] ? { drop: ds[1].drop, you: ds[1].d * 100 } : null };
    }).sort((a, b) => b.gain - a.gain);
    b.list = b.candidates.slice(0, 30);
    b.predictedGain = (add, drop) => { const d = pair[add + '|' + drop]; return Number.isFinite(d) ? d * nc : null; };
    b.you = (add, drop) => { const d = pair[add + '|' + drop]; return d == null ? null : d * 100; }; b.ts = F.ts; b.pool = ok;
    return b; }
  const pick99 = lg => (PICK[S(lg).pick] || PICK.std).b99; // a pickup's minimum, Win% points
  // this week in Basketball Monster's Matchup Monster: its win chance per category and its "free agents to consider", with games left
  function mmWeek(lg) { const t = usToday(); return weeks(lg).filter(w => w.start <= t && w.end >= t && !w.synthetic && w.players).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0] || null; }
  const gamesLeft = (m, id) => { const p = m && m.players.find(x => x.bbm === id); return p ? p.games.filter(g => g && !g.fin && !g.zero).length : null; };
  // ---- the Matchup page starts from Basketball Monster (7.53.0): Matchup Monster's Win Probability per category and its totals
  // (games already played included; your games ticked to the planned lineup by the sync, theirs as imported from Yahoo). Expected
  // categories = the sum of its category chances, compared with an even split. No week odds of our own (retired 29 Nov). ----
  function bbmView(m, p) { if (m && m.synthetic && m.lastGood) m = m.lastGood; if (!m || m.synthetic || !m.bbmWin || !m.totals) return null; const W = m.bbmWin, me = m.totals[m.me] || {}, op = m.totals[m.opp] || {};
    const lab = c => ((p.cats || []).find(x => x.c === c) || {}).label || window.STRAT.name(c);
    const cats = (m.cats || []).filter(c => W[c] != null).map(c => ({ c, label: lab(c), p: W[c], me: me[c], opp: op[c] })); if (!cats.length) return null;
    const n = cats.length, Ecats = cats.reduce((a, c) => a + c.p, 0);
    return Object.assign({}, p, { cats, ncat: n, need: Math.floor(n / 2) + 1, Ecats, lean: evenLean(Ecats, n), bbm: m }); }
  // ahead / even / behind: Matchup Monster's expected categories against half the categories (owner, 29 Nov: no week odds of our own)
  function evenLean(E, n) { const h = n / 2; return E > h ? { k: 'g', t: 'Above half (' + h + ')' } : E < h ? { k: 'r', t: 'Below half (' + h + ')' } : { k: 'a', t: 'At half (' + h + ')' }; }
  // Matchup Monster's week, as it gives it (owner, 29 Nov: no in-play cut-off or pickup score of our own): every category you play
  // for with its chance, lowest first; behind = under 50%. Its free agents in its own order, with games left and their category
  // values where you're behind.
  function weekHoles(lg, M) { const m = mmWeek(lg); if (!m || !m.bbmWin) return null; const W = m.bbmWin;
    const cats = (m.cats || []).filter(c => W[c] != null && !(M.ctx.punt || []).includes(c)).sort((a, b) => W[a] - W[b]); const behind = cats.filter(c => W[c] < 0.5); const seen = new Set();
    const side = m.t2 && m.me && m.t2.name === m.me ? 1 : 0; // your team's list
    const fas = m.players.filter(p => p.type === 'fa' && p.side === side && p.bbm && !seen.has(p.bbm) && seen.add(p.bbm)).map(p => ({ id: p.bbm, n: p.name, g: gamesLeft(m, p.bbm), inj: p.inj, cv: p.catV || {} })).filter(x => x.g);
    return { m, W, cats, behind, fas, n: seen.size }; }
  // a pickup against your matchup (owner, 28 Dec): Matchup Monster's projected totals with one player in and one out, by plain arithmetic. Added =
  // his per-game projection there x the games he could start (from tomorrow; a legal spot with everyone else of yours who plays that day started);
  // taken off = the drop's, counted the same way. Percentages from makes and attempts. Each category then reads: turned your way, given away, or closer. No chances of ours.
  // score only sorts (owner, 2 Jan): each category's change x how close it is, which is Matchup Monster's chance (50% counts in full, 0% and 100% not at all), on
  // Matchup Monster's own scale for that category (unit). Extra in a category already won or lost
  // counts for nothing by itself (0% and 100% weigh 0). A punted category counts only when this one move takes it from behind to ahead.
  const mmWeeks = lg => { const t = usToday(); const L = weeks(lg).filter(w => w.end >= t && !w.synthetic && w.players && w.totals && w.days); const pickW = f => L.filter(f).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : (b.ts || 0) - (a.ts || 0))[0] || null; return { now: pickW(w => w.start <= t), next: pickW(w => w.start > t) }; };
  function weekFit(lg, M, m) { if (!m) return null; const l0 = leaguesKnown().find(x => x.league === lg); const slots = (((l0 && ST['ysetp:' + l0.lid]) || {}).slots || []).filter(START_SLOT); if (!slots.length) return null;
    const side = m.t2 && m.me && m.t2.name === m.me ? 1 : 0; const T = m.totals[m.me], O = m.totals[m.opp]; if (!T || !O) return null; const from = addDayS(usToday(), 1); const y = yrFor(lg); const yel = {}, yil = new Set(((y && y.rows) || []).filter(r => /^IL/.test(r.slot || '')).map(r => K(r.name))); ((y && y.rows) || []).forEach(r => { yel[K(r.name)] = (r.elig || []).filter(START_SLOT); });
    const cur = m.players.filter(p => p.type === 'cur' && p.side === side && p.bbm); const fa = {}; m.players.forEach(p => { if (p.type === 'fa' && p.side === side && p.bbm) fa[p.bbm] = p; });
    const el = p => { const e = yel[K(p.name)] || []; return e.length ? new Set(e) : eligOf(String((M.P[p.bbm] || {}).pos || p.pos || '').toUpperCase().split(/[\s,/]+/).filter(Boolean)); };
    const on = (p, i) => { const g = p.games[i]; return !!(g && !g.zero && !g.fin) && !yil.has(K(p.name)); }; const days = m.days.map((d, i) => [typeof d === 'string' ? d : d.date, i]).filter(x => x[0] >= from);
    const vol = k => cur.reduce((a, p) => a + p.games.filter(g => g && g.on && !g.zero).length * (+(p.st || {})[k] || 0), 0); const V = { fga: vol('fga'), fta: vol('fta') };
    const P = m.bbmWin || {}, PUNT = M.ctx.punt || [], cats = (m.cats || []).filter(c => T[c] != null && O[c] != null && P[c] != null); const near = c => 4 * P[c] * (1 - P[c]);
    // how big a gap is in each category, read off Matchup Monster itself: 90 points ahead = 82% gives its scale for points. A category too level or too one-sided to read takes the others' typical scale times how much players differ in it
    const both = m.players.filter(p => p.type === 'cur' && p.st), med = v => v.sort((x, y) => x - y)[v.length >> 1]; const pct = c => c === 'fg%' || c === 'ft%', mkOf = c => c === 'fg%' ? 'fg' : 'ft'; const zOf = p => { let lo = -4, hi = 4; for (let k = 0; k < 30; k++) { const z = (lo + hi) / 2, t = 1 / (1 + 0.2316419 * Math.abs(z)), q = Math.exp(-z * z / 2) * 0.3989423 * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); if ((z > 0 ? 1 - q : q) < p) lo = z; else hi = z; } return (lo + hi) / 2; };
    const diff = Object.fromEntries(cats.map(c => { const v = both.map(p => pct(c) ? ((+p.st[mkOf(c)] || 0) - O[c] * (+p.st[mkOf(c) + 'a'] || 0)) / (V[mkOf(c) + 'a'] || 1) : +p.st[c] || 0), a = v.reduce((x, y) => x + y, 0) / (v.length || 1); return [c, Math.sqrt(v.reduce((x, y) => x + (y - a) * (y - a), 0) / (v.length || 1))]; }));
    const unit = {}, ratio = []; cats.forEach(c => { const z = P[c] > 0.03 && P[c] < 0.97 ? zOf(P[c]) : 0, g = (c === 'to' ? -1 : 1) * (T[c] - O[c]); if (Math.abs(z) >= 0.2 && g / z > 0) { unit[c] = g / z; if (diff[c] > 0) ratio.push(unit[c] / diff[c]); } }); const typ = ratio.length ? med(ratio) : 1; cats.forEach(c => { if (!unit[c]) unit[c] = typ * diff[c]; });
    const EL = new Map(cur.map(p => [p, el(p)]));
    const calc = (add, drop) => { const a = fa[add]; if (!a || !a.st) return null; const d = drop ? cur.find(p => p.bbm === String(drop)) : null; if (drop && !d) return null; /* read before he joined your team: nothing to compare yet */ const ea = el(a); let n = 0, off = 0;
      days.forEach(([, i]) => { const others = cur.filter(p => p !== d && on(p, i)).map(p => EL.get(p)); if (d && on(d, i) && fitsAll(others.concat([EL.get(d)]), slots)) off++; const g = a.games[i]; if (g && !g.zero && !g.fin && fitsAll(others.concat([ea]), slots)) n++; });
      if (!n) return { n: 0, off, rows: [], score: -1e9 }; const D = k => n * (+a.st[k] || 0) - (d ? off * (+(d.st || {})[k] || 0) : 0); const rows = [], skip = [];
      cats.forEach(c => { let to; if (c === 'fg%' || c === 'ft%') { const mk = c === 'fg%' ? 'fg' : 'ft', at = mk + 'a'; const v = V[at] + D(at); if (!(v > 0)) return; to = (T[c] * V[at] + D(mk)) / v; } else if (Number.isFinite(+a.st[c]) && a.st[c] != null) to = T[c] + D(c); else { skip.push(c); return; }
        const s = c === 'to' ? -1 : 1; const g0 = s * (T[c] - O[c]), g1 = s * (to - O[c]); const e = /%/.test(c) ? 0.001 : 0.5; /* less than the totals' own rounding is level */ const kind = g0 <= 0 && g1 >= e ? 'won' : g0 >= 0 && g1 <= -e ? 'lost' : g0 <= 0 && g1 > g0 ? 'closer' : g0 > 0 && g1 < g0 ? 'thinner' : g0 < 0 && g1 < g0 ? 'further' : g1 > g0 ? 'safer' : 'same';
        const punt = PUNT.includes(c); if (punt && kind !== 'won') return;
        const pt = unit[c] > 0 ? near(c) * (g1 - g0) / unit[c] : 0; rows.push({ c, me: T[c], to, opp: O[c], win: P[c], punt, kind, pt }); });
      return { n, off, rows, skip, score: rows.reduce((x, r) => x + r.pt, 0) }; };
    return { m, cats, calc, unit, fas: Object.keys(fa), close: cats.filter(c => !PUNT.includes(c) && P[c] >= 0.25 && P[c] <= 0.75).sort((a, b) => near(b) - near(a)).map(c => ({ c, me: T[c], opp: O[c], win: P[c] })) }; }
  // the pickups that help that matchup most, each with the streaming spot it helps most in place of (nobody with an open spot). A swap Basketball
  // Monster says costs you Win% over the range picked is left out.
  function weekPicks(lg, M, B, m, n = 5) { const F = weekFit(lg, M, m); if (!F || !B || !B.pool) return null; const drops = B.open ? [null] : [...(B.spots || [])]; const out = [];
    F.fas.filter(id => B.pool.has(id) && M.P[id] && !/^(O|OUT|INJ|SUSP|NA|OFS)\b/i.test(String(M.P[id].inj || ''))).forEach(id => { let best = null; drops.forEach(d => { const v = d ? B.you(id, d) : null; if (v != null && v < 0) return; const r = F.calc(id, d); if (r && r.n && r.score > 1e-9 && (!best || r.score > best.score + 1e-9)) best = Object.assign({ id, drop: d, you: v }, r); }); if (best) out.push(best); });
    return Object.assign(F, { picks: out.sort((a, b) => b.score - a.score || (b.you ?? -99) - (a.you ?? -99)).slice(0, n) }); }
  // his Basketball Monster values in the categories Matchup Monster has you behind in: "steals +0.8, blocks −0.2"
  const behindW = (H, cv) => H.behind.filter(c => cv[c] != null).map(c => window.STRAT.name(c) + ' ' + (cv[c] > 0 ? '+' : cv[c] < 0 ? '−' : '') + Math.abs(cv[c]).toFixed(1)).join(', ');
  // ---- trades start from Basketball Monster (7.50.0): Trade Monster's "Find Trades" list for each of your players and its Win% change
  // for both teams, as category matchups won out Win% (Win% x 99: 11 opponents x 9 categories, or 9 x 11). The co-pilot only checks
  // them: your gain clears your bar, they don't lose more than themMin, and the two
  // players' Yahoo ranks look fair to the other manager (the rank filter). Deals that clear the bar but fail a check are kept, with the reason. ----
  // Yahoo's view of a one-for-one (owner, 25 Nov: Yahoo's rank is often all other managers look at): yours (ra) times the fairness
  // setting must be no worse than theirs (rb). Directional and relative: 105 for 93 is close, 105 for 5 isn't, 105 for 200 they'd take.
  const fairMin = lg => S(lg).fairMin != null ? +S(lg).fairMin : 0.8; // one-for-one Yahoo rank filter: your player's Yahoo rank within this share of theirs
  const bar99 = lg => S(lg).bar99 != null ? +S(lg).bar99 : 3, themMin = lg => S(lg).themMin != null ? +S(lg).themMin : -1;
  const of99 = v => { const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(1); }; // Win% points, one decimal (display only)
  // One reading per swap (owner, 1 Dec): Find Trades' daily list, unless Trade Monster's Analyze Trade has scored that exact
  // one-for-one more recently (tmx:, saved by every ask on the PC or from the phone); then that newer answer, everywhere.
    function tmDeals(lg, M) { const TF = tmFor(lg, M), tm = TF.tm, pz = TF.pz, sfx = pz !== 'ros' ? '@' + pz : ''; if (!tm || !tm.by) return null; const bar = bar99(lg), tmin = themMin(lg), fm = fairMin(lg);
    const l0 = leaguesKnown().find(x => x.league === lg); const TX = (l0 && ST['tmx:' + l0.lid]) || {}; const txTs = Object.values(TX).reduce((a, x) => Math.max(a, x.ts || 0), 0);
    return memo('tm|' + lg + '|' + pz + '|' + tm.ts + '|' + (tm.stale ? 'stale' : '') + '|' + ((M.sigs && yrFor(lg)) || {}).ts + '|' + txTs + '|' + ((l0 && ST['lgscan:' + l0.lid]) || {}).ts + '|' + bar + '|' + tmin + '|' + fm, () => {
      const own = {}; M.L.teams.forEach(t => t.ids.forEach(id => own[id] = t.tid)); const mine = new Set((M.L.teams.find(t => t.tid === M.L.me) || {}).ids || []);
      const yr = id => (M.yrank && M.yrank(id)) || null; const by = {};
      Object.entries(tm.by).forEach(([give, rows]) => { if (!mine.has(give)) return; // traded away since Trade Monster was read
        // C03 (10 Dec): on a date-range list his own list must be on the list's window (his own dates); another window or none recorded =
        // not shown, and no exact answer stands in for it. The Rest of Season list (bbmtm:) only ever holds Rest of Season reads.
        const per = pz !== 'ros' ? window.SYNC.periodOf(tm, give) : (tm.period || {}); if (pz !== 'ros' && !window.SYNC.samePeriod(per, tm.period)) return;
        const listTs = (tm.read || {})[give] || (tm.batchRead || {})[give] || tm.ts;
        const deals = rows.filter(r => Number.isFinite(r.t1) && Number.isFinite(r.t2)).map(r => { const x = TX[give + '>' + r.id + sfx], xs = x ? window.CTX.tmxState(x, { listTs, tid: own[r.id] ? String(own[r.id]) : null, sigs: M.sigs, period: pz, start: per.start, end: per.end }) : null, ex = xs && xs.use ? x : null;
          const pts = side => ex && ex.outlook && ex.outlook[side] ? Math.round((ex.outlook[side].after - ex.outlook[side].before) * 1000) / 10 : null;
          const you = ex ? ex.you : r.t1, them = ex ? ex.them : r.t2, at = ex ? ex.ts : listTs, how = ex ? 'Analyze Trade' : 'Find Trades', tid = own[r.id] && own[r.id] !== M.L.me ? own[r.id] : null; const ra = yr(give), rb = yr(r.id); const why = [];
          if (!tid) why.push('not on another team any more'); if (them < tmin) why.push('they lose ' + Math.abs(them).toFixed(1) + ' Win%');
          const rank = window.CTX.tradeRankScreen(ra, rb, fm);
          if (!rank.pass) why.push(rank.note);
          // your side of the same rank check (owner, 23 Dec): information only, it never hides a swap
          const giveUp = !rank.none && fm > 0 && rb * fm > ra ? 'You give up the better Yahoo rank (' + ra + ' for ' + rb + ')' : null;
          return { id: r.id, give, giveUp, you, them, was: r.t1, exact: xs, rawYou: ex ? pts('you') ?? r.t1 : r.t1, rawThem: ex ? pts('them') ?? r.t2 : r.t2, at, how, tid, ra, rb, rank, why }; });
        const clear = deals.filter(d => d.you >= bar);
        by[give] = { ok: clear.filter(d => !d.why.length).sort((a, b) => b.you - a.you || b.them - a.them), no: clear.filter(d => d.why.length).sort((a, b) => b.you - a.you),
          // small gains (owner, 7 Dec: shown, never hidden): +1 up to the bar, no flags; display only, never a verdict or a label
          small: deals.filter(d => d.you > 0 && d.you < bar).sort((a, b) => b.you - a.you || b.them - a.them), all: deals, n: rows.length,
          // you asked Trade Monster about this exact swap and it no longer helps you: named with both numbers, so it doesn't just vanish (10 Dec)
          off: deals.filter(d => d.how === 'Analyze Trade' && d.you <= 0 && d.was > 0).sort((a, b) => b.at - a.at) }; });
      const tgt = {}, k = d => (d.why.length ? 0 : 1000) + d.you; Object.values(by).forEach(x => x.ok.concat(x.no).forEach(d => { if (!tgt[d.id] || k(d) > k(tgt[d.id])) tgt[d.id] = d; }));
      const tgtSmall = {}; Object.values(by).forEach(x => x.small.filter(d => !d.why.length).forEach(d => { if (!tgt[d.id] && (!tgtSmall[d.id] || d.you > tgtSmall[d.id].you)) tgtSmall[d.id] = d; }));
      return { ts: tm.ts, stale: !!tm.stale, pz, period: tm.period || null, by, tgt, tgtSmall, bar, tmin }; }); }
  // ---- the Finder's swaps (owner, 23 Dec: it offered an injured star for rotation players, 21 swaps of 24). Trade Monster's gains as given; two
  // sifts on top. (1) Your injured-list players are left out unless you include them (S.find.il): Basketball Monster takes off the games he
  // misses, but on the injured list he costs you no roster spot meanwhile. (2) A swap must beat the best free agent in that player's place
  // on Find Free Agents over the same range (level isn't better); a range not read yet sifts nothing and says so (faRead). `give` = one of your players only. ----
  const bestFaOf = (lg, M, range) => { const F = ((faFor(lg, M, range).F || {}).by) || {}, taken = boardKeep(lg, M).taken; const pool = new Set(M.L.fas.filter(id => !taken.has(K(M.P[id].n))));
    return id => (F[id] || []).reduce((b, r) => pool.has(r.id) && (!b || r.d * 100 > b.you) ? { id: r.id, you: r.d * 100 } : b, null); };
  function finderDeals(lg, M, give) { const TD = tmDeals(lg, M); if (!TD) return null; const inclIl = !!(S(lg).find || {}).il, fa = bestFaOf(lg, M, TD.pz), r1 = v => Math.round(v * 10); const by = {}; let ilOut = 0, faOut = 0, faRead = true;
    const nIl = [...(M.ilIds || [])].filter(id => TD.by[id]).length;
    Object.entries(TD.by).forEach(([id, x]) => { if (!inclIl && M.ilIds && M.ilIds.has(id)) { ilOut += x.ok.length; return; }
      const f = fa(id); if (!f) faRead = false; const beats = d => !f || r1(d.you) > r1(f.you); faOut += x.ok.filter(d => !beats(d)).length;
      by[id] = { ok: x.ok.filter(beats), no: x.no.filter(beats), small: x.small.filter(beats), fa: f }; });
    const all = (S(lg).find || {}).kind === 'all'; const givers = Object.keys(by).filter(id => by[id].ok.length || by[id].small.some(d => !d.why.length) || (all && by[id].no.length)).sort((a, b) => ((M.P[a] || {}).n || a).localeCompare((M.P[b] || {}).n || b)); const one = givers.includes(give) ? give : null;
    const tgt = {}, tgtSmall = {}, k = d => (d.why.length ? 0 : 1000) + d.you; const use = Object.entries(by).filter(([id]) => !one || id === one).map(e => e[1]);
    use.forEach(x => x.ok.concat(x.no).forEach(d => { if (!tgt[d.id] || k(d) > k(tgt[d.id])) tgt[d.id] = d; }));
    use.forEach(x => x.small.filter(d => !d.why.length).forEach(d => { if (!tgt[d.id] && (!tgtSmall[d.id] || d.you > tgtSmall[d.id].you)) tgtSmall[d.id] = d; }));
    return { by, tgt, tgtSmall, givers, give: one, il: inclIl, nIl, ilOut, faOut, faRead, pz: TD.pz, stale: TD.stale, no: use.flatMap(x => x.no) }; }
  const nSw = n => n + ' swap' + (n === 1 ? '' : 's');
  let finGive = null; // the Finder's Giving filter on the phone: in memory only
  const finderNote = FD => [FD.faOut ? nSw(FD.faOut) + ' left out: a free agent does as much in his place' : '', FD.ilOut ? nSw(FD.ilOut) + ' for your injured-list players left out' : '',
    FD.faRead ? '' : 'Free agents not read yet for some of your players over this range, so those swaps are not compared with one'].filter(Boolean).join('. ');
  // Keep the rounded display used by the trade bar and show the source changes to explain close calls.
  function tmLine(M, d, injT, o) { o = o || {}; const p = M.P[d.id] || {};
    const points = v => of99(v);
    void points; const good = d.you > 0 && d.them >= 0;
    return `<div class="mvl tmd"><div class="tmh"><span class="tmn">${esc(p.n || d.id)}${o.team ? ` · ${o.team}` : ''}</span>${injT ? injT(d.id) : ''}${o.chip ? `<span class="fk g">${esc(o.chip)}</span>` : ''}</div><div class="tmv ${good ? 'plus' : d.you > 0 ? 'mixed' : 'minus'}">You ${of99(d.you)} · <span class="${d.them >= 0 ? '' : 'minus'}">them ${of99(d.them)}</span> Win%</div>${d.ra || d.rb ? `<div class="sub">Ranks: yours Yahoo ${d.ra || '–'} · BBM ${(M.brank && M.brank(d.give)) || '–'}; his Yahoo ${d.rb || '–'} · BBM ${(M.brank && M.brank(d.id)) || '–'}</div>` : ''}${d.rank && d.rank.none ? `<div class="sub">No Yahoo rank for one of them: your rank filter wasn't applied</div>` : ''}${d.why.length ? `<div class="sub">Trade flags: ${esc(d.why.join('; '))}</div>` : ''}${o.warn ? `<div class="sub minus">Warning: ${esc(o.warn)}</div>` : ''}</div>`; }
  // The board selects a long-term pickup. The planner handles lineup fit and timing.
  function boardPick(lg, A) { const B = boardFor(lg); const M = modelFor(lg); if (!B || !M || !B.list.length) return null; const y = yrFor(lg); const s = S(lg);
    { const nx = ynextOf(y); M.L.oppNext = nx && nx.oppTid ? String(nx.oppTid) : null; }
    const bar = pick99(lg); const pk = Array.isArray(s.pickAdds) ? null : (s.pickAdds || {})[0]; const chosen = pk ? (B.candidates || B.list).find(x => (!B.open || x.you != null) && K(M.P[x.id].n) === K(pk)) : null;
    const fd = !B.open && chosen && (s.forceDrop || {})[K(M.P[chosen.id].n)]; let drop = chosen ? chosen.drop : null; if (fd) { const d = B.mine.find(o => !o.keep && K(M.P[o.id].n) === fd); if (d) drop = d.id; }
    const top = chosen || B.list[0]; drop = drop || top.drop; const you = drop === top.drop ? top.you : B.you(top.id, drop);
    // Show scheduled games for context. The lineup planner decides whether the move hurts this week.
    const mw = mmWeek(lg); const ga = gamesLeft(mw, top.id), gd = drop ? gamesLeft(mw, drop) : null; const adds = A ? A.left : 1;
    // the final week has no Monday to wait for: add now or not at all
    const last = seasonState(lg).last;
    const clears = B.open ? top.gain != null && top.gain / M.ctx.cats.length * 100 >= bar : you != null && you >= bar;
    const worth = (!last || adds > 0) && (!!chosen || clears); const wait = worth && !last && !adds;
    // 8.5.0: over Yahoo's limit, no add is possible until the roster fits (the injured-list card names the drop); an IL drop or an
    // open spot that needs an injured player moved first says so
    const rc = rosterCheck(y); const ilDrop = !!(drop && M.ilIds && M.ilIds.has(drop)); const ilMove = rc && (ilDrop || (!drop && rc.freeNow <= 0)) ? ((ilDrop ? rc.movable[0] : rc.moves[0]) || {}).name || null : null;
    if (rc && rc.drops) return { id: top.id, drop: null, add: M.P[top.id].n, dropName: null, open: false, you, season: you, worth: false, wait: false, over: rc.drops, overTxt: `${rc.total} players and room for ${rc.activeCap + rc.ilCap}` };
    return { id: top.id, drop: drop || null, add: M.P[top.id].n, dropName: drop ? M.P[drop].n : null, ilDrop, ilMove, open: !drop, you, season: you, ga, gd, atLeast: top.atLeast, worth, wait, chosen: !!chosen, bar }; }
  // ---- advice log: the board's pick, its top 10 and two simple alternatives, once a day per league. A raw record only (it never
  // feeds advice): tools/advice-backtest.js later checks each pick on what the players actually did, against its prediction and
  // against two alternative targets chosen by projected total value or Yahoo adds. Both use the board's drop selection. ----
  function logAdvice(lg, plannedPick) { const y = yrFor(lg); const B = boardFor(lg), M = modelFor(lg); if (!y || !y.lid || !B || !M || !B.list.length) return;
    const k = 'advlog:' + y.lid, day = usToday(); const old = ST[k] || { v: 1, log: [] }; if (old.log.length && old.log[old.log.length - 1].day === day) return;
    const pk = plannedPick || boardPick(lg); if (!pk || (pk.open && pk.you == null)) return;
    const rc = rosterCheck(y); const openSlot = !!(B.open && rc && rc.freeNow > 0 && !rc.illegal && !pk.over);
    const n = id => id ? M.P[id].n : null, r4 = x => +x.toFixed(4); const kp = boardKeep(lg, M);
    const fas = M.L.fas.filter(id => !kp.taken.has(K(M.P[id].n)));
    const alt = id => { if (!id) return null; if (B.open) return { add: n(id), drop: null, openSlot, gain: null }; const c = (B.candidates || []).find(x => x.id === id); return c ? { add: n(id), drop: n(c.drop), gain: r4(c.gain) } : { add: n(id), drop: null, gain: null, unscored: true }; }; // not in Find Free Agents: logged, never scored
    const bbmTop = fas.filter(id => M.P[id].ros && M.P[id].ros.g > 0).sort((a, b) => (M.P[b].ros.lv || 0) - (M.P[a].ros.lv || 0))[0];
    const hotId = fas.map(id => ({ id, t: M.trend(n(id)) })).filter(x => x.t && (x.t.net || 0) > 0).sort((a, b) => (b.t.net || 0) - (a.t.net || 0)).map(x => x.id)[0];
    const wkEnd = y.weekStart && y.weekStart <= day && y.weekEnd >= day ? y.weekEnd : addDay(day, 6 - (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7);
    const e = { day, week: y.week || null, weekEnd: wkEnd, punt: B.punt || null, cats: M.ctx.cats, weeks: +B.weeks.toFixed(2), bar: pk.bar, gainScope: 'allCategories',
      pick: { add: pk.add, drop: pk.dropName, openSlot: openSlot && pk.open, you: pk.you, gain: pk.drop ? B.predictedGain(pk.id, pk.drop) : null, worth: pk.worth, wait: pk.wait, chosen: pk.chosen },
      list: B.list.slice(0, 10).map(x => ({ add: n(x.id), drop: n(x.drop), openSlot: openSlot && !x.drop, you: x.you, gain: x.drop ? x.gain : null })), bbm: alt(bbmTop), hot: alt(hotId), roster: B.mine.map(x => n(x.id)) };
    ST[k] = { v: 1, log: old.log.concat([e]).slice(-500) }; browser.storage.local.set({ [k]: ST[k] }); }
  // ---- reads on your players (owner's review 25 Nov): one verdict each, from Basketball Monster's numbers only.
  //   best: his best free agent in Find Free Agents (the same free agents Pickups offers: not your recent drops or players taken)
  //   costs ("A free agent does more"): that free agent clears your pickup bar in his place, and no trade does more
  //   sell: Trade Monster has a realistic swap for him that clears your trade bar, worth at least as much as the free agent
  //   keep: everything else
  // Never a drop candidate: injured-list players and your keeps (boardKeep). Other teams' players
  // are read from their Basketball Monster category values only. ----
  function readsFor(lg) { const M = modelFor(lg); const B = boardFor(lg); if (!M || !B) return null; const TD = tmDeals(lg, M);
    return memo('reads|' + lg + '|' + (B.ts || 0) + '|' + hzOf(lg) + '|' + (M.fa ? M.fa.ts : 0) + '|' + (TD ? TD.pz + '|' + TD.ts + '|' + TD.bar + '|' + TD.tmin + '|' + TD.gap : ''), () => {
      const pbar = pick99(lg); const F = (M.fa && M.fa.by) || {}; const pool = B.pool || new Set(); const hurt = boardKeep(lg, M).hurt; // rest of season: letting a player go is a season decision (owner, 28 Dec)
      // each free agent's best drop on Find Free Agents (keeps never count): a player is "A free agent does more" only when he is
      // that free agent's best drop, and only above the bar: Basketball Monster gives Win% in whole points, so a gain that just ties
      // the bar is within its rounding (owner, 15 Dec)
      const top = {}, topBy = {}, may = B.keep ? pairsOf(B, F, pool) : {}; Object.entries(may).forEach(([fa, L]) => L.forEach(r => { if (top[fa] == null || r.d > top[fa]) { top[fa] = r.d; topBy[fa] = r.drop; } })); const can = (fa, id) => (may[fa] || []).some(r => r.drop === id);
      const by = {}; B.mine.forEach(x => { const il = M.ilIds.has(x.id); let best = null, lead = null;
        (F[x.id] || []).forEach(r => { if (!pool.has(r.id)) return; if (!best || r.d > best.d) best = { id: r.id, d: r.d };
          if (can(r.id, x.id) && r.d >= top[r.id] - 1e-9 && (!lead || r.d > lead.d)) lead = { id: r.id, d: r.d }; }); if (best) best.you = best.d * 100; if (lead) lead.you = lead.d * 100;
        const fa = lead && !x.keep && lead.you > pbar + 1e-9 ? lead : null;
        const elsewhere = !fa && best && !x.keep && best.you >= pbar && topBy[best.id] && topBy[best.id] !== x.id ? { drop: topBy[best.id], you: top[best.id] * 100 } : null; const sell = !il && TD && TD.by[x.id] ? TD.by[x.id].ok : [];
        const mixed = (TD ? TD.pz : 'ros') !== 'ros'; const unread = !(F[x.id] || []).length && !(TD && TD.by[x.id]);
        const kind = fa && (!sell.length || mixed || fa.you >= sell[0].you) ? 'costs' : sell.length ? 'sell' : unread ? 'unread' : 'keep';
        by[x.id] = { cats: x.cats, best, fa, elsewhere, sell, il, held: !!x.keep, hurt: hurt.has(x.id), kind, pbar, mixed: mixed && !!fa && sell.length > 0, faRead: !!(F[x.id] || []).length, tmRead: !!(TD && TD.by[x.id]) }; });
      return { by, league: {}, pbar, weeks: B.weeks, B }; }); }
  // ---- health: is every source fresh enough to trust the advice? ----
  // ---- health: quiet when things are fine; one clear button when only you can fix it (a sign-in) ----
  const SIGNIN = { bbm: 'https://basketballmonster.com/Login.aspx', yahoo: 'https://login.yahoo.com/?done=' + encodeURIComponent('https://basketball.fantasysports.yahoo.com/nba') };
  function authHtml() { const a = (ST.health || {}).auth || {}; const ba = ST.bbmAuth || {}; let h = '';
    // the browser emptied the co-pilot's storage (and so your sign-ins): that's a browser setting, and it explains repeated sign-outs
    if (ST.wiped && Date.now() - ST.wiped.ts < 4 * 864e5 && !ST.wipedSeen) h += `<div class="card authc"><div class="h"><span>Firefox is wiping your sign-ins</span><button class="lnk" id="wipedOk">Got it</button></div><div class="sub">Firefox cleared the co-pilot's data ${ago(ST.wiped.ts)}. When that happens it also signs you out of Yahoo and Basketball Monster, which is why you keep having to sign in again. It's a Firefox privacy setting:</div><ol class="sub" style="margin:0 0 4px 16px;padding:0"><li>Firefox Settings → <b>Privacy &amp; Security</b>.</li><li>Under <b>Cookies and Site Data</b>, untick <b>Delete cookies and site data when Firefox is closed</b>. If you'd rather keep it, press <b>Manage Exceptions</b> and add <b>https://basketballmonster.com</b> and <b>https://yahoo.com</b> as <b>Allow</b>.</li><li>Under <b>History</b>, if it says <b>Use custom settings</b>, make sure <b>Clear history when Firefox closes</b> is off, or that its Settings don't include cookies or site data.</li></ol><div class="sub">Your leagues and settings were restored automatically.${ST.bbmAuthKeep ? '' : ' To have your Basketball Monster sign-in restored too, tick the safety-copy option under Settings → Basketball Monster sign-in.'}</div></div>`;
    if (a.yahoo) h += `<div class="card authc"><div class="h"><span>Yahoo signed you out</span></div><div class="sub">Sign in again and tick <b>Stay signed in</b>. The co-pilot carries on by itself as soon as you open any Yahoo Fantasy page.</div><a class="btn small" href="${SIGNIN.yahoo}" target="_blank" rel="noopener">Sign in to Yahoo</a></div>`;
    if (a.bbm) h += `<div class="card authc"><div class="h"><span>Basketball Monster signed you out</span></div><div class="sub">${ba.user ? (ba.lastErr ? 'Automatic sign-in didn\'t work: ' + esc(ba.lastErr) + '. Check the details in Settings (the gear, top right), or sign in yourself.' : 'Signing in again automatically…') : 'Sign in again, or save your Basketball Monster sign-in in Settings (the gear, top right) so the co-pilot does it for you from now on.'} It carries on by itself once you're signed in.</div><a class="btn small" href="${SIGNIN.bbm}" target="_blank" rel="noopener">Sign in to Basketball Monster</a>${ba.user ? '' : ' <button class="lnk" data-open-bbm>Save sign-in</button>'}</div>`;
    return h; }
  function lastGood(lid) { return ((ST.health || {}).lastGood || {})[lid] || 0; }
  // the status pill only speaks up when the advice could be off (Yahoo or BBM data too old). Everything the co-pilot can fix by
  // itself (retries, Matchup Monster falling back to BBM projections, news checks) happens quietly and is listed in Diagnostics
  function healthHtml(lg) {
    const l = leaguesKnown().find(x => x.league === lg); if (!l) return ''; const st = ST['sync:' + l.lid], bx = ST['bx:' + l.lid], y = ST['yr:' + l.lid]; const iss = [];
    const yAge = y ? Date.now() - y.ts : Infinity, bAge = bx && bx.ts && bx.ts.rest ? Date.now() - bx.ts.rest : Infinity; const good = Math.max(lastGood(l.lid) || 0, Math.min(y ? y.ts : 0, bx && bx.ts && bx.ts.rest || 0));
    if (!y && !st) iss.push(['warn', 'Not synced yet']);
    else if (yAge > 8 * 3600e3) iss.push(['bad', 'Yahoo read ' + ago(y ? y.ts : 0) + ', retrying']);
    if (bAge > 12 * 3600e3 && bAge !== Infinity) iss.push(['bad', 'Basketball Monster ' + ago(bx.ts.rest).replace(' ago', ' old') + ', retrying']);
    else if (!bx || !bx.ts) iss.push(['warn', 'Basketball Monster projections not loaded yet']);
    if (planFrom[lg] === 'bbm-rest') iss.push(['info', "Matchup Monster unavailable: planned from Basketball Monster's projections"]);
    // the sync's own self-check: a read that came back wrong (usually Yahoo or Basketball Monster changed a page) says so here
    ((ST.selftest || {}).checks || []).filter(c => !c.ok && (c.name.startsWith(lg + ': ') || !c.name.includes(': '))).forEach(c => iss.push(['bad', c.name.replace(lg + ': ', '') + " didn't read properly (" + c.info + '): using the last good copy']));
    { const c = ST.pcchecks; if (c && (!c.ok || Date.now() - (c.at || c.since || 0) > 36 * 3600e3)) iss.push(['info', c.ok ? "The PC's daily checks haven't run" : "The PC's daily check failed: " + (c.failed || []).join(', ')]); }
    healthNow[lg] = { iss, good }; // shown in the one status line at the top (see syncBar); nothing here needs you to act
    syncBar(); return updHtml() + authHtml(); // sign-in prompts are the only status that sits in the page: they need you
  }
  const healthNow = {};
  // a newer signed version than the one running: Firefox installs it by itself within a day; until it has, one tap here installs it
  const vnum = v => String(v || '0').split('.').map(Number).reduce((a, x) => a * 1000 + (x || 0), 0);
  const updHtml = () => { const u = ST.updAvail; const cur = browser.runtime.getManifest().version; return u && u.version && vnum(u.version) > vnum(cur) && u.link ? `<button class="updbar" id="updNow"><b>Version ${esc(u.version)} is ready</b><span>Tap to install now · otherwise Firefox installs it by itself within a day</span></button>` : ''; };
  const ICON = { sync: '<i class="ms spin" aria-hidden="true">sync</i>' };

  // ---- Basketball Monster sign-in, saved so the co-pilot can sign back in by itself ----
  const hide = v => { const k = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''); return k + '.' + btoa(unescape(encodeURIComponent(v)).split('').map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ k.charCodeAt(i % k.length))).join('')); };
  // the desktop puts the state on the right, with the arrow after it (Claude Design)
  const accHead = (t, st) => DESK ? `<span>${t}</span><span class="sub">${st}</span>` : `${t}: ${st}`;
  function bbmAuthHtml() { const a = ST.bbmAuth || {};
    const state = a.user ? (a.lastErr ? `<span class="minus">last attempt failed: ${esc(a.lastErr)}</span>` : a.lastOk ? `<span class="plus">working</span> · last signed in ${ago(a.lastOk)}` : 'saved') : 'not saved';
    return `<details data-k="bbmauth" style="margin-top:8px"><summary>${accHead('Basketball Monster sign-in', a.user ? esc(a.user) : '<span class="sub">not saved</span>')}</summary><div class="yc">
      <div class="sub">When Basketball Monster signs you out, the co-pilot signs back in with these and carries on. They stay in this browser's add-on storage and are only ever sent to basketballmonster.com.</div>
      <input id="bbmUser" placeholder="Basketball Monster email or username" value="${esc(a.user || '')}" autocomplete="off"><input id="bbmPass" type="password" placeholder="${a.pass ? 'Password saved (type to change)' : 'Password'}" autocomplete="new-password">
      <label class="sub" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px"><input type="checkbox" id="bbmKeep" ${ST.bbmAuthKeep ? 'checked' : ''}> Also keep them in the browser's safety copy, so they survive Firefox clearing its data (that copy travels with your Firefox account if you use Sync).</label>
      <div class="row" style="margin-top:8px;gap:8px"><button class="btn small" id="bbmSave">Save and test</button>${a.user ? '<button class="lnk" id="bbmForget">Forget</button>' : ''}</div><div class="msg" id="bbmMsg">Status: ${state}</div></div></details>`; }
  // Yahoo's API (trial): your own Yahoo app's codes, a one-time sign-in on Yahoo's page, then a roster read checked against the page
  function yapiHtml() { const a = ST.yapi || {}; const state = a.lastErr ? `<span class="minus">${esc(a.lastErr)}</span>` : a.refresh ? `<span class="plus">connected</span> · last checked ${ago(a.lastOk)}` : a.id ? 'codes saved, not connected yet' : 'not set up';
    return `<details data-k="yapi" style="margin-top:8px"><summary>${accHead('Yahoo connection (trial)', a.refresh ? 'connected' : '<span class="sub">not connected</span>')}</summary><div class="yc">
      <div class="sub">Your Yahoo developer app's codes. They stay in this browser's add-on storage and are only ever sent to Yahoo. You sign in on Yahoo's own page: the co-pilot never sees your Yahoo password.</div>
      <div class="sub">Your Yahoo app's Redirect URI must be exactly: <b>${esc(window.YAPI && browser.identity ? window.YAPI.redirect() : '')}</b></div>
      <input id="yapiId" placeholder="Client ID" value="${esc(a.id || '')}" autocomplete="off"><input id="yapiSecret" type="password" placeholder="${a.secret ? 'Client Secret saved (type to change)' : 'Client Secret'}" autocomplete="new-password">
      <div class="row" style="margin-top:8px;gap:8px"><button class="btn small" id="yapiGo">Save and connect</button>${a.refresh ? '<button class="lnk" id="yapiTest">Test: read my roster</button><button class="lnk" id="yapiForget">Forget</button>' : ''}</div><div class="msg" id="yapiMsg">Status: ${state}</div></div></details>`; }
  function wireYapi() { const msg = h => { const m = $('yapiMsg'); if (m) m.innerHTML = h; };
    const go = $('yapiGo'); if (go) go.onclick = async () => { const id = $('yapiId').value.trim(), sec = $('yapiSecret').value.trim(); const a = ST.yapi || {}; if (!id || (!sec && !a.secret)) { msg('Enter the Client ID and Client Secret.'); return; }
      ST.yapi = Object.assign({}, id === a.id ? a : {}, { id, secret: sec ? hide(sec) : a.secret }); await browser.storage.local.set({ yapi: ST.yapi }); msg('Opening Yahoo\'s sign-in…');
      try { ST.yapi = await window.YAPI.connect(); msg('<span class="plus">Connected. Press "Test: read my roster".</span>'); render(); } catch (e) { ST = await browser.storage.local.get(null); msg('<span class="minus">' + esc(e.message) + '</span>'); } };
    const ts = $('yapiTest'); if (ts) ts.onclick = async () => { const y = yrFor(league()); if (!y) { msg('Open a league first.'); return; } msg('Reading your roster from Yahoo\'s API…');
      try { const api = await window.YAPI.roster(y.lid, y.tid); const page = (y.rows || []).map(r => r.name); const miss = page.filter(n => !api.some(p => NAMES.same(p.name, n))), extra = api.filter(p => !page.some(n => NAMES.same(p.name, n))).map(p => p.name);
        msg(`Read <b>${api.length}</b> players for ${esc(y.league)}${miss.length || extra.length ? `. <span class="minus">Differs from the team page: ${esc(miss.concat(extra).join(', '))}</span>` : '. <span class="plus">Exactly matches the team page.</span>'}<div class="sub">${esc(api.map(p => `${p.name} (${p.slot || '?'}${p.status ? ', ' + p.status : ''})`).join(' · '))}</div>`); }
      catch (e) { msg('<span class="minus">' + esc(e.message) + '</span>'); } };
    const fg = $('yapiForget'); if (fg) fg.onclick = async () => { ST.yapi = null; await browser.storage.local.remove('yapi'); render(); }; }
  function wireBbm() { wireYapi();
    // Firefox blocks installs from a tab an add-on opens, so ask Firefox itself to fetch and apply the update
    const un = $('updNow'); if (un) un.onclick = async () => { const t = un.querySelector('span'); un.disabled = true; t.textContent = 'Asking Firefox for the update…'; let s = null;
      try { s = await browser.runtime.sendMessage({ target: 'bg', cmd: 'update' }); } catch (e) {}
      t.textContent = s === 'update_available' ? 'Installing: the panel reloads by itself' : 'Firefox hasn\'t picked it up yet: open about:addons, click the gear, then Check for Updates'; };
    const wo = $('wipedOk'); if (wo) wo.onclick = () => { ST.wipedSeen = true; browser.storage.local.set({ wipedSeen: true }); render(); };
    const sv = $('bbmSave'); if (sv) sv.onclick = async () => { const u = $('bbmUser').value.trim(), pw = $('bbmPass').value; const a = ST.bbmAuth || {}; if (!u || (!pw && !a.pass)) { $('bbmMsg').textContent = 'Enter your email and password.'; return; }
      const na = { user: u, pass: pw ? hide(pw) : a.pass, fails: 0, failTs: null, lastErr: null, lastOk: a.lastOk || null }; await browser.storage.local.set({ bbmAuth: na }); ST.bbmAuth = na; $('bbmMsg').textContent = 'Testing…'; sv.disabled = true;
      let r = null; try { r = await browser.runtime.sendMessage({ target: 'bg', cmd: 'bbmLogin' }); } catch (e) {} if (!r && window.SYNC) { try { r = await window.SYNC.bbmLogin(); } catch (e) { r = { ok: false, why: e.message }; } }
      ST = await browser.storage.local.get(null); DV++; $('bbmMsg').innerHTML = r && r.ok ? '<span class="plus">Signed in. The co-pilot will keep you signed in from now on.</span>' : '<span class="minus">' + esc((r && r.why) || 'Could not test it right now') + '</span>'; sv.disabled = false;
      if (r && r.ok && (ST.health || {}).auth && ST.health.auth.bbm) runSync(false, true); };
    const kp = $('bbmKeep'); if (kp) kp.onchange = () => { ST.bbmAuthKeep = kp.checked; browser.storage.local.set({ bbmAuthKeep: kp.checked }); };
    const fg = $('bbmForget'); if (fg) fg.onclick = async () => { await browser.storage.local.remove('bbmAuth'); delete ST.bbmAuth; render(); };
    document.querySelectorAll('[data-open-bbm]').forEach(b => b.onclick = () => { showSettings(true, 'bbmauth'); });
  }
  // ---- today at a glance ----
  // Do this today (Stitch 2.1.0): the first thing that needs doing as the headline with its button, the rest as a short numbered list
  // Do this today: one list of items for the phone card (briefHtml) and the desktop's to-do list (desk.js); k = what kind of item,
  // the other fields are the same facts as the words
  // open days whose lineup on Yahoo differs from the plan, and the planned starters sitting on the bench there
  function lineupTodo(p, y) { if (!p || !y) return []; const t = usToday(); return (p.nowDays || p.days || []).filter(d => d.open && d.date >= t).map(d => { const c = dayCheck(d, actualFor(y.lid, d.date)); return { date: d.date, n: c.known ? c.changes : 0, benched: c.start.filter(x => x.moveIn).map(x => x.name) }; }).filter(x => x.n); }
  // an alert is over once its player is dealt with or his game has started: out = no longer in a starting spot; benched = no longer on the bench
  function alertOpen(a, yRow) { const [, who, kind] = String(a.key || '').split('|'); if (!who || !kind) return true; return who.split('+').some(n => { const r = yRow(n); if (!r) return kind !== 'benched'; return !r.locked && (kind === 'benched' ? r.slot === 'BN' : r.slot !== 'BN' && !/^IL/.test(r.slot || '')); }); }
  function briefItems(p, lg, M) {
    const y = yrFor(lg); const t = usToday(); const items = []; // { lead, cap, go, line }
    const d = (p.nowDays || p.days).find(x => x.date === t); const due = p.moves.filter(x => x.date <= t), nxt = p.moves.filter(x => x.date > t);
    const goLink = (u, txt) => u ? `<a class="go" href="${esc(u)}" target="_blank" rel="noopener">${txt}</a>` : '';
    const goTab = (tab, txt, extra) => `<button class="go" data-gostab="${tab}"${extra || ''}>${txt}</button>`;
    // 1 the roster move
    if (due.length) due.forEach(x => { const u = yLink(lg, x.add); const dr = x.drop ? x.drop.replace(/\.$/, '') : null; const g = p.bd && p.bd.add === x.add && p.bd.you != null ? p.bd.you : null;
      items.push({ k: 'add', add: x.add, drop: dr, il: x.il || null, gain: g, href: u, date: x.date, lead: `Add <span class="ad">${esc(x.add)}</span>${dr ? `, drop <span class="dp">${esc(dr)}</span>` : x.il ? ` (${esc(x.il)} to the injured list first)` : ''}`, cap: g != null ? `${of99(g)} Win%` : '', go: goLink(u, 'Open on Yahoo'),
        line: `Add <b>${esc(x.add)}</b>${dr ? `, drop <b>${esc(dr)}</b>` : ''}` }); });
    else if (p.bd && p.bd.over) items.push({ k: 'over', n: p.bd.over, lead: `Drop ${p.bd.over > 1 ? p.bd.over + ' players' : 'a player'}`, cap: 'Over Yahoo’s roster limit', go: goTab('players', 'Who to drop'), line: `Drop ${p.bd.over > 1 ? p.bd.over + ' players' : 'a player'}: over Yahoo’s roster limit` });
    else if (nxt.length) items.push({ k: 'addlater', add: nxt[0].add, drop: nxt[0].drop || null, date: nxt[0].date, later: true, line: `Add <b>${esc(nxt[0].add)}</b> on ${esc(fmtD(nxt[0].date))}` });
    // the add limit (Yahoo's weekly limit, or the add you keep for injuries): the best pickup is named with the reason it can't be made today
    else if (p.bd && p.bd.worth && p.bd.wait) items.push({ k: 'wait', add: p.bd.add, drop: p.bd.dropName || null, why: addConstraint(p.adds), later: true, line: `Best pickup <b>${esc(p.bd.add)}</b> (${p.bd.dropName ? 'for ' + esc(p.bd.dropName) : 'into your empty spot'}): ${esc(addConstraint(p.adds).toLowerCase())}` });
    else if (p.bd && p.bd.open && !p.bd.worth && openSpots(lg) > 0 && p.adds && p.adds.left > 0) items.push({ k: 'open', add: p.bd.you != null ? p.bd.add : null, gain: p.bd.you, lead: 'Fill your open roster spot', cap: 'Nobody has to be dropped', go: goTab('players', 'Free agents'), line: 'You have an open roster spot: add a player without dropping anyone' });
    // 2 the lineup (a player out whose game has started can't be moved any more: said plainly, never "set" or "check him")
    const yRow = n => y ? rowIn((actualFor(y.lid, t) || y).rows, n) : null; const stuck = d ? d.start.filter(x => { const r = yRow(x.name); return r && r.locked && HARD_OUT.test(tag(r.inj)); }) : [];
    if (due.length) items.push({ k: 'luafter', later: true, line: 'Set lineup after pickup' });
    else if (d && d.open && (d.start.length + d.bench.length)) { const c = dayCheck(d, y ? actualFor(y.lid, t) : null);
      if (c.known && c.changes) items.push({ k: 'lineup', n: c.changes, lead: `${c.changes} lineup change${c.changes > 1 ? 's' : ''} to make`, cap: '', go: goTab('team', 'Open Lineup'), line: `<b>${c.changes}</b> lineup change${c.changes > 1 ? 's' : ''} to make` });
      else if (stuck.length) items.push({ k: 'lulocked', later: true, quiet: true, line: `<b>${esc(stuck.map(x => x.name).join(', '))}</b> ${stuck.length > 1 ? 'are' : 'is'} out, and the spot locked at tip-off` });
      else items.push({ k: c.known ? 'luok' : 'luchk', later: true, quiet: true, line: c.known ? 'Your lineup on Yahoo matches the plan' : 'Checking today’s lineup on Yahoo…' }); }
    else items.push({ k: 'nogame', later: true, quiet: true, line: 'Nobody plays today' });
    // the other days left this week that Yahoo has wrong: named now, not on the day
    { const L = lineupTodo(p, y).filter(x => x.date > t); if (L.length) { const w = L.find(x => x.benched.length); items.push({ k: 'lulater', later: true, dates: L.map(x => x.date), who: w ? w.benched : [], whoDate: w ? w.date : null,
      line: `Lineups to set: <b>${L.map(x => esc(fmtD(x.date).split(',')[0])).join(', ')}</b>${w ? ` (${esc(w.benched.join(', '))} on your bench ${esc(fmtD(w.date).split(',')[0])})` : ''}` }); } }
    if (M && d && !due.length) d.start.forEach(x => { const inj = injFor(y, M, x.name); if (inj && !(yRow(x.name) || {}).locked && /^(Q|D|GTD|O|OUT|DTD)/i.test(inj)) items.push({ k: 'inj', who: x.name, inj: injWord(inj), lead: `Check <span class="dp">${esc(x.name)}</span>`, cap: `Listed ${esc(injWord(inj))}, starts today`, go: goTab('team', 'Open Lineup'), line: `<b>${esc(x.name)}</b> is listed <span class="bd"${injA(x.name)}>${esc(injWord(inj))}</span> and starts today` }); });
    (ST.alerts || []).filter(a => a.kind !== 'opp' /* the opponent's adds aren't something to do (owner, 31 Dec) */ && a.league === lg && Date.now() - a.ts < 12 * 3600e3 && (!/^\d{4}-\d\d-\d\d\|/.test(a.key || '') || a.key.startsWith(t + '|')) && alertOpen(a, yRow)).forEach(a => items.push({ k: 'alert', msg: a.msg, lead: esc(a.msg), cap: '', go: goTab('team', 'Open Lineup'), line: esc(a.msg) }));
    if (y) y.rows.filter(r => /^IL/.test(r.slot) && !/^(O|INJ|OUT|IL|NA|SUSP)/i.test(r.inj || '')).forEach(r => items.push({ k: 'ilback', who: r.name, later: true, line: `<b>${esc(r.name)}</b> is back from injury but still on the injured list` }));
    // 3 the best realistic swap (the same list as the Trades page)
    const ss = seasonState(lg);
    if (!ss.tradesShut && M) try { const FD = finderDeals(lg, M); if (FD) { let bt = null; Object.values(FD.by).forEach(x => { const d0 = x.ok[0]; if (d0 && (!bt || d0.you > bt.you)) bt = d0; }); // the Finder's own swaps
      if (bt) { const nm = esc((M.P[bt.give] || {}).n || bt.give); items.push({ k: 'trade', give: bt.give, giveN: (M.P[bt.give] || {}).n || bt.give, get: bt.id, getN: (M.P[bt.id] || {}).n || bt.id, you: bt.you, them: bt.them, later: true, line: `Trade swap for <button class="lnk" data-gostab="trades:players" data-blockadd="${esc(bt.give)}">${nm}</button> (<span class="up">${of99(bt.you)} Win%</span>)` }); } } } catch (e) { console.error('brief trade', e); }
    // 4 trade offers sent to you on Yahoo (yoffers:, read every sync): answered on Yahoo, never here
    { const l = leaguesKnown().find(x => x.league === lg); const of = l && ST['yoffers:' + l.lid];
      ((of && of.rows) || []).filter(o => o.dir === 'in').forEach(o => { const tn = o.team || (M && o.tid ? M.teamName(o.tid) : 'another team');
        items.push({ k: 'offer', tid: o.tid, team: tn, url: o.url, later: true, line: `Trade offer from <b>${esc(tn)}</b>: <a href="${esc(o.url)}" target="_blank" rel="noopener">respond on Yahoo</a>` }); }); }
    if (ss.tradesShut) items.push({ k: 'shut', later: true, line: `Yahoo's trades closed on ${esc(ss.tradeEnd)}` });
    // Performance phase: record what was shown (measurement only, never read back by advice)
    if (window.EVHOOK && p.bd && p.bd.id && items.some(x => x.k === 'add' || x.k === 'wait')) window.EVHOOK('shown', { lg, lid: y && y.lid, surface: 'today', M, B: boardFor(lg), bar: pick99(lg), sset: S(lg), y, displayed: [{ id: p.bd.id, drop: p.bd.drop }] });
    return items; }
  // ---- Matchup on the phone (redesign 2, owner's Stitch export, 14 Dec): one card for the outlook (live score once games are played),
  // today's priority with the rest of the steps in a sheet, then the categories (each opens a sheet). Same numbers as before:
  // Matchup Monster's chance per category and their sum, Yahoo's score so far; the colours are the existing 60% / 40% split. ----
  const capL = s => { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  const fmtCat = (c, v) => v == null ? '–' : /%/.test(c.label) ? (v <= 1 ? (v * 100).toFixed(1) : (+v).toFixed(1)) + '%' : (+v).toFixed(v >= 100 ? 0 : 1);
  const catCls = v => v > 0.6 ? 'cs-a' : v >= 0.4 ? 'cs-c' : 'cs-b';
  const fewer = c => /turnover/i.test(c.label) || c.c === 'to';
  const STEP_PAGE = { add: 'players', over: 'players', addlater: 'players', wait: 'players', luafter: 'team', lineup: 'team', lulater: 'team', lulocked: 'team', luok: 'team', luchk: 'team', nogame: 'team', inj: 'team', alert: 'team', ilback: 'team', trade: 'trades', offer: 'trades', shut: 'trades' };
  const PAGE_NAME = { players: 'Free agents', team: 'Roster', trades: 'Trades' };
  function mobMatch(q, p, live, items, pThis) {
    const cs = q.cats.slice().sort((a, b) => b.p - a.p); const nG = cs.filter(c => c.p > 0.6).length, nR = cs.filter(c => c.p < 0.4).length;
    const help = `<details class="shx-d mhelp" data-k="mhelp"><summary data-sht="Expected categories" aria-label="How expected categories are worked out">${svgI('help', 16)}</summary><div class="ld"><p class="sub">The sum of Matchup Monster's chance in each category: ${esc(q.Ecats.toFixed(1))} of ${q.ncat}. You need ${p.need} to win the week.</p><p class="sub">Basketball Monster doesn't give a chance for the whole week, so none is shown.</p>${live ? '<p class="sub">Right now: Yahoo\'s score so far. The chances are for the end of the week, games already played included.</p>' : ''}${q.bbm && q.bbm.planned === false ? '' : ''}</div></details>`;
    const days = p.days || []; const span = p.week === 'next' && days.length ? `<span class="mspan">${esc(fmtD(days[0].date))} to ${esc(fmtD(days[days.length - 1].date))}</span>` : '';
    let h = `<section class="card mhero"><div class="mh1"><h2>Projected outcome</h2>${help}<span class="fk ${q.lean.k}">${esc(q.lean.t)}</span></div>${span}
      ${live ? `<div class="mlive"><div><span>Right now</span><b>${live.now[0]}–${live.now[1]}${live.now[2] ? '–' + live.now[2] : ''}</b></div><div><span>Games left</span><b>${live.left[0]} v ${live.left[1]}</b></div></div>` : ''}
      <div class="mh2"><div class="mnum"><b class="hero-pct">${q.Ecats.toFixed(1)}</b><span>/ ${q.ncat}</span></div><div class="mtx"><p>Expected categories</p><p class="sub">Need ${p.need} to win vs ${esc(p.opp)}${p.playoffs ? ' · playoff week' : ''}</p></div></div>
      <div class="segbar" style="grid-template-columns:repeat(${cs.length},1fr)" aria-label="${nG} categories above 60%, ${nR} below 40%">${cs.map((c, i) => `<span class="${i < nG ? 'g' : i >= cs.length - nR ? 'r' : ''}" title="${esc(capL(c.label))} ${Math.round(c.p * 100)}%"></span>`).join('')}</div></section>`;
    if (items) h += mobPriority(items, pThis);
    const lv = live ? Object.fromEntries(live.r.cats.map(c => [c.c, c])) : {};
    const row = c => { const n = lv[c.c]; const pc = Math.round(c.p * 100);
      return `<details class="shx-d catr" data-k="cat-${esc(c.c || c.label)}"><summary data-sht="${esc(capL(c.label))}" data-shs="Chance to win ${pc}%${fewer(c) ? ' · fewer wins' : ''}"><span class="cl">${esc(capL(c.label))}${fewer(c) ? '<small>Fewer wins</small>' : ''}</span><span class="cv">${n ? `now ${esc(live.fmt(n, n.nowMe))} v ${esc(live.fmt(n, n.nowOpp))}` : `${esc(fmtCat(c, c.me))} v ${esc(fmtCat(c, c.opp))}`}</span><span class="cp ${catCls(c.p)}">${pc}%</span><i class="ms" aria-hidden="true">chevron_right</i></summary>
        <div class="ld"><div class="cstat"><div class="tile ${catCls(c.p)}"><b>Chance to win</b><span>${pc}%</span></div><div class="tile"><b>Projected total</b><span>${esc(fmtCat(c, c.me))} v ${esc(fmtCat(c, c.opp))}</span></div>${n ? `<div class="tile"><b>Right now</b><span>${esc(live.fmt(n, n.nowMe))} v ${esc(live.fmt(n, n.nowOpp))}</span></div>` : ''}</div>
        <p class="sub">${p.week === 'next' ? 'Projected totals for next week, you against them.' : 'Projected totals at the end of the week, you against them, games already played included.'}${fewer(c) ? ' Fewer turnovers wins this category.' : ''}</p></div></details>`; };
    h += `<details class="card catout" data-k="catout"><summary><h2>Category outlook</h2><span class="lnk2"><span class="shw">Show breakdown</span><span class="hid">Hide breakdown</span><i class="ms" aria-hidden="true">expand_more</i></span></summary><div class="catl">${cs.map(row).join('')}</div></details>`;
    return h; }
  function mobPriority(items, p) { const A = p.adds || {}; const left = Math.max(0, (A.limit || 0) - (A.used || 0)); const t = usToday();
    const lead = items.find(x => !x.later); const steps = items.filter(x => !x.quiet || x === lead);
    const adds = `<span class="pill">${left} of ${A.limit || 0} adds left</span>`;
    const head = lead ? `<p class="lead">${lead.lead}</p><p class="cap">${esc(fmtD(t))}${lead.cap ? ' · ' + lead.cap : ''}</p>` : `<p class="lead">Nothing to do right now</p><p class="cap">${esc(fmtD(t))}${items.filter(x => x.quiet).map(x => ' · ' + x.line).join('')}</p>`;
    const step = (x, i) => { const pg = STEP_PAGE[x.k]; return `<li><div class="sn">${i + 1}</div><div class="sb"><div class="sk"><b>${esc(PAGE_NAME[pg] || 'Today')}</b>${pg ? `<button class="lnk" data-gostab="${pg}">Open ${esc(PAGE_NAME[pg])}</button>` : ''}</div><p>${x.lead || x.line}</p>${x.cap ? `<p class="sub">${x.cap}</p>` : ''}${x.go || ''}</div></li>`; };
    const all = steps.length > 1 ? `<details class="shx-d msteps" data-k="msteps"><summary data-sht="Today's plan" data-shs="${esc(fmtD(t))} · ${left} of ${A.limit || 0} adds left this week" class="btn ghost">All ${steps.length} steps<i class="ms" aria-hidden="true">chevron_right</i></summary><div class="ld"><ol class="stepl">${steps.map(step).join('')}</ol></div></details>` : '';
    return `<section class="card today mprio"><div class="tdh"><h2><i class="pdot" aria-hidden="true"></i>Today's priority</h2>${adds}</div>${head}${lead && lead.go || all ? `<div class="macts">${lead && lead.go ? lead.go : ''}${all}</div>` : ''}</section>`; }
  function briefHtml(p, lg, M) { const items = briefItems(p, lg, M); const t = usToday();
    const A = p.adds; const lead = items.find(x => !x.later);
    const quiet = items.filter(x => x.quiet);
    const rest = items.filter(x => x !== lead && !x.quiet);
    const head = lead ? `<div class="tdm"><div><p class="lead">${lead.lead}</p>${lead.cap ? `<p class="cap">${lead.cap}</p>` : ''}</div>${lead.go || ''}</div>`
      : `<div class="tdm"><div><p class="lead">Nothing to do right now</p>${quiet.length ? `<p class="cap">${quiet.map(x => x.line).join(' · ')}</p>` : ''}</div></div>`;
    return `<div class="card today"><div class="tdh"><h2>Do this today · ${esc(fmtD(t))}</h2><span class="pill">${Math.max(0, A.limit - A.used)} add${Math.max(0, A.limit - A.used) === 1 ? '' : 's'} left</span></div>${head}${rest.length ? `<div class="nx"><b>Next</b><ol>${rest.map((x, i) => `<li>${i + 1}. ${x.line}</li>`).join('')}</ol></div>` : ''}</div>`;
  }
  const injWord = s => ({ Q: 'questionable', D: 'doubtful', O: 'out', OUT: 'out', INJ: 'injured', IN: 'playing', GTD: 'a game-time decision', DTD: 'day-to-day', P: 'probable' }[String(s).toUpperCase().split(/\s/)[0]] || String(s).toLowerCase());
  const exactActions = {};
  function exactResult(key, lid, fetchResult) {
    const now = Date.now(), inputs = nativeInputs(lid);
    const cache = tmAsk[key];
    if (!Object.hasOwn(tmAsk, key)) return ask();
    if (cache.pending) return cache;
    const changed = Object.keys(nativeInputLabels).some(k => inputs[k] != null && cache.inputs[k] != null && inputs[k] !== cache.inputs[k]);
    const refresh = cache.err || cache.miss || changed || now - cache.ts >= 2.5 * 3600e3;
    if (refresh) exactActions[key] = ask;
    const again = refresh ? `<button class="lnk" data-native-refresh="${esc(key)}">Check this exact scenario again</button>` : '';
    // review 3: inputs changed since the answer = no current verdict; only the change and the button to ask again (none of the answer's numbers)
    if (changed) return { changed: true, ts: cache.ts, inputs: cache.inputs, freshness: nativeFreshHtml(cache, inputs) + again };
    return { ...cache, freshness: nativeFreshHtml(cache, inputs) + again };

    function ask() {
      delete exactActions[key];
      tmAsk[key] = { pending: true, inputs };
      Promise.resolve().then(fetchResult).catch(e => ({ err: e.message })).then(answer => {
        tmAsk[key] = { ...answer, inputs };
        render();
      });
      return tmAsk[key];
    }
  }
  document.addEventListener('click', e => {
    const button = e.target.closest && e.target.closest('[data-native-refresh]');
    const ask = button && exactActions[button.dataset.nativeRefresh];
    if (ask) { ask(); render(); }
  });
  // Trade Monster's Analyze Trade, asked live for one exact deal: the deal ticked on Yahoo's trade page, or one you build on the Trade block
  // fixed: 'ros' for Yahoo's own pages and offers (always Rest of season); otherwise the Trades period picked
  function anaOn(M, l, fixed) { M.bar99 = bar99(l.league); M.themMin = themMin(l.league); M.fairMin = fairMin(l.league);
    M.ana = (them, give, get, drop) => { const z = fixed || tpzOf(l.league), pkey = z === 'ros' ? null : z;
      const k = JSON.stringify([l.lid, them, give.slice().sort(), get.slice().sort()].concat(drop ? [drop] : pkey ? [null] : []).concat(pkey ? [pkey] : []));
      const one = window.PHONE_V ? () => phoneAsk({ lid: String(l.lid), league: l.league, them: M.teamName(them), give, get, drop: drop || null, pkey })
        : window.SYNC && window.SYNC.bbmAnalyze ? () => window.SYNC.bbmAnalyze({ lid: l.lid, league: l.league }, M.teamName(them), give, get, drop, pkey) : null;
      if (!one) return { err: 'Trade Monster can only be asked from Sixth Man on the PC or the phone page' };
      return exactResult(k, l.lid, one); }; }
  // the phone page can't open Basketball Monster: it queues the deal on the PC's phone server, Firefox on the PC asks Trade Monster
  // and posts the answer back (tools/phone/server.js, bg.js). Firefox must be open on the PC.
  async function phoneAsk(ask) {
    const q = await fetch('ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) });
    if (!q.ok) throw new Error(q.status === 429 ? 'too many asks waiting: try again in a minute' : q.status === 503 ? 'Firefox on the PC is not picking up asks. It needs to be open, with Sixth Man 8.9.0 or later' : 'the PC did not take the ask');
    const { id } = await q.json(); const t0 = Date.now();
    while (Date.now() - t0 < 120e3) { await new Promise(ok => setTimeout(ok, 1500));
      const a = await fetch('ask?id=' + encodeURIComponent(id), { cache: 'no-store' }).then(x => x.ok ? x.json() : null).catch(() => null);
      if (a && a.answer) { if (a.answer.err) throw new Error(a.answer.err); return a.answer; } }
    throw new Error('no answer from the PC in 2 minutes: Firefox needs to be open there'); }
  function ctxBlock() {
    // Yahoo's player lists get no card: the Pickups page shows only the best free agents across the league, not what's on screen
    const yp = ypageNow(); if (!yp || !window.CTX || yp.kind === 'players') return '';
    const l = leaguesKnown().find(x => x.lid === yp.lid);
    const M = modelFor(l.league);
    // get fresh BBM numbers before advising: none yet, or this week's projections over an hour old
    const bx = ST['bx:' + yp.lid]; const restAge = bx && bx.ts && bx.ts.rest ? Date.now() - bx.ts.rest : Infinity; const busy = ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3;
    if ((!M || restAge > 60 * 60e3) && !ctxRefreshing[yp.lid] && !busy && window.SYNC && window.SYNC.bx) { ctxRefreshing[yp.lid] = true;
      window.SYNC.bx({ lid: l.lid, league: l.league }, M ? { only: ['rest', 'next'], maxAge: { rest: 60, next: 60 } } : {}).catch(() => {}).then(() => { ctxRefreshing[yp.lid] = false; return browser.storage.local.get(null); }).then(a => { ST = a; render(); }); }
    const title = { trade: 'Trade', add: 'Pickup', players: 'Player list' }[yp.kind];
    if (!M) return `<div class="card ctx"><div class="h"><span>${title}</span></div><div class="sub">${ctxRefreshing[yp.lid] || busy ? 'Fetching the latest Basketball Monster projections (the first time takes about 30 seconds)…<span class="skel" style="width:80%"></span><span class="skel" style="width:55%"></span>' : (bx && bx.err ? 'Couldn\'t get Basketball Monster projections: ' + esc(bx.err) : 'Basketball Monster projections not loaded yet. Sign in at basketballmonster.com, then press Sync.')}</div></div>`;
    // the long-term part of every verdict on Yahoo's pages uses the panel's own season measure (one mechanism)
    M.board = boardFor(l.league); M.pickBar = pick99(l.league); anaOn(M, l, 'ros');
    // the deal as ticked, asked live of Trade Monster (a few seconds); the card shows "Asking…" until it answers
    M.anaAdd = (add, drop) => { const k = JSON.stringify([yp.lid, 'add', add, drop || '']);
      if (!window.SYNC || !window.SYNC.bbmAnalyzeAdd || window.PHONE_V) return { err: 'Trade Monster can only be asked from Firefox on the PC' };
      return exactResult(k, l.lid, () => window.SYNC.bbmAnalyzeAdd({ lid: l.lid, league: l.league }, add, drop)); };
    { const mw = mmWeek(l.league); M.gl = id => gamesLeft(mw, id); }
    let body; try { if (yp.kind === 'trade') body = window.CTX.tradeCard(M, yp); else if (yp.kind === 'add') body = window.CTX.addCard(M, yp); else body = window.CTX.listCard(M, yp).html; } catch (e) { console.error(e); body = `<div class="sub">Couldn't read this page: ${esc(e.message)}</div>`; }

    if (Object.keys(M.yidmap).length !== Object.keys(ST.yidmap || {}).length) { ST.yidmap = M.yidmap; browser.storage.local.set({ yidmap: M.yidmap }); }
    const fr = window.CTX.freshness(M.bx, yp.kind === 'players' ? ['rest', 'ros'] : ['rest', 'ros', 'po']);
    const age = `<span class="sub${fr.worst > 6 * 3600e3 ? ' minus' : ''}">${esc(fr.line)}${ctxRefreshing[yp.lid] ? ' · refreshing…' : ''}</span>`;
    return `<div class="card ctx">${body.replace('<span class="sub" id="ctxAge"></span>', age)}</div>`;
  }
  // ---- one-page app: five pages on a bottom bar. The panel never jumps by itself: the page matching the Yahoo screen
  // you're on just gets a dot, and that page shows what the co-pilot reads from it at the top ----
  const TABS = [['week', 'Matchup', 'calendar_today'], ['team', 'Roster', 'groups'], ['players', 'Free agents', 'search'], ['trades', 'Trades', 'swap_horiz'], ['season', 'Season', 'emoji_events']];
  const TABPARTS = { week: ['brief', 'live', 'hero', 'next'], team: ['strategy', 'ilback', 'week'], players: ['ctx', 'board'], trades: ['ctx', 'strategy'], season: ['strategy'], lgpage: [] }; // lgpage: the desktop's League page (desk.js), never on the phone
  const MOB_IC = { week: 'sports_basketball', team: 'event_note', players: 'person_add', trades: 'swap_horiz', season: 'leaderboard' }; // the phone's dock icons (Stitch export 2)
  const OLDTAB = { strategy: 'trades', league: 'season' }; // pages before 7.46.0
  let uiTab = 'week', started = false; // owner (30 Nov): opens on Matchup, unless Settings picks another page (desktop, 10 Dec)
  const curTab = () => { const t = OLDTAB[uiTab] || uiTab; return TABS.some(x => x[0] === t) || (DESK && t === 'lgpage') ? t : 'week'; };
  // the Yahoo screen you're on (only while it's recent): which league, which page of the co-pilot it belongs to, what to call it
  function yahooOn() { const yp = ST.ypage; if (!yp || Date.now() - yp.ts > 30 * 60e3) return null; const l = leaguesKnown().find(x => x.lid === yp.lid); if (!l) return null;
    let tab = { matchup: 'week', players: 'players', add: 'players', trade: 'trades', standings: 'season', league: 'season' }[yp.kind] || null; let label = { matchup: 'Matchup', players: 'Player list', add: 'Add a player', trade: 'Trade', standings: 'Standings', league: 'League' }[yp.kind] || '';
    if (yp.kind === 'team') { const y = yrFor(l.league); if (y && String(yp.tid) === String(y.tid)) { tab = 'team'; label = 'Your team'; } }
    return tab ? { league: l.league, lid: l.lid, tab, label, kind: yp.kind } : null; }
  let navAlert = {};
  // the bottom bar keeps its elements between renders, so the selection pill slides and icons don't flicker
  function setNav(lg) { const b = $('bnav'); if (!b) return; const html = navHtml(lg); const sig = html.replace(/ class="on"/g, '').replace(/ class=""/g, '');
    if (b.dataset.sig !== sig) { b.innerHTML = html + '<span class="bnav-ind" aria-hidden="true"></span>'; b.dataset.sig = sig; wireNav(); }
    else b.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === curTab()));
    const i = TABS.findIndex(t => t[0] === curTab()); b.style.setProperty('--i', Math.max(0, i)); b.style.setProperty('--n', TABS.length); }
  function navHtml(lg) { const t0 = curTab(); const yo = yahooOn();
    return TABS.map(([k, l, ic]) => { const yDot = yo && yo.league === lg && yo.tab === k; const al = navAlert[k];
      const mi = DESK ? ic : MOB_IC[k]; return `<button data-tab="${k}" class="${t0 === k ? 'on' : ''}" title="${esc(l)}${yDot ? ' · on Yahoo now: ' + esc(yo.label) : ''}${al ? ' · ' + esc(al) : ''}">${SH_SVG[mi] ? svgI(mi, 24).replace('class="msv"', 'class="msv ms"') : `<i class="ms" aria-hidden="true">${mi}</i>`}<span>${esc(l)}</span>${al ? '<i class="ndot alert"></i>' : yDot ? '<i class="ndot y"></i>' : ''}</button>`; }).join(''); }
  function wireNav() { document.querySelectorAll('#bnav [data-tab]').forEach(b => b.onclick = () => { if (uiTab === b.dataset.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } uiTab = b.dataset.tab; render(); window.scrollTo(0, 0); }); }
  const yahooLine = (yo, tab, lg) => yo && yo.league === lg && yo.tab === tab ? `<div class="ynow"><i></i>On Yahoo now: <b>${esc(yo.label)}</b></div>` : '';
  // which week the panel shows: the one you're looking at on Yahoo (a team-page date or matchup week after this one means next
  // week), your own pick (until you move to another Yahoo page), and next week automatically once this one is over
  let wkPick = null;
  function weekSel(m0, nextOK) {
    if (!nextOK) return 'this';
    if (wkPick && wkPick.lg === m0.league && Date.now() - wkPick.ts < 6 * 3600e3) return wkPick.sel;
    return m0.end && usToday() > m0.end ? 'next' : 'this'; }
  const weekBar = (sel, m0, mN) => `<div class="seg wkbar"><button data-wk="this" class="${sel === 'this' ? 'on' : ''}">This week<i>vs ${esc(m0.opp || '')}</i></button><button data-wk="next" class="${sel === 'next' ? 'on' : ''}">Next week<i>vs ${esc((mN && mN.opp) || '')}</i></button></div>`;
  function wireHealth() { const b = $('healthB'); if (b) b.onclick = () => { showSettings(true, 'diag'); }; }
  function updateCtx() { const b = $('ctxBox'); if (b) b.innerHTML = ctxBlock(); else render(); }
  // Saved native answers have their own inputs and lifetime. They never depend on a matchup or local rankings.
  function nativeInputs(lid) {
    const l = leaguesKnown().find(item => item.lid === lid);
    return window.SYNC.nativeInputs(l && yrFor(l.league), ST['lgscan:' + lid], ST['ysetp:' + lid], ST['tx:' + lid]);
  }
  const nativeInputLabels = { roster: 'your roster', teams: 'league rosters', rules: 'Yahoo settings', transactions: 'Yahoo transactions' };
  function nativeFreshHtml(result, current, legacy) {
    const time = ts => new Date(ts).toLocaleString();
    const read = Number.isFinite(result.ts) ? `Retrieved ${esc(time(result.ts))}` :
      Number.isFinite(legacy) ? `Batch saved ${esc(time(legacy))}. Individual retrieval time unavailable` : 'Retrieval time unavailable';
    const updated = Number.isFinite(result.sourceUpdated) ? `Basketball Monster updated ${esc(time(result.sourceUpdated))}` :
      'Basketball Monster update time unavailable';
    const labels = nativeInputLabels;
    const keys = Object.keys(labels);
    const known = keys.filter(k => result.inputs && result.inputs[k] != null && current[k] != null);
    const changed = known.filter(k => current[k] !== result.inputs[k]);
    const inputs = changed.length ? `Inputs have changed: ${changed.map(k => labels[k]).join(', ')}.` :
      known.length ? `No observed change in ${known.map(k => labels[k]).join(', ')}.` : '';
    const unknown = keys.filter(k => !known.includes(k)).map(k => labels[k]);
    const per = result.period ? (result.period.mode === 'ros' ? 'Analysis period: Rest of Season, as Basketball Monster defines it (its page shows no end date)' : result.period.mode === 'range' ? 'Analysis period: ' + esc(result.period.start) + ' to ' + esc(result.period.end) : 'Analysis period unknown') : 'Analysis period not recorded';
    return `<div class="sub">${read}. ${updated}. ${per}. Basketball Monster settings changes are unverified.${inputs ? ' ' + inputs : ''}${unknown.length ? ' Change status unverified for ' + unknown.join(', ') + '.' : ''}</div>`;
  }
  function nativeResultsHtml(lg, kind) {
    const l = leaguesKnown().find(item => item.league === lg); if (!l) return '';
    const { lid } = l, y = yrFor(lg), pickup = kind === 'players';
    const cache = ST[(pickup ? 'bbmfa:' : 'bbmtm:') + lid];
    const current = nativeInputs(lid);
    const bx = ST['bx:' + lid] || {}, views = bx.views || {};
    const names = Object.assign({}, views.ros, views.rest);
    const match = mmWeek(lg);
    (match ? match.players : []).forEach(p => { if (p.bbm && p.name && !names[p.bbm]) names[p.bbm] = { n: p.name }; });
    const nm = id => (names[id] || {}).n || `Player #${id}`;
    const signed = v => Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v}` : 'Unavailable';
    const taken = pickup ? takenSet(y) : null;
    const myNames = new Set((y && y.rows || []).map(r => K(r.name)));
    const state = id => {
      const name = (names[id] || {}).n; if (!name || !y) return 'Yahoo availability unverified';
      const v = availOf(y, name);
      if (myNames.has(K(name)) || taken.has(K(name))) return 'Yahoo rostered';
      if (v && v.st === 'W') return 'Yahoo waivers';
      if (v && v.st === 'FA') return 'Yahoo free agent when checked';
      return 'Yahoo availability unverified';
    };
    const group = (label, rows, extra = '', key = label) => `<details class="more" data-k="native-${kind}-${esc(key)}"><summary>${esc(label)} (${rows.length})</summary>${extra}${rows.join('') ||
      '<div class="sub">No rows returned for this checked list.</div>'}</details>`;
    const by = (cache && cache.by) || {};
    const count = Object.values(by).reduce((n, rows) => n + rows.length, 0);
    const coverage = cache && cache.coverage;
    const pending = coverage && coverage.pending || [];
    const groups = Object.entries(by).map(([id, rows]) => group(`${pickup ? 'Drop' : 'Give'} ${nm(id)}`, rows.map(r =>
      `<div class="mvl" data-native-row="${pickup ? 'pickup' : 'trade'}"><b>${esc(nm(r.id))}</b><div class="sub">${pickup ?
        `Projected win rate change ${signed(Number.isFinite(r.d) ? +(r.d * 100).toFixed(4) : null)} percentage points${Number.isFinite(r.after) ? ` · ${+(r.after * 100).toFixed(4)}% after` : ''}. ${esc(state(r.id))}.` :
        `${r.team ? esc(r.team) + ' · ' : ''}Projected win rate change: you ${signed(r.t1)}, them ${signed(r.t2)} percentage points.`}</div></div>`),
    nativeFreshHtml({ ts: cache.read && cache.read[id], inputs: (cache.inputsBy && cache.inputsBy[id]) || cache.inputs, sourceUpdated: cache.sourceUpdated }, current, (cache.batchRead || {})[id] || cache.ts) +
    (pending.includes(id) ? '<div class="sub">Latest attempt incomplete. Earlier rows shown.</div>' : ''), id));
    const checks = pickup ? Object.entries((plainAddChecks[lg] || {}).by || {}).map(([id, r]) => `<div class="mvl" data-native-row="exact-add"><b>Add ${esc(nm(id))} without dropping anyone</b><div class="sub">${Number.isFinite(r.delta) ? `Projected win rate change ${signed(+(r.delta * 100).toFixed(4))} percentage points.` : r.pending ? 'Retrieving analysis…' : 'Exact analysis unavailable.'}</div>${r.ts ? nativeFreshHtml(r, current) : ''}</div>`) : [];
    const exact = [];
    Object.entries(tmAsk).forEach(([key, answer]) => {
      const [answerLid, target, first, second] = JSON.parse(key);
      const add = target === 'add';
      if (String(answerLid) !== String(lid) || add !== pickup) return;
      const label = add ? `Add ${nm(first)}${second ? ` · drop ${nm(second)}` : ' without dropping anyone'}` :
        `Give ${first.map(nm).join(', ')} · get ${second.map(nm).join(', ')}`;
      const status = answer.pending ? 'Retrieving analysis…' : answer.err ? 'Exact read failed.' : answer.miss ?
        'Exact analysis unavailable for these players.' : (Object.keys(nativeInputLabels).some(k => current[k] != null && answer.inputs && answer.inputs[k] != null && current[k] !== answer.inputs[k]) ? 'Historical, not current (inputs changed since): ' : '') + `You ${signed(answer.you)}${add ? '' : ` · them ${signed(answer.them)}`} Win%.`;
      const details = window.CTX.tradeDetails(answer, Object.keys(answer.gains || {}), add ? 'Pickup impact' : 'Trade impact');
      exact.push(`<div class="mvl"><b>${esc(label)}</b><div class="sub">${status}</div>${details}${answer.ts ? nativeFreshHtml(answer, current) : ''}</div>`);
    });
    const status = !cache ? 'No saved lists available.' : coverage ?
      `${coverage.fresh} of ${coverage.expected} roster choices checked successfully. ${pending.length ? `${pending.length} incomplete${coverage.retained ? ` (${coverage.retained} with earlier results)` : ''}.` : 'All roster choices checked.'}` :
      `${Object.keys(by).length} saved lists. Coverage of the full roster was not recorded.`;
    const missing = pending.filter(id => !Object.hasOwn(by, id));
    const m = mmWeek(lg);
    let A = null;
    if (pickup && y) {
      if (m) A = addsInfo(m, y, ST['hist:' + lg] || { log: [] }, 0, 0);
      else if (y.adds && y.date === usToday() && Date.now() - y.ts < 12 * 3600e3) A = { used: y.adds.used, src: 'yahoo' };
    }
    const deadline = !pickup && seasonState(lg).tradesShut;
    const max = y && ((y.adds || {}).max ?? (ST['ysetp:' + lid] || {}).addLimit);
    const rules = deadline ? 'Yahoo restriction · Trade deadline has passed.' : A && A.src !== 'seen' && Number.isFinite(max) && A.used >= max ?
      'Yahoo restriction · Weekly add limit reached.' : '';
    const spare = pickup && !rules && A && A.src !== 'seen' && Number.isFinite(max) && A.used < max &&
      S(lg).spare !== false && m && m.end && usToday() < addDay(m.end, -1);
    return `<details class="card more" data-k="native-${kind}"><summary><b>Saved ${pickup ? 'pickup' : 'trade'} results</b> · ${count + checks.length}</summary>
      <div class="sub">${esc(status)} Results reflect the scenario as analysed. The lists do not cover every possible move.</div>
      ${rules ? `<div class="sub">${esc(rules)}</div>` : ''}
      ${spare ? '<div class="sub">Planning preference · Sixth Man reserves an add under your current settings.</div>' : ''}
      <div class="sub">Planning filters and protections are optional. This view includes every saved row, including moves that may no longer be available.</div>
      ${missing.length ? `<div class="sub">No saved result for ${esc(missing.map(nm).join(', '))}.</div>` : ''}
      ${groups.join('')}
      ${checks.length ? group('Exact adds into an open spot', checks) : ''}${exact.length ? group('Exact scenarios checked in this session', exact) : ''}</details>`;
  }
  function renderB() {
    const m = mm(); const o = $('out');
    if (!m) { const lg0 = league(); const y0 = leaguesKnown().find(l => l.league === lg0); const st0 = y0 && ST['sync:' + y0.lid];
      const why = syncing ? 'Syncing now. The first full sync downloads a lot from Basketball Monster and can take a couple of minutes.' : st0 && st0.err ? 'The first sync hasn\'t worked yet (' + esc(st0.err) + '). It keeps retrying by itself.' : 'Press Sync to fetch this week from Basketball Monster (you\'re signed in there in this browser). The first sync can take a couple of minutes.';
      const yo0 = yahooOn(); const ctxOnly = !!ypageNow() && !!yo0 && yo0.tab === curTab(); setNav(lg0);
      // out of the playoffs or the season is over: no week will come, so say so and keep the standings on Season
      const ss0 = seasonState(lg0), yS = yrFor(lg0); if (ss0.over || (yS && yS.ts && !yS.oppTid && ss0.poStart && usToday() >= ss0.poStart)) {
        paint(o, healthHtml(lg0) + `<div class="card">${ss0.over ? `The season is over: Yahoo's playoffs ended ${esc(fmtD(ss0.poEnd))}.` : `You have no matchup on Yahoo this week.`} There's nothing left to set or pick up.</div>${curTab() === 'season' ? standingsCard(lg0, true) : ''}`);
        o.querySelectorAll('[data-stntab]').forEach(b => b.onclick = () => { S(lg0).stnTab = b.dataset.stntab; saveS(lg0); render(); }); wireConn(); return; }
      paint(o, healthHtml(lg0) + `${ctxOnly ? `<div id="ctxBox">${ctxBlock()}</div>` : ''}<div class="card">${why}</div>${setPane(lg0, `<div class="card sets">${bbmAuthHtml()}${diagHtml(lg0, null)}</div>`)}`); wireConn();
      const dl0 = $('diagDl'); if (dl0) dl0.onclick = () => { const keep = Object.keys(ST).filter(k => /^(bbmFail:|sync:|diag|fullsync:|ysetp:|yWeek|bxTrace:|bx:|ypage|syncLock|yr:)/.test(k)); const rep = { at: new Date().toISOString(), version: (browser.runtime && browser.runtime.getManifest ? browser.runtime.getManifest().version : ''), store: Object.fromEntries(keep.map(k => [k, /^bx:/.test(k) ? { ts: ST[k].ts, err: ST[k].err } : ST[k]])) };
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' })); a.download = 'copilot-diagnostics.json'; document.body.appendChild(a); a.click(); a.remove(); };
      return; }
    const pThis = compute(); const nxOK = !!nextModel(m); const wsel = weekSel(m, nxOK); const pNext = wsel === 'next' ? compute('next') : null;
    // check on Yahoo that the players the plan wants to add are really free (re-plans by itself when the answers arrive)
    { const yv = yrFor(m.league); const cand = []; [pThis, pNext].forEach(pp0 => pp0 && pp0.moves.forEach(x => { cand.push(x.add); (x.alts || []).forEach(a => cand.push(a.add)); })); { const B0 = boardFor(m.league), M0 = modelFor(m.league); if (B0 && M0) B0.list.slice(0, 5).forEach(x => cand.push(M0.P[x.id].n)); } verifyAvail(yv, cand); }
    const p = pNext || pThis; const s = S(m.league); const lg = m.league; const M = modelFor(lg);
    try { logAdvice(lg, pThis && pThis.bd); } catch (e) { console.error(e); } // the advice backtest's raw material
    const stale = Date.now() - m.ts > 3 * 3600e3;
    // the hero is Basketball Monster's Matchup Monster for the week shown (bbmView), nothing of the planner's own odds
    const q = bbmView(pNext ? nextOf(m) : m, p);
    let h = '';
    void stale;
    const cNote = h.length;
    const cs = (q ? q.cats.slice() : []).sort((a, b) => b.p - a.p);
    const c0 = h.length;
    if (!q) h += `<div class="card"><div class="h"><span>${pNext ? 'Next week' : 'This week'} against ${esc(p.opp)}</span></div><div class="strnone">${mmErrOf(lg) && !pNext ? `The last sync couldn't read this week from Basketball Monster's Matchup Monster: ${esc(mmErrOf(lg))}. It tries again with every sync.` : "Basketball Monster's Matchup Monster hasn't given its win chances for this week yet. They're read with every sync."}</div></div>`;
    else if (!DESK) { const yv = yrFor(lg); const live = !pNext && M && yv ? window.CTX.liveData(M, ST, yv.lid, yv, q) : null; const old = pNext ? '' : mmOldOf(q, lg); h += (old ? `<div class="card"><p class="sub">${esc(old)}</p></div>` : '') + mobMatch(q, p, live, pNext ? null : briefItems(pThis, lg, M), pThis); }
    else { const vk = q.lean.k, vt = q.lean.t;
      const fmtT = (c, v) => v == null ? '–' : /%/.test(c.label) ? (v <= 1 ? (v * 100).toFixed(1) : (+v).toFixed(1)) + '%' : (+v).toFixed(v >= 100 ? 0 : 1);
      const heroNum = `${(q.Ecats || 0).toFixed(1)}<small>/${q.ncat}</small>`; const tcls = v => v > 0.6 ? 'cs-a' : v >= 0.4 ? 'cs-c' : 'cs-b';
      const nG = cs.filter(c => c.p > 0.6).length, nR = cs.filter(c => c.p < 0.4).length;
      h += `<div class="hero hv-${vk}"><div class="hero-top"><div class="hero-pct">${heroNum}</div><div class="hero-vs">categories expected<b>against ${esc(p.opp)}</b>${p.playoffs ? 'playoff week' : ''}</div><div class="hvk"><span class="fk ${vk}">${vt}</span></div></div>
      <div class="segbar" style="grid-template-columns:repeat(${cs.length},1fr)" aria-label="${nG} categories likely won, ${nR} likely lost">${cs.map((c, i) => `<span class="${i < nG ? 'g' : i >= cs.length - nR ? 'r' : ''}"></span>`).join('')}</div>
      <div class="need">You need <b>${p.need}</b> to win</div>
      <div class="brk"><div class="h"><span>Category breakdown</span></div>
      <div class="cgrid">${cs.map(c => `<div class="tile ${tcls(c.p)}" title="${esc(c.label)}: you ${fmtT(c, c.me)}, them ${fmtT(c, c.opp)}"><b>${esc(c.label.charAt(0).toUpperCase() + c.label.slice(1))}</b><span>${Math.round(c.p * 100)}%</span><i>${fmtT(c, c.me)} v ${fmtT(c, c.opp)}</i></div>`).join('')}</div></div></div>`; }
    const c1 = h.length; const A = p.adds;
    const c2 = h.length;
    // LINEUP: the plan for each day, checked against what's actually set on Yahoo for that day
    h += lineupCard(p, lg);
    const c3 = h.length;
    const c4 = h.length;
    h += setPane(lg, settingsBody(lg, m, A, p));
    // show only what the Yahoo page you're on needs (or everything, if you ask)
    const part = { warn: h.slice(0, cNote), note: h.slice(cNote, c0), hero: h.slice(c0, c1), pick: h.slice(c1, c2), week: h.slice(c2, c3), watch: h.slice(c3, c4), settings: h.slice(c4) };
    // next week's cards talk about next week
    if (pNext) { const nw = x => x.replace(/(\d+) games? this week/g, (a, n) => n + (n === '1' ? ' game' : ' games') + ' next week').replace(/adds used this week/g, 'adds used next week').replace(/>This week</g, '>Next week<').replace(/>Each week after</g, '>Each week after that<');
      ['hero', 'pick', 'week'].forEach(k => part[k] = nw(part[k])); }
    const TAB = curTab(); const yo = yahooOn(); let show = TABPARTS[TAB];
    // Roster (owner, 10 Dec): this week's lineup and the build (punts) on one page
    const bld = TAB === 'team' && (window.STAB === 'build' || (window.STAB !== 'lineup' && (window.STABS || {}).team === 'build')); if (bld) show = ['strategy'];
    // late season: no week to plan once your matchups are over (out of the playoffs, or the season ended), no trades after the deadline
    const ss = seasonState(lg); const noWeek = ss.over || m.end < usToday(); let shut = '';
    if (noWeek && ['week', 'team', 'players'].includes(TAB)) shut = ss.over ? `The season is over: Yahoo's playoffs ended ${esc(fmtD(ss.poEnd))}. There's nothing left to set or pick up. The final standings are under Season.`
      : `You have no matchup on Yahoo this week (your last one ended ${esc(fmtD(m.end))}). If you're out of the playoffs, there's nothing left to set or pick up. Standings are under Season.`;
    else if (ss.tradesShut && TAB === 'trades') shut = `Trades closed on ${esc(ss.tradeEnd)} (Yahoo's trade deadline). Trade Monster's swaps come back next season.`;
    if (shut) show = TAB === 'team' ? ['strategy'] : [];
    const yL = yrFor(lg); const yLn = yL ? Object.assign({}, yL, { next: ynextOf(yL) }) : null; const onLg = yo && yo.league === lg;
    const lazy = { ilback: () => ilBackCard(p, lg), brief: () => briefHtml(pThis, lg, M), live: () => M && yL && !pNext ? window.CTX.liveCard(M, ST, yL.lid, yL, bbmView(m, pThis)) : '', next: () => { if (!M || !yLn || pNext) return ''; return window.CTX.nextCard(M, yLn, bbmView(nextOf(m), pThis)); }, league: () => leagueCard(lg, M, true), standings: () => standingsCard(lg, true), board: () => pickupTile(p, lg, M),
      strategy: () => { if (!M) return `<div class="card">This page needs the first full sync from Basketball Monster.</div>`; const c = strategyCard(lg, M, { page: TAB, tid: onLg && yo.kind === 'trade' && ST.ypage && ST.ypage.mid2 ? ST.ypage.mid2 : null });
        // Season: the build folds away (closed until you open it; the page remembers)
        return c; },
      // what the co-pilot reads from the Yahoo screen you're on, shown on the page it belongs to
      ctx: () => onLg && yo.tab === TAB && ['players', 'add', 'trade'].includes(yo.kind) ? `<div id="ctxBox">${ctxBlock()}</div>` : '' };
    // phone (redesign 2): the hero card holds the live score, the priority and the categories; next week is its own tab
    if (!DESK && q) { lazy.brief = () => ''; lazy.live = () => ''; lazy.next = () => ''; }
    const liveH = show.includes('live') ? lazy.live() : ''; lazy.live = () => liveH; // the live card replaces the pre-week forecast once games have been played
    const wbar = nxOK && !shut && !bld && ['week', 'team', 'players'].includes(TAB) ? weekBar(wsel, m, nextModel(m)) : '';
    planFrom[lg] = m.from;
    const body = show.filter(k => !(k === 'hero' && liveH)).map(k => lazy[k] ? (() => { try { return lazy[k]() + (k === 'strategy' && TAB === 'team' ? wbar : ''); } catch (e) { console.error(k, e); return ''; } })() : part[k]).join('');
    // alerts on the bottom bar: something on another page needs you
    navAlert = {}; try { if (ilBackCard(p, lg) || ilBlocked(yL)) navAlert.team = 'Roster needs a fix'; } catch (e) {}
    h = yahooLine(yo, TAB, lg) + (TAB === 'team' ? '' : wbar) + healthHtml(lg) + part.note + (shut ? `<div class="card">${shut}</div>` : body || `<div class="strnone">Nothing to show here yet.</div>`) + part.settings;
    setNav(lg);
    if (DESK && window.DESKUI) { try { h = window.DESKUI.page(TAB, { lg, m, p, pThis, pNext, q, M, y: yL, s, wsel, nxOK, shut, ss, settings: part.settings, health: healthHtml(lg), ctx: lazy.ctx(), phone: body, wbar, mmErr: mmErrOf(lg), mmOld: mmOldOf(q, lg) }); } catch (e) { console.error(e); h = `<div class="card">Something went wrong: ${esc(e.message)}</div>` + part.settings; } }
    paint(o, h); wireHealth(); if (M) { wireTrades(lg, M); wireStrategy(lg, M); }
    o.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => { wkPick = { sel: b.dataset.wk, lg, ts: Date.now() }; selDay = null; render(); });
    if (wbar) o.querySelectorAll('.hero').forEach(c => { let t0 = null; c.addEventListener('touchstart', e => { t0 = e.touches[0]; }, { passive: true });
      c.addEventListener('touchend', e => { if (!t0) return; const t = e.changedTouches[0], dx = t.clientX - t0.clientX, dy = t.clientY - t0.clientY; t0 = null;
        const sel = dx < 0 ? 'next' : 'this'; if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy) || sel === wsel) return; wkPick = { sel, lg, ts: Date.now() }; selDay = null; render(); }); });
    o.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => { s.exclude = (s.exclude || []).concat([b.dataset.skip]); saveS(lg); soon(); });
    o.querySelectorAll('[data-keep]').forEach(b => b.onclick = () => { s.protect = (s.protect || []).concat([b.dataset.keep]); saveS(lg); soon(); });
    o.querySelectorAll('[data-protect]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); const n = b.dataset.protect, L = s.protect || []; const on = L.some(x => NAMES.same(x, n));
      s.protect = on ? L.filter(x => !NAMES.same(x, n)) : L.concat([n]); saveS(lg); toast(on ? n + ' is no longer protected' : n + ' is protected: never a suggested drop', 'ok'); render(); });
    const rx = $('resetX'); if (rx) rx.onclick = () => { s.exclude = []; s.forceDrop = {}; s.pickAdds = {}; saveS(lg); soon(); };
    // the free-agent list: plan another player than the top one (with his drop), or go back to the top one
    o.querySelectorAll('[data-fapos]').forEach(b => b.onclick = () => { s.faPos = b.dataset.fapos; saveS(lg); render(); });
    o.querySelectorAll('[data-stntab]').forEach(b => b.onclick = () => { s.stnTab = b.dataset.stntab; saveS(lg); render(); });
    o.querySelectorAll('[data-patab]').forEach(b => b.onclick = () => { paTab = b.dataset.patab; render(); });
    o.querySelectorAll('[data-hz]').forEach(b => b.onclick = () => { s.hz = b.dataset.hz === 'ros' ? null : b.dataset.hz; saveS(lg); soon(); });
    o.querySelectorAll('[data-tpz]').forEach(b => b.onclick = () => { s.tpz = b.dataset.tpz === 'ros' ? null : b.dataset.tpz; saveS(lg); soon(); });
    o.querySelectorAll('[data-plain-add]').forEach(b => b.onclick = () => checkPlainAdd(lg, b.dataset.plainAdd));
    o.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { s.pickAdds = { 0: b.dataset.plan }; s.forceDrop = b.dataset.pdrop ? { [K(b.dataset.plan)]: K(b.dataset.pdrop) } : {}; saveS(lg); toast('Planning ' + b.dataset.plan, 'ok'); soon(30); });
    o.querySelectorAll('[data-unplan]').forEach(b => b.onclick = () => { s.pickAdds = {}; s.forceDrop = {}; saveS(lg); toast('Back to the top pickup', 'ok'); soon(30); });
    wireSettings(lg);
    const hc = $('hideConn'); if (hc) hc.onclick = () => { s.hideConn = true; saveS(lg); render(); };
    wireConn();
    // everything the panel reads, for the offline render checks (tools/test/t_render.js); sign-in data never leaves: any key named
    // like a sign-in is left out (the Basketball Monster email and password live only in bbmAuth)
    // evidence archive backup and restore (Performance phase): records only, restore adds what is missing and never overwrites
    const edl = $('evDl'); if (edl) edl.onclick = async () => { try { const d = await window.EVID.local().exportAll(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })); a.download = 'sixthman-evidence-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Saved to Downloads (' + d.records.length + ' records)', 'ok'); } catch (e) { toast('Archive export failed: ' + e.message, 'bad'); } };
    const eup = $('evUp'); if (eup) eup.onchange = async () => { const fl = eup.files && eup.files[0]; if (!fl) return; try { const r = await window.EVID.local().importAll(JSON.parse(await fl.text())); toast('Restored: ' + r.added + ' new, ' + r.same + ' already there', 'ok'); } catch (e) { toast('Restore failed: ' + e.message, 'bad'); } eup.value = ''; };
    const tdl = $('testDl'); if (tdl) tdl.onclick = () => { const keep = Object.keys(ST).filter(k => !/auth|pass|token|secret|cookie|cred|^yapi/i.test(k));
      const rep = { at: new Date().toISOString(), version: (browser.runtime && browser.runtime.getManifest ? browser.runtime.getManifest().version : ''), store: Object.fromEntries(keep.map(k => [k, ST[k]])) };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep)], { type: 'application/json' })); a.download = 'copilot-test-data.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Saved to Downloads', 'ok'); };
    // the forecast check's and the advice backtest's raw material (allow-list: projections, rosters, schedules, forecasts, results,
    // the advice log, lineups and player results; never sign-in data)
    const fdl = $('fcDl'); if (fdl) fdl.onclick = () => { const keep = Object.keys(ST).filter(k => /^(lgweek|lgfc|h2hfc|h2hres|track|ysched|lgscan|yr|ystand|ysetp|sset|calib|bx|ytrend|ylive|advlog|pjlog|pjact|pjday|ylu):/.test(k) || /^(idmap|yidmap|activeLeague)$/.test(k));
      const rep = { at: new Date().toISOString(), version: (browser.runtime && browser.runtime.getManifest ? browser.runtime.getManifest().version : ''), store: Object.fromEntries(keep.map(k => [k, ST[k]])) };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep)], { type: 'application/json' })); a.download = 'copilot-forecast-data.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Saved to Downloads', 'ok'); };
    const dl = $('diagDl'); if (dl) dl.onclick = () => { const keep = Object.keys(ST).filter(k => /^(selfcheck:|bbmFail:|sync:|diag|hist:|track:|sset:|idmap|fullsync:|ysetp:|yWeek|bxTrace:|ypage|yidmap|yr:|tx:|ylive:|ystand:|nbaErr|yadds:|selftest|health$|wiped$|yFindTrace$|ymine$|leagueList$|nextDue$|syncLock$|installId$)/.test(k)); if (ST.bbmAuth) { keep.push('bbmAuthInfo'); ST.bbmAuthInfo = { user: !!ST.bbmAuth.user, lastOk: ST.bbmAuth.lastOk, lastErr: ST.bbmAuth.lastErr, fails: ST.bbmAuth.fails }; } keep.push('nbaschedInfo'); ST.nbaschedInfo = ST.nbasched ? { ts: ST.nbasched.ts, teams: Object.keys(ST.nbasched.by || {}).length } : null; const rep = { at: new Date().toISOString(), version: (browser.runtime && browser.runtime.getManifest ? browser.runtime.getManifest().version : ''), plan: p ? { W: p.W, adds: p.adds, moves: p.moves.map(x => ({ add: x.add, drop: x.drop, il: x.il, week: x.week, futWk: x.futWk, alts: (x.alts || []).map(a => a.add) })), recon: p.recon, fit: p.fit, ms: p.ms } : null, store: Object.fromEntries(keep.map(k => [k, ST[k]])) };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' })); a.download = 'copilot-diagnostics.json'; document.body.appendChild(a); a.click(); a.remove(); };
    const wb = $('weekB'); if (wb) wb.onclick = () => { { const y3 = yrFor(lg); if (ilBlocked(y3)) { wbNote = 'Yahoo will refuse every change until your roster is legal: fix the injured-list player first (Back from injury, above).'; render(); return; } } const pl2 = ST['plan:' + lg]; const y2 = yrFor(lg); wb.disabled = true; wb.textContent = 'Setting…'; if (!pl2 || !y2) { wbNote = !y2 ? 'Open your team page on Yahoo once so the co-pilot knows your team, then press again.' : 'The plan is still being worked out. Press again in a moment.'; render(); return; } sendWeek(y2, pl2); };
    o.querySelectorAll('.dchip').forEach(b => b.onclick = () => { selDay = b.dataset.day; luAll = false; render(); });
    o.querySelectorAll('[data-luv]').forEach(b => b.onclick = () => { luAll = b.dataset.luv === 'all'; render(); });
    const db = $('dayB'); if (db) db.onclick = () => { const pl2 = ST['plan:' + lg]; const y2 = yrFor(lg); if (!pl2 || !y2) { wbNote = 'The plan is still being worked out. Press again in a moment.'; render(); return; } db.disabled = true; db.textContent = 'Setting…'; sendWeek(y2, pl2, selDay); };
  }
  // replace the panel without losing open sections, focus or scroll
  const REDUCED = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  // ---- Settings: the league's rules as read from Yahoo, your build, how eager the advice is, display, sign-ins ----
  // Every rule the co-pilot follows reads its numbers from here, so "How it works" and the advice always match.
  const PICK = {
    fewer: { min: 0.06, swap: 0.08, b99: 3, t: 'Fewer moves', w: 'A pickup has to add at least +3 Win% points over the rest of the season in Basketball Monster\'s Find Free Agents.' },
    std: { min: 0.03, swap: 0.05, b99: 2, t: 'Standard', w: 'A pickup has to add at least +2 Win% points over the rest of the season in Basketball Monster\'s Find Free Agents.' },
    more: { min: 0.015, swap: 0.03, b99: 1, t: 'More moves', w: 'A pickup has to add at least +1 Win% points over the rest of the season in Basketball Monster\'s Find Free Agents.' } };
  const showTags = lg => S(lg).showTags !== false;
  function settingsBody(lg, m, A, p) { const s = S(lg);
    const card = (id, title, body) => `<section class="card sets" id="set-${id}"><div class="h"><span>${title}</span></div>${body}</section>`;
    const fold = (id, title, body) => `<details class="card sets sfold" id="set-${id}" data-k="set-${id}"><summary class="h"><span>${title}</span><i class="ms garr" aria-hidden="true">expand_more</i></summary>${body}</details>`;
    const segm = (attr, on, items) => `<div class="seg pickseg" style="grid-template-columns:repeat(${items.length},1fr)">${items.map(([k, t]) => `<button type="button" ${attr}="${k}" class="${on === k ? 'on' : ''}" aria-pressed="${on === k}">${t}</button>`).join('')}</div>`;
    const tick = (id, label, on, note) => `<label class="kvr ck"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
    const U = uiPrefs();
    // 1. how it looks and opens (owner, 10 Dec: Settings is for customising the app; the league's rules moved to the League page, the build to Roster)
    let h = card('display', 'Display', (DESK ? `<div class="slab">Theme</div>${segm('data-uitheme', window.DESKTHEME.mode(), [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match my screen']])}
      <div class="slab">Open Sixth Man on</div>${segm('data-uistart', U.start || 'week', [['lgpage', 'League'], ['week', 'Matchup'], ['team', 'Roster'], ['players', 'Transactions']])}` : '')
      + tick('showTags', 'Show analyst tags', showTags(lg), 'Buy Low, Sell High and the like beside player names'));
    // 2. what gets suggested: each limit in one plain sentence, with how many make the cut right now
    const pk = s.pick && PICK[s.pick] ? s.pick : 'std'; const fm = fairMin(lg), fk = fm <= 0 ? 'off' : fm < 0.7 ? 'loose' : fm <= 0.85 ? 'std' : 'strict';
    const M = modelFor(lg), B = M && boardFor(lg), FD = M && finderDeals(lg, M); const nF = B && B.candidates ? B.candidates.filter(x => x.you != null && x.you >= pick99(lg)).length : null, nT = FD && !FD.stale ? Object.values(FD.by).reduce((a, x) => a + x.ok.length, 0) : null;
    const nw = [nF == null ? '' : `${nF} free agent${nF === 1 ? '' : 's'}`, nT == null ? '' : `${nT} trade${nT === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
    h += card('advice', 'What gets suggested', `<div class="sub">For ${esc(lg)}. Every gain is the change in your win rate on Basketball Monster.${nw ? ` Right now ${nw} make the cut.` : ''}</div>
      <div class="slab">Suggest a free agent when he adds at least</div>${segm('data-pick', pk, [['more', '+1.0%'], ['std', '+2.0%'], ['fewer', '+3.0%']])}
      <label class="kvr"><span>Suggest a trade when I gain at least</span><b><input class="thin" id="bar99" type="number" step="0.5" min="0.5" value="${bar99(lg)}"> %</b></label>
      <label class="kvr"><span>Skip trades where they lose more than<small>They would probably say no</small></span><b><input class="thin" id="themMin" type="number" step="0.5" min="0" value="${-themMin(lg)}"> %</b></label>
      <div class="slab">Skip trades that look lopsided on Yahoo’s ranks</div>${segm('data-fair', fk, [['off', 'Off'], ['loose', 'Loose'], ['std', 'Standard'], ['strict', 'Strict']])}
      <div class="sub">${{ off: 'Yahoo’s ranks are ignored.', loose: 'Your player ranked 100 can bring back someone ranked 60 or lower.', std: 'Your player ranked 100 can bring back someone ranked 80 or lower.', strict: 'Your player ranked 100 can bring back someone ranked 90 or lower.' }[fk]}</div>
      ${tick('spare', 'Keep one add spare until Saturday', s.spare !== false, 'So an injury late in the week can still be covered')}
      ${s.addLimit != null || s.scoring ? `<div class="sub">You changed Yahoo's ${s.addLimit != null ? 'weekly adds (' + s.addLimit + ')' : ''}${s.addLimit != null && s.scoring ? ' and ' : ''}${s.scoring ? 'scoring' : ''}. <button class="lnk" id="ovClear">Use Yahoo's</button></div>` : ''}
      <div class="setft"><button class="btn ghost wide" id="setReset">Back to the defaults</button></div>`);
    // 3. which Firefox notifications this computer shows (sign-in and failed-read ones always do)
    if (!window.PHONE_V || DESK) h += card('lineups', 'Lineups', tick('autolu', 'Set my lineups automatically', U.autolu, 'Checks every 5 minutes while Firefox is open on this computer. Uses Basketball Monster’s lineup and swaps out anyone ruled out') + '<div class="sub">A lineup you change yourself on Yahoo stays: after that, only a player ruled out is replaced. It never adds, drops or moves anyone on the injured list.</div>');
    if (!window.PHONE_V || DESK) h += card('notify', 'Notifications', tick('nt-lineup', 'A starter is ruled out', U.notify.lineup !== false, 'Or your lineup is changed for you') + tick('nt-opp', 'My opponent adds a player', U.notify.opp !== false) + tick('nt-pick', 'Monday reminder to log my own pick', U.notify.pick !== false, 'For the Performance page') + '<div class="sub">You are always told when Yahoo or Basketball Monster signs you out.</div>');
    if (DESK) h += card('about', 'About Sixth Man', '<div class="x-pills"><button type="button" class="btn" data-about="how">How it works</button><button type="button" class="btn" data-about="perf">Performance</button></div>');
    h += card('conn', 'Accounts', bbmAuthHtml() + yapiHtml());
    h += fold('help', 'Help and diagnostics', `${tick('swap', "I'm Team 2 on Matchup Monster", !!s.swap, 'Only if your side and your opponent’s are the wrong way round')}${trackHtml(lg)}${diagHtml(lg, p)}`);
    return h; }
  // app-wide choices on this computer (uiprefs): the opening page and the notifications
  const uiPrefs = () => { const u = ST.uiprefs || {}; return { start: u.start || null, notify: u.notify || {}, autolu: u.autolu !== false }; };
  // automatic lineups (autolu.js): what the Roster page says about them
  function autoNote(lid) { if (window.PHONE_V && !DESK) return ''; if (!uiPrefs().autolu) return 'Automatic lineups are off in Settings'; const a = ST['autolu:' + lid]; if (!a) return 'Your lineup is set automatically'; const t = usToday();
    const man = Object.keys(a.days || {}).filter(d => d >= t && a.days[d].man).sort(), l = (a.log || []).filter(x => x.ok).slice(-1)[0];
    return 'Your lineup is set automatically' + (man.length ? `. You changed ${man.map(d => fmtD(d).split(',')[0]).join(', ')} yourself, so only a player ruled out is replaced` : l ? `. Last change, for ${fmtD(l.date).split(',')[0]}: ${[l.in.length ? l.in.join(', ') + ' in' : '', l.out.length ? l.out.join(', ') + ' out' : ''].filter(Boolean).join(', ')}` : ''); }
  const savePrefs = o => { ST.uiprefs = Object.assign(uiPrefs(), o); browser.storage.local.set({ uiprefs: ST.uiprefs }); };
  // the league's rules as Yahoo states them: [label, value or null]; null = not read yet. On the League page (desktop) and Season → Standings (phone)
  function leagueRules(lg) { const y = yrFor(lg), sp = y && ST['ysetp:' + y.lid]; if (!sp) return null; const M = modelFor(lg), nc = M ? M.ctx.cats.length : 0, po = sp.poWeeks && sp.poWeeks.length;
    return [['Scoring', (sp.scoringText ? sp.scoringText.replace(/ - Categories$/, '') : sp.scoring === 'cats' ? 'Each category counts' : sp.scoring === 'win' ? 'Most categories wins the week' : 'Head to head') + (nc ? ` · ${nc}-Cat` : '')],
      ['Roster', sp.slots && sp.slots.length ? `${sp.slots.length} active · ${sp.bench} bench · ${sp.ilSlots} IL` : null], ['Weekly adds', sp.addLimit ? String(sp.addLimit) : null],
      ['Waivers', sp.waiverDays == null ? null : sp.waiverDays ? `${sp.waiverDays} day${sp.waiverDays > 1 ? 's' : ''} after a drop` : 'No waivers'],
      ['Playoffs', po ? `${sp.poTeams || '?'} teams · Weeks ${sp.poWeeks[0]}–${sp.poWeeks[sp.poWeeks.length - 1]}` : null], ['Trade deadline', sp.tradeEnd || null]]; }
  function rulesPhone(lg) { const R = leagueRules(lg); return `<div class="card"><div class="stt">League settings</div>${R ? R.map(([k, v]) => `<div class="kvr"><span>${k}</span><b>${v ? esc(v) : 'Not found on Yahoo'}</b></div>`).join('') + '<button class="btn ghost" id="yReload" style="margin-top:12px">Reload from Yahoo</button>' : '<div class="sub">Yahoo\'s league settings come with the next sync.</div>'}</div>`; }
  function wireSettings(lg) { const s = S(lg); const set = (f) => { f(); saveS(lg); render(); };
    const ad = $('adds'); if (ad) ad.onchange = e => set(() => { const v = String(e.target.value).trim(); s.addLimit = v === '' ? null : Math.max(0, +v || 0); });
    const sc = $('scoring'); if (sc) sc.onchange = e => set(() => { s.scoring = e.target.value === 'auto' ? null : e.target.value; });
    const sp = $('spare'); if (sp) sp.onchange = e => set(() => { s.spare = e.target.checked; });
    const sw = $('swap'); if (sw) sw.onchange = e => set(() => { s.swap = e.target.checked; });
    const tg = $('showTags'); if (tg) tg.onchange = e => set(() => { s.showTags = e.target.checked; });
    document.querySelectorAll('#setPane [data-about]').forEach(b => b.onclick = () => { showSettings(false); window.STAB = b.dataset.about; (window.STABS = window.STABS || {}).season = b.dataset.about; if (uiTab === 'season') { render(); window.scrollTo(0, 0); } else window.SIXTH.setTab('season'); });
    document.querySelectorAll('#setPane [data-uitheme]').forEach(b => b.onclick = () => { window.DESKTHEME.set(b.dataset.uitheme); render(); });
    document.querySelectorAll('#setPane [data-uistart]').forEach(b => b.onclick = () => { savePrefs({ start: b.dataset.uistart }); render(); });
    document.querySelectorAll('#setPane [data-fair]').forEach(b => b.onclick = () => set(() => { s.fairMin = { off: 0, loose: 0.6, std: null, strict: 0.9 }[b.dataset.fair]; }));
    const al = $('autolu'); if (al) al.onchange = () => { savePrefs({ autolu: al.checked }); render(); };
    ['lineup', 'opp', 'pick'].forEach(k => { const c = $('nt-' + k); if (c) c.onchange = () => savePrefs({ notify: Object.assign({}, uiPrefs().notify, { [k]: c.checked }) }); });
    document.querySelectorAll('#setPane [data-pick]').forEach(b => b.onclick = () => { set(() => { s.pick = b.dataset.pick === 'std' ? null : b.dataset.pick; });  });
    const b9 = $('bar99'); if (b9) b9.onchange = e => set(() => { const v = Math.round(+e.target.value * 10) / 10; s.bar99 = v > 0 ? v : null; });
    const tmn = $('themMin'); if (tmn) tmn.onchange = e => set(() => { const v = Math.round(Math.abs(+e.target.value) * 10) / 10; s.themMin = isNaN(v) ? null : -v; });
    const rs = $('setReset'); if (rs) rs.onclick = () => { set(() => { delete s.pick; delete s.fit; delete s.th; delete s.tradeBar; delete s.bar99; delete s.themMin; delete s.rankGap; delete s.fairMin; }); toast('Back to the defaults', 'ok'); };
    const ovc = $('ovClear'); if (ovc) ovc.onclick = () => set(() => { s.addLimit = null; s.scoring = null; });
    const yr = $('yReload'); if (yr) yr.onclick = async () => { const y = yrFor(lg); if (!y) return; const k = 'ysetp:' + y.lid; const cur = Object.assign({}, ST[k] || {}, { ts: 0 }); ST[k] = cur; await browser.storage.local.set({ [k]: cur }); yr.textContent = 'Reloading…'; yr.disabled = true; runSync(true); }; }
  // ---- the settings pane: everything you can change, in one place, opened from the gear at the top right ----
  let setOpen = false;
  const setPane = (lg, body) => `<section class="setpane" id="setPane" ${setOpen ? '' : 'hidden'} aria-label="Settings"><div class="seth"><div><div class="t">Settings</div>${lg ? `<div class="sub">${esc(lg)}</div>` : ''}</div><button class="lnk" id="setClose">Done</button></div>${body}</section>`;
  function showSettings(on, k) { setOpen = !!on; const sp = $('setPane'); if (sp) sp.hidden = !setOpen; document.body.classList.toggle('setopen', setOpen);
    const b = $('setBtn'); if (b) { b.classList.toggle('on', setOpen); b.setAttribute('aria-expanded', String(setOpen)); }
    if (setOpen && k) { const d = document.querySelector('#setPane details[data-k=' + k + ']') || $('set-' + k); if (d) { for (let e = d; e; e = e.parentElement && e.parentElement.closest('details')) e.open = true; setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); } } }
  // the big numbers count up when a page opens (not on every refresh), so a fresh page reads as live
  function countUp(o) { if (REDUCED) return; o.querySelectorAll('.hero-pct, .cgrid .tile span').forEach(e => { const t = e.firstChild; if (!t || t.nodeType !== 3) return; const m = t.textContent.match(/^(\d+(?:\.\d+)?)(%?)$/); if (!m) return;
    const end = +m[1], dp = (m[1].split('.')[1] || '').length, t0 = performance.now(), D = 420; const step = now => { const k = Math.min(1, (now - t0) / D), e2 = 1 - Math.pow(1 - k, 3); t.textContent = (end * e2).toFixed(dp) + m[2]; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
  // the week's big number and the trade numbers roll digit by digit when a sync changes them (NumberFlow, vendor/number-flow),
  // then go back to the plain text the page drew; false when the change isn't a plain number, and the caller pulses it instead
  function roll(e, was) {
    const t = e.firstChild, num = s => s && s.match(/^([+−]?)(\d+(?:\.\d+)?)(%?)/), a = num(was), b = t && t.nodeType === 3 && num(t.textContent);
    if (!a || !b || a[3] !== b[3] || !window.customElements || !customElements.get('number-flow')) return false;
    const val = m => (m[1] === '−' ? -1 : 1) * m[2] * (m[3] ? 0.01 : 1), dp = (b[2].split('.')[1] || '').length;
    const nf = document.createElement('number-flow');
    nf.format = { style: b[3] ? 'percent' : 'decimal', minimumFractionDigits: dp, maximumFractionDigits: dp, signDisplay: b[1] ? 'exceptZero' : 'auto' };
    t.replaceWith(nf); nf.update(val(a)); requestAnimationFrame(() => nf.update(val(b)));
    const back = () => { if (nf.isConnected) nf.replaceWith(t); }; nf.addEventListener('animationsfinish', back, { once: true }); setTimeout(back, 1500);
    return true;
  }
  // a small confirmation above the bottom bar after anything you change
  function toast(msg, kind, act) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.className = 'toast ' + (kind || ''); t.innerHTML = `<i></i>${esc(msg)}${act ? ` <button class="lnk tact">${esc(act.label)}</button>` : ''}`; void t.offsetWidth; t.classList.add('show');
    if (act) t.querySelector('.tact').onclick = () => { t.classList.remove('show'); act.fn(); };
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), act ? 6000 : 1900); }
  function paint(o, h) {
    const open = {}; o.querySelectorAll('details[data-k]').forEach(d => open[d.dataset.k] = d.open);
    const ae = document.activeElement; const fid = ae && ae.id && o.contains(ae) ? ae.id : null; const sel = fid && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null; const y = window.scrollY;
    // motion: cards ease in only when you arrive on a different page or league; numbers that changed give a small pulse
    const vk = league() + '|' + curTab() + '|' + (window.STAB || ''); const fresh = vk !== paint.vk; const daySwap = !fresh && paint.day !== selDay;
    const ti = TABS.findIndex(t => t[0] === curTab()), dir = paint.ti == null || ti === paint.ti ? 'u' : ti > paint.ti ? 'r' : 'l'; paint.vk = vk; paint.day = selDay; paint.ti = ti;
    const NUM = '.hero-pct, .score b, .stat b, .tile span, .dchip b, table.pl td.v, .tcs-n b';
    const before = fresh ? null : [...o.querySelectorAll(NUM)].map(e => e.textContent);
    const sp0 = $('setPane'); const spY = sp0 ? sp0.scrollTop : 0;
    o.innerHTML = h; sheetify(o); shQuiet = Date.now();
    const sp1 = $('setPane'); if (sp1) sp1.scrollTop = spY; document.body.classList.toggle('setopen', setOpen && !!sp1);
    if (!REDUCED) {
      if (fresh) { o.classList.remove('enter', 'from-r', 'from-l', 'from-u'); void o.offsetWidth; o.classList.add('enter', 'from-' + dir); clearTimeout(paint.t); paint.t = setTimeout(() => o.classList.remove('enter', 'from-r', 'from-l', 'from-u'), 900); countUp(o); }
      else if (before) { const now = [...o.querySelectorAll(NUM)]; if (now.length === before.length) now.forEach((e, i) => { if (e.textContent !== before[i] && !(e.matches('.hero-pct, .tcs-n b') && roll(e, before[i]))) { e.classList.add('bump'); setTimeout(() => e.classList.remove('bump'), 600); } }); }
      if (daySwap) { const lu = o.querySelector('.lu'); if (lu) { lu.classList.add('dayswap'); setTimeout(() => lu.classList.remove('dayswap'), 400); } }
    }
    o.querySelectorAll('details[data-k]').forEach(d => { if (open[d.dataset.k] != null) d.open = open[d.dataset.k]; });
    if (fid) { const el = $(fid); if (el) { el.focus({ preventScroll: true }); try { if (sel) el.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
    window.scrollTo(0, y);
  }
  // ---- Mobile redesign (owner's Stitch export 2, 14 Dec): a player's details open in a sheet from the bottom of the screen, not
  // inside the list. The same details element and the same content as before (handlers, open state across repaints, data-k);
  // only where it shows changes. The desktop never uses it. A sheet inside another sheet stays an inline fold. ----
  let shQuiet = 0;
  const SH_SVG = { arrow_back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z', event_note: 'M17 10H7v2h10v-2zm2-7h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zm-5-5H7v2h7v-2z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    help: 'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z' };
  const svgI = (k, sz) => `<svg class="msv" viewBox="0 0 24 24" width="${sz || 20}" height="${sz || 20}" aria-hidden="true"><path fill="currentColor" d="${SH_SVG[k]}"/></svg>`;
  const shHead = (t, sub) => `<div class="shh"><span class="grab" aria-hidden="true"></span><div class="sht"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><button type="button" class="shx" aria-label="Close"><span class="ms" aria-hidden="true">close</span></button></div>`;
  function sheetify(o) { if (DESK) return;
    o.querySelectorAll('details.pr, details.shx-d').forEach((d, i) => {
      if (d.parentElement && d.parentElement.closest('details.pr, details.shx-d')) return;
      if (!d.dataset.k) d.dataset.k = 'sh' + i;
      const sm = d.querySelector(':scope > summary'); if (!sm || d.querySelector(':scope > .shb')) return;
      const t = sm.dataset.sht || ((sm.querySelector('.l1 > b, .frh > b, b') || sm).textContent || '').trim();
      const b = document.createElement('div'); b.className = 'shb'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', t);
      b.innerHTML = shHead(t, sm.dataset.shs); const c = document.createElement('div'); c.className = 'shc';
      [...d.children].filter(k => k !== sm).forEach(k => c.appendChild(k)); b.appendChild(c); d.appendChild(b); d.classList.add('shd'); });
    shState(); }
  const shOpen = () => DESK ? [] : [...document.querySelectorAll('#out details.shd[open]')];
  function shState() { if (DESK) return; let bg = $('shbg'); if (!bg) { bg = document.createElement('div'); bg.id = 'shbg'; bg.setAttribute('aria-hidden', 'true'); document.body.appendChild(bg); bg.onclick = () => shOpen().forEach(d => d.open = false); }
    document.body.classList.toggle('shopen', shOpen().length > 0); }
  if (!DESK) {
    document.addEventListener('toggle', e => { const d = e.target; if (!d.classList || !d.classList.contains('shd')) return;
      if (d.open) shOpen().forEach(x => { if (x !== d) x.open = false; });
      shState(); if (Date.now() - shQuiet < 150) return;
      if (d.open) { const x = d.querySelector('.shx'); if (x) setTimeout(() => x.focus({ preventScroll: true }), 40); }
      else { const s = d.querySelector(':scope > summary'); if (s) s.focus({ preventScroll: true }); } }, true);
    document.addEventListener('click', e => { if (e.target.matches && e.target.matches('details.shd[open]')) { e.preventDefault(); e.target.open = false; return; } const x = e.target.closest && e.target.closest('.shx'); if (!x) return; e.preventDefault(); const d = x.closest('details'); if (d) d.open = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && shOpen().length) { shOpen().forEach(d => d.open = false); e.preventDefault(); } });
    // drag the sheet's top bar: down to close, up to full height
    let dr = null;
    document.addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('.shh'); if (!h || e.target.closest('.shx')) return; const b = h.parentElement; dr = { b, y: e.clientY, dy: 0, id: e.pointerId }; b.style.transition = 'none'; try { h.setPointerCapture(e.pointerId); } catch (er) {} });
    document.addEventListener('pointermove', e => { if (!dr || e.pointerId !== dr.id) return; dr.dy = e.clientY - dr.y; dr.b.style.transform = dr.dy > 0 ? `translateY(${dr.dy}px)` : ''; });
    const end = e => { if (!dr || e.pointerId !== dr.id) return; const { b, dy } = dr; dr = null; b.style.transition = ''; b.style.transform = '';
      if (dy > 90) { const d = b.closest('details'); if (d) d.open = false; } else if (dy < -50) b.classList.add('full'); };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  }
  // pull to refresh (owner, 14 Dec): a pull down from the top of the page does exactly what the Sync button does on this device
  // (on the phone page that is re-reading the PC's copy). Touch only; no sheet open.
  if (!DESK) { let y0 = null, pulled = 0; const ind = () => { let e = document.getElementById('ptr'); if (!e) { e = document.createElement('div'); e.id = 'ptr'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<i class="ms">sync</i><span>Pull to sync</span>'; document.body.appendChild(e); } return e; };
    document.addEventListener('touchstart', e => { y0 = window.scrollY <= 0 && !document.body.classList.contains('shopen') && e.touches.length === 1 ? e.touches[0].clientY : null; pulled = 0; }, { passive: true });
    document.addEventListener('touchmove', e => { if (y0 == null) return; pulled = Math.max(0, e.touches[0].clientY - y0); const p = ind(); const k = Math.min(1, pulled / 90);
      p.style.opacity = k; p.style.transform = `translate(-50%, ${Math.min(70, pulled * 0.5)}px)`; p.classList.toggle('go', k >= 1); p.lastChild.textContent = k >= 1 ? 'Release to sync' : 'Pull to sync'; }, { passive: true });
    document.addEventListener('touchend', () => { if (y0 == null) return; const p = document.getElementById('ptr'); const go = pulled >= 90; y0 = null; pulled = 0;
      if (p) { p.style.opacity = 0; p.style.transform = 'translate(-50%, 0)'; }
      if (go) { const sb = $('syncNow'); if (sb && !sb.disabled) sb.click(); } }, { passive: true }); }
  let soonT = null; function soon(ms) { clearTimeout(soonT); soonT = setTimeout(render, ms == null ? 30 : ms); }
  function wireConn() { wireBbm(); }


  // ---- lineup management: plan vs what Yahoo actually has set, day by day ----
  let selDay = null, luAll = false, wbNote = '', luLast = null; const luBusy = {}, luFail = {};
  const LU = lid => ST['ylu:' + lid] || {};
  // a day's Yahoo lineup; when it was read before your latest roster read, injury tags and injured-list spots come from the latest
  // read (they're roster-wide and change daily) and anyone no longer on your roster is left out
  function actualFor(lid, date) { const e = LU(lid)[date]; if (!e || !e.rows) return null; const y = ST['yr:' + lid]; if (!y || !y.rows || (y.ts || 0) <= (e.ts || 0)) return e;
    const rows = e.rows.map(r => { const c = rowIn(y.rows, r.name); if (!c) return null; const il = /^IL/.test(c.slot || '');
      return Object.assign({}, r, { inj: c.inj || '', slot: il ? c.slot : /^IL/.test(r.slot || '') ? 'BN' : r.slot }); }).filter(Boolean);
    return Object.assign({}, e, { rows }); }
  // fetch each open day's real Yahoo lineup (API when connected, else your Yahoo team page for that date)
  // what's kept of a Yahoo team page for one date: who's where, and whether Yahoo shows him playing that day
  const luRow = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });
  async function refreshLineups(lg, dates, force) {
    const y = yrFor(lg); if (!y) return; const lid = y.lid; const cur = Object.assign({}, LU(lid)); const got = [];
    // a day read before your latest roster read, with different players on it (a pickup or drop since): read it again now
    const sig = rows => (rows || []).map(r => K(r.name)).sort().join('|'); const ySig = sig(y.rows);
    for (const d of dates) { const e = cur[d]; const near = d === usToday() || d === selDay; const moved = e && y.ts > e.ts && sig(e.rows) !== ySig;
      if (!force && e && !moved && Date.now() - e.ts < (near ? 5 : 30) * 60e3) continue; if (luBusy[lid + d] || (!force && luFail[lid + d] > Date.now())) continue; luBusy[lid + d] = true;
      try { let rows = null, emp = [];
        { const r = await fetch(`https://basketball.fantasysports.yahoo.com/nba/${lid}/${y.tid}/team?date=${d}`, { credentials: 'include', cache: 'no-store' }); const doc = new DOMParser().parseFromString(await r.text(), 'text/html'); const yr = window.YPARSE && window.YPARSE(doc); if (yr && yr.date === d) { rows = yr.rows.map(luRow); emp = yr.empty || []; } }
        if (rows && rows.length) { cur[d] = { ts: Date.now(), rows, empty: emp }; got.push(d); } }
      catch (e) { luFail[lid + d] = Date.now() + 5 * 60e3; console.warn('lineup check', d, e.message); } // a failed read waits 5 minutes
      luBusy[lid + d] = false; }
    // only the days read here go into the latest saved copy: Set lineups may have saved other days during these reads
    if (got.length) { const latest = Object.assign({}, LU(lid)); got.forEach(d => { latest[d] = cur[d]; });
      ST['ylu:' + lid] = latest; await browser.storage.local.set({ ['ylu:' + lid]: latest }); }
  }
  // your roster as Yahoo has it right now, read from your team page (after a pickup or drop on Yahoo the panel doesn't wait for the
  // next sync or for you to open your team page): written the same way the team page itself writes it, so everything follows
  const rosterBusy = {};
  async function rosterNow(lg, why) { const y = yrFor(lg); if (!y || !y.tid || rosterBusy[y.lid] > Date.now()) return; rosterBusy[y.lid] = Date.now() + 20e3;
    try { const r = await fetch(`https://basketball.fantasysports.yahoo.com/nba/${y.lid}/${y.tid}/team`, { credentials: 'include', cache: 'no-store' }); const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const yr = window.YPARSE && window.YPARSE(doc); if (!yr || yr.lid !== String(y.lid) || !yr.rows || yr.rows.length < 5) { rosterBusy[y.lid] = Date.now() + 5 * 60e3; return; } yr.src = 'page'; yr.why = why || '';
      ST['yr:' + yr.lid] = yr; await browser.storage.local.set({ ['yr:' + yr.lid]: yr, yrLast: yr.lid }); }
    catch (e) { rosterBusy[y.lid] = Date.now() + 5 * 60e3; console.warn('roster read', e.message); } }
  // compare one day: who must move in, who must sit
  function dayCheck(d, act, onRosterKeys) {
    const isStart = r => r.slot !== 'BN' && !/^IL/.test(r.slot);
    const act0 = act ? act.rows : null; const find = n => act0 && NAMES.pick(act0, n);
    // a locked player (his game has started) can't be moved any more, so he's never counted as a change
    const start = d.start.map(x => { const r = find(x.name); return Object.assign({}, x, { onY: !!r, now: r ? r.slot : null, locked: !!(r && r.locked), moveIn: !!(r && !isStart(r) && !r.locked) }); });
    const play = d.bench.filter(x => !x.zero);
    const sit = play.map(x => { const r = find(x.name); return Object.assign({}, x, { onY: !!r, now: r ? r.slot : null, locked: !!(r && r.locked), moveOut: !!(r && isStart(r) && !r.locked) }); });
    // someone out still sitting in a starting spot on Yahoo costs nothing by himself (he won't play): "Set lineups" benches him
    // anyway, but he only makes the day need changes when a planned starter needs his spot (that starter shows as "move in")
    const out = d.bench.filter(x => x.zero);
    const noGame = act0 ? act0.filter(r => !d.start.concat(d.bench).some(x => NAMES.same(x.name, r.name)) && !/^IL/.test(r.slot)).map(r => r.name) : [];
    const changes = start.filter(x => x.moveIn).length + sit.filter(x => x.moveOut).length;
    return { start, sit, out, noGame, changes, known: !!act0 };
  }
  // the league so far: every team's category results from Yahoo's finished weeks, and your remaining schedule (results only:
  // nothing here feeds the recommendations except the schedule, which sets who "each week after" is measured against)
  function playoffScheduleHtml(y) {
    const sp = ST['ysetp:' + y.lid];
    const dates = poDates(sp);
    if (!dates || !sp.slots || !sp.slots.length) return '';
    const calendar = sp.poWeeks.map(week => (y.weeks || []).find(w => +w.week === week && w.start && w.end));
    const exact = calendar.every(Boolean);
    if (!exact && !sp.poWeeks.every((week, i, all) => i === 0 || week === all[i - 1] + 1)) return '';
    const rounds = exact ? calendar : sp.poWeeks.map((week, i) => ({ week, start: addDay(dates.start, 7 * i), end: addDay(dates.start, 7 * i + 6) }));
    const by = (ST.nbasched || window.NBA_SCHED || {}).by;
    const schedule = window.CTX.playoffSchedule(y.rows || [], by, rounds, sp.slots.length);
    if (!schedule) return '';
    const summary = 'Games for your roster as it stands, bench included.';
    const missing = schedule.missing ? ' Schedule missing for ' + schedule.missing + ' rostered.' : '';
    const inferred = exact ? '' : ' Week dates are estimated from the playoff end date.';
    const top = Math.max(...schedule.weeks.map(w => w.games));
    const tiles = schedule.weeks.map(w => `<div class="pot${w.games === top ? ' hi' : ''}" title="${esc(fmtD(w.start))}–${esc(fmtD(w.end))}"><span>Week ${esc(w.week)}</span><b>${w.games}</b><small>games</small></div>`).join('');
    const busy = schedule.weeks.filter(w => w.busy.length).map(w => `Week ${esc(w.week)}: over ${schedule.slotCount} starting spots on ${w.busy.map(([d, count]) => esc(fmtD(d)) + ' (' + count + ')').join(', ')}`);
    return `<div class="poh">Playoff schedule</div><div class="potl">${tiles}</div><div class="sfoot">${summary}${missing}${inferred}${busy.length ? '<br>' + busy.join('<br>') : ''}</div>`;
  }
  function leagueCard(lg, M, mode) {
    const y = yrFor(lg); const C = window.CTX; if (!y || !C || !C.profiles) return '';
    const cats = (M && M.ctx.cats) || ((mm() || {}).cats) || []; if (!cats.length) return '';
    const PR = C.profiles(ST, y.lid, cats), sch = C.schedOf(ST, y.lid, y, true);
    const playoff = mode === 'schedule' ? playoffScheduleHtml(y) : ''; if (mode === 'results' ? !PR : !sch.length && !playoff) return '';
    const stand = (ST['ystand:' + y.lid] || {}).teams || []; const rec = tid => stand.find(t => String(t.tid) === String(tid));
    const nameOf = tid => { const r = rec(tid); return (r && r.name) || (PR && PR.teams[tid] && PR.teams[tid].name) || (M ? M.teamName(tid) : 'Team ' + tid); };
    const me = String(y.tid), cw = C.curWeek(ST, y.lid, y); const nx = (sch.find(r => r.week === cw + 1) || {}).opp || null;
    const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
    const fs = (c, v) => /%$/.test(c) ? v.toFixed(3).replace(/^0/, '') : String(Math.round(v * 10) / 10);
    let h = mode === 'results' ? `<details class="card lg rfold" data-k="lgsofar"><summary><b>League so far</b><span class="sub">Week${PR.weeks.length > 1 ? 's ' + PR.weeks[0] + ' to ' + PR.weeks[PR.weeks.length - 1] : ' ' + PR.weeks[0]}</span><i class="garr ms" aria-hidden="true">expand_more</i></summary>` : `<div class="card lg"><div class="stt">Your schedule</div>`;
    if (PR && mode === 'results') { const sc = t => t.w + t.t / 2;
      const order = Object.keys(PR.teams).sort((a, b) => { const ra = rec(a), rb = rec(b); return ra && rb ? ra.rank - rb.rank : sc(PR.teams[b]) - sc(PR.teams[a]); });
      h += `<div class="sub">Weeks each team has won each category.${nx && PR.teams[nx] ? ' Your next opponent is in blue.' : ''}</div><div class="lgw"><table class="lgt"><tr><th></th>${cats.map(c => `<th>${esc(E.LBL[c] || c)}</th>`).join('')}<th>Record</th></tr>`;
      order.forEach(tid => { const t = PR.teams[tid];
        h += `<tr class="${tid === me ? 'me' : tid === nx ? 'nx' : ''}"><td class="nm" title="${esc(nameOf(tid))}${tid === nx ? ' (your next opponent)' : ''}">${tid === me ? 'You' : esc(nameOf(tid))}</td>` + cats.map(c => { const k = t.cat[c]; if (!k || !k.n) return '<td class="muted">·</td>';
          const r = (k.w + k.t / 2) / k.n; return `<td class="${r > 0.6 ? 'cs-a' : r >= 0.4 ? 'cs-c' : 'cs-b'}" title="${esc(E.LBL[c] || c)}: won ${k.w}, lost ${k.l}${k.t ? ', tied ' + k.t : ''} · weekly average ${fs(c, k.sum / k.n)}">${k.t ? (k.w || '') + '½' : k.w}</td>`; }).join('') + `<td class="rec">${t.w}-${t.l}-${t.t}</td></tr>`; });
      h += `</table></div>`; }
    if (sch.length && mode === 'schedule') { const row = r => { const t = rec(r.opp); return `<div class="schr"><span>Week ${r.week}${r.week === cw ? ' (now)' : ''} · <b>${esc(nameOf(r.opp))}</b></span><small>${t ? nth(t.rank) + ', ' + t.w + '-' + t.l + '-' + t.t : ''}</small></div>`; };
      h += `<div class="schl">${sch.slice(0, 4).map(row).join('')}</div>` + (sch.length > 4 ? `<details class="more"><summary>All ${sch.length} regular-season weeks</summary><div class="schl">${sch.slice(4).map(row).join('')}</div></details>` : ''); }
    return h + playoff + (mode === 'results' ? '</details>' : '</div>');
  }
  // Basketball Monster's team for each Yahoo team: same name, else the closest name among those left (a team renamed on Yahoo
  // keeps its old name on BBM until BBM refreshes its rosters)
  function amMatch(lid, myTid) { const bs = ST['bbmstand:' + lid], ys = (ST['ystand:' + lid] || {}).teams || []; const out = {}; if (!bs) return out;
    const nk = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const toks = s => new Set(String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3));
    let left = bs.teams.slice(); const meA = left.find(t => t.me); if (meA && myTid) { out[String(myTid)] = meA; left = left.filter(t => t !== meA); }
    const rest = ys.filter(t => !out[String(t.tid)]);
    rest.forEach(t => { const a = left.find(x => nk(x.name) === nk(t.name)); if (a) { out[String(t.tid)] = a; left = left.filter(x => x !== a); } });
    rest.filter(t => !out[String(t.tid)]).forEach(t => { const tt = toks(t.name); let best = null, sc = 0; left.forEach(x => { const n = [...toks(x.name)].filter(w => tt.has(w)).length; if (n > sc) { sc = n; best = x; } });
      if (!best && left.length === 1 && rest.filter(r => !out[String(r.tid)]).length === 1) best = left[0]; if (best) { out[String(t.tid)] = best; left = left.filter(x => x !== best); } });
    return out; }
  // ---- streaming: this week only, the categories still in play, and only when a stream is clearly worth an add ----
  // ---- Players: one list. The top 30 of every Basketball Monster free agent, ranked by the one measure (what he adds to your
  // expected categories over the rest of the season, replacing his best drop). The tags are the only advice: Best pickup,
  // Wait until Monday, Stream this week only. Tap a player to test him: his drop, this week, next week, the season, per game. ----
  const cn = (v, d) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d == null ? 1 : d);
  // Yahoo's waiver date ("Nov 18", no year) as a date: this year, or next year when that's more than two months back (December → January)
  const wvDate = s => { const m = String(s || '').match(/^([A-Z][a-z]{2}) (\d{1,2})$/); if (/^\d{4}-\d{2}-\d{2}/.test(String(s || ''))) return String(s).slice(0, 10); if (!m) return null;
    const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[1]); if (mo < 0) return null; const t = usToday(); let yr = +t.slice(0, 4);
    const iso = y => `${y}-${String(mo + 1).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`; if (iso(yr) < addDay(t, -60)) yr++; return iso(yr); };
  // Basketball Monster's category values for a swap: his per-game values less the drop's (what he adds, what you give up)
  const cvSwap = (M, add, drop) => { const a = ((M.P[add] || {}).ros || {}).cv || {}, b = ((M.P[drop] || {}).ros || {}).cv || {}; const cs = M.ctx.cats.filter(c => !(M.ctx.punt || []).includes(c)).map(c => ({ c, d: (a[c] || 0) - (drop ? b[c] || 0 : 0) }));
    return { up: cs.filter(x => x.d >= 0.3).sort((x, y) => y.d - x.d).map(x => window.STRAT.name(x.c)), dn: cs.filter(x => x.d <= -0.3).sort((x, y) => x.d - y.d).map(x => window.STRAT.name(x.c)) }; };
  // this week's holes and the free agents Matchup Monster suggests that fill them (timing only: the list below is the rest of season)
  function holesHtml(lg, M, B) { const H = weekHoles(lg, M); if (!H) return ''; const pc = v => Math.round(v * 100) + '%'; const NM = c => window.STRAT.name(c);
    let h = `<div class="label lbl2">This week: Matchup Monster's chance in each category</div>`;
    if (!H.cats.length) return h + `<div class="sub">Matchup Monster has no category chances for this week yet.</div>`;
    h += `<div class="mts">${H.cats.map(c => `<span class="mt plain${H.W[c] < 0.5 ? ' minus' : ''}" title="Basketball Monster's chance you win it this week"><b>${esc(NM(c))}</b> ${pc(H.W[c])}</span>`).join('')}</div>`;
    const top = H.fas.slice(0, 5);
    h += top.length ? `<div class="sub" style="margin-top:4px">Matchup Monster's free agents with games left this week, in its own order${H.behind.length ? ', with their values in the categories you trail' : ''}:</div>` + top.map(x => { const r = B.list.findIndex(z => z.id === x.id); const bw = behindW(H, x.cv);
      return `<div class="mvl"><span>${esc(x.n)}${x.inj ? ` <span class="minus"${injA(x.id)}>${esc(injChip(x.inj))}</span>` : ''}</span>${x.g} game${x.g === 1 ? '' : 's'} left${bw ? ' · ' + esc(bw) : ''}${r >= 0 ? ` · <i>number ${r + 1} below</i>` : B.list.length ? ` · <i>not in the top ${B.list.length} for the rest of the season</i>` : ""}</div>`; }).join('')
      : `<div class="sub" style="margin-top:4px">None of Matchup Monster's ${H.n} free agents has a game left this week.</div>`;
    return h; }
  // ---- Who to drop (owner's ask, 25 Nov), above the free agents. Over Yahoo's limit it starts with the Lineup page's card (the
  // same function, so the two never disagree); then every player of yours, least missed first (dropOrder): the top five, the
  // rest folded. A protected player or a recent add is listed with the reason, never chosen for you. ----
  function dropCard(p, lg, M) { if (!M || p.week === 'next') return ''; const y = yrFor(lg); const D = dropOrder(lg, M); if (!D.length) return '';
    const rc = rosterCheck(y); const over = !!rc && rc.drops > 0; const bd = p.bd; const pair = bd && !bd.over && bd.worth && bd.dropName;
    const T = (M.fa || {}).ts;
    const row = (d, i) => { const r = y && y.rows ? y.rows.find(z => NAMES.same(z.name, d.name)) : null; const inj = r && r.inj; const nb = d.best && M.P[d.best.id] ? M.P[d.best.id].n : null;
      const tags = []; if (pair && NAMES.same(bd.dropName, d.name)) tags.push(['g', 'The free agent list pairs him with ' + bd.add]); if (d.held) tags.push(['n', d.held === 'injured' ? 'Injured' : 'Protected']); if (d.recent) tags.push(['n', 'Recent add']); if (d.il) tags.push(['n', 'Injured list']);
      const v = d.typ;
      return `<details class="pr dr drw" data-k="dr${esc(d.id)}"><summary data-shs="${esc(pSheetSub(lg, M, d.id))}"><div class="l1"><span class="frk">${i + 1}</span>${face(d.name)}<b>${esc(d.name)}</b>${inj ? `<span class="chip lost"${injA(d.id)}>${esc(injChip(inj))}</span>` : ''}<span class="fv${v != null && v >= 0 ? ' plus' : ''}">${v != null ? of99(v) : '–'}</span></div>
        <div class="l2">${tags.length ? `<div class="ftags">${tags.map(t => `<span class="fk ${t[0]}">${esc(t[1])}</span>`).join('')}</div>` : ''}<div class="ln">${v != null ? `Best free agent in his place${nb ? ', ' + esc(nb) : ''}: ${of99(v)} Win%` : "Not read yet in Find Free Agents: listed by Basketball Monster's rank"}</div></div></summary>
        <div class="ld">${d.held ? `<div class="sub">${d.held === 'injured' ? 'Injured' : 'Protected by you'}: never a suggested drop.</div>` : ''}${d.held === 'injured' ? '' : `<div class="acts"><button class="lnk" data-protect="${esc(d.name)}">${d.held ? 'Stop protecting him' : 'Protect him'}</button></div>`}<div class="sub">${M.P[d.id] && M.P[d.id].ros && M.P[d.id].ros.g != null ? M.P[d.id].ros.g + ' games left projected.' : ''}${M.brank && M.brank(d.id) ? ' Basketball Monster rank ' + M.brank(d.id) + '.' : ''}${M.yrank && M.yrank(d.id) ? ' Yahoo rank ' + M.yrank(d.id) + '.' : ''}</div></div></details>`; };
    let h = `<div class="card fal dropc"><div class="h"><span>Who to drop</span>${over ? '<span class="sub">drop only, no add</span>' : ''}</div>`;
    h += `<div class="sub" style="margin-bottom:4px">${D.common ? 'Best tested replacement gain, highest first: your Win% change when his best tested free agent takes his place (Find Free Agents, rest of the season). It is not what losing him costs without a replacement.' + (D.unread ? ' Players not read yet come after, by Basketball Monster rank.' : '') : 'Not read yet in Find Free Agents: in Basketball Monster rank order, lowest ranked first.'}</div>`; void T;
    h += D.slice(0, 5).map(row).join('');
    if (D.length > 5) h += `<details class="more mmore" data-k="dropall"><summary class="${DESK ? 'lnk' : ''}">Everyone else (${D.length - 5})</summary>${D.slice(5).map((d, i) => row(d, i + 5)).join('')}</details>`;
    return h + '</div>'; }
  // Free agents and Who to drop share one spot on Pickups, switched by a sub-tab (owner, 30 Nov). Over Yahoo's limit it opens on Who to drop.
  let paTab = null;
  function pickupTile(p, lg, M) { const d = dropCard(p, lg, M), b = boardCard(p, lg, M); if (!d) return ilBackCard(p, lg) + hzSwitch(lg, M) + b;
    const t = paTab || (p.bd && p.bd.over ? 'drop' : 'fa');
    return ilBackCard(p, lg) + hzSwitch(lg, M) + `<div class="seg trtabs stabs">${[['fa', 'Free agents'], ['drop', 'Who to drop']].map(([k, n]) => `<button data-patab="${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div>` + (t === 'drop' ? d : b); }
  function boardCard(p, lg, M) {
    const B = boardFor(lg); if (!B || !M) return `<div class="card"><div class="h"><span>Free agents</span></div><div class="strnone">Your free-agent list appears once Basketball Monster's rest-of-season projections are in.</div></div>`;
    const bd = p.bd; const A = p.adds || {}; const y = yrFor(lg); const nx = p.week === 'next'; const nm = id => id ? M.P[id].n : '';
    const mv = (p.moves || []).find(x => bd && K(x.add) === K(bd.add));
    const o99 = (v, al) => v == null ? '–' : (al ? '≥ ' : '') + of99(v);
    const addsLeft = nx ? 'next week' : `${Math.max(0, A.left || 0)} add${Math.max(0, A.left || 0) === 1 ? '' : 's'} left${A.spare ? ' (1 kept spare)' : ''}`;
    let h = `<div class="card prim fal pbest">`;
    if (!B.bbm) return h + `<div class="strnone">Basketball Monster's Find Free Agents is being read for this league. The background sync reads it every 2 to 3 hours and after every add or drop in the league.</div>${nx ? "" : holesHtml(lg, M, B)}</div>`;
    const coverage = B.coverage;
    if (window.EVHOOK && !nx) window.EVHOOK('shown', { lg, lid: y && y.lid, surface: 'pickups-phone', M, B, bar: pick99(lg), sset: S(lg), y, displayed: B.list.map(x => ({ id: x.id, drop: x.drop })) }); // Performance phase, measurement only
    if (coverage && coverage.pending.length) h += `<div class="sub">${coverage.fresh} of ${coverage.expected} drop lists checked.${coverage.retained ? ' ' + coverage.retained + ' older lists still available.' : ''} The list may be incomplete.</div>`;
    if (!B.list.length && coverage && coverage.pending.length) return h + '<div class="strnone">Some options are still being checked.</div></div>';
    if (!B.list.length) return h + `<div class="strnone">${B.open ? 'No available players appeared in the lists checked for this open spot.' : 'No available player was listed for any eligible drop.'}</div>${nx ? "" : holesHtml(lg, M, B)}</div>`;
    if (bd && bd.over) h += `<div class="hl">Fix your roster first</div><div class="sub hls">Yahoo won't take any pickup until ${bd.over > 1 ? bd.over + ' players are' : 'one player is'} dropped: see Who to drop.</div>`;
    else if (bd && bd.conflict) { const u = yLink(lg, bd.add);
      h += `<div class="hl">Review timing for <b>${esc(bd.add)}</b></div><div class="sub hls">${bd.dropName ? 'Drop ' + esc(bd.dropName) : 'Use your open roster spot'}${bd.ilMove ? ' after moving ' + esc(bd.ilMove) + ' off the current spot' : ''} · <b class="${bd.you >= 0 ? 'plus' : 'minus'}">${o99(bd.you, bd.atLeast)}</b> Win% points over the rest of the season. ${nx ? 'See This week for the timing comparison.' : 'Decide whether to make the pickup this week.'}</div>${!nx && u ? `<div class="acts"><a class="lnk" href="${esc(u)}" target="_blank" rel="noopener">Review pickup on Yahoo</a></div>` : ''}`;
    } else if (bd && bd.worth && !bd.wait && !DESK) h += `<div class="pbh2"><h2><i class="pdot"></i>${bd.chosen ? 'Your pick' : 'Best pickup'}</h2><span class="fv plus">${o99(bd.you, bd.atLeast)} Win%</span></div><div class="pbl">Add <span class="ad">${esc(bd.add)}</span>${bd.dropName ? `, drop <span class="dp">${esc(bd.dropName)}</span>${bd.ilDrop && bd.ilMove ? ` (injured list), then move <b>${esc(bd.ilMove)}</b> into his spot` : ''}` : bd.ilMove ? ` after moving <b>${esc(bd.ilMove)}</b> to the injured list` : ' into your empty roster spot'}</div><div class="sub hls">${mv ? esc(fmtD(mv.date)) + ' · ' : ''}Matchups won a week over the rest of the season</div>`;
    else if (bd && bd.worth && !bd.wait) h += `<div class="pbh"><span class="fk g">${bd.chosen ? 'Your pick' : 'Best pickup'}${mv ? ' · ' + esc(fmtD(mv.date)) : ''}</span><span class="pbn">${o99(bd.you, bd.atLeast)} Win%</span></div><div class="pbl">Add <span class="ad">${esc(bd.add)}</span>${bd.dropName ? `, drop <span class="dp">${esc(bd.dropName)}</span>${bd.ilDrop && bd.ilMove ? ` (injured list), then move <b>${esc(bd.ilMove)}</b> into his spot` : ''}` : bd.ilMove ? ` after moving <b>${esc(bd.ilMove)}</b> to the injured list` : ' into your empty roster spot'}</div><div class="sub hls">Matchups won a week over the rest of the season</div>`;
    else if (bd && bd.worth) h += `<div class="hl"><b>${esc(bd.add)}</b> is the top pickup</div><div class="sub hls">${esc(addConstraint(A))}.${A.spare && A.limit > A.used ? ' Change the reserve in Settings → Advice if you want to use it.' : ''}</div>`;
    else if (B.open && B.unscored) h += '<div class="hl">An empty roster spot is available</div><div class="sub hls">Check an add below to see its impact without dropping anyone.</div>';
    else if (coverage && coverage.pending.length) h += '<div class="hl">No checked move clears your bar yet</div>';
    else h += `<div class="hl">No free agent clears your bar</div><div class="sub hls">The best, ${esc(nm(B.list[0].id))}, adds ${o99(B.list[0].you, B.list[0].atLeast)} Win% points${B.list[0].drop ? ' for ' + esc(sur(nm(B.list[0].drop))) : ''}; your bar is ${of99(pick99(lg))} (Settings → Advice).</div>`;
    const H = nx ? null : weekHoles(lg, M); const NMc = c => window.STRAT.name(c); const bar = pick99(lg);
    const fillsOf = id => { if (!H || !H.behind.length) return ''; const z = H.fas.find(q => q.id === id); return behindW(H, z ? z.cv : ((M.P[id] || {}).ros || {}).cv || {}); };
    void NMc;
    // position filter (Settings-free, remembered per league): guards, forwards or centres among the list, ranks kept from the full list
    const fp = ['G', 'F', 'C'].includes(S(lg).faPos) ? S(lg).faPos : 'all'; const posOK = id => { if (fp === 'all') return true; const ps = String((M.P[id] || {}).pos || '').toUpperCase().split(/[\s,\/]+/);
      return fp === 'G' ? ps.some(q => /^(PG|SG|G)$/.test(q)) : fp === 'F' ? ps.some(q => /^(SF|PF|F)$/.test(q)) : ps.includes('C'); };
    const mw = mmWeek(lg);
    const shown = (B.candidates || B.list).map((x, i) => ({ x, i })).filter(({ x }) => posOK(x.id));
    const renderRow = ({ x, i }) => { const name = nm(x.id); const sel = bd && !bd.over && K(bd.add) === K(name); const drop = sel ? bd.drop : x.drop; const you = sel ? bd.you : x.you;
      const av = availOf(y, name); const ga = gamesLeft(mw, x.id), gd = drop ? gamesLeft(mw, drop) : null;
      const tags = []; if (sel && bd.worth) tags.push(bd.conflict ? ['a', 'Review timing'] : bd.wait ? ['a', addConstraint(A)] : ['g', bd.chosen ? 'Your pick' : 'Best pickup']); if (!x.atLeast && you === bar) tags.push(['n', 'At your bar (' + of99(bar) + ')']);
      if (av && av.st === 'W') { const wd = wvDate(av.wv); tags.push(['n', 'On waivers' + (wd ? ' until ' + fmtD(wd) : '')]); }
      if (B.dropped && x.id in B.dropped) tags.push(['n', 'You dropped him' + (B.dropped[x.id] ? ' ' + fmtD(B.dropped[x.id]) : ' recently')]);
      const cm = cvSwap(M, x.id, drop); const P = M.P[x.id], D = M.P[drop]; const alt = !sel && x.alt ? x.alt : null;
      const check = x.check;
      const assess = B.open && !window.PHONE_V ? `<button class="lnk" data-plain-add="${esc(x.id)}" ${plainAddBusy ? 'disabled' : ''}>${check && check.pending ? 'Checking add...' : 'Check add'}</button>` : '';
      const resultNote = check && (check.err || check.miss) ? '<div class="sub">Add could not be scored. Try again after sync.</div>'
        : check && Number.isFinite(check.delta) && check.echo !== true ? `<div class="sub">Trade Monster answered ${of99(check.delta * 100)} Win%, but the page didn't confirm it was this exact add, so it isn't ranked.</div>`
        : x.ros != null && B.rosOnly ? `<div class="sub">Rest of season: ${of99(x.ros)} Win%. Not scored over this range yet.</div>` : '';
      void i; const vcls = you == null ? '' : you > 0 ? ' plus' : you < 0 ? ' minus' : ''; const hc = [cm.up.length ? `Helps ${esc(cm.up.slice(0, 4).join(', '))}` : '', cm.dn.length ? `Costs ${esc(cm.dn.slice(0, 3).join(', '))}` : ''].filter(Boolean).join(' · ');
      return `<details class="pr fa ft${sel && bd.worth && !bd.conflict && !bd.wait ? ' best' : ''}" data-k="fa${esc(x.id)}"><summary data-shs="${esc(pSheetSub(lg, M, x.id))}"><div class="l1">${face(name)}<b>${esc(name)}</b>${tags.map(t => `<span class="fk ${t[0]}">${esc(t[1])}</span>`).join('')}<span class="fv${vcls}">${o99(you, x.atLeast)} Win%</span></div>
        <div class="l2">${(() => { const fl = DESK && factsLine(pickFacts(lg, M, x.id, drop)); return fl ? `<div class="ln">${esc(fl)}</div>` : ''; })()}<div class="ln">${esc(teamN(P.t))}${P.inj ? ` · <span class="minus"${injA(x.id)}>${esc(injChip(P.inj))}</span>` : ''}${ga != null ? ` · ${ga} game${ga === 1 ? '' : 's'}` : ''} · ${drop ? 'drop <b>' + esc(nm(drop)) + '</b>' : bd && bd.over ? 'after your roster fits' : 'no drop: empty spot'}</div>${hc ? `<div class="ln hc${vcls}">${hc}</div>` : ''}${DESK && fillsOf(x.id) ? `<div class="ln">Where you trail this week: ${esc(fillsOf(x.id))}</div>` : ''}</div></summary>
        <div class="ld">${DESK ? '' : (() => { const fl = factsLine(pickFacts(lg, M, x.id, drop)), fw = fillsOf(x.id); return fl || fw ? `<div class="cstat1">${fl ? `<div>${esc(fl)}</div>` : ''}${fw ? `<div>Where you trail this week: ${esc(fw)}</div>` : ''}</div>` : ''; })()}<div class="sub">${drop ? `Add ${esc(sur(name))}, drop <b>${esc(nm(drop))}</b>${sel && bd.drop !== x.drop ? ' (your choice)' : `: Trade Monster's best drop for him`}.` : `Add ${esc(sur(name))} into your empty roster spot, nobody dropped.`}</div>
          <div class="gains"><div><span>This week</span>${ga != null ? `<span class="gnum">${ga} game${ga === 1 ? '' : 's'} left${gd != null ? `, ${esc(sur(nm(drop)))} ${gd}` : ''}</span>` : '<span class="sub">–</span>'}</div><div><span>${B.hz && B.hz.used !== 'ros' && B.hz.F && !B.open ? esc(fmtD(B.hz.F.start) + ' to ' + fmtD(B.hz.F.end)) : 'Rest of season'}</span><span class="gnum ${you >= 0 ? 'plus' : 'minus'}">${o99(you, x.atLeast)} Win%</span></div></div>
          ${check && check.outlook ? window.CTX.tradeDetails(check, M.ctx.cats, 'Pickup impact') : drop === x.drop && Number.isFinite(x.after) ? `<div class="sub">Projected win rate after the pickup ${(x.after * 100).toFixed(1)}%</div>` : ''}
          ${alt ? `<div class="sub" style="margin-top:4px">Or drop ${esc(nm(alt.drop))}: ${of99(alt.you)} Win%.</div>` : ''}
          ${drop ? statsVs(name, nm(drop)) : ''}
          ${window.CTX.periodEvidence(M, x.id)}
          ${(() => { const t = revText(revOf(lg, M, x.id)); return t ? `<div class="sub">${esc(t)}.</div>` : ''; })()}
          <div class="sub">${P.ros && P.ros.g != null ? `${P.ros.g} games left projected for ${esc(sur(name))}` : ''}${D && D.ros && D.ros.g != null ? `, ${D.ros.g} for ${esc(sur(nm(drop)))}` : ''}.${P.rank ? ` Basketball Monster rank ${P.rank}.` : ''}${M.hot(name) ? ` <span class="plus">${esc(M.hot(name))}</span>.` : ''}</div>
          <div class="acts">${assess}${sel && bd.chosen ? '<button class="lnk" data-unplan>Back to the top pickup</button>' : !sel && (!B.open || you != null) ? `<button class="lnk" data-plan="${esc(name)}" data-pdrop="${esc(nm(drop))}">Plan this pickup instead</button>` : ''}${(() => { const u = yLink(lg, name); return u ? `<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener">Open on Yahoo</a>` : ''; })()}</div>${resultNote}</div></details>`; };
    h += `</div><div class="fapills">${[['all', 'All'], ['G', 'Guards'], ['F', 'Forwards'], ['C', 'Centres']].map(([k, t]) => `<button data-fapos="${k}" class="glass${fp === k ? ' on' : ''}">${t}</button>`).join('')}</div><div class="card fal ftl"><div class="h"><span>Top free agents</span><span class="sub">${addsLeft}</span></div>${B.open ? '<div class="sub" style="margin:0 0 8px">An empty spot: nobody has to be dropped.</div>' : ''}${DESK ? `<div class="sub" style="margin:0 0 8px">${esc(STARTS_NOTE)}</div>` : ''}`; const nTop = DESK ? 30 : 5;
    h += shown.slice(0, nTop).map(renderRow).join('') || `<div class="strnone">None of the listed free agents plays ${{ G: 'guard', F: 'forward', C: 'centre' }[fp]}.</div>`;
    if (shown.length > nTop) h += `<details class="more mmore" data-k="allfa"><summary>More (${shown.length - nTop})</summary>${shown.slice(nTop).map(renderRow).join('')}</details>`;
    const wk = H ? H.fas.slice(0, 5).filter(z => !(B.candidates || B.list).some(q => q.id === z.id) && M.P[z.id] && posOK(z.id)) : [];
    h += wk.map(z => { const P = M.P[z.id]; const u = yLink(lg, P.n); return `<details class="pr fa ft" data-k="fw${esc(z.id)}"><summary><div class="l1">${face(P.n)}<b>${esc(P.n)}</b><span class="fk a">This week only</span></div>
      <div class="l2"><div class="ln">${esc(teamN(P.t))}${z.inj ? ` · <span class="minus"${injA(z.id)}>${esc(injChip(z.inj))}</span>` : ''} · ${z.g} game${z.g === 1 ? '' : 's'}</div>${behindW(H, z.cv) ? `<div class="ln">Where you trail: ${esc(behindW(H, z.cv))}</div>` : ''}</div></summary>
      <div class="ld"><div class="sub">A short-term option for this week.</div>${u ? `<div class="acts"><a class="lnk" href="${esc(u)}" target="_blank" rel="noopener">Open on Yahoo</a></div>` : ''}</div></details>`; }).join('');
    return h + (DESK ? '' : `<p class="sfoot">${esc(STARTS_NOTE)}</p>`) + '</div>'; }

  // ---- projected standings: Basketball Monster's Analysis Monster (rest of season, counting only games each team can start)
  // added to the record each team already has on Yahoo ----
  // projected final table: Yahoo record now + each team's share of categories for the weeks left (Basketball Monster's Analysis
  // Monster). dShare: { yahooTid: change in that team's share of categories won } — how a trade moves the table
  const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  // standings: Yahoo's actual table and Basketball Monster's Analysis Monster projection, each exactly as its source gives it
  // The three tables, all from numbers as their sources give them (no model of our own):
  //   1. Yahoo's standings now (W-L-T, Yahoo's pct: a tie counts as half a win)
  //   2. remaining categories to win: Basketball Monster's rest-of-season win rate × categories a week × weeks left
  //   3. projected final standings: Yahoo's record now + table 2 (the rest of the categories left count as losses, ties stay)
  // Weeks left = regular-season weeks (Yahoo's playoffs start week − 1) less the weeks already in Yahoo's standings, counted
  // from the standings themselves (W + L + T ÷ categories a week), so a week Yahoo has already counted is never counted twice.
  const yPct = (w, l, t) => { const n = w + l + t; return n ? (w + t / 2) / n : 0; };
  const pct3 = x => x.toFixed(3).replace(/^0/, '');
  function standProj(y) { const sp = ST['ysetp:' + y.lid] || {}; const ys = (ST['ystand:' + y.lid] || {}).teams || []; const bs = ST['bbmstand:' + y.lid];
    const out = { poN: sp.poTeams || null, ys, bs, why: '' };
    const cats = (String(sp.cats || '').match(/\([^)]+\)/g) || []).length || String(sp.cats || '').split(',').filter(s => s.trim()).length;
    const lastReg = sp.poWeeks && sp.poWeeks.length ? Math.min(...sp.poWeeks) - 1 : null;
    if (!ys.length) { out.why = "Yahoo's standings arrive with the next sync."; return out; }
    if (!bs || !bs.teams || !bs.teams.length || !bs.teams.some(t => t.winPct != null)) { out.why = "Basketball Monster's projection arrives with the next sync."; return out; }
    if (!cats || !lastReg) { out.why = "Yahoo's league settings (categories and playoff weeks) arrive with the next sync."; return out; }
    const played = ys.map(t => t.w + t.l + t.t); const done = Math.max(...played) / cats;
    if (!Number.isInteger(done)) { out.why = `Yahoo's standings show ${Math.max(...played)} categories played, which isn't a whole number of ${cats}-category weeks, so the projection is left out.`; return out; }
    const weeks = Math.max(0, lastReg - done), per = cats * weeks;
    if (!weeks) { out.why = "The regular season is over: Yahoo's current standings are the final ones."; return out; }
    const rate = t => t.winPct == null ? null : t.winPct > 1 ? t.winPct / 100 : t.winPct;
    // each Yahoo team's Basketball Monster team: the same matcher as the rest of the League tab (copes with a renamed team)
    const am = amMatch(y.lid, y.tid); const rows = ys.map(yt => { const b = am[String(yt.tid)]; const r = b && rate(b); if (r == null) return null;
      const exp = r * per; const W = yt.w + exp, L = yt.l + (per - exp), T = yt.t;
      return { tid: String(yt.tid), name: yt.name, me: String(yt.tid) === String(y.tid), rate: r, exp, vsMe: b.vsMe, now: yt, W, L, T, pct: yPct(W, L, T) }; }).filter(Boolean);
    return Object.assign(out, { cats, lastReg, done, weeks, per, rows, missing: ys.filter(t => !rows.some(r => r.tid === String(t.tid))).map(t => t.name) }); }
  // one table at a time, chosen with the tabs at the top of the card (remembered per league)
  const STN_TABS = [['now', 'Current'], ['left', 'Still to win'], ['final', 'Projected']];
  function standingsCard(lg) { const y = yrFor(lg); if (!y) return ''; const J = standProj(y); const { ys, poN } = J; const isMe = t => String(t.tid) === String(y.tid);
    const tab = STN_TABS.some(([k]) => k === S(lg).stnTab) ? S(lg).stnTab : 'now';
    const TT = { now: 'Current standings', left: 'Still to win', final: 'Projected final' };
    let h = `<div class="card stn"><div class="stt">${TT[tab]}</div><div class="seg stntab">${STN_TABS.map(([k, t]) => `<button data-stntab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const row = (i, name, me, rec, pct, cutAfter) => `<div class="srow${me ? ' me' : ''}"><span class="sn">${i}</span><span class="nm">${me ? 'You' : esc(name)}</span><span class="sr">${rec}</span><span class="sp">${pct}</span></div>${cutAfter ? '<div class="scut" role="separator" aria-label="Playoff line"></div>' : ''}`;
    // 1. Yahoo now
    if (tab === 'now') { if (!ys.length) return h + `<div class="sub">Yahoo's standings arrive with the next sync.</div></div>`;
      return h + `<div class="slist">${ys.map(t => row(t.rank, t.name, isMe(t), `${t.w}-${t.l}-${t.t}`, pct3(t.pct != null ? t.pct : yPct(t.w, t.l, t.t)), poN && t.rank === poN && ys.length > poN)).join('')}</div>${poN ? `<div class="sfoot">Top ${poN} make the playoffs</div>` : ''}</div>`; }
    if (!J.rows) return h + `<div class="sub">${esc(J.why)}</div></div>`;
    const miss = J.missing.length ? `<div class="sub minus">Not matched to Basketball Monster, left out: ${esc(J.missing.join(', '))}.</div>` : '';
    // 2. remaining categories to win: Analysis Monster's rate × categories left
    if (tab === 'left') { const R2 = J.rows.slice().sort((a, b) => b.exp - a.exp);
      return h + `<div class="sfoot top">${J.weeks} week${J.weeks === 1 ? '' : 's'} left × ${J.cats} categories = ${J.per} per team. Expected wins = win rate × ${J.per}. The rate is Analysis Monster’s against the whole league, not your remaining opponents.</div>
      <div class="slist">${R2.map((t, i) => `<div class="srow c5${t.me ? ' me' : ''}"><span class="sn">${i + 1}</span><span class="nm">${t.me ? 'You' : esc(t.name)}${t.vsMe && !t.me ? `<small>you ${t.vsMe.w}-${t.vsMe.l}-${t.vsMe.t}</small>` : ''}</span><span class="sr">${Math.round(t.rate * 100)}%</span><span class="sp">${Math.round(t.exp)}</span></div>`).join('')}</div><div class="sfoot">Win rate · expected categories won</div>${miss}</div>`; }
    // 3. projected final standings: Yahoo's record now plus the expected wins
    const R3 = J.rows.slice().sort((a, b) => b.pct - a.pct || b.W - a.W);
    h += `<div class="slist">${R3.map((t, i) => row(i + 1, t.name, t.me, `${Math.round(t.W)}-${Math.round(t.L)}-${t.T}`, pct3(t.pct), poN && i + 1 === poN && R3.length > poN)).join('')}</div>`;
    const mi = R3.findIndex(t => t.me); let line = poN ? `Top ${poN} make the playoffs` : '';
    if (poN && mi >= 0 && R3.length > poN) { const sc = t => t.W + t.T / 2; const me = R3[mi];
      const gr = Math.round(mi >= poN ? sc(R3[poN - 1]) - sc(me) : sc(me) - sc(R3[poN])); const other = mi >= poN ? R3[poN - 1] : R3[poN];
      line = `<b class="${mi >= poN ? 'minus' : 'plus'}">${gr === 0 ? `Level with ${esc(other.name)}` : `${gr} categor${gr === 1 ? 'y' : 'ies'} ${mi >= poN ? 'behind' : 'above'} the playoff line`}</b> · ${line}`; }
    return h + (line ? `<div class="sfoot">${line}</div>` : '') + `<div class="sfoot">Yahoo record now plus Analysis Monster’s league-average pace for the weeks left: not a playoff forecast.</div>` + miss + '</div>'; }
  // Season → Standings: the table, then (Current) your categories and the league's results, (Projected final) your schedule
  function standingsPage(lg, M, V) { const tab = S(lg).stnTab || 'now'; let h = standingsCard(lg);
    if (tab === 'now') h += catGrid(lg, M, V) + leagueCard(lg, M, 'results');
    if (tab === 'final') h += leagueCard(lg, M, 'schedule');
    return h + rulesPhone(lg); }
  // your categories (Analysis Monster, today): teams you're projected to beat in each, most first; punted ones marked
  function catGrid(lg, M, V) { const W = V.winNow; if (!W) return ''; const nOpp = Math.max(1, V.rows.length - 1); const pu = V.punt;
    const cs = V.cats.slice().sort((a, b) => pu.includes(a) - pu.includes(b) || (W[b] || 0) - (W[a] || 0));
    return `<div class="card cgcard"><div class="stt">Your punt build</div><div class="sub">Teams you're projected to beat</div><div class="bgrid">${cs.map(c => { const w = W[c]; const p = pu.includes(c);
      return `<div class="bt${p ? ' pt' : ''}"><b>${w != null ? Math.round(w * nOpp) + '/' + nOpp : '–'}</b><span>${esc(NN(c).replace(/^./, x => x.toUpperCase()))}${p ? ' · punted' : ''}</span></div>`; }).join('')}</div><div class="sfoot c">${pu.length ? `Punting <b>${esc(andL(pu.map(NN)))}</b>` : 'No punt: playing every category'}</div></div>`; }
  // (no automatic deal search any more: trades are judged by you, with the trade block and the deal check on Yahoo's trade page)
  // ---- Strategy page: plain, colour-coded reads of your build and players, with the stats behind each one a tap away ----
  // The logic (also in "How this works" on the page):
  //  · Your categories: how many teams Basketball Monster's Analysis Monster projects you to beat in each, and your rank on its
  //    team values. Owner, 29 Nov: no bands, fit labels or "best punt" verdict of our own.
  //  · A player of yours: a free agent does more (Find Free Agents beats your pickup bar), Trade Monster has a swap that clears your
  //    trade bar, or keep. Analyst tags are shown as grey labels and never change a read.
  window.STAB = window.STAB || 'standings';
  const FIT = { costs: ['r', 'A free agent does more'], sell: ['n', 'Trade Monster has a swap'], keep: ['n', ''], unread: ['n', 'Not read yet'] };
  function strategyState(lg, M) { const STR = window.STRAT; const l = leaguesKnown().find(x => x.league === lg); if (!STR || !l || !M) return null;
    return memo('strat|' + lg, () => { const cats = M.ctx.cats; const punt = M.ctx.punt || [];
      const winNow = STR.catWin(ST['bbmstand:' + l.lid], cats);
      const rows = Object.entries(amMatch(l.lid, M.L.me)).map(([tid, t]) => ({ tid, val: t.val || {}, tot: t.tot || {} }));
      const all = Object.values(M.P).filter(p => p.ros && p.ros.lv != null && (p.ros.g || 0) > 0).sort((a, b) => b.ros.lv - a.ros.lv); const brank = {}; all.forEach((p, i) => brank[p.id] = i + 1);
      const own = {}; M.L.teams.forEach(t => t.ids.forEach(id => own[id] = t.tid));
      const ystat = {}; ((yrFor(lg) || {}).rows || []).forEach(r => { const id = M.find(r.name, r.team); if (id) ystat[id] = r.inj || ''; });
      // the read (kind) comes from the one measure; the category sums only say where his output sits (won or lost categories)
      const RD = readsFor(lg);
      const line = (id, rd) => { const p = M.P[id]; if (!p || !p.ros) return null; const cv = p.ros.cv || {}; const f = { kind: 'keep' }; rd = rd || RD;
        const r = rd && (rd.by[id] || rd.league[id]); if (r) { f.kind = r.kind; f.read = r; f.mine = !!rd.by[id]; f.rd = rd; }
        return Object.assign({ id, n: p.n, t: p.t, cv, lv: p.ros.lv || 0, tg: teamLeft(p.t), brank: brank[id] || null, g: viewG(M, id) || 0, inj: ystat[id] || p.inj || '', tag: STR.tagOf(p), notes: (p.notes || []).filter(n => n.tag), yrank: M.yrank ? M.yrank(id) : null, own: own[id] || null, p }, f); };
      const mineIds = (M.L.teams.find(t => t.tid === M.L.me) || {}).ids || [];
      const mine = mineIds.map(id => line(id)).filter(Boolean);
      const league = all.filter(p => own[p.id] && own[p.id] !== M.L.me && p.ros.cv).map(p => line(p.id)).filter(Boolean); // rostered players only: free agents live on the Pickups page
      const miss = STR.missing(((ST['lgscan:' + l.lid] || {}).teams || []).filter(t => String(t.tid) !== M.L.me).flatMap(t => t.players || []).filter(n => !/\bplayer notes?\b/i.test(n)), n => M.find(n));
      return { l, winNow, rows, mine, mineIds, league, line, miss, cats, punt, brank, rd: RD }; }); }
  // ---- plain words ----
  const andL = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  const NN = c => window.STRAT.name(c);
  // Yahoo's status codes in words (the panel shows no abbreviations)
  const INJW = { Q: 'Questionable', D: 'Doubtful', P: 'Probable', O: 'Out', OUT: 'Out', INJ: 'Injured', IN: 'Playing', GTD: 'Game-time decision', DTD: 'Day-to-day', NA: 'Not active', SUSP: 'Suspended', IL: 'Injured list', 'IL+': 'Injured list' };
  // ---- injury details (owner, 10 Dec): hover or press any injury word for Basketball Monster's estimate: games out, return date, the
  // injury and the games it still projects. Every tag only carries data-injid (Basketball Monster id, or the name); read when opened.
  function injInfo(lg, M, q) { const id = M && (M.P[q] ? q : M.find(q)); const p = id && M.P[id]; if (!p) return { name: String(q || ''), rows: [['Games out', 'Not on Basketball Monster’s list']] };
    const raw = String(p.inj || ''), det = String(p.injd || '').split('|').filter(Boolean); const g = raw.match(/(\d+)\s*g\b/i), em = (det[0] || '').match(/Est\. Return (\d{1,2})\/(\d{1,2})/);
    const today = usToday(); let ret = null; if (em) { const y = +today.slice(0, 4), md = em[1].padStart(2, '0') + '-' + em[2].padStart(2, '0'); ret = (md < today.slice(5) && +today.slice(5, 7) - +em[1] > 5 ? y + 1 : y) + '-' + md; }
    // no count from Basketball Monster but a return date: his team's games before it, counted on the schedule
    const left = !g && ret && ret > today ? teamGames(p.t, today, new Date(Date.parse(ret + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10), lg) : null; const gs = n => n + (n === 1 ? ' game' : ' games');
    const what = (det[0] || '').replace(/\s*-\s*Est\. Return \d{1,2}\/\d{1,2}/, ''); const tg = teamLeft(p.t), rg = viewG(M, id);
    return { name: p.n, rows: [['Games out', g ? 'About ' + gs(+g[1]) : left != null ? gs(left) + ' before his return date' : /^(IN|Off)/i.test(raw) ? 'None expected' : 'No estimate given'], ret ? ['Estimated return', fmtD(ret)] : null,
      what ? ['Status', what] : raw ? ['Status', injChip(raw)] : ['Status', 'Not listed as injured by Basketball Monster'], det[1] ? ['Practice', det.slice(1).join(', ')] : null,
      rg != null ? ['Projected to play', gs(rg) + (tg != null && rg <= tg ? ' of his team’s ' + tg + ' left' : ' the rest of the season')] : null].filter(Boolean) }; }
  // games Basketball Monster projects to the end of the NBA season (its Remaining Season view), the same period as teamLeft. ros.g can be
  // its projections file instead, which stops at your league's final week (LaVine 35, not 53): never set that beside teamLeft.
  function viewG(M, id) { const v = (((M.bx || {}).views || {}).ros || {})[id]; return v && v.g != null ? v.g : ((M.P[id] || {}).ros || {}).g; }
  const injA = q => ` data-injid="${esc(q)}" role="button" tabindex="0"`;
  { let box = null, from = null, pinned = false; const hide = () => { if (box) box.hidden = true; if (from) from.removeAttribute('aria-describedby'); from = null; pinned = false; };
    const show = el => { const lg = league(); const I = injInfo(lg, modelFor(lg), el.dataset.injid); if (!box) { box = document.createElement('div'); box.id = 'injpop'; box.setAttribute('role', 'tooltip'); }
      if (!box.isConnected) document.body.appendChild(box); box.innerHTML = `<b>${esc(I.name)}</b><dl>${I.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`; box.hidden = false; from = el; el.setAttribute('aria-describedby', 'injpop');
      const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight; box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; box.style.top = (r.bottom + 8 + h > innerHeight && r.top - h - 8 > 0 ? r.top - h - 8 : r.bottom + 8) + 'px'; };
    const at = e => e.target && e.target.closest ? e.target.closest('[data-injid]') : null;
    document.addEventListener('pointerover', e => { if (e.pointerType === 'touch' || pinned) return; const el = at(e); if (el) show(el); else if (from) hide(); });
    document.addEventListener('focusin', e => { const el = at(e); if (el && el.matches(':focus-visible')) show(el); else if (!el && from && !pinned) hide(); });
    // on window, before every other listener: the press never opens the row or card the tag sits on
    window.addEventListener('click', e => { const el = at(e); if (!el) { if (from) hide(); return; } e.preventDefault(); e.stopPropagation(); if (pinned && from === el) hide(); else { show(el); pinned = true; } }, true);
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && from) { e.stopPropagation(); hide(); return; } const el = at(e); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); if (pinned && from === el) hide(); else { show(el); pinned = true; } } }, true);
    addEventListener('scroll', () => { if (from) hide(); }, true); }
  const injChip = x => { const s = String(x || '').trim(); const k = s.split(/\s+/)[0].toUpperCase(); return INJW[k] ? INJW[k] + s.slice(k.length) : s; };
  // his best (or worst) three Basketball Monster category values, as numbers: "rebounds +1.8, blocks +1.2, turnovers +0.9"
  const valW = (cv, cats, low) => cats.filter(c => cv[c] != null).sort((a, b) => low ? cv[a] - cv[b] : cv[b] - cv[a]).slice(0, 3).map(c => NN(c) + ' ' + (cv[c] > 0 ? '+' : cv[c] < 0 ? '−' : '') + Math.abs(cv[c]).toFixed(1)).join(', ');
  // a player's read as short lines, one statement each: [label, categories]
  // trades read from Basketball Monster's Trade Monster (tmDeals); strengths are its category values (+0.5 and up, −0.5 and down)
  function fitWords(r, V) { const cv = r.cv || {}; const parts = []; const lg = league(); const M = modelFor(lg);
    if (!M) return [['', 'Not rated yet']]; const TD = tmDeals(lg, M), bar = bar99(lg); const x = r.read;
    const kept = V.cats.filter(c => !V.punt.includes(c)), good = valW(cv, kept), weak = valW(cv, kept, true); const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    if (r.mine) { if (good) parts.push(['Best in', good]);
      // pickups and trades are read separately (review N11): each line says whether its own read exists
      if (x && x.best && M.P[x.best.id]) { const f = x.fa || x.best; parts.push(['Free agent', `${M.P[f.id].n} in his place: ${of99(f.you)} Win% (your pickup bar ${of99(x.pbar)})${x.held && f.you >= x.pbar ? ', but he\'s ' + (x.il ? 'on the injured list' : x.hurt ? 'injured' : 'one of your keeps') : x.elsewhere && M.P[x.elsewhere.drop] ? ', but he does more in place of ' + M.P[x.elsewhere.drop].n + ' (' + of99(x.elsewhere.you) + ')' : !x.fa && f.you >= x.pbar - 1e-9 && f.you <= x.pbar + 1e-9 ? ', only level with your bar: within Basketball Monster\'s one-point rounding' : ''}`]); }
      else if (x && !x.faRead) parts.push(['Free agent', 'Find Free Agents hasn\'t read him yet']);
      else if (x) parts.push(['Free agent', 'none of the free agents tested for him adds anything']);
      const X = TD && TD.by[r.id]; if (X && X.ok[0]) parts.push(['Trade Monster', `${pl(X.ok.length, 'realistic swap')}, best: ${M.P[X.ok[0].id] ? M.P[X.ok[0].id].n : X.ok[0].id}, you ${of99(X.ok[0].you)} · them ${of99(X.ok[0].them)} Win%`]);
      else if (X && X.no[0]) parts.push(['Trade Monster', `${pl(X.no.length, 'swap')} add ${of99(bar)} or more for you, none likely to be accepted`]); else if (X) parts.push(['Trade Monster', `no swap Find Trades tested adds ${of99(bar)} Win% or more`]); else parts.push(['Trade Monster', 'Find Trades hasn\'t read him yet']); }
    else { const d = TD && TD.tgt[r.id]; parts.push(['Trade Monster', d ? `for your ${M.P[d.give] ? M.P[d.give].n : d.give}: you ${of99(d.you)} · them ${of99(d.them)} Win%${d.why.length ? ' (unlikely: ' + d.why.join('; ') + ')' : ''}` : `not paired with any of yours for ${of99(bar)} Win% or more`]);
      if (good) parts.push(['Best in', good]); if (weak) parts.push(['Worst in', weak]); }
    return parts; }
  // the stats behind a read: Basketball Monster's projection, this season so far and the last two weeks, per game
  function statsTable(p, cats) { const cols = [['Projection', p.ros], ['Season', p.season], ['Last 2 weeks', p.form]].filter(x => x[1] && x[1].st);
    const v = (st, c) => { if (!st) return '–'; if (c === 'fg%') return st.fga ? (st.fg / st.fga * 100).toFixed(1) + '%' : '–'; if (c === 'ft%') return st.fta ? (st.ft / st.fta * 100).toFixed(1) + '%' : '–'; const x = st[c === '2d' ? '2d' : c]; return x == null ? '–' : (+x).toFixed(c === 's' || c === 'b' || c === '3' || c === 'to' || c === '2d' ? 1 : 1); };
    const vol = (st, c) => c === 'fg%' && st && st.fga ? ` <i>${(+st.fga).toFixed(1)} att</i>` : c === 'ft%' && st && st.fta ? ` <i>${(+st.fta).toFixed(1)} att</i>` : '';
    return `<table class="stt2"><thead><tr><th></th>${cols.map(c => `<th>${c[0]}${c[1].g ? `<i>${c[1].g} g</i>` : ''}</th>`).join('')}</tr></thead><tbody>${cats.map(c => `<tr><td>${esc(window.STRAT.Name(c))}</td>${cols.map(x => `<td>${v(x[1].st, c)}${vol(x[1].st, c)}</td>`).join('')}</tr>`).join('')}${cols[0] && cols[0][1].m ? `<tr><td>Minutes</td>${cols.map(x => `<td>${x[1].m ? (+x[1].m).toFixed(1) : '–'}</td>`).join('')}</tr>` : ''}</tbody></table>`; }
  let ltxf = 'all';
  // phone Season → League (redesign 2, owner 14 Dec): every pair's score this week (Yahoo's matchup pages, lglive:) and the league's moves
  // (Yahoo's transactions pages, tx: and txall:), the same reads as the desktop League page. Nothing new is read, nothing of Sixth Man's.
  function leagueSub(lg) { const y = yrFor(lg), lid = y && y.lid; if (!lid) return '<div class="card"><div class="strnone">The league appears after the first Yahoo read.</div></div>';
    const ys = ((ST['ystand:' + lid] || {}).teams || []); const tm = tid => ys.find(t => String(t.tid) === String(tid)) || {};
    const cur = y.week || 0; const sch = (ST['ysched:' + lid] || {}).weeks || {}; const data = ST['lglive:' + lid], live = ST['ylive:' + lid];
    const score = tid => { tid = String(tid); const t = data && data.week === cur && data.teams && data.teams[tid]; if (t && t.score != null) return t.score;
      if (live && live.week === cur) { if (live.me && String(live.me.tid) === tid) return live.me.score; if (live.opp && String(live.opp.tid) === tid) return live.opp.score; } return null; };
    const pairs = (sch[cur] || []).map(p => p.map(String)).sort((a, b) => (b.includes(String(y.tid)) ? 1 : 0) - (a.includes(String(y.tid)) ? 1 : 0));
    const side = (tid, sc, lead) => { const t = tm(tid); return `<div class="lmr${lead ? ' lead' : ''}"><div><b>${esc(t.name || 'Team ' + tid)}${String(tid) === String(y.tid) ? ' <small>(You)</small>' : ''}</b><small>${t.w != null ? esc(t.w + '-' + t.l + '-' + t.t) : ''}</small></div>${sc == null ? '' : `<span>${sc}</span>`}</div>`; };
    let h = `<section class="card lgm"><div class="h"><span>Week ${cur} matchups</span></div>${pairs.map(([a, b]) => { const sa = score(a), sb = score(b); return `<div class="lmp">${side(a, sa, sa != null && sb != null && sa > sb)}${side(b, sb, sa != null && sb != null && sb > sa)}</div>`; }).join('') || `<div class="strnone">Yahoo's schedule for week ${cur} hasn't been read yet.</div>`}${pairs.some(([a, b]) => score(a) == null || score(b) == null) ? '<p class="sfoot">The other matchups\' scores come with the next sync.</p>' : ''}</section>`;
    const T0 = ST['tx:' + lid] || {}, TA = ST['txall:' + lid]; const T = window.SYNC && window.SYNC.txMerge ? window.SYNC.txMerge(TA, T0.rows || [], T0.trades || []).H : { rows: T0.rows || [], trades: T0.trades || [] };
    const groups = []; (T.rows || []).forEach(r => { const g = groups.find(x => x.tid === r.tid && x.when === r.when && !x.trade); if (g) g.rows.push(r); else groups.push({ tid: r.tid, when: r.when, date: r.date, mins: r.mins, rows: [r] }); });
    (T.trades || []).forEach(t => groups.push({ trade: true, tids: t.tids, when: t.when, date: t.date, mins: t.mins, players: t.players }));
    groups.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.mins || 0) - (a.mins || 0));
    const kind = g => g.trade ? 'trade' : g.rows.some(r => r.add && /waiver/i.test(r.src || '')) ? 'waiver' : g.rows.some(r => r.add) ? 'add' : 'drop';
    const f = ['all', 'add', 'drop', 'trade', 'waiver'].includes(ltxf) ? ltxf : 'all'; const shown = groups.filter(g => f === 'all' || kind(g) === f);
    const line = r => `<div class="lmv"><span class="${r.add ? 'plus' : 'minus'}">${r.add ? '+' : '−'}</span> ${esc(r.players[0] || '')}</div>`;
    const item = g => { const k = kind(g); const who = g.trade ? (g.tids || []).map(t => tm(t).name).join(' and ') : tm(g.tid).name;
      const body = k === 'trade' ? `<span class="fk a">Completed trade</span>${(g.players || []).every(p => p.to) ? (g.tids || []).map(t => `<div class="lmv"><small>${esc(tm(t).name || '')} gets</small> ${esc(g.players.filter(p => p.to === t).map(p => p.name).join(', '))}</div>`).join('') : `<div class="lmv">${esc((g.players || []).map(p => p.name).join(' and '))}</div>`}`
        : (k === 'waiver' ? '<span class="fk n">Waiver claim</span>' : '') + g.rows.slice().sort((a, b) => (b.add ? 1 : 0) - (a.add ? 1 : 0)).map(line).join('');
      return `<li><div class="lmb">${body}</div><div class="lmw"><b>${esc(who || '')}</b><small>${esc(g.when || '')}</small></div></li>`; };
    const fb = [['all', 'All'], ['add', 'Adds'], ['drop', 'Drops'], ['trade', 'Trades'], ['waiver', 'Waivers']].map(([k, l]) => `<button data-ltxf="${k}" class="${k === f ? 'on' : ''}" aria-pressed="${k === f}">${l}</button>`).join('');
    h += `<section class="card lgt"><div class="h"><span>League movement</span><span class="sub">${shown.length} ${TA && TA.done ? 'this season' : 'recent'}</span></div><div class="seg lgf">${fb}</div>
      <ul class="lml">${shown.slice(0, 15).map(item).join('') || `<li class="sub">${groups.length ? 'Nothing of this kind this season.' : 'Yahoo’s moves haven’t been read yet.'}</li>`}</ul>${shown.length > 15 ? `<details class="more mmore" data-k="lgmore"><summary>More (${shown.length - 15})</summary><ul class="lml">${shown.slice(15).map(item).join('')}</ul></details>` : ''}</section>`;
    return h; }
  function strategyCard(lg, M, opt) { const V = strategyState(lg, M); if (!V) return '';
    // Trades holds the trade sub-pages; Season the occasional ones (7.46.0). Each page remembers its own sub-page.
    const season = opt.page === 'season', team = opt.page === 'team'; const sub = team ? [['lineup', "This week's lineup"], ['build', 'Build']] : season ? (DESK ? [['standings', 'Standings'], ['how', 'How it works'], ['perf', 'Performance']] : [['standings', 'Standings'], ['league', 'League'], ['how', 'How it works'], ['perf', 'Performance']]) : [['players', 'Your players'], ['create', 'Create a trade'], ['finder', 'Finder']];
    // the old Roster and Trade block pages are one list now (owner, 7 Dec); a link to the block opens it filtered
    if (!season && !team && (window.STAB === 'roster' || window.STAB === 'block')) { if (window.STAB === 'block') S(lg).trf = 'block'; window.STAB = 'players'; }
    if ((window.STABS || {})[opt.page] === 'roster' || (window.STABS || {})[opt.page] === 'block') window.STABS[opt.page] = 'players';
    const SB = window.STABS = window.STABS || {}; if (sub.some(x => x[0] === window.STAB)) SB[opt.page] = window.STAB; else window.STAB = SB[opt.page] || sub[0][0];
    const tabs = `<div class="seg trtabs stabs">${sub.map(([k, t]) => `<button data-stab="${k}" class="${window.STAB === k ? 'on' : ''}">${t}</button>`).join('')}</div>` + (season || team ? '' : tpzSwitch(lg, M)); let h = '';
    if (team && window.STAB === 'lineup') return tabs;
    if (season && window.STAB === 'standings') return tabs + standingsPage(lg, M, V);
    if (season && window.STAB === 'how') return tabs + howItWorks(lg);
    if (season && window.STAB === 'league') return tabs + leagueSub(lg, M);
    if (season && window.STAB === 'perf') return tabs + (window.PERFUI ? window.PERFUI.html(ST.perfrep, (yrFor(lg) || {}).lid, { st: ST }) : ''); // display only (perfui.js)
    if (!V.winNow) return `${tabs}<div class="card strat"><div class="strnone">Waiting for Basketball Monster's Analysis Monster, which comes with the next sync.<span class="skel" style="width:70%"></span><span class="skel" style="width:45%"></span></div></div>`;
    const N = c => esc(NN(c)); const nOpp = Math.max(1, V.rows.length - 1); const beat = w => w == null ? null : Math.round(w * nOpp);
    const tagChip = t => t && showTags(lg) ? `<span class="chip plain tagl" title="Basketball Monster analyst tag (general fantasy value, not your build): ${esc(t.text)}">${esc(t.by)}: ${esc(t.tag)}</span>` : '';
    if (window.STAB === 'build') {
      const B = Object.fromEntries(V.cats.map(c => [c, V.punt.includes(c) ? 'punt' : ''])); const N1 = c => N(c).replace(/^./, x => x.toUpperCase()); const me = V.rows.find(r => r.tid === M.L.me);
      const W = V.winNow; // Analysis Monster: the share of teams you're projected to beat in each category
      const rk = c => me && me.val[c] != null ? 1 + V.rows.filter(r => r.tid !== me.tid && r.val[c] != null && r.val[c] > me.val[c]).length : null;
      // 1 · your punt: tap a category to punt it or bring it back (straight away, with Undo). Owner, 29 Nov: no bands or "best punt"
      // verdict of our own; every category with Basketball Monster's numbers, and every punt ranked on them for you to pick.
      const BB = bestBuilds(lg, M, V); const ordN = n => nth(n); const cur = BB && BB.current;
      { const pu = V.cats.filter(c => B[c] === 'punt');
        h += `<div class="card bcard"><div class="bch"><div><div class="stt">${pu.length ? 'Punting ' + andL(pu.map(N)) : 'No punt'}</div><div class="sub">Tap a category to punt it or bring it back</div></div>${cur && cur.rate != null ? `<span class="fk">${Math.round(cur.rate * 100)}% · ${ordN(cur.rank)}</span>` : ''}</div>
          <div class="onoff">${V.cats.map(c => `<button class="oo ${B[c] === 'punt' ? 'off' : 'on'}" data-setp="${esc(c)}" aria-pressed="${B[c] === 'punt' ? 'false' : 'true'}" title="${B[c] === 'punt' ? 'Punted: tap to play for it again' : 'Playing for it: tap to punt'}"><i></i>${N1(c)}</button>`).join('')}</div>
          </div>`; }
      void W; void rk; void beat;
      // every punt of none, one or two categories, ranked on Basketball Monster's team values summed over the categories kept
      const tryP = (S(lg).tryPunt || []).filter(c => V.cats.includes(c));
      h += `<div class="card bcard"><div class="h"><span>Try a different build</span></div><div class="sub">Tap categories to preview a punt. Nothing changes until you press Use.</div><div class="trypick">${V.cats.map(c => `<button class="pchip${tryP.includes(c) ? ' on' : ''}" data-tryp="${esc(c)}">${N1(c)}</button>`).join('')}</div>`;
      if (tryP.length) { const rk2 = BB && BB.rankOf(tryP);
        h += `<div class="tryres"><div><b>Punting ${andL(tryP.map(N))}</b>${rk2 ? `<div class="sub">${esc(buildLine(rk2, BB.n))}${cur && cur.rate != null ? ` (now ${Math.round(cur.rate * 100)}%, ${ordN(cur.rank)})` : ''}<br>Gives up ${esc(buildCost(rk2, BB.n))}</div>` : ''}</div>
          <div class="row"><button class="btn small" data-usebuild="${esc(tryP.slice().sort().join(','))}">Use this build</button><button class="btn ghost small" data-tryclear>Clear</button></div></div>`; }
      h += '</div>' + puntCard(lg, M, V, tryP);
      if (BB && BB.list.length) { const curK = cur ? cur.P.join() : null;
        const brow = (b, i) => `<div class="bbr${b.P.join() === curK ? ' cur' : ''}"><span class="bbn">${i + 1}</span><div class="bbw"><b>${b.P.length ? 'Punt ' + esc(andL(b.P.map(NN))) : 'No punt'}</b><small>${esc(buildLine(b, BB.n))}${b.P.join() === curK ? ' · your build' : ''}</small>${b.P.length ? `<small>Gives up ${esc(buildCost(b, BB.n))}</small>` : ''}</div>${b.P.join() === curK ? '' : `${b.P.length ? `<button class="btn ghost small" data-tryset="${esc(b.P.join(','))}">Preview</button>` : ''}<button class="btn small" data-usebuild="${esc(b.P.join(','))}">Use</button>`}</div>`;
        const BL = BB.list; const nOpen = 1 + V.cats.length;
        h += `<div class="card bcard"><div class="h"><span>Compare punts</span></div><div class="bbl">${BL.slice(0, nOpen).map(brow).join('')}</div>${BL.length > nOpen ? `<details class="more"><summary>Show all ${BL.length} punts</summary><div class="bbl">${BL.slice(nOpen).map((b, i) => brow(b, i + nOpen)).join('')}</div></details>` : ''}
          <div class="sfoot">${BUILD_NOTE}${BB.gaps.length ? ' No total for ' + esc(andL(BB.gaps.map(N))) + ' for some teams: builds that keep it aren\'t ranked.' : ''}</div></div>`; }
      h += `<div class="card bcard"><div class="h"><span>Every category, every team</span></div><div class="sub">Win-loss against the rest of the league, and the projected total. Tap a category for its leaderboard.</div>${catTable(lg, M, V)}</div><div>`;
      if (V.miss.length) h += `<div class="sfoot">Not in Basketball Monster's projections: ${esc(V.miss.slice(0, 10).join(', '))}${V.miss.length > 10 ? ' and others' : ''}.</div>`;
      h += '</div>';
    } else if (window.STAB === 'players') {
      // player-first Trades (owner, 7 Dec): Roster and Trade block in one list. Each row: his read and his best Find Trades swap; tap
      // him for his sheet (block toggle, verdict, Trade Monster's swaps with Expand this deal, projections). The block is a filter.
      const s1 = S(lg); const block = (s1.block || []).filter(id => V.mine.some(r => r.id === id)); const onlyB = s1.trf === 'block' && block.length;
      const LV = V.league.concat(V.mine).reduce((m, x) => (m[x.id] = x, m), {}); const TD = tmDeals(lg, M); const ORD = ['costs', 'sell', 'keep', 'unread'];
      const injT = id => { const st = LV[id] && LV[id].inj; return st ? `<span class="fk r"${injA(id)}>${esc(injWord(st))}</span>` : ''; };
      const lose = r => r.read && r.read.best ? r.read.best.you : -99;
      const cnt = k => V.mine.filter(r => r.kind === k).length;
      h += `<div class="card rsum"><div class="h"><span>Your players</span><span class="sub">Tap a player for his trades</span></div><div class="rchips">${ORD.filter(k => cnt(k) && FIT[k][1]).map(k => `<span class="rchip k-${FIT[k][0]}"><i></i>${FIT[k][1]} · ${cnt(k)}</span>`).join('')}</div>
        <div class="seg trf">${[['all', 'All · ' + V.mine.length], ['block', 'On the block · ' + block.length]].map(([k, t]) => `<button data-trf="${k}" class="${(onlyB ? 'block' : 'all') === k ? 'on' : ''}" aria-pressed="${(onlyB ? 'block' : 'all') === k}">${t}</button>`).join('')}</div></div>`;
      // his best swap: one that clears your bar (green), else his best small gain (grey); none read, no number
      const best = r => { const X = TD && TD.by[r.id]; const d = X && (X.ok[0] || X.small[0]); return d ? `<span class="fv ${X.ok[0] ? 'plus' : 'tsm'}" title="Best swap on Trade Monster's Find Trades, Win% points">Swap ${of99(d.you)}</span>` : ''; };
      const ranks = r => DESK ? `<div class="rk">Yahoo rank ${r.yrank ? '#' + r.yrank : '–'} · BBM rank ${r.brank ? '#' + r.brank : '–'}</div>` : '';
      const row = r => { const on = block.includes(r.id); const dd = xp && xp.give === r.id ? dealOf(lg, M, xp) : null; const words = fitWords(r, V).filter(w => !/^(Best in|Trade Monster)$/.test(w[0] || ''));
        const open = dd || window.TROPEN === r.id ? ' open' : '';
        let body;
        if (dd) body = ranks(r) + dealCard(lg, M, r.id, dd);
        else { const str = valW(r.cv || {}, V.cats.filter(c => !V.punt.includes(c)));
          body = `<button class="blk wide${on ? ' on' : ''}" data-block="${esc(r.id)}">${on ? 'On the trade block · tap to take off' : 'Put on the trade block'}</button><button class="btn ghost ctfrom" data-ctgive="${esc(r.id)}">Create a trade with him</button>${ranks(r)}
            <div class="l2">${words.map(w => `<div class="ln">${w[0] ? `<span>${esc(w[0])}</span> ` : ''}${esc(w[1])}</div>`).join('')}${r.tg ? `<div class="ln${r.g < 0.6 * r.tg ? ' warnl' : ''}"><span>Plays</span> ${Math.min(r.g, r.tg)} of ${r.tg} games left${r.g < 0.6 * r.tg ? ` (projected to miss ${r.tg - r.g})` : ''}</div>` : ''}</div>
            ${blockVerdict(lg, M, r, str)}${tmBlock(lg, M, r, injT)}
            <details class="more" data-k="tpst${esc(r.id)}"><summary>Projections</summary>${statsTable(r.p, V.cats)}<div class="sub">${r.g} games left</div>${(() => { const t = revText(revOf(lg, M, r.id)); return t ? `<div class="sub">${esc(t)}.</div>` : ''; })()}${r.notes.map(n => `<div class="sub">${esc(n.by)} (${esc(n.tag)}${n.tagNote ? ' ' + esc(n.tagNote) : ''}): “${esc(n.text)}”</div>`).join('')}</details>`; }
        return `<details class="pr tpr${dd ? ' blkmini' : ''}" data-k="tp${esc(r.id)}"${open}><summary data-shs="${esc(pSheetSub(lg, M, r.id))}"><div class="l1">${face(r.n)}<b>${esc(r.n)}</b>${best(r)}<span class="tpm">${esc([r.t, String((r.p || {}).pos || '').replace(/[\s,\/]+/g, ', ')].filter(Boolean).join(' · '))}${r.inj ? ` · <em${injA(r.id)}>${esc(injWord(r.inj))}</em>` : ''}</span>${DESK ? (on ? '<span class="fk onbp">On the block</span>' : '') : `<button class="blkb${on ? ' on' : ''}" data-block="${esc(r.id)}" aria-pressed="${on}" title="${on ? 'Take off the trade block' : 'Put on the trade block'}">${on ? 'On the block' : '+ Block'}</button>`}${FIT[r.kind][1] ? `<span class="fk tfit ${FIT[r.kind][0]}">${FIT[r.kind][1]}</span>` : ''}${tagChip(r.tag)}</div></summary><div class="blkc">${body}</div></details>`; };
      const R = V.mine.filter(r => !onlyB || block.includes(r.id)).sort((a, b) => ORD.indexOf(a.kind) - ORD.indexOf(b.kind) || (a.kind === 'keep' ? lose(a) - lose(b) : b.lv - a.lv));
      if (DESK) h += `<div class="card tlist">${R.map(row).join('')}</div>`;
      else if (onlyB) h += R.map(r => { const str = valW(r.cv || {}, V.cats.filter(c => !V.punt.includes(c))); const dd = xp && xp.give === r.id ? dealOf(lg, M, xp) : null;
        return `<section class="card tbc"><div class="tbch"><div><b>${esc(r.n)}</b><small>${esc(pSheetSub(lg, M, r.id))}</small></div>${FIT[r.kind][1] ? `<span class="fk tfit ${FIT[r.kind][0]}">${FIT[r.kind][1]}</span>` : ''}</div>
          <button class="tbon" data-block="${esc(r.id)}" aria-pressed="true"><span>On the trade block</span><span aria-hidden="true">×</span></button>
          ${dd ? dealCard(lg, M, r.id, dd) : blockVerdict(lg, M, r, str) + tmBlock(lg, M, r, injT)}
          <button class="btn ghost ctfrom" data-ctgive="${esc(r.id)}">Create a trade with him</button></section>`; }).join('');
      else { const GN = { costs: ['A free agent does more', 'A free agent beats this spot on Free agents.'], sell: ['Trade Monster has a swap', 'A swap clears your trade bar.'], keep: ['Everyone else', 'No pickup or swap beats your bar.'], unread: ['Not read yet', 'Trade Monster hasn\'t read these players yet.'] };
        h += ORD.map(k => { const L = R.filter(r => r.kind === k); if (!L.length) return ''; const tone = k === 'costs' ? 'r' : k === 'sell' ? 'w' : k === 'keep' ? 'g' : 'n';
          return `<details class="card tgrp t-${tone}" data-k="tg${k}"${k === 'sell' || k === 'costs' ? ' open' : ''}><summary><div><h2>${GN[k][0]} <span class="tgn">${L.length}</span></h2><small>${GN[k][1]}</small></div><i class="tgc" aria-hidden="true"></i></summary><div class="tgl">${L.map(row).join('')}</div></details>`; }).join(''); }
      window.TROPEN = null;
    } else if (window.STAB === 'create') {
      // Create a trade (owner, 7 Dec): any team, up to three players a side, scored by Trade Monster's Analyze Trade when you press
      // (one ask). Nothing suggested by Sixth Man: the lists are each roster in Basketball Monster's rest-of-season value order.
      h += ctHtml(lg, M);
    } else if (window.STAB === 'finder') {
      const f0 = S(lg).find || {}; const kind = f0.kind === 'all' ? 'all' : 'fits'; const TIER = [[1, 30, 'Stars'], [31, 75, 'Starters'], [76, 130, 'Rotation players'], [131, 9999, 'Depth']]; const TD = finderDeals(lg, M, finGive);
      // other teams' players Trade Monster pairs with one of yours, by your gain (realistic only, or any that clears your bar)
      const L0 = TD ? V.league.filter(x => TD.tgt[x.id] && (kind === 'all' || !TD.tgt[x.id].why.length)).sort((a, b) => TD.tgt[b.id].you - TD.tgt[a.id].you || TD.tgt[b.id].them - TD.tgt[a.id].them) : [];
      h += `<div class="card fhead"><div class="fpills">${[['fits', 'Passes filters'], ['all', 'Above minimum']].map(([k, t]) => `<button data-fkind="${k}" class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k}">${t}</button>`).join('')}</div><div class="fsub">Swaps for ${of99(bar99(lg))} Win% or more, best first.</div>${TD && !TD.stale ? `${TD.givers.length > 1 ? `<label class="kvr"><span>Giving</span><select id="finGive"><option value="">Any of your players</option>${TD.givers.map(id => `<option value="${esc(id)}"${TD.give === id ? ' selected' : ''}>${esc((M.P[id] || {}).n || id)}</option>`).join('')}</select></label>` : ''}${TD.nIl ? `<label class="kvr"><span>Include your injured-list players</span><input type="checkbox" id="finIl"${TD.il ? ' checked' : ''}></label>` : ''}${finderNote(TD) ? `<div class="fsub">${esc(finderNote(TD))}.</div>` : ''}` : ''}</div>`;
      // one row a player (Stitch trades_finder): name and Trade Monster's two numbers, team and your player, his best categories, games
      const kept = V.cats.filter(c => !V.punt.includes(c));
      const frow = x => { const d = x.small ? TD.tgtSmall[x.id] : TD.tgt[x.id]; const good = d.you > 0 && d.them >= 0; const best = valW(x.cv || {}, kept);
        return `<details class="pr frow" data-k="pr${esc(x.id)}"><summary data-shs="${esc(pSheetSub(lg, M, x.id))}"><div class="frh">${face(x.n)}<b>${esc(x.n)}</b>${x.inj ? `<span class="chip lost"${injA(x.id)}>${esc(injChip(x.inj))}</span>` : ''}${DESK ? `<span class="fnum ${good ? 'g' : 'a'}">You ${of99(d.you)} · them ${of99(d.them)}</span>` : `<span class="fv ${good ? 'plus' : ''}">${of99(d.you)}</span>`}</div><div class="frt">${x.own ? esc(M.teamName(x.own)) + ' · ' : ''}For ${esc((M.P[d.give] || {}).n || d.give)}</div>${DESK ? '' : `<div class="frg">You ${of99(d.you)} · them ${of99(d.them)}</div>`}${best && DESK ? `<div class="frb">Best: ${esc(best)}</div>` : ''}${x.tg && DESK ? `<div class="frg">${Math.min(x.g, x.tg)} of ${x.tg} games left</div>` : ''}${d.why.length ? `<div class="frg">Trade flags: ${esc(d.why.join('; '))}</div>` : ''}${d.giveUp ? `<div class="frg">${esc(d.giveUp)}</div>` : ''}</summary><div class="ld">${DESK ? '' : `<div class="cstat1"><div>You ${of99(d.you)} · them ${of99(d.them)} Win%, for ${esc((M.P[d.give] || {}).n || d.give)}</div>${best ? `<div>Best: ${esc(best)}</div>` : ''}${x.tg ? `<div>${Math.min(x.g, x.tg)} of ${x.tg} games left</div>` : ''}</div>`}${statsTable(x.p, V.cats)}${DESK ? `<div class="sub">${x.brank ? 'Basketball Monster rank ' + x.brank : ''}${x.yrank ? ' · Yahoo rank ' + x.yrank : ''}</div>` : ''}</div></details>`; };
      h += !TD || TD.stale ? `<div class="card"><div class="strnone">${TD ? TM_STALE : "No swaps read for this league yet. They're read every few hours."}</div></div>` : TIER.map(([a, b, name]) => { const T0 = L0.filter(x => (x.brank || 9999) >= a && (x.brank || 9999) <= b); return T0.length ? `<details class="card ftier rfold" data-k="ft${esc(name)}" open><summary><b>${name}</b><span class="cnt">${T0.length}</span><i class="garr ms" aria-hidden="true">expand_more</i></summary><div class="frl">${T0.slice(0, 12).map(frow).join('')}</div></details>` : ''; }).join('') || `<div class="card"><div class="strnone">No swap clears your ${of99(bar99(lg))} bar${TD && Object.keys(TD.tgtSmall).length ? ': smaller gains are below' : ''}. For a bigger or uneven deal, open one of your players under Your players and use Expand this deal.</div></div>`;
      { const S0 = TD ? V.league.filter(x => TD.tgtSmall[x.id]).map(x => Object.assign({}, x)).sort((a, b) => TD.tgtSmall[b.id].you - TD.tgtSmall[a.id].you || TD.tgtSmall[b.id].them - TD.tgtSmall[a.id].them) : [];
        const srow = x => frow(Object.assign({}, x, { small: 1 }));
        if (S0.length) h += `<details class="card ftier rfold" data-k="ftsmall"><summary><b>Small gains · under your bar</b><span class="cnt">${S0.length}</span><i class="garr ms" aria-hidden="true">expand_more</i></summary><div class="sub">Within normal noise.</div><div class="frl">${S0.slice(0, 12).map(srow).join('')}</div></details>`; }
      const rankFlags = TD ? TD.no.filter(d => d.rank && !d.rank.pass &&
        d.why.length === 1 && d.rawThem > 0).sort((a, b) => Math.min(b.rawYou, b.rawThem) - Math.min(a.rawYou, a.rawThem)) : [];
      if (rankFlags.length) h += `<details class="more card" data-k="rankflags"><summary>Helps both teams · rank gap (${rankFlags.length})</summary>${rankFlags.map(d =>
        tmLine(M, d, null, { team: 'for ' + esc((M.P[d.give] || {}).n || d.give) })).join('')}</details>`;
    } else if (window.STAB === 'how') h += howItWorks(lg);
    // the rules behind the reads: kept out of the sub-tab row, at the foot of the card
    return tabs + (['players', 'create', 'finder', 'build', 'how'].includes(window.STAB) ? h : `<div class="card strat">${h}</div>`); }
  // ---- one block player's Trade Monster swaps, as Best trades showed them before 8.2.0: the teams with a realistic deal (best deal
  // first, then how many of the categories they need he brings), up to three deals each; then the ones good for you only ----
  // a block player's one verdict (owner's review, 25 Nov): his best realistic swap on Trade Monster's Find Trades,
  // else the best one worth asking about, else his best free agent. Every number is Basketball Monster's.
  function blockVerdict(lg, M, r, str) { const bestIn = str ? `<div class="bvb">Best in ${esc(str)}</div>` : ''; const TD = tmDeals(lg, M), X = TD && TD.by[r.id]; const nm = id => (M.P[id] || {}).n || id;
    const one = X ? X.ok[0] : null; const best = one && { you: one.you, them: one.them, w: nm(one.id) + ' (' + esc(M.teamName(one.tid)) + ')' };
    if (best) return `<div class="bverd good"><div class="bvh"><span>Best deal</span><b>${of99(best.you)} Win%</b></div><div class="bvl"><b>${esc(nm(one.id))}</b> (${esc(M.teamName(one.tid))}) · you ${of99(best.you)}, them ${of99(best.them)} Win%</div>${bestIn}</div>${window.CTX.tradeDetails(best, M.ctx.cats)}`;
    const ask = X ? X.no.filter(askable)[0] : null;
    if (ask) return `<div class="bverd warn"><div class="bvh"><span>Worth asking</span><b>${of99(ask.you)} Win%</b></div><div class="bvl"><b>${esc(nm(ask.id))}</b> · you ${of99(ask.you)}, them ${of99(ask.them)} Win% (passes the rank filter)</div>${bestIn}</div>`;
    const fa = r.read && (r.read.fa || r.read.best); const el = r.read && r.read.elsewhere; const pb = pick99(lg);
    const faW = fa && fa.you != null ? ` His best free agent, ${esc(nm(fa.id))}: ${of99(fa.you)} Win% (your pickup bar ${of99(pb)})${r.kind === 'costs' ? '. A free agent does more: see Who to drop on Pickups.' : el && M.P[el.drop] ? '. He does more in place of ' + esc(nm(el.drop)) + ' (' + of99(el.you) + ').' : '.'}` : '';
    return `<div class="bverd"><div class="bvl">${TD && TD.stale ? TM_STALE : !TD || !X ? 'No swaps read for him yet.' : 'No deal that helps you was found.'}${faW}</div>${bestIn}</div>`; }
  // worth asking (owner, 25 Nov): Yahoo's ranks make it look fair to them (often all they look at), though Basketball Monster
  // says they lose more than your limit
  const askable = d => d.tid && d.why.length === 1 && /^they lose/.test(d.why[0]);
  // his trade chip value (owner, 25 Nov): Yahoo's rank is what other managers see, Basketball Monster's what he's worth to you.
  // Out by more than the fairness share either way gets a note; it never changes a verdict.
  // both ranks as they are (owner, 29 Nov: no weak/strong verdict of ours)
  // Expand a swap (owner, 30 Nov): tick one more player on either side, then Trade Monster's Analyze Trade scores exactly that deal
  // (asked only when you press, one page load). Getting more players than you give: you name who you'd drop. No suggestions of ours.
  let xp = null; // { give, tid, get, g2, t2, drop, ask }
  // ---- Create a trade: your own deal, any shape up to three a side, scored only by Trade Monster's Analyze Trade ----
  let ct = { tid: null, give: [], get: [], drop: null, ask: null, more: {} };
  const CT_MAX = 3;
  function ctHtml(lg, M) {
    const me = M.L.teams.find(t => t.tid === M.L.me); if (!me) return `<div class="card"><div class="strnone">Your Yahoo roster hasn't been read yet.</div></div>`;
    const others = M.L.teams.filter(t => t.tid !== M.L.me); if (ct.tid && !others.some(t => t.tid === ct.tid)) ct = { tid: null, give: ct.give, get: [], drop: null, ask: null, more: {} };
    ct.give = ct.give.filter(id => me.ids.includes(id));
    const nm = id => esc((M.P[id] || {}).n || id); const lv = id => ((M.P[id] || {}).ros || {}).lv; const gl = id => ((M.P[id] || {}).ros || {}).g;
    const byVal = ids => ids.slice().sort((x, y) => (lv(y) ?? -99) - (lv(x) ?? -99));
    const sv = id => { const v = lv(id); return v == null ? '<b class="xpv">–</b>' : `<b class="xpv ${v > 0 ? 'plus' : v < 0 ? 'minus' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}</b>`; };
    const list = (title, ids, k, sel, full) => { const all = byVal(ids); const cut = ct.more[k] ? all : all.slice(0, 6); sel.forEach(id => { if (!cut.includes(id) && all.includes(id)) cut.push(id); });
      return `<div class="xlh"><b>${title}</b><span>Value</span></div><div class="xpl">${cut.map(id => { const on = sel.includes(id); const off = !on && full;
        return `<button class="xpr0${on ? ' on' : ''}" data-ctk="${k}" data-ctid="${esc(id)}" aria-pressed="${on}"${off ? ' disabled' : ''}><i class="tck"></i><span>${nm(id)}${(M.P[id] || {}).inj ? ` <small class="minus" data-injid="${esc(id)}">${esc(M.P[id].inj)}</small>` : ''}</span>${sv(id)}</button>`; }).join('')}</div>${all.length > cut.length ? `<button class="btn ghost xpm" data-ctmore="${k}">Show ${all.length - cut.length} more</button>` : ''}`; };
    let h = `<div class="card xdeal ctc"><div class="stt">Create a trade</div><div class="sub">Pick a team, tick up to ${CT_MAX} players a side, then ask Trade Monster. Values are Basketball Monster's rest of season.</div>
      ${ct.tid && !ct.choose ? `<div class="ctpick"><span>Trade with <b>${esc(M.teamName(ct.tid))}</b></span><button class="btn ghost small" data-ctchange="1">Change team</button></div>` : `<div class="xlh"><b>Trade with</b></div><div class="ctteams">${others.map(t => `<button class="pchip${ct.tid === t.tid ? ' on' : ''}" data-ctt="${esc(t.tid)}" aria-pressed="${ct.tid === t.tid}">${esc(M.teamName(t.tid))}</button>`).join('')}</div>`}`;
    if (!ct.tid) return h + (ct.give.length ? `<div class="sub ctg">Giving ${ct.give.map(nm).join(', ')}: pick the team.</div>` : '') + '</div>';
    const th = others.find(t => t.tid === ct.tid); const tn = esc(M.teamName(ct.tid)); ct.get = ct.get.filter(id => th.ids.includes(id));
    const needDrop = ct.get.length > ct.give.length; const tooUneven = ct.get.length - ct.give.length > 1; if (!needDrop || ct.give.includes(ct.drop)) ct.drop = null;
    const rows = (lab, cls, ids) => ids.length ? ids.map((id, i) => `<div class="xdr"><span class="lab ${cls}">${i ? '' : lab}</span><b>${nm(id)}</b><small>${gl(id) != null ? gl(id) + ' games left' : ''}</small></div>`).join('') : `<div class="xdr"><span class="lab ${cls}">${lab}</span><span class="muted">nobody yet</span></div>`;
    h += `<div class="xside ctside">${rows('Get', 'plus', ct.get)}${rows('Give', 'minus', ct.give)}${needDrop ? `<div class="xdr"><span class="lab">Drop</span>${ct.drop ? `<b>${nm(ct.drop)}</b><small>${gl(ct.drop) != null ? gl(ct.drop) + ' games left' : ''}</small>` : '<span class="muted">pick one below</span>'}</div>` : ''}<div class="xsh">${tn}${ct.give.length && ct.get.length ? ' · ' + ct.give.length + '-for-' + ct.get.length : ''}</div></div>`;
    const ready = ct.give.length && ct.get.length && !tooUneven && (!needDrop || ct.drop);
    const same = ct.ask && ct.ask.tid === ct.tid && ct.ask.give.join() === ct.give.join() && ct.ask.get.join() === ct.get.join() && (ct.ask.drop || null) === (ct.drop || null);
    if (ct.ask) { anaOn(M, leaguesKnown().find(x => x.league === lg)); h += `<div class="xpr">${same ? '' : '<div class="sub">Answer for the deal as it was when you asked:</div>'}${window.CTX.tmVerdict(M, ct.ask.tid, ct.ask.give, ct.ask.get, null, false, ct.ask.drop, { noSides: true })}</div>`; }
    h += `<button class="cta xask" data-ctask="1"${ready ? '' : ' disabled'}>${same ? 'Asked' : 'Ask Trade Monster'}${ct.give.length && ct.get.length ? ' · ' + ct.give.length + '-for-' + ct.get.length : ''}</button>`;
    if (tooUneven) h += `<div class="sub warnl">Getting two more players than you give needs two drops: Trade Monster takes one. Give one more or get one fewer.</div>`;
    else if (!ct.give.length || !ct.get.length) h += `<div class="sub">Tick at least one player on each side.</div>`;
    h += list('Get from ' + tn, th.ids, 'get', ct.get, ct.get.length >= CT_MAX) + list('Give from your roster', me.ids, 'give', ct.give, ct.give.length >= CT_MAX);
    if (needDrop && !tooUneven) h += list("You'd drop, to make room", me.ids.filter(id => !ct.give.includes(id)), 'drop', ct.drop ? [ct.drop] : [], false);
    return h + `<button class="btn ghost ctclear" data-ctclear="1">Start again</button></div>`; }
  function xpHtml(lg, M, give, d, first) { const key = esc([give, d.tid, d.id].join('|'));
    return `<button class="${first ? 'btn' : 'btn ghost'} xpb" data-xp="${key}">Expand this deal</button>`; }
  // the swap the open deal started from (Find Trades' one-for-one, realistic or not)
  function dealOf(lg, M, x) { const TD = tmDeals(lg, M), X = TD && TD.by[x.give]; if (!X) return null;
    return X.ok.concat(X.no).find(d => d.tid === x.tid && d.id === x.get) || null; }
  function dealCard(lg, M, give, d) {
    const me = M.L.teams.find(t => t.tid === M.L.me), th = M.L.teams.find(t => t.tid === d.tid); if (!me || !th) return '';
    const nm = id => esc((M.P[id] || {}).n || id); const lv = id => ((M.P[id] || {}).ros || {}).lv; const gl = id => ((M.P[id] || {}).ros || {}).g;
    const byVal = ids => ids.slice().sort((x, y) => (lv(y) ?? -99) - (lv(x) ?? -99));
    const give2 = [give].concat(xp.g2 ? [xp.g2] : []), get2 = [d.id].concat(xp.t2 ? [xp.t2] : []); const needDrop = get2.length > give2.length;
    const tn = esc(M.teamName(d.tid)), bar = bar99(lg), good = d.you >= bar && d.them >= 0;
    // one row a player: round tick, name, Basketball Monster's rest-of-season value (its own number); three shown, then the rest on request
    const sv = id => { const v = lv(id); return v == null ? '<b class="xpv">–</b>' : `<b class="xpv ${v > 0 ? 'plus' : v < 0 ? 'minus' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}</b>`; };
    const list = (title, ids, k, cur) => { const all = byVal(ids), cut = xp.more && xp.more[k] ? all : all.slice(0, 3); if (cur && !cut.includes(cur)) cut.push(cur);
      return `<div class="xlh"><b>${title}</b><span>Value</span></div><div class="xpl">${cut.map(id => `<button class="xpr0${cur === id ? ' on' : ''}" data-xpk="${k}" data-xpid="${esc(id)}" aria-pressed="${cur === id}"><i class="tck"></i><span>${nm(id)}${(M.P[id] || {}).inj ? ` <small class="minus" data-injid="${esc(id)}">${esc(M.P[id].inj)}</small>` : ''}</span>${sv(id)}</button>`).join('')}</div>${all.length > cut.length ? `<button class="btn ghost xpm" data-xpmore="${k}">Show ${all.length - cut.length} more</button>` : ''}`; };
    const sideRows = (lab, cls, ids) => ids.map((id, i) => `<div class="xdr"><span class="lab ${cls}">${i ? '' : lab}</span><b>${nm(id)}</b><small>${gl(id) != null ? gl(id) + ' games left' : ''}</small></div>`).join('');
    let h = `<div class="card xdeal"><div class="xdh"><div><b>${nm(d.id)} · ${tn}</b><span class="${good ? 'plus' : d.you > 0 ? '' : 'minus'}">You ${of99(d.you)} · them ${of99(d.them)} Win%</span></div><button class="btn ghost xclose" data-xpclose="1">Close</button></div>
      <div class="xside">${sideRows('Get', 'plus', get2)}${sideRows('Give', 'minus', give2)}${needDrop ? `<div class="xdr"><span class="lab">Drop</span>${xp.drop ? `<b>${nm(xp.drop)}</b><small>${gl(xp.drop) != null ? gl(xp.drop) + ' games left' : ''}</small>` : '<span class="muted">pick one below</span>'}</div>` : ''}<div class="xsh">${tn} · ${give2.length}-for-${get2.length}</div></div>`;
    if (xp.ask) { anaOn(M, leaguesKnown().find(x => x.league === lg)); h += `<div class="xpr">${window.CTX.tmVerdict(M, d.tid, xp.ask.give, xp.ask.get, null, false, xp.ask.drop, { noSides: true })}</div>`; }
    h += list('Add from ' + tn, th.ids.filter(id => id !== d.id), 't2', xp.t2) + list('Add from your roster', me.ids.filter(id => id !== give), 'g2', xp.g2);
    if (needDrop) h += list("You'd drop, to make room", me.ids.filter(id => !give2.includes(id)), 'drop', xp.drop);
    const shape = give2.length + '-for-' + get2.length; const same = xp.ask && xp.ask.give.join() === give2.join() && xp.ask.get.join() === get2.join() && (xp.ask.drop || null) === (needDrop ? xp.drop : null);
    return h + `<button class="cta xask" data-xpask="1"${needDrop && !xp.drop ? ' disabled' : ''}>${same ? 'Asked' : 'Ask Trade Monster'} · ${shape}</button></div>`; }
  function tmBlock(lg, M, r, injT) { const TD = tmDeals(lg, M), bar = bar99(lg); const X = TD && TD.by[r.id];
    if (!TD) return `<div class="strnone">Trade Monster hasn't been read for this league yet. It's read every few hours.</div>`;
    const tn = tid => esc(((M.L.teams.find(t => t.tid === tid) || {}).name) || 'another team'); let nX = 0; const nm = id => esc((M.P[id] || {}).n || id);
    const dealRow = d => `<div class="swp">${tmLine(M, d, injT, { team: tn(d.tid), chip: d.why.length ? null : d.you >= bar ? 'Passes filters' : null })}${xpHtml(lg, M, r.id, d, nX++ === 0)}</div>`;
    // trade bar as tiers (owner, 7 Dec): five a list, then "Show N more"
    const five = (L, k) => L.slice(0, 5).map(dealRow).join('') + (L.length > 5 ? `<details class="more" data-k="${k}${esc(r.id)}"><summary>Show ${L.length - 5} more</summary>${L.slice(5).map(dealRow).join('')}</details>` : '');
    let h = `<div class="card swaps"><div class="h"><span>Suggested swaps</span></div><div class="sub swsub">Win% change · your bar ${of99(bar)}</div>`;
    if (!X) return h + `<div class="strnone">${TD.stale ? TM_STALE : "His swaps haven't been read yet. Every player of yours is read every few hours."}</div></div>`;
    if (X.off.length) h += `<div class="sub" style="margin-bottom:8px">${X.off.slice(0, 3).map(d => `${nm(d.id)}: you asked Trade Monster, now you ${of99(d.you)} · them ${of99(d.them)} (was ${of99(d.was)})`).join('<br>')}</div>`;
    if (X.ok.length) h += five(X.ok, 'tmok');
    else { const top = X.small[0] || X.no[0]; const wp = ((((ST['bbmstand:' + (leaguesKnown().find(x => x.league === lg) || {}).lid] || {}).teams) || []).find(t => t.me) || {}).winPct;
      h += `<div class="strnone">No swap for him clears your ${of99(bar)} bar${top ? `. Best found: ${nm(top.id)} (${tn(top.tid)}), you ${of99(top.you)} · them ${of99(top.them)}` : ''}. Find Trades only pairs players of about equal Basketball Monster value${wp ? `, and Analysis Monster already has you winning ${Math.round(wp * 100)}% of matchups` : ''}. ${top ? 'For a bigger or uneven deal, use Expand this deal on a swap below.' : "For a bigger or uneven deal, tick it on Yahoo's trade page: Sixth Man asks Trade Monster there."}</div>`; }
    if (X.small.length) h += `<details class="more" data-k="tmsm${esc(r.id)}"${X.ok.length ? '' : ' open'}><summary>Positive gains below your bar (${X.small.length})</summary>${five(X.small, 'tmsm5')}</details>`;
    if (X.no.length) h += `<details class="more" data-k="tmno${esc(r.id)}"><summary>Clear your bar, unlikely to be accepted (${X.no.length})</summary>${five(X.no, 'tmno5')}</details>`;
    return h + '</div>'; }
  // the rules behind every read, in plain words (the same thresholds the code uses)
  // How it works (owner: the current text, in the new style, not overly long)
  function howItWorks(lg) {
    return `<div class="card how"><div class="stt">One measure, every page</div><p>Every page reads Basketball Monster's numbers for your league as they stand: Matchup Monster for the week, Find Free Agents for free agents, Trade Monster for trades, Analysis Monster for the season. Win% counts every category, punted or not. Nothing is forecast by Sixth Man itself.</p></div>
      <div class="card how"><div class="stt">Where the numbers come from</div><p>Basketball Monster's rest-of-season projections and team projections, and Yahoo's rosters, injury statuses and league settings.</p>
      <div class="hsep"></div><div class="hh">Pickups &amp; trades</div>
      <div class="htile"><b>Pickups (${of99(pick99(lg))} Win% bar)</b><span>Find Free Agents with each of your players as the drop. Each free agent shows with the drop that leaves you best off, never an injured-list player or a keep.</span></div>
      <div class="htile"><b>Trades (${of99(bar99(lg))} Win% bar)</b><span>Find Trades for each of your players every few hours, and after any roster move in the league. A swap is realistic when they lose no more than ${Math.abs(themMin(lg)).toFixed(1)} Win%${fairMin(lg) > 0 ? ` and your player's Yahoo rank is within ${Math.round(fairMin(lg) * 100)}% of theirs` : ''}.</span></div>
      <div class="hsep"></div><div class="hh">Reading your players</div>
      <div class="hpill k-r"><b>${FIT.costs[1]}</b><span>Drop candidate</span></div>
      <div class="hpill"><b>${FIT.sell[1]}</b><span>Clears your trade bar</span></div>
      <p class="hn">Analyst tags (Sell High, Buy Low…) are Basketball Monster's general view, shown in grey; they never change a read.</p>
      <div class="hsep"></div><div class="hset"><span>Adjust bars &amp; filters</span><button class="btn ghost" data-openset="advice">Open Settings</button></div></div>`; }
  // ---- Build (owner, 10 Dec): who beats whom in every category, on Basketball Monster's projected rest-of-season totals for today's rosters
  // (Analysis Monster). A team's share won over every
  // category is Basketball Monster's Win% (checked 10 Dec: 0.687 both ways in one league, 0.591 and 0.586 in the other, where a tie is a rounded percentage), and that Win% counts punted categories too. ----
  function catBoard(lg, M, V) { return memo('catb|' + lg, () => { const l = leaguesKnown().find(x => x.league === lg); if (!l || !V) return null; const cats = V.cats;
    const T = Object.entries(amMatch(l.lid, M.L.me)).map(([tid, t]) => ({ tid, me: tid === M.L.me, name: tid === M.L.me ? 'You' : M.teamName(tid), win: t.winPct, tot: t.tot || {}, c: {} }));
    const me = T.find(t => t.me); if (!me || T.length < 4) return null; const has = (t, c) => t.tot[c] != null && t.tot[c] !== '' && Number.isFinite(+t.tot[c]);
    const sg = (a, b, c) => { const d = +a.tot[c] - +b.tot[c]; return Math.sign(c === 'to' ? -d : d); };
    const gaps = cats.filter(c => T.some(t => !has(t, c)));
    cats.forEach(c => { if (gaps.includes(c)) return; T.forEach(a => { const r = { w: 0, l: 0, t: 0 }; T.forEach(b => { if (b !== a) r[['l', 't', 'w'][sg(a, b, c) + 1]]++; }); r.pts = r.w + r.t / 2; a.c[c] = r; });
      T.forEach(a => a.c[c].rank = 1 + T.filter(b => b.c[c].pts > a.c[c].pts).length); });
    const rate = (t, P) => { const k = cats.filter(c => !P.includes(c)); return !k.length || k.some(c => !t.c[c]) ? null : k.reduce((a, c) => a + t.c[c].pts, 0) / (k.length * (T.length - 1)); };
    return { T, me, cats, gaps, n: T.length - 1, rate }; }); }
  const wlt = r => r ? r.w + '-' + r.l + (r.t ? '-' + r.t : '') : '–';
  // every punt of none, one or two categories: the share of matchups you'd win in the categories left, where that puts you in the league,
  // and what you give up (the teams you beat in the punted ones). No punt first, then one category, then two, each by that share.
  // your roster's value under a punt (owner, 10 Dec): Basketball Monster's rest-of-season value per game with no punt (its LeagV) and with
  // the punt (its PuntV = the average of the category values kept; checked 10 Dec on all 525 players, within its rounding). For the punt
  // set on Basketball Monster its own PuntV is shown as given. Ranks: the order of that value among everyone with games left. No
  // verdict of ours; a kept category without a value = no number.
  function puntRoster(lg, M, P) { P = M.ctx.cats.filter(c => P.includes(c)); const raw = ((M.bx || {}).views || {}).ros || {}; const own = M.ctx.puntBbm && M.ctx.puntBbm.join() === P.join();
    return memo('puntv|' + lg + '|' + P.join(), () => { const kept = M.ctx.cats.filter(c => !P.includes(c));
      const val = id => { const p = M.P[id].ros; if (!P.length) return p.lv; if (own && raw[id] && raw[id].pv != null) return raw[id].pv; const cv = p.cv || {}; return kept.length && kept.every(c => Number.isFinite(cv[c])) ? kept.reduce((t, c) => t + cv[c], 0) / kept.length : null; };
      const all = Object.keys(M.P).filter(id => M.P[id].ros && M.P[id].ros.lv != null && M.P[id].ros.g > 0); const V1 = {}; all.forEach(id => V1[id] = val(id));
      const order = f => { const m = {}; all.filter(id => f(id) != null).sort((a, b) => f(b) - f(a)).forEach((id, i) => m[id] = i + 1); return m; }; const r0 = order(id => M.P[id].ros.lv), r1 = order(id => V1[id]);
      const rd = x => Math.round(x * 100) / 100; const ids = (M.L.teams.find(t => t.tid === M.L.me) || {}).ids || [];
      return { P, rows: ids.filter(id => M.P[id] && M.P[id].ros && M.P[id].ros.lv != null).map(id => { const v0 = M.P[id].ros.lv, v1 = id in V1 ? V1[id] : val(id); return { id, n: M.P[id].n, v0, v1, d: v1 == null ? null : rd(rd(v1) - rd(v0)), r0: r0[id] || null, r1: r1[id] || null }; }).sort((a, b) => (b.v1 == null ? -99 : b.v1) - (a.v1 == null ? -99 : a.v1)) }; }); }
  const sv2 = v => v == null ? '–' : (v >= 0.005 ? '+' : v <= -0.005 ? '−' : '') + Math.abs(v).toFixed(2);
  const puntSum = R => { const u = R.rows.filter(r => r.d > 0).length, d = R.rows.filter(r => r.d < 0).length; return u + ' up · ' + d + ' down'; };
  const PUNT_NOTE = 'Basketball Monster’s value per game for the rest of the season. The change is with the punt against no punt; the rank is out of every player with games left.';
  function puntCard(lg, M, V, tryP) { const P = tryP.length ? tryP : V.punt; const R = puntRoster(lg, M, P); if (!R.rows.length) return ''; const NN2 = c => esc(NN(c));
    return `<div class="card bcard pvcard" id="pvr"><div class="h"><span>Your roster${P.length ? ', punting ' + andL(R.P.map(NN2)) : ', no punt'}</span>${P.length ? `<i>${puntSum(R)}</i>` : ''}</div><div class="sub">${P.length ? tryP.length ? 'Preview: nothing has changed yet.' : 'Your build.' : 'Tap a category above to see who goes up and who goes down.'}</div>
      <div class="pvl">${R.rows.map(r => `<div class="pvrow"><div><b>${esc(r.n)}</b><small>${P.length ? `${sv2(r.v0)} → ${sv2(r.v1)}${r.r0 && r.r1 ? ` · rank ${r.r0} → ${r.r1}` : ''}` : r.r0 ? 'rank ' + r.r0 : ''}</small></div><span class="pvd${!P.length || !r.d ? '' : r.d > 0 ? ' up' : ' dn'}">${P.length ? (r.d > 0 ? '▲ ' : r.d < 0 ? '▼ ' : '') + sv2(r.d) : sv2(r.v0)}</span></div>`).join('')}</div><div class="sfoot">${PUNT_NOTE}</div></div>`; }
  function bestBuilds(lg, M, V) { return memo('builds|' + lg, () => { const B = catBoard(lg, M, V); if (!B) return null; const cats = B.cats;
    const rankOf = P => { P = P.slice().sort(); const r = B.rate(B.me, P); return { P, rate: r, rank: r == null ? null : 1 + B.T.filter(t => !t.me && B.rate(t, P) > r + 1e-9).length, of: B.T.length, left: cats.length - P.length, gives: P.map(c => [c, B.me.c[c] ? B.me.c[c].pts : null]) }; };
    const by = L => L.map(rankOf).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)); const two = []; cats.forEach((a, i) => cats.slice(i + 1).forEach(b => two.push([a, b])));
    const cur = (M.ctx.punt || []).filter(c => cats.includes(c)); return { list: [rankOf([])].concat(by(cats.map(c => [c])), by(two)), gaps: B.gaps, current: rankOf(cur), rankOf, n: B.n }; }); }
  // one build in words: "Wins 71% of the other 9 categories" and what it costs
  const halfN = x => String(x).replace('.5', '½').replace(/^0½/, '½');
  const buildLine = (b, n) => b.rate == null ? 'Not ranked: a total is missing for a category kept' : `Win ${Math.round(b.rate * 100)}% of matchups in ${b.P.length ? 'the other ' + b.left : 'all ' + b.left} categories · ${nth(b.rank)} of ${b.of}`;
  const buildCost = (b, n) => b.gives.filter(g => g[1] != null).map(([c, w]) => `${NN(c)}: you beat ${halfN(w)} of ${n}`).join(' · ');
  const BUILD_NOTE = 'The share of weekly category matchups you would win against every other team, on Basketball Monster\'s projected totals for today\'s rosters. Giving up a category you already lose costs little; giving up one you win costs those wins. Basketball Monster\'s own Win% counts every category, punted or not.';
  const CTAB = { p: 'PTS', 3: '3PM', r: 'REB', a: 'AST', s: 'STL', b: 'BLK', 'fg%': 'FG%', 'ft%': 'FT%', to: 'TO', '2d': 'DD', fg: 'FGM', ft: 'FTM' };
  // the league table behind it: every team's win-loss and projected total in every category. Tap a heading to sort by it.
  function catTable(lg, M, V) { const B = catBoard(lg, M, V); if (!B) return ''; const s = S(lg); const key = B.cats.includes(s.catSort) && !B.gaps.includes(s.catSort) ? s.catSort : 'all';
    const R = B.T.slice().sort((a, b) => key === 'all' ? (b.win || 0) - (a.win || 0) : b.c[key].pts - a.c[key].pts || (key === 'to' ? a.tot[key] - b.tot[key] : b.tot[key] - a.tot[key]));
    const tot = (t, c) => t.tot[c] == null ? '–' : /%/.test(c) ? (t.tot[c] * 100).toFixed(1) + '%' : Math.round(t.tot[c]).toLocaleString('en-US');
    const sh = r => { const d = r.pts / B.n - 0.5; return Math.abs(d) < 0.01 ? '' : ` class="${d > 0 ? 'up' : 'dn'}" style="--d:${Math.abs(d).toFixed(2)};background:rgba(${d > 0 ? '23,160,93' : '229,72,77'},${(Math.abs(d) * 0.5).toFixed(2)})"`; };
    const th = (k, t, sub, full) => `<th scope="col"${full ? ` title="${full}"` : ''} aria-sort="${key === k ? 'descending' : 'none'}"><button type="button" data-catsort="${esc(k)}" class="${key === k ? 'on' : ''}">${t}${sub ? `<i>${sub}</i>` : ''}</button></th>`;
    return `<div class="ctbw"><table class="ctb"><thead><tr><th scope="col">Team</th>${th('all', 'Win%', 'all')}${B.cats.map(c => th(c, esc(CTAB[c] || window.STRAT.Name(c)), V.punt.includes(c) ? 'punt' : '', esc(window.STRAT.Name(c)))).join('')}</tr></thead><tbody>${R.map((t, i) =>
      `<tr${t.me ? ' class="me"' : ''}><th scope="row"><span>${i + 1}</span>${esc(t.name)}</th><td><b>${t.win == null ? '–' : Math.round(t.win * 100) + '%'}</b></td>${B.cats.map(c => t.c[c] ? `<td${sh(t.c[c])}><b>${wlt(t.c[c])}</b><i>${tot(t, c)}</i></td>` : '<td>–</td>').join('')}</tr>`).join('')}</tbody></table></div>`; }
  // your punt, changed from the Build page: every page re-reads with it, and the bands are set again from today's numbers for it
  function setPunt(lg, P, quiet) { const s = S(lg); const prev = (puntFor(lg) || []).slice(); s.punt = P.slice().sort(); saveS(lg); render();
    if (!quiet) toast(P.length ? 'Punting ' + andL(P.map(NN)) : 'No punt: playing every category', 'ok', { label: 'Undo', fn: () => setPunt(lg, prev, true) }); }
  function wireStrategy(lg, M) { const o = $('out'); const s0 = S(lg);
    o.querySelectorAll('[data-xp]').forEach(b => b.onclick = () => { const [give, tid, get] = b.dataset.xp.split('|'); xp = { give, tid, get, g2: null, t2: null, drop: null, ask: null }; render(); const c = document.querySelector('.blkmini'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'start' }); });
    o.querySelectorAll('[data-xpclose]').forEach(b => b.onclick = () => { xp = null; render(); });
    o.querySelectorAll('[data-xpmore]').forEach(b => b.onclick = () => { xp.more = Object.assign({}, xp.more, { [b.dataset.xpmore]: true }); render(); });
    o.querySelectorAll('[data-xpk]').forEach(b => b.onclick = () => { const k = b.dataset.xpk, id = b.dataset.xpid; xp[k] = xp[k] === id ? null : id;
      if (!(xp.t2 && !xp.g2) || xp.drop === xp.give) xp.drop = null; render(); }); // a drop only when you get more than you give
    o.querySelectorAll('[data-xpask]').forEach(b => b.onclick = () => { const give = [xp.give].concat(xp.g2 ? [xp.g2] : []), get = [xp.get].concat(xp.t2 ? [xp.t2] : []);
      if (get.length > give.length && !xp.drop) return; xp.ask = { give, get, drop: get.length > give.length ? xp.drop : null }; render(); });
    o.querySelectorAll('[data-stab]').forEach(b => b.onclick = () => { window.STAB = b.dataset.stab; render(); });
    o.querySelectorAll('[data-ltxf]').forEach(b => b.onclick = () => { ltxf = b.dataset.ltxf; render(); });
    // a link to another page's sub-page (Do next → Trade block, Build → Roster); data-blockadd also puts that player on the block
    const goSub = v => { const [pg, sb] = v.split(':'); window.STAB = sb; (window.STABS = window.STABS || {})[pg] = sb; uiTab = pg; render(); window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }); };
    o.querySelectorAll('[data-gostab]').forEach(b => b.onclick = () => { const id = b.dataset.blockadd; if (id && !(s0.block || []).includes(id)) { s0.block = (s0.block || []).concat([id]); saveS(lg); } if (id) window.TROPEN = id; goSub(b.dataset.gostab); });
    o.querySelectorAll('[data-findmoves]').forEach(b => b.onclick = () => { b.classList.add('busy'); b.innerHTML = '<span class="spinner" aria-hidden="true"></span>Reading your roster against Analysis Monster…'; setTimeout(() => goSub('trades:players'), REDUCED ? 0 : 650); });
    o.querySelectorAll('[data-openset]').forEach(b => b.onclick = () => showSettings(true, b.dataset.openset));
    o.querySelectorAll('[data-setp]').forEach(b => b.onclick = () => { const c = b.dataset.setp; const cur = (puntFor(lg) || []).slice(); setPunt(lg, cur.includes(c) ? cur.filter(x => x !== c) : cur.concat([c])); });
    o.querySelectorAll('[data-catsort]').forEach(b => b.onclick = () => { s0.catSort = b.dataset.catsort; saveS(lg); const x = (o.querySelector('.ctbw') || {}).scrollLeft || 0; render(); const c = o.querySelector('.ctbw'); if (c) c.scrollLeft = x; const n = o.querySelector('[data-catsort="' + CSS.escape(s0.catSort) + '"]'); if (n) n.focus({ preventScroll: true }); });
    o.querySelectorAll('[data-usebuild]').forEach(b => b.onclick = () => { s0.tryPunt = []; saveS(lg); setPunt(lg, b.dataset.usebuild ? b.dataset.usebuild.split(',') : []); window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }); });
    o.querySelectorAll('[data-tryset]').forEach(b => b.onclick = () => { s0.tryPunt = b.dataset.tryset ? b.dataset.tryset.split(',') : []; saveS(lg); render(); const c = document.getElementById('pvr'); if (c) c.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }); });
    o.querySelectorAll('[data-tryclear]').forEach(b => b.onclick = () => { s0.tryPunt = []; saveS(lg); render(); });
    o.querySelectorAll('[data-tryp]').forEach(b => b.onclick = () => { const c = b.dataset.tryp; const L = (s0.tryPunt || []).slice(); const i = L.indexOf(c); if (i >= 0) L.splice(i, 1); else L.push(c); s0.tryPunt = L; saveS(lg); render(); });
    o.querySelectorAll('[data-gotab]').forEach(b => b.onclick = () => { uiTab = b.dataset.gotab; render(); window.scrollTo(0, 0); });
    // Create a trade
    o.querySelectorAll('[data-ctt]').forEach(b => b.onclick = () => { const t = b.dataset.ctt; if (ct.tid !== t) { ct.tid = t; ct.get = []; ct.drop = null; ct.more = {}; } ct.choose = false; render(); });
    o.querySelectorAll('[data-ctchange]').forEach(b => b.onclick = () => { ct.choose = true; render(); });
    o.querySelectorAll('[data-ctk]').forEach(b => b.onclick = () => { const k = b.dataset.ctk, id = b.dataset.ctid;
      if (k === 'drop') ct.drop = ct.drop === id ? null : id; else { const L = ct[k]; const i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else if (L.length < CT_MAX) L.push(id); }
      render(); });
    o.querySelectorAll('[data-ctmore]').forEach(b => b.onclick = () => { ct.more[b.dataset.ctmore] = true; render(); });
    o.querySelectorAll('[data-ctask]').forEach(b => b.onclick = () => { if (b.disabled) return; ct.ask = { tid: ct.tid, give: ct.give.slice(), get: ct.get.slice(), drop: ct.get.length > ct.give.length ? ct.drop : null }; render(); });
    o.querySelectorAll('[data-ctclear]').forEach(b => b.onclick = () => { ct = { tid: null, give: [], get: [], drop: null, ask: null, more: {} }; render(); });
    o.querySelectorAll('[data-ctgive]').forEach(b => b.onclick = e => { e.preventDefault(); ct = { tid: null, give: [b.dataset.ctgive], get: [], drop: null, ask: null, more: {} }; goSub('trades:create'); });
    o.querySelectorAll('[data-trf]').forEach(b => b.onclick = () => { s0.trf = b.dataset.trf === 'block' ? 'block' : null; saveS(lg); render(); });
    { const g = $('finGive'), c = $('finIl'); if (g) g.onchange = () => { finGive = g.value || null; render(); }; if (c) c.onchange = () => { s0.find = Object.assign({}, s0.find, { il: c.checked }); saveS(lg); render(); }; }
    o.querySelectorAll('[data-fkind]').forEach(b => b.onclick = () => { s0.find = Object.assign({}, s0.find, { kind: b.dataset.fkind }); saveS(lg); render(); });
    o.querySelectorAll('[data-block]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); const id = b.dataset.block; const L = (s0.block || []).slice(); const i = L.indexOf(id); if (i >= 0) L.splice(i, 1); else L.push(id); s0.block = L; saveS(lg); render(); requestAnimationFrame(() => document.querySelectorAll(`[data-block="${CSS.escape(id)}"]`).forEach(x => x.classList.add(i >= 0 ? 'popoff' : 'popon'))); const nm0 = M.P[id] ? M.P[id].n : 'Player'; toast(i >= 0 ? `${nm0} taken off the trade block` : `${nm0} is on the trade block`, i >= 0 ? '' : 'ok'); }); }
  // links that open a trade on Yahoo: in the Yahoo tab you're looking at (a new tab only if that isn't possible)
  function wireTrades(lg, M) { const o = $('out');
    o.querySelectorAll('[data-yurl]').forEach(b => b.onclick = e => { if (!browser.tabs || !browser.tabs.query) return; e.preventDefault(); if (window.DESKWIN) { window.DESKWIN.out(b.dataset.yurl).catch(() => window.open(b.dataset.yurl, '_blank')); return; } browser.tabs.query({ active: true, currentWindow: true }).then(ts => { const t = ts && ts[0]; if (t && /fantasysports\.yahoo\.com/.test(t.url || '')) return browser.tabs.update(t.id, { url: b.dataset.yurl }); return browser.tabs.create({ url: b.dataset.yurl }); }).catch(() => window.open(b.dataset.yurl, '_blank')); }); }
  // a link that opens the player on Yahoo: the add page when his Yahoo id is known, Yahoo's player search otherwise
  function yLink(lg, name) { const l = leaguesKnown().find(x => x.league === lg); if (!l) return null; const M = modelFor(lg); const id = M && M.find(name);
    const yid = id ? Object.keys(ST.yidmap || {}).find(k => ST.yidmap[k] === id) : null; const tr = (ST['ytrend:' + l.lid] || {}).players || {}; const t = Object.entries(tr).find(([n]) => K(n) === K(name));
    const y2 = yid || (t && t[1].yid); return y2 ? `https://basketball.fantasysports.yahoo.com/nba/${l.lid}/addplayer?apid=${y2}` : `https://basketball.fantasysports.yahoo.com/nba/${l.lid}/players?status=A&pos=P&search=${encodeURIComponent(name)}`; }
  // step 1 of 2: the roster move comes before the lineup
  function stepOne(lg, pend) { return `<div class="step"><span class="sn">Step 1</span><div class="sb"><b>Make the pickup first</b>${pend.map(x => `<div class="sl">Add <b>${esc(x.add)}</b>${x.drop ? `, drop <b>${esc(x.drop.replace(/\.$/, ''))}</b>` : x.il ? ` (move ${esc(x.il)} to IL first)` : ''}</div>`).join('')}
      <div class="sub">The lineup below is for your roster as it is now. It's re-planned once Yahoo shows the change.</div>
      <div class="acts">${pend.map(x => { const u = yLink(lg, x.add); const status = availOf(yrFor(lg), x.add); if (!status) return `<span class="sub">Checking on Yahoo that ${esc(sur(x.add))} is still free…</span>`; return u && status.st !== 'taken' ? `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener">${status.st === 'W' ? 'View waivers for' : 'Add'} ${esc(sur(x.add))} on Yahoo</a>` : ''; }).join('')}${pend.map(x => `<button class="lnk" data-skip="${esc(x.add)}">Skip ${esc(sur(x.add))}</button>`).join('')}</div></div></div>
      <div class="step two"><span class="sn">Step 2</span><div class="sb"><b>Then set the lineup</b></div></div>`; }
  // ---- a player back from injury still in an IL spot: Yahoo blocks every lineup change until he's moved off it. Says whether
  // Yahoo refuses every lineup change while a player who isn't eligible for an IL spot sits in one (Error #160)
  function ilBlocked(y) { if (!y || !y.rows || Date.now() - y.ts > 36 * 3600e3) return false; if (y.illegal) return true;
    const rc = rosterCheck(y); return !!rc && (rc.back.length > 0 || rc.need > 0); }
  // the card counts (8.5.0, owner's review 24 Nov): players against spots, from rosterCheck. In order: healthy players come off the
  // IL; injured players fill open IL spots; anyone still over the limit is dropped, cheapest to lose first on Basketball Monster's
  // Find Free Agents, injured or not (an IL player only when an injured player of yours can then take his spot) ----
  function ilBackCard(p, lg) { const y = yrFor(lg); if (!y || !y.rows || Date.now() - y.ts > 36 * 3600e3) return '';
    const rc = rosterCheck(y); if (!rc) return ''; const M = modelFor(lg); const same = (a, b) => NAMES.same(a, b);
    const st = r => String(r.inj || '').trim().toUpperCase(); const nm = r => esc(r.name); const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
    // the plan starts him: on an IL spot (allowed there) but no longer listed out, so using him means bringing him back
    const t = usToday(); const pdays = ((p && (p.nowDays || p.days)) || []).filter(d => d.open !== false && d.date >= t);
    const firstStart = n => { const d = pdays.find(d => (d.start || []).some(x => same(x.name, n))); return d ? d.date : null; };
    const ready = y.rows.filter(r => /^IL/.test(r.slot) && !rc.back.includes(r) && !/^(O|OUT|INJ|IL|NA|SUSP)$/.test(st(r)) && firstStart(r.name));
    const unexplained = rc.illegal && !rc.back.length && !rc.need;
    if (!rc.back.length && !rc.need && !ready.length && !unexplained) return '';
    const D = M ? dropOrder(lg, M) : []; const rowOf = d => y.rows.find(r => same(r.name, d.name)); const used = [];
    const movable = rc.movable.filter(r => !rc.fix.includes(r)); // injured players still waiting for an IL spot after the open ones are filled
    // the next drop: an active player, or an IL player when an injured player of yours can take his spot
    const nextDrop = () => { const d = D.find(x => !used.includes(x) && rowOf(x) && !x.held && !x.il); if (d) used.push(d); return d || null; };
    const L = y.lid && y.tid ? `https://basketball.fantasysports.yahoo.com/nba/${y.lid}/${y.tid}` : null;
    const capTxt = rc.activeCap != null ? `${rc.activeCap} spots outside the injured list and ${rc.ilCap} on it` : `${rc.ilCap} injured-list spots`;
    let h = `<div class="card ilb"><div class="h"><span>${rc.drops ? 'Roster over the limit' : 'Back from injury'}</span></div>`;
    if (ilBlocked(y)) h += `<div class="vd bad">Yahoo is blocking lineup changes until this is fixed</div>`;
    const steps = [];
    rc.back.forEach(r => steps.push(st(r) ? `<b>Now:</b> <b>${nm(r)}</b> is only ${esc(injChip(st(r)))} now, which Yahoo doesn't allow in an injured-list spot: move him to the bench.` : `<b>Now:</b> <b>${nm(r)}</b> is healthy but still in an injured-list spot: move him to the bench.`));
    rc.fix.forEach(r => steps.push(`<b>Now:</b> move <b>${nm(r)}</b> (${esc(st(r) || 'injured')}) into an open injured-list spot.`));
    for (let i = 0; i < rc.drops; i++) { const d = nextDrop();
      if (!d) { steps.push(`<b>Now:</b> drop one more player: everyone left is injured or protected by you, so choose on Yahoo.`); continue; }
      steps.push(`<b>Now:</b> drop <b>${esc(d.name)}</b>${st(rowOf(d)) ? ` (${esc(st(rowOf(d)))})` : ''}: first on Who to drop (his best tested free agent adds the most, Find Free Agents). Your call: see Who to drop on Pickups.`); }
    // ready: brought back when the plan starts him, if he's worth more than the player who'd make room
    let open = rc.open; const spare = rc.moves.filter(r => !rc.fix.includes(r)); const dayOf = d => d === t ? 'Today' : fmtD(d);
    ready.forEach(r => { const lead = `<b>${esc(dayOf(firstStart(r.name)))}:</b> `;
      if (open > 0) { open--; steps.push(lead + `move <b>${nm(r)}</b> to the bench. You have an open roster spot.`); return; }
      if (spare.length) { const s = spare.shift(); movable.splice(movable.indexOf(s), 1); steps.push(lead + `move <b>${nm(s)}</b> into the injured-list spot and <b>${nm(r)}</b> to the bench. No drop needed.`); return; }
      const w = D.find(x => !used.includes(x) && !x.il && !x.held && rowOf(x));
      if (w) used.push(w); steps.push(lead + (w ? `drop <b>${esc(w.name)}</b> and move <b>${nm(r)}</b> to the bench (your roster has no spare spot).` : `drop a player and move <b>${nm(r)}</b> to the bench.`)); });
    const go = `${rc.drops > 1 ? rc.drops + ' players have' : 'one player has'} to go`;
    if (rc.drops && rc.total > rc.activeCap + rc.ilCap) h += `<div class="vd warn">You have ${rc.total} players and room for ${rc.activeCap + rc.ilCap} (${capTxt}), so ${go}</div>`;
    else if (rc.drops && rc.back.length) h += `<div class="vd warn">${and(rc.back.map(r => nm(r) + (st(r) ? ' (' + esc(injChip(st(r))) + ')' : '')))} can't stay on the injured list and your ${rc.activeCap} other spots are full, so ${go}</div>`;
    else if (rc.drops) h += `<div class="vd warn">You have ${rc.nActive + rc.back.length} players outside the injured list and room for ${rc.activeCap}, and nobody else can go on the injured list, so ${go}</div>`;
    else if (rc.need) h += `<div class="vd warn">You have ${rc.nActive + rc.back.length} players outside the injured list and room for ${rc.activeCap}: an open injured-list spot fixes it</div>`;
    else if (rc.back.length) h += `<div class="vd warn">${and(rc.back.map(nm))} ${rc.back.length > 1 ? 'are' : 'is'} healthy but still in an injured-list spot</div>`;
    else if (ready.length) h += `<div class="vd warn">${and(ready.map(nm))} ${ready.length > 1 ? 'are' : 'is'} on your injured list but the plan starts ${ready.length > 1 ? 'them' : 'him'}</div>`;
    if (unexplained) h += `<div class="sub hls">Yahoo says your roster is over the limit, but the counts the co-pilot read look fine (${rc.total} players; ${capTxt}). Your league may have just changed its roster spots: open your team on Yahoo to see which spot it means.</div>`;
    else h += `<div class="sub hls">${rc.drops ? `Yahoo won't accept a lineup change or a pickup until the roster fits. Drop only: an add-and-drop leaves you just as over.` : 'No one needs to be dropped.'}</div>`;
    if (steps.length) h += `<ol class="ilsteps">${steps.map(x => `<li>${x}</li>`).join('')}</ol>`;
    if (L) h += `<div class="acts"><a class="btn small" href="${esc(L)}" target="_blank" rel="noopener">Open your team on Yahoo</a></div>`;
    return h + '</div>'; }
  function lineupCard(p, lg) { const MI = modelFor(lg); const y = yrFor(lg);
    // injury tag on a player's row: Yahoo's first (it's what decides who starts), else Basketball Monster's
    const injOf = n => injFor(y, MI, n);
    const lid = y && y.lid; const t = usToday(); const days = p.nowDays || p.days;
    // the "Set lineups" run in progress (or just finished): each day's marker follows it live
    const W8 = ST.yWeek && ST.yWeek.lid === lid && Date.now() - ST.yWeek.id < 6 * 3600e3 ? ST.yWeek : null; const busy = W8 && !W8.done && Date.now() - W8.id < 15 * 60e3;
    const resOf = date => W8 && Date.now() - W8.id < 30 * 60e3 ? (W8.results || []).find(r => r.date === date) || null : null;
    const due = p.nowDays ? p.moves.filter(x => x.date <= t) : [], later = p.nowDays ? p.moves.filter(x => x.date > t) : [];
    const open = days.filter(d => d.open && d.date >= t).map(d => d.date);
    if (lid && open.length) setTimeout(() => refreshLineups(lg, open, false), 50);
    if (y && Date.now() - (y.ts || 0) > 10 * 60e3) setTimeout(() => rosterNow(lg, 'older than 10 minutes'), 80);
    // default day: the date showing on your Yahoo team page, else today
    // the day shown is the one you tap (today to start with); it never follows the Yahoo screen by itself
    if (!selDay || !days.some(d => d.date === selDay)) selDay = (days.find(d => d.date >= t) || days[days.length - 1] || {}).date;
    const slots = p.slots.length;
    const chk = {}; days.forEach(d => { chk[d.date] = dayCheck(d, lid ? actualFor(lid, d.date) : null); });
    // a player Yahoo shows playing that the plan doesn't have is settled once he's where the free starting spots put him
    const extraOpen = (d, g) => { const free = Math.max(0, slots - d.start.length); return g.extra.filter((r, i) => i < free && (r.slot === 'BN' || /^IL/.test(r.slot))); }; // beyond the free spots he'd only start in place of a planned starter, which shows as a change anyway
    const needsChange = (d, g) => chk[d.date].known && (chk[d.date].changes > 0 || extraOpen(d, g).length > 0);
    const luSt = {}; const stripF = () => days.map(d => { const c = chk[d.date]; const g0 = groups(d, c); const games = g0.playing;
      const rs = resOf(d.date); const running = busy && (W8.days || []).includes(d.date) && !rs; const todo = needsChange(d, g0);
      const st = !d.open ? 'past' : !games ? 'none' : running ? 'busy' : rs && !rs.ok && todo ? 'fail' : !c.known ? 'unk' : todo ? 'chg' : 'ok';
      luSt[d.date] = st; const tip = { busy: 'Setting this day on Yahoo…', fail: 'Yahoo didn\'t take this day: ' + ((rs && rs.msg) || 'press Set again'), ok: 'Set on Yahoo and checked', chg: 'Needs changes on Yahoo', unk: 'Checking Yahoo…' }[st] || '';
      return `<button class="dchip ${st}${d.date === selDay ? ' sel' : ''}" data-day="${d.date}"${tip ? ` title="${esc(tip)}"` : ''}><span>${esc(fmtD(d.date).split(',')[0])}</span><b>${new Date(d.date + 'T12:00:00Z').getUTCDate()}</b><i title="${games} of your players play">${games}</i></button>`; }).join('');
    // every player on your Yahoo roster for a day, in one of five groups. Yahoo's own page for that date says who has a game;
    // anyone Yahoo shows playing that the plan doesn't know about is listed on his own, never hidden under "no game"
    const groups = (d, c) => { const act = lid ? actualFor(lid, d.date) : null; const yRows = (act && act.rows) || (y && y.rows) || [];
      const yInfo = !!(act && act.rows.some(r => r.hasGame)); const fy = n => NAMES.pick(yRows, n);
      const inPlan = n => d.start.concat(d.bench).some(x => NAMES.same(x.name, n));
      const extra = yInfo ? yRows.filter(r => !/^IL/.test(r.slot) && r.hasGame && !inPlan(r.name) && !/^(O|OUT|INJ|SUSP)$/i.test(r.inj || '')) : [];
      const il = yRows.filter(r => /^IL/.test(r.slot) && !inPlan(r.name)).map(r => r.name);
      const noGame = c.noGame.filter(n => !extra.some(r => r.name === n) && !il.includes(n));
      const yNo = n => { if (!yInfo) return false; const r = fy(n); return !!(r && !r.hasGame); };
      const known = n => (p.mineNames || []).some(x => NAMES.same(x, n)); extra.forEach(r => { r._known = known(r.name); });
      return { start: c.start, sit: c.sit, extra, out: c.out, noGame, il, yNo, playing: c.start.length + c.sit.length + extra.length }; };
    const d = days.find(x => x.date === selDay) || days[0]; const c = chk[d.date]; const act = lid ? actualFor(lid, d.date) : null; const G = groups(d, c);
    const games = G.playing; const crowded = games > slots;
    // Stitch 2.1.0: the day at a glance, the day chips, the Set button on its own, then who starts and who sits
    const wkName = days[0] && days[0].date > t ? 'Next week' : 'This week'; const must = Math.max(0, games - slots); void act;
    const vdTxt = !d.open ? 'This day is done' : !games ? 'Nobody on your roster plays' : ilBlocked(y) ? ['bad', 'Yahoo is blocking lineup changes until your roster is legal'] : extraOpen(d, G).length ? ['warn', `Check ${extraOpen(d, G).map(x => sur(x.name)).join(', ')}: Yahoo shows a game the plan doesn't have`] : c.known ? (c.changes ? ['warn', `${c.changes} change${c.changes > 1 ? 's' : ''} to make on Yahoo`] : ['good', 'Lineup is set correctly']) : 'Checking your Yahoo lineup…';
    const vdA = Array.isArray(vdTxt) ? vdTxt : ['', vdTxt];
    const top = `<div class="card lusum"><div class="lsh"><div><b>${esc(fmtD(d.date))}</b><span>${wkName} · vs ${esc(p.opp || '')}</span></div>${must ? `<span class="pill w">${must} must sit</span>` : ''}</div><div class="lst"><div><b>${games}</b><span>${d.date === t ? 'Playing today' : 'Playing'}</span></div><div><b class="g">${slots}</b><span>Active spots</span></div><div><b class="${must ? 'r' : ''}">${must}</b><span>Must sit</span></div></div>${d.open && games ? `<div class="lvd ${vdA[0]}">${esc(vdA[1])}</div>` : ''}</div>`;
    const strip = `<div class="dstrip">${stripF()}</div><div class="seg luv"><button data-luv="day" class="${luAll ? '' : 'on'}">One day</button><button data-luv="all" class="${luAll ? 'on' : ''}">Whole week</button></div>`;
    let h = `<div class="card lu">`;
    if (due.length) h += stepOne(lg, due);
    if (luAll) { h += days.filter(x => x.open).map(x => { const g = groups(x, chk[x.date]); if (!g.playing) return `<div class="wkday"><div class="wkh"><b>${esc(fmtD(x.date))}</b><span class="sub">no games</span></div></div>`;
        const nmS = z => esc(sur(z.name)); const must = g.playing - slots;
        return `<div class="wkday${x.date === selDay ? ' sel' : ''}"><div class="wkh"><b>${esc(fmtD(x.date))}</b><span class="sub">${g.playing} with games for ${slots} spots${must > 0 ? ` · <b class="minus">${must} must sit</b>` : ''}</span></div>
          <div class="wkl"><span class="lab st">Start</span><span>${g.start.map(z => `<span class="wn">${nmS(z)}</span>`).join('')}</span></div>
          ${g.sit.length ? `<div class="wkl"><span class="lab bn">Bench</span><span>${g.sit.map(z => `<span class="wn sitn">${nmS(z)}</span>`).join('')}</span></div>` : ''}
          ${g.extra.length ? `<div class="wkl"><span class="lab ck">Check</span><span>${g.extra.map(z => `<span class="wn chk" title="Yahoo shows a game the plan doesn't have: open this day for details">${nmS(z)}</span>`).join('')}</span></div>` : ''}
          ${g.out.length || g.noGame.length ? `<div class="wkl dim"><span class="lab">Not playing</span><span>${g.out.map(z => `<span class="wn">${nmS(z)}${z.noGameY ? '' : ' (out)'}</span>`).join('')}${g.noGame.map(n => `<span class="wn">${esc(sur(n))}</span>`).join('')}</span></div>` : ''}</div>`; }).join('');
    } else {
    void crowded; if (!d.open || !games) h += `<div class="sub">${!d.open ? 'This day is done.' : 'Nobody on your roster plays.'}</div>`;
    const lat = later.filter(x => x.date <= d.date);
    if (lat.length && !due.length) h += `<div class="sub" style="margin:0 0 12px">${lat.map(x => `Pickup planned for ${esc(fmtD(x.date))}: <b>${esc(x.add)}</b>${x.drop ? ' for ' + esc(sur(x.drop)) : ''}.`).join(' ')} This day's lineup changes once you've made it.</div>`;
    if (d.open && games) { const fr = slots - d.start.length, outB = d.bench.filter(x => x.injY && x.bbm === 'start'), lu0 = lid && ST['bbmlu:' + lid];
      // owner 7 Dec: no source names; only what changed against the plan is said
      const note = [d.src !== 'bbm' ? "Yahoo's lineup is kept for this day." : '', outB.length ? `${esc(andL(outB.map(x => x.name)))} ${outB.length > 1 ? 'are' : 'is'} out on Yahoo: benched.` : '', (() => { const fl = (d.start || []).filter(x => x.fill).map(x => x.name); return fl.length ? `${esc(andL(fl))} ${fl.length > 1 ? 'take the free spots' : 'takes the free spot'}.` : ''; })(), fr > 0 && c.sit.length ? `${fr} spot${fr > 1 ? 's' : ''} still free: nobody on your bench fits ${fr > 1 ? 'them' : 'it'}.` : ''].filter(Boolean).join(' '); void lu0;
      if (note) h += `<div class="sub lnote">${note}</div>`;
      h += `<div class="lgh"><b>Start</b><span>${d.start.length} of ${slots} spots</span></div>` + d.start.map(x => { const s0 = c.start.find(z => z.name === x.name) || {};
        const tags = `${G.yNo(x.name) ? '<span class="chip lost" title="Yahoo shows no game for him this day">Yahoo: no game</span>' : ''}${injOf(x.name) ? `<span class="chip ${/^(O|OUT|D)/i.test(injOf(x.name)) ? 'lost' : 'toss-up'}"${injA(x.name)}>${esc(injWord(injOf(x.name)).replace(/^a /, ''))}</span>` : ''}${s0.moveIn && /^IL/.test(s0.now || '') ? '<span class="chip chase" title="He is on your injured list: see Back from injury for who to drop first">Off the injured list: drop someone first</span>' : s0.moveIn ? '<span class="chip safe">Move in</span>' : s0.locked && s0.now && /^(BN|IL)/.test(s0.now) ? '<span class="chip">Locked on bench</span>' : !s0.onY && act ? '<span class="chip chase">After pickup</span>' : ''}`;
        return `<div class="lrow">${lnm(x.name, x.slot || '–', x.opp || '')}${tags || '<span class="chip safe">Starting</span>'}</div>`; }).join('');
      // why a player with a game sits, when it isn't simply the bench
      const bw = x => x.bbm === 'out' ? 'Out' : x.bbm === 'unlisted' ? 'Not in the lineup' : '';
      if (c.sit.length) h += `<div class="lgh bnl"><b>Bench</b><span>has a game, sits</span></div>` + c.sit.map(x => `<div class="lrow sit">${lnm(x.name, 'BN', x.opp || '')}${x.doubt ? `<span class="chip toss-up" title="Yahoo lists him as ${esc(injWord(x.doubt))}: he only starts when no healthy player can take the spot">${esc(injWord(x.doubt))} on Yahoo</span>${bw(x) ? `<span class="chip">${bw(x)}</span>` : ''}` : x.yahooOnly ? '<span class="chip" title="Yahoo shows a game; Basketball Monster has no projection for him yet">No projection: sits</span>' : bw(x) ? `<span class="chip">${bw(x)}</span>` : ''}${x.moveOut ? '<span class="chip lost">Move to bench</span>' : x.locked && x.now && !/^(BN|IL)/.test(x.now) ? '<span class="chip">Locked in</span>' : !x.onY && act ? '<span class="chip chase">After pickup</span>' : ''}</div>`).join('')
      if (G.extra.length) { const free = slots - d.start.length; h += `<div class="lgh chkl"><b>Check</b><span>Yahoo shows a game the plan doesn't have</span></div>` + G.extra.map((r, i) => `<div class="lrow sit">${lnm(r.name, r.slot, (r.game || '').replace(/^\S+ \S+ /, ''))}${i < free ? '<span class="chip safe" title="A starting spot is empty this day">Spot free: start him</span>' : r._known ? '<span class="chip toss-up" title="Yahoo shows a game this day; Basketball Monster\'s schedule doesn\'t, so the plan left him out">No game in the plan: your call</span>' : '<span class="chip toss-up" title="Yahoo shows a game, but Basketball Monster has no projection for him yet, so the plan can\'t weigh him">No projection: your call</span>'}</div>`).join(''); }
      if (G.out.length || G.noGame.length || G.il.length) h += `<div class="lgh"><b>Not playing</b></div>` + G.out.map(x => `<div class="lrow dim">${lnm(x.name, 'BN', x.opp || '')}${x.gone ? '<span class="chip">Not on your roster</span>' : x.noGameY ? '<span class="chip">No game</span>' : `<span class="chip lost">${x.il ? 'Injured list' : x.injY ? 'Out on Yahoo (' + esc(x.injY) + ')' : 'Out'}</span>`}</div>`).join('')
        + G.noGame.map(n => `<div class="lrow dim">${lnm(n, 'BN', '')}<span class="chip">No game</span></div>`).join('')
        + G.il.map(n => `<div class="lrow dim">${lnm(n, 'IL', '')}</div>`).join('');
    }
    }
    h += `</div>`;
    // actions: the Set button stands on its own under the day chips (Stitch 2.1.0)
    let ac = '';
    const pl = ST['plan:' + lg]; const wd = pl ? weekDays(pl) : []; const pend = days.filter(x => x.open && needsChange(x, groups(x, chk[x.date]))).length;
    if (busy) ac += `<div class="setbar"><span class="sub">Setting lineups on Yahoo… ${W8.results.length} of ${(W8.days || []).length} days done${W8.tab ? ' (in a background Yahoo tab)' : ''}${W8.retry ? ' · second pass' : ''}</span></div>`;
    // what happened, day by day, for half an hour after a run
    if (W8 && W8.done && W8.results && W8.results.length && Date.now() - W8.id < 30 * 60e3) { const pending = new Set(days.filter(d => d.open && needsChange(d, groups(d, chk[d.date]))).map(d => d.date));
      const results = W8.results.map(r => r.ok && pending.has(r.date) ? Object.assign({}, r, { ok: false, msg: 'Lineup still needs attention' }) : r);
      const okN = results.filter(r => r.ok).length, expected = (W8.days || []).length || results.length;
      const complete = okN === expected && !W8.err;
      const needsReview = W8.results.filter(r => r.ok && pending.has(r.date)).length;
      const summary = complete ? `Done: all ${expected} days set on Yahoo and checked` :
        needsReview ? `${needsReview} day${needsReview === 1 ? ' still needs' : 's still need'} attention on Yahoo` :
          `${okN} of ${expected} days set on Yahoo`;
      ac += `<div class="setres ${complete ? 'good' : 'bad'}"><b>${summary}</b>${results.map(r => `<div class="srr"><i class="${r.ok ? 'plus' : 'minus'}">${r.ok ? '✓' : '✗'}</i>${esc(fmtD(r.date))}<span class="sub">${r.ok ? (r.changes ? r.changes + ' change' + (r.changes > 1 ? 's' : '') : 'already right') : esc(r.msg || 'failed')}</span></div>`).join('')}</div>`; }
    if (!busy) { if (due.length) ac += `<div class="setbar"><span class="sub">Make the pickup in step 1 first (or skip it), then set the lineups.</span></div>`;
      ac += `<button class="btn setweek" id="weekB" ${y && wd.length ? '' : 'disabled'}>Set lineups for the rest of the week${pend ? ` (${pend} day${pend > 1 ? 's' : ''} to change)` : ''}</button>`;
      if (d.open && games && c.changes) ac += `<button class="btn quiet" id="dayB">Only set ${esc(fmtD(d.date))}</button>`; }
    const auto = y ? autoNote(y.lid) : ''; if (auto && !DESK) ac += `<div class="sub">${esc(auto)}.</div>`;
    ac += `<div class="msg" id="wbmsg">${W8 && W8.err ? esc(W8.err) : wbNote ? esc(wbNote) : ''}</div>`;
    h = top + strip + `<div class="luact">${ac}</div>` + h;
    if (!DESK) h = luSheets(lg, MI, h);
    // the same week for the desktop's grid (desk.js): nothing worked out again there
    luLast = { auto, lg, days, slots, chk, groups, st: luSt, pend, busy, W8, due, later, t, msg: W8 && W8.err ? W8.err : wbNote, canSet: !!(y && wd.length) };
    return h;
  }
  // phone (redesign 2): every lineup row opens the player's sheet: ranks, injury details, his projections (the same table as Your players)
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  function pSheetSub(lg, M, id) { const p = M && M.P[id]; if (!p) return ''; const r = ranksOf(lg, M, id, 'ros');
    return [String(p.pos || '').replace(/[\s,\/]+/g, '/'), p.t, r.y ? 'Yahoo #' + r.y : '', r.b ? 'BBM #' + r.b : ''].filter(Boolean).join(' · '); }
  function pSheetBody(lg, M, id) { const p = M && M.P[id]; if (!p) return '<p class="sub">No Basketball Monster projection for him yet.</p>';
    let h = ''; if (p.inj) { const I = injInfo(lg, M, id); h += `<div class="injrows">${I.rows.filter(Boolean).map(r => `<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`; }
    h += statsTable(p, M.ctx.cats); const g = viewG(M, id); if (g != null) h += `<p class="sub">${g} games left projected.</p>`;
    const t = revText(revOf(lg, M, id)); if (t) h += `<p class="sub">${esc(t)}.</p>`; return h; }
  // the newest sync's Matchup Monster failure for this league (sync:<lid>.mmErr), shown where the week's numbers would be (loud failures)
  function mmErrOf(lg) { const y = yrFor(lg); const r = y && ST['sync:' + y.lid]; return r && !r.mmOk && r.mmErr ? r.mmErr : ''; }
  // the week shown is Matchup Monster's last good read because the newest one failed: say so above it (a failure notice, so the day is allowed)
  function mmOldOf(q, lg) { const b = q && q.bbm; if (!b || !b.ts || Date.now() - b.ts < 24 * 3600e3) return ''; const why = mmErrOf(lg);
    return `The newest read of this week from Basketball Monster's Matchup Monster didn't work${why ? ' (' + why + ')' : ''}. These are its numbers from ${fmtD(new Date(b.ts).toISOString().slice(0, 10))}; it tries again with every sync.`; }
  function luSheets(lg, M, h) { if (!M) return h; let i = 0;
    return h.replace(/<div class="lrow([^"]*)">(<span class="lnmw">[\s\S]*?)<\/div>/g, (a, cls, inner) => { const m = inner.match(/<b>([^<]*)<\/b>/); const name = m ? unesc(m[1]) : ''; const id = name && M.find(name); i++;
      if (!id) return a; return `<details class="shx-d lrw" data-k="lu${esc(id)}"><summary class="lrow${cls}" data-sht="${esc(name)}" data-shs="${esc(pSheetSub(lg, M, id))}">${inner}</summary><div class="ld">${pSheetBody(lg, M, id)}</div></details>`; }); }
  function weekDays(pl) { const t = usToday(); const il = (pl.moves || []).filter(x => x.type === 'il'); return pl.days.filter(d => d.date >= t && (d.start.length || d.bench.length || il.length)).map(d => ({ date: d.date, later: d.date > t, start: d.start, bench: d.bench, il: il.filter(x => x.date <= d.date).map(x => x.il) })); }
  // lineups for the rest of the week: through the Yahoo API when connected (no tab needed), else through an open Yahoo tab
  async function sendWeek(y, pl, onlyDate, retry) {
    // exactly the lineup the panel shows for each day (resolveDay already settled injuries, games and free spots against Yahoo):
    // what's sent is what's checked afterwards, so a day that took turns green
    const days = weekDays(pl).filter(d => !onlyDate || (Array.isArray(onlyDate) ? onlyDate.includes(d.date) : d.date === onlyDate));
    if (!days.length) { wbNote = 'Nothing left to set this week: every remaining day is already played or has no games.'; render(); return; } wbNote = ''; const id = Date.now();
    const W = { id, lid: y.lid, lg: pl.league, done: false, days: days.map(d => d.date), results: [], retry: !!retry };
    if (window.EVHOOK) window.EVHOOK('lineupSet', { lid: y.lid, id, days: days.map(d => Object.assign({}, d, { before: (actualFor(y.lid, d.date) || {}).rows || [] })) }); // Performance phase, measurement only
    await browser.storage.local.set({ yWeek: W, yCmd: { cmd: 'week', lid: y.lid, tid: y.tid, days, ts: id } });
    bgRun(y.lid, y.tid, id);
  }
  // lineups are saved by a Yahoo page (Yahoo only accepts them from its own site). If no Yahoo page picks the job up within
  // 2.5 s, the co-pilot opens your team page in a background tab, lets it do the job, and closes it afterwards
  function bgRun(lid, tid, id) {
    setTimeout(async () => { const c0 = (await browser.storage.local.get('yCmd')).yCmd; if (!c0 || c0.ts !== id || c0.done) return;
      let tab = null; try { const ow = window.DESKWIN ? await window.DESKWIN.other() : null; tab = await browser.tabs.create(Object.assign({ url: `https://basketball.fantasysports.yahoo.com/nba/${lid}/${tid}/team`, active: false }, ow ? { windowId: ow.id } : {})); } catch (e) {}
      if (tab) { const w = (await browser.storage.local.get('yWeek')).yWeek; if (w && w.id === id) await browser.storage.local.set({ yWeek: Object.assign({}, w, { tab: tab.id }) }); }
      const t0 = Date.now(); const iv = setInterval(async () => { const w = (await browser.storage.local.get('yWeek')).yWeek; const c1 = (await browser.storage.local.get('yCmd')).yCmd;
        const finished = w && w.id === id && w.done; const stuck = Date.now() - t0 > (c1 && c1.done ? 4 * 60e3 : 25e3);
        if (finished || stuck) { clearInterval(iv); if (tab) { try { await browser.tabs.remove(tab.id); } catch (e) {} }
          if (!finished && w && w.id === id) await browser.storage.local.set({ yWeek: Object.assign({}, w, { done: true, err: c1 && c1.done ? 'Yahoo stopped responding part-way. Press again to finish the remaining days.' : 'Couldn\'t reach your Yahoo team page (are you signed in to Yahoo?). Open your team page on Yahoo, then press again.' }) }); } }, 1000); }, 2500);
  }
  // a run that stops part-way (you moved to another Yahoo page, or the page reloaded) is picked up again after 20 seconds of
  // silence: the days already set are kept and the rest of the matchup is finished, up to three times
  async function resumeWeek() { const o = await browser.storage.local.get(['yWeek', 'yCmd']); const w = o.yWeek, c = o.yCmd;
    if (!w || w.done || !c || c.cmd !== 'week' || c.ts !== w.id || Date.now() - w.id > 15 * 60e3) return; if (Date.now() - (w.beat || w.id) < 20e3) return;
    if ((w.resumes || 0) >= 3) { await browser.storage.local.set({ yWeek: Object.assign({}, w, { done: true, err: 'Yahoo kept stopping part-way. Press again to finish the remaining days.' }) }); return; }
    await browser.storage.local.set({ yWeek: Object.assign({}, w, { beat: Date.now(), resumes: (w.resumes || 0) + 1 }), yCmd: Object.assign({}, c, { done: false, rs: Date.now() }) });
    bgRun(c.lid, c.tid, c.ts); }
  setInterval(() => { resumeWeek().catch(() => {}); }, 8e3);
  // after a run: re-read every day from Yahoo, and if a planned starter still isn't in a starting spot, run those days once more
  const afterDone = {};
  async function afterWeek(W) { if (!W || afterDone[W.id]) return; afterDone[W.id] = true; const lg = W.lg || (leaguesKnown().find(l => l.lid === W.lid) || {}).league; if (!lg) return;
    try { await refreshLineups(lg, W.days || [], true); } catch (e) {} DV++; render();
    const pl = ST['plan:' + lg], y = yrFor(lg); if (!pl || !y || W.retry) return; const isS = r => r.slot !== 'BN' && !/^IL/.test(r.slot);
    const left = (W.days || []).filter(date => { const pd = pl.days.find(x => x.date === date), a = actualFor(y.lid, date); if (!pd || !a) return false;
      const f = n => NAMES.pick(a.rows, n); return pd.start.some(n => { const r = f(n); return r && !r.locked && r.hasGame && !isS(r); }); });
    if (left.length) sendWeek(y, pl, left, true); }
  // ---------- sync ----------
  let syncing = false; const planFrom = {}, planNow = {};
  function syncTick() { const sb = $('syncNow'); if (!sb) return; sb.dataset.tick = 1; sb.classList.remove('busy', 'err'); sb.classList.add('done');
    clearTimeout(window.__tickT); window.__tickT = setTimeout(() => { delete sb.dataset.tick; sb.classList.remove('done'); syncBar(); }, 1600); }
  function syncPop(on) { const p = $('syncbar'), b = $('syncNow'); if (!DESK || !p || !b) return; p.hidden = !on; b.setAttribute('aria-expanded', String(!!on)); }
  function syncBar() {
    const lg = league(); const y = leaguesKnown().find(l => l.league === lg); const st = y && ST['sync:' + y.lid]; const lk = ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3;
    const P = ST.syncProgress && Date.now() - ST.syncProgress.ts < 3 * 60e3 ? ST.syncProgress : null, pr = P && !P.deep ? P.msg : '';
    // the slow lists after the quick part (21 Dec): what is being read, how far, and about how long is left; the Sync button has already finished
    const dms = P && P.deep ? P.left - (Date.now() - P.ts) : 0, deepTxt = P && P.deep ? 'Updating ' + P.msg + (P.left == null ? '' : dms > 90e3 ? ' · about ' + Math.ceil(dms / 60e3) + ' min left' : ' · about a minute left') : '';
    const good = y ? (lastGood(y.lid) || (st && st.ok ? st.ts : 0)) : 0;
    // one status line: what's happening, or the most important thing that's late (amber: it fixes itself; details in Settings)
    const H = healthNow[lg] || { iss: [] }; const top = H.iss.find(i => i[0] === 'bad') || H.iss.find(i => i[0] === 'warn') || H.iss[0];
    const left = syncing || lk ? `<span>${esc(pr ? 'Syncing ' + pr + '…' : 'Syncing…')}</span>` : deepTxt ? `<span class="deepsync">${esc(deepTxt)}</span>` : top ? `<button class="stl" id="healthB" title="${esc(H.iss.map(i => i[1]).join('\n'))}"><i class="dot ${top[0] === 'bad' ? 'd-warn' : ''}"></i>${esc(top[1])}${H.iss.length > 1 ? ` <span class="muted">+${H.iss.length - 1}</span>` : ''}</button>` : `<span>${good ? 'Updated ' + ago(good) : 'Not synced yet'}</span>`;
    const deep = !(syncing || lk) && !!deepTxt; $('syncbar').innerHTML = left + (DESK && (deep || top) && !(syncing || lk) ? '<button id="syncAgain" type="button" class="x-bt">Sync now</button>' : '');
    // the sync button sits in the top bar: just the arrows (spinning while a sync runs), a green tick for a moment when one finishes
    // (8.2.0) arrows round a basketball: orange and spinning while a sync runs, red after a failed sync, green otherwise
    const sb = $('syncNow'); const run = !!(syncing || lk), err = !run && !!(st && st.err); sb.classList.toggle('busy', run); sb.classList.toggle('err', err); sb.disabled = !DESK && syncing; if (!sb.innerHTML) sb.innerHTML = ICON.sync;
    sb.title = run ? 'Syncing…' : err ? 'The last sync failed: tap to sync again' : DESK && deep ? 'Updating the longer lists: tap for progress' : 'Synced: tap to sync now'; sb.setAttribute('aria-label', sb.title);
    { const hb = $('healthB'); if (hb) hb.onclick = () => { syncPop(false); showSettings(true, 'diag'); }; }
    // desktop (owner, 2 Jan): the words sit in a small pop-up under the icon, not in the bar. A press opens it, and starts a sync when nothing is running or late; an orange dot says something is late
    if (DESK) { const late = !run && !deep && !err && !!top; sb.classList.toggle('deep', deep); sb.classList.toggle('late', late); if (late) { sb.title = 'Something is late: tap to see what'; sb.setAttribute('aria-label', sb.title); } const again = $('syncAgain'); if (again) again.onclick = () => runSync(true); }
    sb.onclick = !DESK ? () => runSync(true) : () => { const open = $('syncbar').hidden; syncPop(open); if (open && !run && !deep && !top) runSync(true); };
    // phone (owner, 14 Dec): the top bar's orb is the league's home (Season → League); syncing is the pull down from the top of the page,
    // which still presses this hidden sync button, so its state and the "Syncing…" line work as before
    if (!DESK) { sb.style.display = 'none'; let hb = $('lgHome');
      if (!hb) { hb = document.createElement('button'); hb.id = 'lgHome'; hb.className = 'orb glass'; hb.title = 'League'; hb.setAttribute('aria-label', 'League: matchups and moves'); hb.innerHTML = svgI('home', 22); sb.after(hb);
        hb.onclick = () => { window.STAB = 'league'; (window.STABS = window.STABS || {}).season = 'league'; uiTab = 'season'; render(); window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }); }; }
      hb.classList.toggle('on', uiTab === 'season' && window.STAB === 'league'); }
  }
  // syncs run in the background only (never two at once); the panel asks for one and follows its progress
  async function runSync(force, now) {
    if (syncing) return; syncing = !!force; if (force) syncBar();
    let asked = false; try { const r = await browser.runtime.sendMessage({ target: 'bg', cmd: force ? 'syncNow' : 'syncDue', now: !!now }); asked = !!(r && r.ok); } catch (e) {}
    if (!asked && window.SYNC) { syncing = true; syncBar(); try { await window.SYNC.auto(force, m => { ST.syncProgress = m && typeof m === 'object' ? Object.assign({ ts: Date.now() }, m) : m ? { msg: m, ts: Date.now() } : null; syncBar(); }, { by: 'panel', lightMin: 15, now: !!now }); } catch (e) { console.error(e); } }
    else if (force) { const t0 = Date.now(); await new Promise(z => { const iv = setInterval(() => { const lk = ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3; if ((!lk && Date.now() - t0 > 4000) || Date.now() - t0 > 8 * 60e3) { clearInterval(iv); z(); } }, 1000); }); }
    syncing = false; ST = await browser.storage.local.get(null); DV++; render(); if (force) { const L = lineupTodo(planNow[league()], yrFor(league())); toast(L.length ? `Synced. Your lineup isn't set on Yahoo yet for ${L.map(x => fmtD(x.date).split(',')[0]).join(', ')}: press Set lineups on Roster` : 'Synced with Yahoo and Basketball Monster', L.length ? 'bad' : 'ok'); syncTick(); }
  }
  function render() {
    if (!started && Object.keys(ST).length) { started = true; const p0 = uiPrefs().start; if (DESK && uiTab === 'week' && ['lgpage', 'team', 'players'].includes(p0)) uiTab = p0; }
    const ls = leaguesKnown(); const lg = league();
    const yoL = yahooOn(); // the other league gets a dot when it's the one on your Yahoo screen (the panel doesn't switch by itself)
    // league menu (owner, 7 Dec): the button reads "Select league"; the list ticks the one you're on
    const tick = '<svg class="lgtick" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const lgT = ls.map(l => `<button class="lgopt${l.league === lg ? ' on' : ''}" role="option" aria-selected="${l.league === lg}" data-lg="${esc(l.league)}"><span>${esc(l.league)}${yoL && yoL.league === l.league && l.league !== lg ? '<small>On Yahoo now</small>' : ''}</span>${l.league === lg ? tick : '<i class="lgtick"></i>'}</button>`).join('');
    // only redrawn when it changes: rebuilding it on every redraw made the league tabs flicker (owner, 25 Nov)
    if (lgT !== window.__lgT) { window.__lgT = lgT; const menu = $('lgMenu'), btn = $('lgBtn'); menu.innerHTML = lgT; $('lgWrap').hidden = !ls.length;
      const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
      btn.onclick = e => { e.stopPropagation(); const open = menu.hidden; menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { const on = menu.querySelector('.on') || menu.querySelector('.lgopt'); if (on) on.focus(); } };
      menu.querySelectorAll('[data-lg]').forEach(o => o.onclick = () => { close(); if (o.dataset.lg === league()) return; ST.activeLeague = o.dataset.lg; browser.storage.local.set({ activeLeague: o.dataset.lg }); render(); });
      if (!window.__lgClose) { window.__lgClose = true; document.addEventListener('click', e => { if (!e.target.closest('#lgWrap')) { const m = $('lgMenu'); if (m && !m.hidden) { m.hidden = true; $('lgBtn').setAttribute('aria-expanded', 'false'); } } });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = $('lgMenu'); if (m && !m.hidden) { m.hidden = true; $('lgBtn').setAttribute('aria-expanded', 'false'); $('lgBtn').focus(); } } }); } }
    syncBar();
    // no leagues yet: the background finds them on Yahoo by itself (your teams are in Yahoo's top bar); only a Yahoo sign-in needs you
    if (!ls.length) { const found = Object.keys(ST.ymine || {}).length; const busy = syncing || (ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3);
      const say0 = found ? 'Found ' + found + (found === 1 ? ' league' : ' leagues') + ' on Yahoo. The first sync downloads a lot from Basketball Monster and takes a couple of minutes.' : 'This happens by itself. If it takes more than a minute, open any Yahoo Fantasy page in a tab and it picks your leagues up from there.';
      paint($('out'), authHtml() + (DESK && window.DESKUI ? window.DESKUI.first(found || busy ? 'Setting up your leagues…' : 'Finding your Yahoo leagues…', say0) : `<div class="card"><b>${found || busy ? 'Setting up your leagues…' : 'Finding your Yahoo leagues…'}</b><div class="sub" style="margin-top:8px">${say0}</div></div>`) + `${setPane('', `<div class="card sets">${bbmAuthHtml()}</div>`)}`); wireConn();
      if (!busy && Date.now() - (window.__findTs || 0) > 60e3) { window.__findTs = Date.now(); runSync(true); } return; }
    try { renderB(); } catch (e) { $('out').innerHTML = '<div class="card">Something went wrong: ' + esc(e.message) + '</div>'; console.error(e); }
  }
  // what the desktop dashboard reads: the same functions the panel uses, never a copy of them
  window.SIXTH = { syncPop, gameLog, nextGames, mmWeeks, weekFit, weekPicks, pairTest, testPair, plainFor, pairBusy: () => pairBusy, puntRoster, puntSum, PUNT_NOTE, sv2, injInfo, injA, ranksOf, rankHead, leagueRules, TM_STALE, catBoard, catTable, buildLine, buildCost, BUILD_NOTE, wlt, get ST() { return ST; }, exactResult, bbmBoard, teamLeft, teamGames, DESK, esc, fmtD, of99, usToday, sur, teamN, slotN, oppW, ago, injWord, league, leaguesKnown, S, saveS, render, toast, runSync,
    curTab, setTab: t => { if (uiTab === t) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } uiTab = t; render(); window.scrollTo(0, 0); }, navAlert: () => navAlert,
    yLink, injFor, briefItems, tmDeals, finderDeals, finderNote, boardFor, faFor, revOf, revText, HZ, TPZ, tpzOf, tmFor, tpzSwitch, pickFacts, factsLine, rangeOf, STARTS_NOTE, dropOrder, rosterCheck, modelFor, yrFor, actualFor, dayCheck, seasonState, bbmView, nextOf, mmWeek, gamesLeft, lastGood, standProj, lu: () => luLast, ct: () => ct, anaOn, strategyState, readsFor, bar99: lg => bar99(lg), pick99: lg => pick99(lg), themMin: lg => themMin(lg), fairMin: lg => fairMin(lg), bestBuilds, puntFor: lg => puntFor(lg), hzOf: lg => hzOf(lg), paTab: () => paTab, setPa: t => { paTab = t; if (uiTab === 'players') render(); else window.SIXTH.setTab('players'); } };
  $('toDraft').onclick = () => { if (DESK) { window.SIXTH.setTab('week'); return; } location.href = 'home.html'; };
  $('setBtn').onclick = () => { if (!$('setPane')) { setOpen = true; render(); showSettings(true); return; } showSettings(!setOpen); };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#setClose')) showSettings(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && setOpen) showSettings(false); });
  if (DESK) document.addEventListener('mousedown', e => { if (setOpen && e.target.closest && !e.target.closest('#setPane, #setBtn, #toast')) showSettings(false); });
  // trade finder buttons can live in any card (including the live page card)
  // player list: tap a row to show or hide its category pills
  $('out').addEventListener('click', e => { const r = e.target.closest && e.target.closest('tr[data-plr]'); if (!r) return; const id = r.dataset.plr; const S = globalThis.__plOpen || (globalThis.__plOpen = new Set());
    const d = r.parentElement.querySelector('tr[data-pld="' + CSS.escape(id) + '"]'); const on = !S.has(id); if (on) S.add(id); else S.delete(id);
    r.classList.toggle('open', on); const c = r.querySelector('.caret'); if (c) c.textContent = on ? '▾' : '▸'; if (d) d.hidden = !on; });
  // opening never starts a sync: the background keeps everything current (bg.js), so the page shows the last copy straight away
  // phone page: coming back to it re-reads the PC's newest copy (tools/phone/shim.js)
  window.addEventListener('phone-refresh', () => browser.storage.local.get(null).then(all => { ST = all; DV++; render(); }));
  browser.storage.local.get(null).then(all => { ST = all; DV++; render(); if (leaguesKnown().some(l => !ST['bbmfa:' + l.lid])) runSync(false, true); });
  setInterval(() => runSync(false), 5 * 60e3);
  setInterval(() => { if (window.__pendR && !(ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3)) { window.__pendR = false; render(); } }, 20e3);
  // the panel also checks injury news while it's open (the background does it when it's closed)
  if (browser.notifications && browser.notifications.create) window.NOTIFY = async (id, title, message) => (window.SYNC && !await window.SYNC.notifyOk(id)) ? null : browser.notifications.create(id, { type: 'basic', iconUrl: 'icons/icon-128.png', title, message });
  setInterval(() => { if (window.SYNC && window.SYNC.newsCheck) window.SYNC.newsCheck().catch(() => {}); }, 15 * 60e3);
  browser.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return; let re = false;
    // the panel's own settings saves come back here: when nothing changed they don't redraw the page again (that loop made the
    // header flicker a few times after every tab tap, owner 25 Nov)
    Object.keys(ch).forEach(k => { if (/^sset:/.test(k) && JSON.stringify(ST[k]) === JSON.stringify(ch[k].newValue)) delete ch[k]; }); if (!Object.keys(ch).length) return;
    // you've just left a Yahoo add/drop page (a pickup made or cancelled): read your roster now, so the plan and the day markers follow
    if (ch.ypage) { const a = ch.ypage.newValue, b = ch.ypage.oldValue; if (b && b.kind === 'add' && (!a || a.url !== b.url)) { const l = leaguesKnown().find(x => String(x.lid) === String(b.lid)); if (l) setTimeout(() => rosterNow(l.league, 'after add/drop'), 1500); } }
    if (ch.ydate && ch.ydate.newValue) { ST.ydate = ch.ydate.newValue; if (Object.keys(ch).length === 1) { render(); return; } }
    let data = false;
    Object.entries(ch).forEach(([k, v]) => { ST[k] = v.newValue; if (!/^(perfrep|perfRemind|pcchecks|yMove|ymoves:|trseen:|ydate|syncProgress|syncLock|yWeek|yCmd|yLock|yRun|lurun:|plan:|selfcheck:|nextDue|diag|selftest|bxTrace:|bbmnewsTrace|keepTs|tidyTs)/.test(k)) { DV++; data = true; }
      if (k === 'yWeek') { re = true; const w = v.newValue; if (w && w.done && !(v.oldValue && v.oldValue.done && v.oldValue.id === w.id)) setTimeout(() => afterWeek(w), 300); } if (k === 'syncLock' || k === 'syncProgress') syncBar(); if (k === 'syncLock' && v.oldValue && !v.newValue && !syncing) syncTick(); if (k === 'health' || k === 'bbmAuth') re = true; if (/^(ymine$|leagueList$|mm:|mmw:|yr:|mmLast|tx:|ysetp:|bbmnews$|ylu:|ylive:|ystand:|lgweek:|ysched:|ytrend:|ytrendMy:|autolu:|bbmstand:|bbmfa:|bbmtm2?:|yavail:|alerts$|bx:|sset:|yoffers:|offlog:|ynotes:|ypage$)/.test(k)) re = true; });
    // while the background sync is writing, the panel waits and redraws once when it finishes (not after every write)
    const bgSync = syncing || (ST.syncLock && Date.now() - ST.syncLock.ts < 4 * 60e3); const urgent = Object.keys(ch).some(k => /^(yWeek|health|ypage|yavail:|yoffers:|ylu:|sset:|bbmAuth)/.test(k));
    if (data && bgSync && !urgent) { if (Date.now() - (window.__lastR || 0) > 20e3) window.__lastR = Date.now(); else { window.__pendR = true; re = false; } }
    if (('syncLock' in ch || 'syncProgress' in ch) && !ST.syncLock && !syncing && window.__pendR) { window.__pendR = false; re = true; }
    Object.entries(ch).forEach(([k, v]) => { const y = v.newValue; if (!k.startsWith('yr:') || !y || !y.date || y.src !== 'page') return; const key = 'ylu:' + y.lid; const cur = Object.assign({}, ST[key] || {}); cur[y.date] = { ts: Date.now(), rows: y.rows.map(luRow), empty: y.empty || [] }; ST[key] = cur; browser.storage.local.set({ [key]: cur }); });
    // a roster change seen on a Yahoo page (e.g. a pickup) re-syncs straight away
    Object.entries(ch).forEach(([k, v]) => { if (!k.startsWith('yr:') || !v.newValue || v.newValue.src !== 'page') return; const a = (v.oldValue && v.oldValue.rows || []).map(r => r.name).sort().join('|'), b = v.newValue.rows.map(r => r.name).sort().join('|'); if (a && a !== b) { clearTimeout(window.__rs); window.__rs = setTimeout(() => runSync(true), 4000); } });
    // never redraw under you while you're typing in a box (e.g. a password); wait until you're done
    const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('out').contains(a); };
    if (re) { clearTimeout(window.__rr); const tryR = () => { if (typing()) { window.__rr = setTimeout(tryR, 1500); return; } render(); }; window.__rr = setTimeout(tryR, 150); }
    else if (ch.ypage || Object.keys(ch).some(k => k.startsWith('bx:'))) { clearTimeout(window.__rc); window.__rc = setTimeout(() => { const a = ch.ypage && ch.ypage.newValue, b = ch.ypage && ch.ypage.oldValue; if (a && (!b || a.lid !== b.lid || a.kind !== b.kind || a.url !== b.url)) render(); else updateCtx(); }, 120); }
  });
})();
