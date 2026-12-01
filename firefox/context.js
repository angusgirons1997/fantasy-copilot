// Page-aware cards: reads what you're doing on Yahoo (trade, add/drop, player lists) and answers it from live BBM projections.
(function (root) {
  const H = root.H2H;
  const BBMX = root.BBMX || (typeof module !== 'undefined' && require('./bbmx.js'));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NM = root.NAMES || require('./names.js'); const nk = NM.key, tc = NM.team; // one name rule for every page (names.js)
  const sur = n => { const w = String(n).split(' ').filter(x => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(x)); return w[w.length - 1] || n; };

  const gw = n => n == null ? '' : n === 1 ? '1 game this week' : n + ' games this week';
  const tn = c => ((root.STRAT && root.STRAT.TEAMN) || {})[String(c || '').trim().toUpperCase()] || c || '';
  const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min old' : Math.round(m / 60) + ' h old'; };
  // a league's categories: the ones Matchup Monster shows for it, else the value columns Basketball Monster keeps for it
  const CATORDER = ['p', '3', 'r', 'a', 's', 'b', 'fg%', 'ft%', '2d', 'fg', 'ft', 'to'];
  const addDay = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);

  function playoffSchedule(rows, by, rounds, slotCount) {
    if (!by || !rounds.length || !(slotCount > 0) || !rows.length) return null;
    const nba = new Map(Object.entries(by).map(([team, days]) => [tc(team), new Set(days)]));
    const active = rows.filter(r => !/^IL/.test(r.slot));
    if (!active.length) return null;
    const known = active.filter(r => nba.has(tc(r.team)));
    if (!known.length) return null;
    const weeks = rounds.map(round => {
      const games = known.map(r => ({ name: r.name, days: [...nba.get(tc(r.team))].filter(d => d >= round.start && d <= round.end) }));
      const daily = new Map();
      games.forEach(r => r.days.forEach(day => daily.set(day, (daily.get(day) || 0) + 1)));
      return { ...round, games: games.reduce((n, r) => n + r.days.length, 0),
        busy: [...daily].filter(([, count]) => count > slotCount).sort(([a], [b]) => a.localeCompare(b)) };
    });
    if (!weeks.some(w => w.games)) return null;
    return { weeks, slotCount, missing: active.length - known.length };
  }
  // ---- the data model for one league: players (all views), name lookup, teams, free agents ----
  function model(ST, lid, o) {
    const bx = ST['bx:' + lid]; if (!bx || !bx.views || !(bx.views.ros || bx.views.rest)) return null;
    const V = bx.views; const past = BBMX.historyPeriods(bx); const P = {}; const byName = {};
    new Set(Object.keys(V.rest || {}).concat(Object.keys(V.ros || {}))).forEach(id => { const b = (V.rest || {})[id] || {}, r = (V.ros || {})[id] || {};
      // rest of season: BBM's totals file (games left to your league's final week) with the value from the Remaining Season view
      const tot = bx.tot && bx.tot[id]; const rv = (V.ros && V.ros[id]) || (V.rest && V.rest[id]);
      const ros = tot ? { g: tot.g, m: tot.m || (rv ? rv.m : null), lv: rv ? rv.lv : 0, st: tot.st, cv: rv ? rv.cv : null } : (V.ros && V.ros[id]);
      const p = { id, n: b.n || r.n, t: tc(b.t || r.t), pos: b.pos || r.pos, inj: b.inj || r.inj, notes: (b.notes || []).concat(r.notes || []), rank: r.rank || b.rank, rest: V.rest && V.rest[id], next: V.next && V.next[id], ros, po: V.po && V.po[id], poProjection: V.po && V.po[id], form: past.form && past.form[id], season: past.season && past.season[id] };
      if (!p.n) return; P[id] = p; (byName[nk(p.n)] = byName[nk(p.n)] || []).push(id); });
    // the name rule in names.js (Cameron/Cam Johnson, Moe/Moritz Wagner…); two players with one name: the one on his team
    const find = (n, t) => { const c = byName[nk(n)] || [];
      if (c.length > 1) return c.find(id => P[id].t === tc(t)) || c[0]; return c[0] || NM.pick(Object.keys(P), n, t, id => P[id].n, id => P[id].t); };
    const yidmap = Object.assign({}, ST.yidmap || {});
    const ofYid = (yid, info) => { if (yidmap[yid] && P[yidmap[yid]]) return yidmap[yid]; const id = info ? find(info.n, info.t) : null; if (id) yidmap[yid] = id; return id; };
    const y = o.yr; const lg = ST['lgscan:' + lid];
    const teams = (lg && lg.teams || []).map(t => ({ tid: String(t.tid), name: t.name, ids: t.players.map(n => find(n)).filter(Boolean) })).filter(t => t.ids.length >= 5);
    if (y && y.rows && y.rows.length) { const mine = y.rows.map(r => find(r.name, r.team)).filter(Boolean); const t = teams.find(t => t.tid === String(y.tid)); if (t) t.ids = mine; else teams.push({ tid: String(y.tid), name: y.teamName, ids: mine }); }
    const taken = new Set(); teams.forEach(t => t.ids.forEach(id => taken.add(id)));
    // your players in injured-list spots: dropping one frees no roster spot, so they're never offered as a pickup's drop
    const ilIds = new Set(y && y.rows ? y.rows.filter(r => /^IL/.test(r.slot || '')).map(r => find(r.name, r.team)).filter(Boolean) : []);
    const fas = Object.keys(P).filter(id => !taken.has(id) && P[id].ros && P[id].ros.g > 0 && !/out for season/i.test(P[id].inj || ''));
    const today = o.today; const wkEnd = (y && y.weekEnd) || o.weekEnd || addDay(today, 6 - ((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7));
    const seasonEnd = (o.rules && o.rules.playoffs && o.rules.playoffs.end) || addDay(today, 150);
    const cvKeys = (() => { const v = V.ros || V.rest || {}; const k = new Set(); Object.values(v).slice(0, 50).forEach(r => Object.keys((r && r.cv) || {}).forEach(c => { if (r.cv[c] != null) k.add(c); })); return CATORDER.filter(c => k.has(c)); })();
    const cats = (o.cats && o.cats.length ? o.cats : cvKeys.length >= 5 ? cvKeys : ['p', '3', 'r', 'a', 's', 'b', 'fg%', 'ft%', 'to']);
    const slots = y && y.rows ? Math.max(8, y.rows.filter(r => r.slot !== 'BN' && !/^IL/.test(r.slot)).length) : 10;
    // playoffs: all three playoff weeks on the real NBA schedule (BBM's own view covers only the first)
    const PO = o.rules && o.rules.playoffs; const SCH = (ST.nbasched && ST.nbasched.by) || (globalThis.NBA_SCHED && globalThis.NBA_SCHED.by); let poDays = 7, has3 = false;
    if (PO && SCH) { const key = t => t === 'NOP' ? 'NOR' : t === 'PHX' ? 'PHO' : t; poDays = daysBetween(PO.start, PO.end) + 1;
      Object.values(P).forEach(p => { const L0 = SCH[key(p.t)] || SCH[p.t]; if (!L0 || !p.ros) return; const g = L0.filter(d => d >= PO.start && d <= PO.end).length; p.po = { g, lv: p.ros.lv, st: p.ros.st }; has3 = true; }); }

    const ctx = { obj: o.obj === 'cats' ? 'cats' : 'win', P, cats, slots, days: { rest: Math.max(1, daysBetween(today, wkEnd) + 1), next: 7, ros: Math.max(7, daysBetween(today, seasonEnd) + 1), po: has3 ? poDays : 7 }, ddRate: bx.dd || {}, has: { rest: !!V.rest, ros: !!V.ros, po: has3 || !!V.po, next: !!V.next } };
    // rest of season: the opponents actually left on your schedule
    const sched = y && y.weeks ? y.weeks.filter(w => w.start > wkEnd && (!PO || w.start < PO.start) && w.oppTid).map(w => String(w.oppTid)) : [];
    // without the API: the opponents left on your schedule come from Yahoo's league page (read once and kept)
    if (!sched.length && y) schedOf(ST, lid, y).forEach(r => sched.push(r.opp));
    const L = { me: y ? String(y.tid) : null, teams, oppNow: y && y.oppTid ? String(y.oppTid) : null, fas, sched: sched.filter(t => teams.some(x => x.tid === t)) };
    // how much playoffs count: their share of the weeks left
    const stand = ST['ystand:' + lid], sp = ST['ysetp:' + lid] || {}; const ys = { numPlayoffTeams: sp.poTeams || null, playoffStartWeek: (sp.poWeeks || [])[0] || null }; let standing = null;
    if (stand && stand.teams && y) { const me = stand.teams.find(t => String(t.tid) === String(y.tid)); const nPO = (ys && ys.numPlayoffTeams) || Math.round(stand.teams.length / 2); const poWeek = (ys && ys.playoffStartWeek) || 18;
      const phase = Math.max(0, Math.min(1, ((stand.week || 1) - 1) / Math.max(1, poWeek - 1))); const rank = me ? me.rank : null;
      const secure = rank && phase > 0.3 && rank <= nPO - 2, bubble = rank && phase > 0.3 && Math.abs(rank - nPO) <= 1;
      // playoff weeks count by their share of the weeks left (3 playoff weeks against the regular-season weeks still to play)
      const regLeft = Math.max(0, poWeek - (stand.week || 1)); const wpo = 3 / (regLeft + 3);
      standing = { rank, of: stand.teams.length, nPO, phase, wpo, secure, bubble, rec: me ? me.w + '-' + me.l + (me.t ? '-' + me.t : '') : '' }; ctx.wpo = wpo; }
    else ctx.wpo = 0.2;
    // your punt, set in the co-pilot's Settings (Basketball Monster's own punt settings are only offered as a one-off copy)
    ctx.punt = Array.isArray(o.punt) && o.punt.filter(c => cats.includes(c)).length ? o.punt.filter(c => cats.includes(c)) : null;
    ctx.puntBbm = bx.punt && !bx.punt.unsure && bx.punt.cats ? bx.punt.cats.filter(c => cats.includes(c)) : null;
    // self-correction: how sure the model should be, learned from past weeks' forecasts against Yahoo's final results
    // Observed player activity across Yahoo leagues.
    const TR = (ST['ytrend:' + lid] || {}).players || {}; const trByName = {}; Object.entries(TR).forEach(([n, v]) => trByName[nk(n)] = v); const trend = n => trByName[nk(n)] || null;
    // one of the 10 most-added free agents on Yahoo today (net adds across all Yahoo leagues), or the API's ownership jump
    const hot = n => { const t = trend(n); if (!t) return ''; if (t.hot) return 'most added on Yahoo today (+' + t.net.toLocaleString('en-US') + ')'; if (t.delta >= 5) return 'rising: +' + Math.round(t.delta) + '% rostered on Yahoo'; return ''; };
    const com = (n, t) => (bx.com || {})[nk(n) + '|' + tc(t)] || (bx.com || {})[nk(n) + '|' + String(t || '').toUpperCase()] || Object.entries(bx.com || {}).find(([k]) => k.split('|')[0] === nk(n)) && Object.entries(bx.com || {}).find(([k]) => k.split('|')[0] === nk(n))[1] || null;
    // Yahoo's ranking for every rostered player (from the team pages), for judging what other managers will accept
    const yrk = {}; ((lg && lg.rk === 'current' && lg.teams) || []).forEach(t => Object.entries(t.ranks || {}).forEach(([n, r]) => { const id = find(n); if (id) yrk[id] = r; }));
    // Yahoo player ids: from the league's team pages, then anything seen on Yahoo pages (players you've looked at, trends)
    const yidOf = {}; ((lg && lg.teams) || []).forEach(t => Object.entries(t.yids || {}).forEach(([n, y]) => { const id = find(n); if (id) yidOf[id] = y; }));
    Object.entries(yidmap).forEach(([y, id]) => { if (!yidOf[id]) yidOf[id] = y; }); Object.entries((ST['ytrend:' + lid] || {}).players || {}).forEach(([n, v]) => { const id = v.yid && find(n); if (id && !yidOf[id]) yidOf[id] = v.yid; });
    return { ilIds, historyWarning: past.warning, yid: id => yidOf[id] || null, yrank: id => yrk[id] || null, prof: profiles(ST, lid, cats), bx, P, ctx, L, standing, trend, hot, find, ofYid, yidmap, com, teamName: tid => (teams.find(t => t.tid === String(tid)) || {}).name || ('team ' + tid) };
  }
  // ---- the league so far, from Yahoo's final matchup results (raw results only: they don't feed the recommendations) ----
  const curWeek = (ST, lid, y) => (ST['ylive:' + lid] || {}).week || (y && y.src !== 'page' ? y.week : null) || null;
  // your remaining regular-season opponents, week by week
  function schedOf(ST, lid, y, all) { const S = ST['ysched:' + lid]; const w0 = curWeek(ST, lid, y); if (!S || !S.weeks || !w0 || !y) return []; const me = String(y.tid);
    const ws = [...new Set(Object.keys(S.weeks).concat(Object.keys(S.mine || {})))].map(Number);
    return ws.filter(w => all ? w >= w0 : w > w0).sort((a, b) => a - b).map(w => { const pr = (S.weeks[w] || []).find(p => p.map(String).includes(me)); if (pr) return { week: w, opp: String(pr[0]) === me ? String(pr[1]) : String(pr[0]) };
      return S.mine && S.mine[w] ? { week: w, opp: String(S.mine[w]) } : null; }).filter(Boolean); }
  const VAL = (st, c) => c === 'fg%' ? (st.fga ? st.fg / st.fga : st['fg%']) : c === 'ft%' ? (st.fta ? st.ft / st.fta : st['ft%']) : st[c];
  // every team: categories won, lost and tied in each category across the finished weeks
  function profiles(ST, lid, cats) {
    const wk = Object.keys(ST).filter(k => k.startsWith('lgweek:' + lid + ':') && ST[k] && ST[k].teams).map(k => ST[k]).sort((a, b) => a.week - b.week); if (!wk.length) return null; const T = {};
    wk.forEach(W => Object.entries(W.teams).forEach(([tid, x]) => { const o = W.teams[x.opp]; if (!o || !x.st || !o.st) return;
      const t = T[tid] = T[tid] || { tid, name: x.name, weeks: 0, w: 0, l: 0, t: 0, cat: {} }; t.weeks++; t.name = x.name || t.name;
      cats.forEach(c => { const a = VAL(x.st, c), b = VAL(o.st, c); if (a == null || b == null || isNaN(a) || isNaN(b)) return; const k = t.cat[c] = t.cat[c] || { w: 0, l: 0, t: 0, n: 0, sum: 0 }; k.n++; k.sum += a;
        if (a === b) { k.t++; t.t++; } else if (c === 'to' ? a < b : a > b) { k.w++; t.w++; } else { k.l++; t.l++; } }); }));
    return { weeks: wk.map(w => w.week), teams: T };
  }
  // freshness line + what needs fetching before a verdict can be trusted
  function freshness(bx, need) { const ts = bx && bx.ts || {}; const ages = need.map(k => ts[k] ? Date.now() - ts[k] : Infinity); const worst = Math.max(...ages); return { worst, line: isFinite(worst) ? "BBM data " + ago(Date.now() - worst) : "BBM data not loaded" }; }

  function periodEvidence(M, id) {
    const player = M.P[id];
    if (!player) return '';
    const snapshots = [['form', 'Last two weeks · results', player.form],
      ['season', 'Season so far · results', player.season], ['next', 'Next week · projection', player.next],
      ['po', 'Playoffs Week 1 · projection', player.poProjection]];
    const notesSeen = new Set();
    const rows = snapshots.map(([key, label, period]) => {
      if (!period) return '';
      const forecast = key === 'next' || key === 'po';
      const details = [];
      if (Number.isFinite(period.g)) details.push(period.g + (period.g === 1 ? ' game' : ' games'));
      if (Number.isFinite(period.m)) details.push(period.m.toFixed(1) + ' min/game');
      if (period.role) details.push(period.role);
      if (period.status) details.push(period.status);
      if (forecast && period.opp) details.push(period.opp);
      const cats = M.ctx.cats.filter(c => Number.isFinite((period.cv || {})[c]));
      const values = cats.map(c => ((H && H.LBL[c]) || c) + ' ' + (period.cv[c] > 0 ? '+' : '') + period.cv[c].toFixed(2));
      const notes = (period.notes || []).filter(note => {
        const signature = [note.by, note.tag, note.tagNote, note.text].join('|');
        if (notesSeen.has(signature)) return false;
        notesSeen.add(signature); return true;
      }).map(note => '<div class="sub"><b>' + esc(note.by || 'Analyst') + '</b> ' + esc([note.tag, note.tagNote, note.text].filter(Boolean).join(' · ')) + '</div>').join('');
      if (!details.length && !values.length && !notes) return '';
      const at = M.bx && M.bx.ts && M.bx.ts[key];
      return `<div class="sub"><b>${esc(label)}</b>${Number.isFinite(at) ? ' · read ' + esc(ago(at)) : ''}${details.length ? ' · ' + esc(details.join(' · ')) : ''}</div>${values.length ? `<div class="sub">Category values ${esc(values.join(' · '))}</div>` : ''}${notes}`;
    }).join('');
    const warning = M.historyWarning ? `<div class="sub">${esc(M.historyWarning)}</div>` : '';
    return rows || warning ? `<details class="more"><summary>Player trends and projections for ${esc(player.n)}</summary>${warning}${rows}</details>` : '';
  }
  const joshLine = (M, id) => { const p = M.P[id]; if (!p) return ''; const c = M.com(p.n, p.t); const note = (p.notes || []).slice().sort((a, b) => (a.age ?? 1e9) - (b.age ?? 1e9))[0];
    const t = note ? note.text : c ? c.text : ''; if (!t) return ''; return `<div class="nt" title="${esc(t)}"><b>${esc(note && note.by || 'Josh')} on ${esc(sur(p.n))}:</b> “${esc(t.length > 140 ? t.slice(0, 137) + '…' : t)}”</div>`; };
  const g = (M, id) => M.P[id] && M.P[id].rest ? M.P[id].rest.g : null;

  // ---- trades on Yahoo's pages start from Basketball Monster (7.51.0): the deal as ticked goes to Trade Monster's "Analyze Trade"
  // (M.ana, asked live), and every player number comes from its daily "Find Trades" lists (M.tm). Both teams' Win% change is shown
  // as category matchups won out of 99 a week. The co-pilot adds only checks and detail: your bar, whether they'd say yes, what
  // they need, Yahoo's ranks, injuries, Josh's notes. ----
  const o99 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  // One reading rule for a one-for-one, used by every view (Finder, Trade block, Roster, Yahoo's trade page and the exact card): Find
  // Trades' row for your player g and their player t. An Analyze Trade answer for that same swap (same players, no drop) leads instead
  // only when it is newer AND shown to be comparable: Basketball Monster's page confirmed the whole deal (checked); the opponent each
  // reading recorded (Find Trades' team column, the team Analyze Trade was asked against) resolves to the same league team; and your
  // roster, the league's rosters and Yahoo's settings were saved with both and are equal. Today's Yahoo rosters never stand in for the
  // opponent an older reading recorded. Anything less leaves Find Trades leading and shows the Analyze reading beside it with the reason
  // (`other`, `cmp`). Basketball Monster's own projections and settings at each read can't be seen on its pages: a replaced reading says so.
  const INKEYS = ['roster', 'teams', 'rules'];
  const sameInputs = (a, b) => { const k = INKEYS.filter(x => a && b && a[x] != null && b[x] != null); return k.some(x => a[x] !== b[x]) ? 'differ' : k.length === INKEYS.length ? 'same' : 'unknown'; };
  // a recorded team name to one league team: Basketball Monster may add a standing "(3)"; no match or two matches = unknown (null)
  const tkey = n => String(n || '').replace(/\s*\(\d+\)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  function teamOf(M, name) { if (!name || !M.L || !M.L.teams || !M.teamName) return null; const k = tkey(name); const hit = M.L.teams.filter(T => tkey(M.teamName(T.tid)) === k); return hit.length === 1 ? hit[0].tid : null; }
  // an Analyze Trade answer x against Find Trades' row r (or nothing): 'same', 'differ', 'unknown', 'noteam' (an opponent not recorded
  // or not matched to one team), 'team' (different opponents), 'unverified'
  function comparable(M, x, r, inputs) { if (x.checked !== true) return 'unverified';
    const tx = teamOf(M, x.team); if (!tx) return 'noteam'; if (!r) return 'same';
    const tr = teamOf(M, r.team); if (!tr) return 'noteam'; if (tx !== tr) return 'team';
    return sameInputs(x.inputs, inputs); }
  function tmReading(M, g, t) { const tm = M.tm || {}; const r = ((tm.by && tm.by[g]) || []).find(x => x.id === t && Number.isFinite(x.t1) && Number.isFinite(x.t2));
    const listTs = (tm.read || {})[g] || (tm.batchRead || {})[g] || tm.ts || 0, retained = !!(tm.coverage && (tm.coverage.pending || []).includes(g));
    const list = r ? { you: Math.round(r.t1 * 0.99), them: Math.round(r.t2 * 0.99), rawYou: r.t1, rawThem: r.t2, at: listTs, how: 'Find Trades', inputs: (tm.inputsBy || {})[g] || tm.inputs || null, retained, team: r.team || null } : null;
    const x = (M.tmx || {})[g + '>' + t]; if (!x || !Number.isFinite(x.you) || !Number.isFinite(x.them)) return list;
    const pts = s => x.outlook && x.outlook[s] && Number.isFinite(x.outlook[s].after) && Number.isFinite(x.outlook[s].before) ? Math.round((x.outlook[s].after - x.outlook[s].before) * 1000) / 10 : null;
    // its own numbers only: never Find Trades' percentage points under an Analyze Trade label
    const exact = { you: x.you, them: x.them, rawYou: pts('you'), rawThem: pts('them'), at: x.ts, how: 'Analyze Trade', inputs: x.inputs || null, team: x.team || null, outlook: x.outlook, gains: x.gains };
    if (!list) { const c = comparable(M, x, null, null); return c === 'same' ? Object.assign(exact, { cmp: 'only' }) : null; } // no list row: the only reading, when confirmed and its opponent known
    const cmp = comparable(M, x, r, list.inputs);
    if (cmp === 'same' && exact.at > list.at) return Object.assign(exact, { other: list, cmp, retained, replaced: true });
    return Object.assign(list, { other: exact, cmp }); }
  // the reading not leading, named, with why; for a replaced reading, what the comparison couldn't cover
  const WHY = { differ: 'read on different rosters or Yahoo settings', unknown: "Sixth Man couldn't confirm it was read on the same rosters and Yahoo settings",
    noteam: "the opponent it was scored against wasn't recorded or doesn't match one team", team: 'scored against a different team',
    unverified: "Basketball Monster's page didn't confirm the whole deal was analysed", older: 'older than Find Trades on the same rosters and settings' };
  const otherLine = d => { const o = d && d.other; if (!o) return '';
    if (d.replaced) return `Replaces Find Trades (${ago(o.at)}: you ${o99(o.you)} · them ${o99(o.them)}): same opponent, rosters and Yahoo settings; Basketball Monster's projections and settings at each read can't be checked`;
    if (d.cmp === 'same') return ''; // an older answer on the same evidence: the newer list leads
    return `Also Trade Monster ${o.how} (${ago(o.at)}, not used: ${WHY[d.cmp] || WHY.unknown}): you ${o99(o.you)} · them ${o99(o.them)} of 99`; };
  const o1 = (M, g, t) => { const r = tmReading(M, g, t); return r && Object.assign(r, { g, t }); };
  const bestOf = a => a.filter(Boolean).sort((x, y) => y.you - x.you || y.them - x.them)[0] || null;
  // your Yahoo rank filter (owner, 29 Nov: no draft-round exception): your player's Current rank × your share no worse than theirs
  function tradeRankScreen(give, get, share) {
    if (!(give > 0 && get > 0)) return { pass: true, note: 'Current rank comparison unavailable' };
    if (give * share <= get) return { pass: true, note: null };
    return { pass: false, note: 'Current ranks fall outside your trade filter (' + give + ' for ' + get + ')' };
  }
  function tradeDetails(analysis, cats, title = 'Trade impact') {
    const outlook = analysis.outlook;
    const pct = x => (x * 100).toFixed(1) + '%';
    const outlookLine = (label, team) => team && Number.isFinite(team.before) && Number.isFinite(team.after) ?
      `<div class="sub"><b>${label}</b> ${pct(team.before)} to ${pct(team.after)}</div>` : '';
    const rates = outlook ? outlookLine('You', outlook.you) + outlookLine('Them', outlook.them) : '';
    const impacts = Object.entries(analysis.gains || {}).filter(([key, value]) => cats.includes(key) && Number.isFinite(value) && value !== 0);
    const describe = list => list.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([key, value]) =>
      esc((H && H.LBL[key]) || key) + ' ' + (value > 0 ? '+' : '') + value.toFixed(2)).join(', ');
    const help = describe(impacts.filter(([, value]) => value > 0));
    const cost = describe(impacts.filter(([, value]) => value < 0));
    if (!rates && !help && !cost) return '';
    return `<details class="more"><summary>${esc(title)}</summary>${rates ? '<div class="label lbl2">Projected win rate before and after</div>' + rates : ''}${help || cost ? '<div class="label lbl2">Your category value changes</div>' : ''}${help ? '<div class="sub"><b>Helps</b> ' + help + '</div>' : ''}${cost ? '<div class="sub"><b>Costs</b> ' + cost + '</div>' : ''}</details>`;
  }
  function tmVerdict(M, them, give, get, L, offer, drop) {
    const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
    const who = id => { const p = M.P[id] || {}; const r = M.yrank && M.yrank(id); const gl = (p.ros || {}).g;
      return `<span class="tdp"><b>${esc(p.n || id)}</b>${p.inj ? ` <span class="fk r">${esc(p.inj)}</span>` : ''}<small>${[r ? 'Yahoo rank ' + r : '', gl != null ? gl + ' games left' : ''].filter(Boolean).join(' · ')}</small></span>`; };
    // what the deal does to your roster spots: only spots empty right now (M.room.now, Yahoo's count outside the injured list); spots a
    // move to the injured list would free are a step you'd take first, named, never assumed
    const more = get.length - give.length, R = M.room || null, open = R ? R.now : null, nm1 = id => esc((M.P[id] || {}).n || id);
    const room = drop ? `You drop ${nm1(drop)} to make room` : more > 0 ? `Nobody dropped: uses ${more} of your ${open == null ? 'open spots (count unknown)' : open + ' open spot' + (open === 1 ? '' : 's') + ' now'}` : more < 0 ? `Leaves you ${-more} more open spot${more < -1 ? 's' : ''}` : '';
    const ilStep = R && more > open && R.after >= more ? ` Moving ${esc(R.moves.join(', '))} to the injured list on Yahoo first would free ${R.after - open} more; Sixth Man doesn't assume you've done it.` : '';
    const sides = `<div class="tdl"><div class="tdl-sides"><div class="tds"><span class="lab plus">Get</span><span>${get.map(who).join('')}</span></div><div class="tds"><span class="lab minus">Give</span><span>${give.map(who).join('')}</span></div><div class="sub">${esc(M.teamName(them))} · ${give.length}-for-${get.length}</div></div></div>`;
    const roomH = room ? `<div class="sub"><b>Roster:</b> ${room}</div>` : '';
    if (more > 0 && !drop && open != null && more > open) return sides + `<div class="sub minus">Not asked: getting ${more} more player${more > 1 ? 's' : ''} than you give needs ${more} open spot${more > 1 ? 's' : ''} and you have ${open} now.${ilStep} Trade Monster would score a roster you can't have. Name a drop in the deal builder (Trades, Trade block, "Expand this deal"); Sixth Man can't read drops from Yahoo's trade page.</div>`;
    let A = M.ana ? M.ana(them, give, get, drop) : { err: 'Trade Monster can only be asked from the add-on on the PC' }; let again = false;
    if (A && A.pending && A.prev) { A = A.prev; again = true; } // the earlier answer stays while it's checked again
    // a one-for-one with no drop leads with the same reading as Finder, Trade block and Yahoo's companion (tmReading: Find Trades, or a
    // newer comparable Analyze Trade answer). Your own ask is shown beside it, named, when it isn't that reading. A bigger deal, or one
    // with a drop, has no Find Trades reading: its confirmed Analyze Trade answer leads. Choosing what leads never asks Basketball Monster.
    const own = A && !A.pending && !A.err && !A.unverified && !A.miss && Number.isFinite(A.you) ? A : null;
    // your own answer goes through the same rule as a saved one (on the phone the saved copy arrives later): it stands in for the saved
    // answer to this swap when it's newer
    const one = give.length === 1 && get.length === 1 && !drop, k1 = one && give[0] + '>' + get[0], sv = one && (M.tmx || {})[k1];
    const D = one && M.tm ? tmReading(own && (!sv || sv.ts < own.ts) ? Object.assign({}, M, { tmx: Object.assign({}, M.tmx, { [k1]: own }) }) : M, give[0], get[0]) : null;
    const lead = D || own, leadOwn = !!own && (!D || (D.how === 'Analyze Trade' && D.at === own.ts));
    const askH = !A || A.pending ? `<div class="sub">Asking Basketball Monster's Trade Monster (Analyze Trade) about this exact deal…</div>${lead ? '' : '<span class="skel" style="width:70%"></span>'}`
      : A.err ? `<div class="sub minus">Couldn't ask Trade Monster: ${esc(A.err)}</div>${A.freshness || ''}`
      // an answer Basketball Monster's page didn't confirm as this whole deal is shown as unconfirmed, never as a result (and never saved)
      : A.unverified ? `<div class="vd">Not confirmed</div><div class="sub minus">Trade Monster answered, but its page didn't show ${esc(A.unverified)}, so Sixth Man can't confirm it analysed this exact deal. Its numbers aren't shown or saved. Check it again, or on Basketball Monster's own Trade Monster page.</div>${A.freshness || ''}`
      : A.miss ? `<div class="sub minus">Trade Monster doesn't list ${esc(and(A.miss.map(id => (M.P[id] || {}).n || id)))} on these rosters (an injured-list spot, or a move it hasn't seen yet).</div>${A.freshness || ''}` : '';
    if (!lead) return roomH + sides + askH;
    // your own Analyze Trade answer when another reading leads, with the reason it doesn't
    const ownWhy = own && !leadOwn ? (D.other && D.other.at === own.ts ? (D.cmp === 'same' ? WHY.older : WHY[D.cmp] || WHY.unknown) : "Sixth Man couldn't compare it with Find Trades' reading") : '';
    const ownH = ownWhy ? `<div class="sub"><b>Your Analyze Trade ask</b> (retrieved ${esc(ago(own.ts))}): you ${o99(own.you)} · them ${o99(own.them)} of 99. Not leading: ${esc(ownWhy)}.</div>${tradeDetails(own, M.ctx.cats, 'Your Analyze Trade ask: trade impact')}${own.freshness || ''}` : '';
    const otherH = D && !(own && D.other && D.other.at === own.ts) && otherLine(D) ? `<div class="sub">${esc(otherLine(D))}</div>` : '';
    const bar = M.bar99 != null ? M.bar99 : 3, tmin = M.themMin != null ? M.themMin : -1, fm = M.fairMin != null ? M.fairMin : 0.8;
    const why = []; if (lead.them < tmin) why.push('they lose ' + Math.abs(lead.them) + ' of 99 (your limit ' + o99(tmin) + ')');
    const rank = give.length === 1 && get.length === 1 ? tradeRankScreen(M.yrank && M.yrank(give[0]), M.yrank && M.yrank(get[0]), fm) : null;
    if (rank && !rank.pass) why.push(rank.note);
    let h = `<div class="vd ${lead.you >= bar ? 'good' : lead.you < 0 ? 'bad' : ''}">You ${o99(lead.you)} · them ${o99(lead.them)} <small>of 99 per week</small></div>`;
    h += `<div class="sub">${lead.you >= bar ? `Clears your ${o99(bar)} bar` : lead.you > 0 ? `Under your ${o99(bar)} bar ` : lead.you === 0 ? 'No change for you' : 'Costs you'}${offer ? '' : why.length ? ` · <b>Your filters:</b> ${esc(why.join('; '))}` : lead.you >= bar ? ` · Passes your filters` : ''}</div>` + roomH + sides;
    if (rank && rank.pass && rank.note) h += `<div class="sub">${esc(rank.note)}</div>`;
    h += otherH + ownH + tradeDetails(lead, M.ctx.cats);
    // the season so far next to Basketball Monster's projection, for players who have played enough to say anything
    const SL = { m: 'minutes', p: 'points', 3: '3-pointers', r: 'rebounds', a: 'assists', s: 'steals', b: 'blocks' }; const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
    const trend = id => { const p = M.P[id]; const x = p && p.ros, z = p && p.season; if (!x || !z || !(z.g >= 3) || !x.st || !z.st) return '';
      const ks = ['p', '3', 'r', 'a', 's', 'b'].filter(k => x.st[k] != null && z.st[k] != null).map(k => ({ k, d: Math.abs(z.st[k] - x.st[k]) / Math.max(0.5, x.st[k]) })).sort((a, b) => b.d - a.d).slice(0, 3).map(o => o.k);
      return `<div class="sub"><b>${esc(p.n)}</b>, ${z.g} games: ${(x.m && z.m ? [`${f1(z.m)} minutes (${f1(x.m)})`] : []).concat(ks.map(k => `${SL[k]} ${f1(z.st[k])} (${f1(x.st[k])})`)).join(' · ')}</div>`; };
    const extra = get.concat(give).map(trend).join(''), josh = get.map(id => joshLine(M, id)).join('');
    if (extra || josh) h += `<details class="more"><summary>Season so far and analyst notes</summary>${extra ? `<div class="label lbl2">This season so far (projection in brackets)</div>${extra}` : ''}${josh}</details>`;
    h += get.map(id => periodEvidence(M, id)).join('');
    const took = leadOwn && own.waitMs ? ` Trade Monster took ${Math.max(1, Math.round(own.waitMs / 1000))} s to answer.` : '';
    const chk = leadOwn && own.checked === true ? " Basketball Monster's page confirmed both teams and every player as asked." : '';
    const src = leadOwn ? 'Analyze Trade' : lead.how, at = leadOwn ? own.ts : lead.at;
    return (again ? `<div class="sub">Checking this deal again with Trade Monster… the answer below is the earlier one.</div>` : '') + h + `<div class="sub tcf">From Trade Monster's ${src}, retrieved ${esc(ago(at))}: both teams' Win% change × 99.${took}${chk}</div>${leadOwn ? own.freshness || '' : ''}` + (A && (A.pending || A.err || A.unverified || A.miss) ? askH : ''); }

  // ---- trade card: the deal on Yahoo's screen, whether you're building it or it was offered to you ----
  function tradeCard(M, yp) {
    const ofY = y => M.ofYid(y, (yp.players || {})[y]); const me = M.L.teams.find(t => t.tid === M.L.me);
    const ownerOf = id => { const t = M.L.teams.find(t => t.ids.includes(id)); return t ? t.tid : null; };
    // rosters straight from the trade page when it lists them (freshest), only when they clearly are the right team's
    const overlap = (ids, t) => t && ids.filter(id => t.ids.includes(id)).length >= Math.min(ids.length, t.ids.length) / 2;
    if (yp.myRoster && yp.myRoster.length && me) { const ids = yp.myRoster.map(ofY).filter(Boolean); if (ids.length >= 8 && overlap(ids, me)) me.ids = ids; }
    // the other team's id on the page being your own means you're looking at it from the receiving end: an offer to you
    let them = String(yp.mid2 || ''); const toMe = !!them && them === String(M.L.me); if (toMe) them = '';
    if (yp.theirRoster && yp.theirRoster.length && them) { const ids = yp.theirRoster.map(ofY).filter(Boolean); const t = M.L.teams.find(t => t.tid === them); if (t && ids.length >= 8 && overlap(ids, t)) t.ids = ids; }
    // which side each player is on comes from whose roster he's on (an offer you received lists the other manager's side first)
    const giveY = yp.give || [], getY = yp.get || []; let listed = giveY.map(y => [y, 'give']).concat(getY.map(y => [y, 'get']));
    const offer = (!!yp.offer && !listed.length) || toMe;
    if (offer && !listed.length) listed = Object.keys(yp.players || {}).map(y => [y, null]);
    const miss = [], give = [], get = [];
    // every listed player must be matched and placed on a side; one that isn't stops the ask (an offer's players have no side on the page)
    listed.forEach(([y, side]) => { const id = ofY(y); const n = (yp.players[y] || {}).n || y; if (!id) { miss.push(n); return; } const own = ownerOf(id);
      if (own === M.L.me || (!own && side === 'give')) { if (!give.includes(id)) give.push(id); } else if (own || side === 'get') { if (!get.includes(id)) get.push(id); } else miss.push(n + ' (not on either roster)'); });
    const owners = [...new Set(get.map(ownerOf).filter(Boolean))]; if (owners.length === 1) them = owners[0];
    const name = them ? M.teamName(them) : 'another team';
    const L = cs => cs.map(c => (root.STRAT ? root.STRAT.name(c) : H.LBL[c]));
    let h = `<div class="h"><span>${offer ? 'Offer from ' : 'Trade with '}${esc(name)}</span><span class="sub" id="ctxAge"></span></div>`;
    const missH = miss.length ? `<div class="sub minus">Not found in Basketball Monster, left out: ${esc(miss.join(', '))}</div>` : '';
    // building a trade: the companion (Trade Monster's one-for-ones for every player on both rosters, and the deal as ticked)
    // a ticked player Sixth Man can't match is never left out quietly: the whole deal isn't asked
    const missNo = miss.length ? `<div class="sub minus">Not asked: Sixth Man couldn't match ${esc(miss.join(', '))} to Basketball Monster, so Trade Monster would only score part of this deal.</div>` : '';
    if (!offer && them) return h + companion(M, them, give, get, L, missNo) + (missNo ? '' : missH);
    if (offer && (owners.length > 1 || give.length > 3 || get.length > 3 || !give.length || !get.length)) return h + `<div class="sub">Open a single trade offer to see Trade Monster's answer.</div>`;
    if (!give.length || !get.length) {
      return h + `<div class="sub" style="margin-top:8px">Tick players on both sides for Trade Monster's answer.</div>` + missH; }
    if (owners.length > 1) return h + `<div class="sub">The players you've ticked are on more than one team.</div>`;
    return h + (missNo || tmVerdict(M, them, give, get, L, offer));
  }
  // ---- trade companion: while you build a trade on Yahoo, every player on both rosters with Trade Monster's one-for-one for him
  // (their player: for the one of yours you've ticked, or your best; your player: his best swap with this team). Once both sides
  // are ticked, Trade Monster's Analyze Trade answers for the deal as it stands. ----
  function companion(M, them, give, get, L, missNo) {
    const team = M.L.teams.find(t => t.tid === them), me = M.L.teams.find(t => t.tid === M.L.me); const name = M.teamName(them);
    if (!team || !team.ids.length || !me) return `<div class="sub">Couldn't find ${esc(name)}'s roster yet. It arrives with the next sync.</div>`;
    const nm = id => esc((M.P[id] || {}).n || id); const LB = c => esc(L([c])[0]);
    let h = '';
    h += `<div class="tcs"><div class="tcs-sides"><div><span class="lab plus">Get</span>${get.length ? get.map(nm).join(', ') : '<span class="muted">tick their players</span>'}</div><div><span class="lab minus">Give</span>${give.length ? give.map(nm).join(', ') : '<span class="muted">tick yours</span>'}</div></div></div>`;
    if (missNo) h += missNo; else if (give.length && get.length) h += tmVerdict(M, them, give, get, L, false);
    const row = (id, mine, o, inDeal) => { const p = M.P[id] || {}; const cv = (p.ros || {}).cv || {};
      const best = M.ctx.cats.filter(c => cv[c] != null && !(M.ctx.punt || []).includes(c)).sort((a, b) => cv[b] - cv[a]).slice(0, 3).map(c => LB(c) + ' ' + (cv[c] > 0 ? '+' : cv[c] < 0 ? '−' : '') + Math.abs(cv[c]).toFixed(1));
      const gl = p.ros && p.ros.g != null ? p.ros.g + ' games left' : ''; const yr = M.yrank && M.yrank(id);
      return `<details class="tcr${inDeal ? ' in' : ''}" data-k="tcr${esc(id)}"><summary><i class="tck" aria-label="${inDeal ? 'In the deal' : 'Not in the deal'}"></i><span class="tcr-w"><b>${esc(p.n || id)}</b><small>${[p.pos, p.t].filter(Boolean).map(esc).join(' · ')}${p.inj ? ` · <span class="minus">${esc(p.inj)}</span>` : ''}</small></span><span class="tcr-v${o ? (o.you > 0 ? ' plus' : o.you < 0 ? ' minus' : ' muted') : ''}" title="${o ? 'Trade Monster: you ' + o99(o.you) + ' of 99' : 'No one-for-one from Trade Monster'}">${o ? o99(o.you) : ''}</span></summary>
        <div class="tcr-d">${o ? `<div><span>Trade Monster</span>${mine ? `for ${nm(o.t)}` : `for your ${nm(o.g)}`}: you ${o99(o.you)} · them ${o99(o.them)} of 99 · ${o.how}, ${esc(ago(o.at))}${otherLine(o) ? '<br>' + esc(otherLine(o)) : ''}</div>` : `<div><span>Trade Monster</span>no one-for-one at his trade value${mine ? ' with this team' : ''}</div>`}${best.length ? `<div><span>Best in</span>${best.join(', ')}</div>` : ''}${gl ? `<div><span>Plays</span>${gl}</div>` : ''}${yr ? `<div><span>Yahoo rank</span>${yr}</div>` : ''}</div></details>`; };
    const sortIn = a => a.sort((x, y) => (y.inDeal - x.inDeal) || ((y.o ? y.o.you : -99) - (x.o ? x.o.you : -99)));
    const theirs = sortIn(team.ids.map(id => ({ id, inDeal: get.includes(id), o: give.length === 1 ? o1(M, give[0], id) : bestOf(me.ids.map(g => o1(M, g, id))) })));
    const mine = sortIn(me.ids.map(id => ({ id, inDeal: give.includes(id), o: bestOf(team.ids.map(t => o1(M, id, t))) })));
    h += `<div class="tch"><span>${esc(name)}</span><span class="sub">${give.length === 1 ? 'one-for-one for ' + nm(give[0]) : 'best one-for-one for you'}</span></div><div class="tcl">${theirs.map(x => row(x.id, false, x.o, x.inDeal)).join('')}</div>`;
    h += `<div class="tch"><span>Your roster</span><span class="sub">best one-for-one with ${esc(name)}</span></div><div class="tcl">${mine.map(x => row(x.id, true, x.o, x.inDeal)).join('')}</div>`;
    h += `<div class="sub tcf">Numbers are Trade Monster's one-for-ones, category matchups won out of 99 a week: Find Trades (read once a day${M.tm && M.tm.ts ? ', last ' + esc(ago(M.tm.ts)) : ''}), or Analyze Trade where it scored the same swap more recently on the same rosters. Open a player to see which. Green: you gain. Red: you lose. Grey 0: no change. No number: Trade Monster doesn't pair him at his trade value. Tick players on Yahoo for Analyze Trade on the whole deal.</div>`;
    return h; }
  // ---- add/drop card (7.52.0): Basketball Monster's Trade Monster, like the Pickups page. Each possible drop's number is its daily
  // "Find Free Agents" (M.board.you); the drop on Yahoo's screen (or the best one) is asked live of "Analyze Add/Drop" (M.anaAdd).
  // Your Win% change x 99: category matchups won out of 99 a week over the rest of the season. Timing: games left this week. ----
  function addCard(M, yp) {
    const add = M.ofYid(yp.apid, yp.players[yp.apid]); const an = (yp.players[yp.apid] || {}).n || 'this player';
    let h = `<div class="h"><span>Pickup</span><span class="sub" id="ctxAge"></span></div>`;
    if (!add) return h + `<div class="sub">${esc(an)} isn't in Basketball Monster's projections, so no verdict.</div>`;
    const B = M.board, p = M.P[add], nm = id => esc(sur(M.P[id].n)), bar = M.pickBar != null ? M.pickBar : 2; const gl = id => (M.gl ? M.gl(id) : null) ?? g(M, id);
    const IL = id => !!(M.ilIds && M.ilIds.has(id)); const mine = ((M.L.teams.find(t => t.tid === M.L.me) || {}).ids || []).filter(id => !IL(id)); // injured-list spots free no roster spot
    const choices = (yp.dropChoices && yp.dropChoices.length ? yp.dropChoices : []).map(y => M.ofYid(y, yp.players[y])).filter(id => id && !IL(id));
    const keep = (B && B.keep) || new Set(); const pool = choices.length ? choices : mine.filter(id => !keep.has(id));
    const ds = pool.map(id => ({ drop: id, you: B && B.you ? B.you(add, id) : null })).filter(d => d.you != null).sort((a, b) => b.you - a.you);
    const chosen = yp.dpid && M.ofYid(yp.dpid, yp.players[yp.dpid]); const open = !!(B && B.open && !choices.length); const ask = open ? null : chosen || (ds[0] && ds[0].drop) || null;
    h += `<div class="pname plus">+ ${esc(p.n)}</div><div class="when">${esc(tn(p.t))} · ${gw(gl(add))}${M.hot(p.n) ? ` · <span class="plus">${esc(M.hot(p.n))}</span>` : ''}</div><div style="height:10px"></div>`;
    const rk = B && B.list ? B.list.findIndex(x => x.id === add) : -1; const rkL = rk >= 0 ? `<div class="sub hls">Number ${rk + 1} of your top ${B.list.length} free agents on the Pickups page.</div>` : '';
    if (!open && !ask) return h + `<div class="sub">Trade Monster's Find Free Agents doesn't list ${esc(sur(p.n))} for any player you'd drop (it keeps its top 20 for each). Tick a drop on Yahoo to ask Trade Monster about that swap.</div>` + joshLine(M, add) + periodEvidence(M, add);
    const A = M.anaAdd ? M.anaAdd(add, ask) : { err: 'Trade Monster can only be asked from Firefox on the PC' };
    if (!A || A.pending) h += `<div class="sub">Asking Basketball Monster's Trade Monster (Analyze Add/Drop)${ask ? ', dropping ' + nm(ask) : ''}…</div><span class="skel" style="width:70%"></span>`;
    else if (A.err) h += `<div class="sub minus">Couldn't ask Trade Monster: ${esc(A.err)}</div>`;
    else if (A.miss) h += `<div class="sub minus">Trade Monster doesn't list ${esc(M.P[A.miss[0]] ? M.P[A.miss[0]].n : A.miss[0])} (not a free agent there, or a move it hasn't seen yet).</div>`;
    else { const ga = gl(add), gd = ask ? gl(ask) : null;
      h += `<div class="vd ${A.you >= bar ? 'good' : A.you < 0 ? 'bad' : ''}">${A.you >= bar ? 'Clears your pickup bar' : 'Below your pickup bar'}</div>`
        + `<div class="sub hls"><b class="${A.you >= 0 ? 'plus' : 'minus'}">${o99(A.you)}</b> of 99 a week over the rest of the season${ask ? `, dropping ${nm(ask)}` : ', into your empty roster spot'} · your bar is ${o99(bar)}${ga != null && gd != null ? ` · Games left this week: ${esc(sur(p.n))} ${ga}, ${nm(ask)} ${gd}` : ''}</div>`
        + '<div class="sub">See Pickups for timing and lineup fit.</div>' + tradeDetails(A, M.ctx.cats, 'Pickup impact'); }
    if (A && A.freshness) h += A.freshness;
    h += rkL;
    if (ds.length) h += `<div class="label" style="margin-top:4px">Drops, from Find Free Agents</div>` + ds.slice(0, 3).map((d, i) => `<div class="drow${i ? '' : ' best'}"><div class="who"><b>${esc(M.P[d.drop].n)}</b><div class="when">${gw(gl(d.drop))}</div></div><div class="nums"><span class="gnum ${d.you >= 0 ? 'plus' : 'minus'}">${o99(d.you)} of 99</span></div></div>`).join('');
    if (chosen && ds[0] && ds[0].drop !== chosen) { const c = ds.find(d => d.drop === chosen); if (!c || ds[0].you > c.you) h += `<div class="warn" style="margin-top:8px">You've picked <b>${nm(chosen)}</b>: dropping <b>${nm(ds[0].drop)}</b> instead is ${o99(ds[0].you)} of 99${c ? ` against ${o99(c.you)}` : ''} in Find Free Agents.</div>`; }
    h += `<div class="sub tcf">From Basketball Monster's Trade Monster: Analyze Add/Drop for this swap, Find Free Agents for each drop. Your projected Win% change × 99.</div>`;
    return h + joshLine(M, add) + periodEvidence(M, add);
  }
  // ---- player lists: labels next to each available player + your top 3 ----
  // ---- Yahoo's player list: one list of free agents lives on the Pickups page (Basketball Monster's Find Free Agents, best first).
  // Here: which of the players on this Yahoo page are in it, at what rank ----
  function listCard(M, yp) {
    const B = M.board; let html = `<div class="h"><span>Players on this page</span><span class="sub" id="ctxAge"></span></div>`;
    if (!B || !B.bbm) return { html: html + '<div class="sub">Your free-agent list appears once Basketball Monster\'s Find Free Agents has been read.</div>', labels: {} };
    const ids = [...new Set((yp.rows || []).filter(r => r.avail).map(r => M.ofYid(r.yid, yp.players[r.yid])).filter(Boolean))];
    if (!ids.length) return { html: html + '<div class="sub">No available players on this page. Filter Yahoo\'s list to available players.</div>', labels: {} };
    const hits = B.list.map((x, i) => ({ x, i })).filter(z => ids.includes(z.x.id));
    html += `<div class="hl">${hits.length ? `${hits.length} of the ${ids.length} available players here ${hits.length > 1 ? 'are' : 'is'} in your top ${B.list.length}` : `None of the ${ids.length} available players here make your top ${B.list.length}`}</div>`;
    if (hits.length) html += `<table class="pl">${hits.map(({ x, i }) => `<tr class="plr"><td><b>${i + 1}. ${esc(M.P[x.id].n)}</b><div class="sub">${esc(tn(M.P[x.id].t))} · ${x.drop ? 'drop ' + esc(sur(M.P[x.drop].n)) : 'no drop: empty spot'}</div></td><td class="v"><div class="gnum">${x.atLeast ? '≥ ' : ''}${o99(x.you)} of 99</div></td></tr>`).join('')}</table>`;
    html += `<div class="sub" style="margin-top:4px">The full list, every Basketball Monster free agent ranked the same way, is below.</div>`;
    return { html, labels: {} };
  }
  // ---- forecast check: every pre-week category forecast (every matchup in the league, logged before the week starts, plus your own
  // next-week forecast from before) against Yahoo's final results. Fits how wide the forecasts should be (the spread multiplier that
  // makes them most likely given what happened) and scores them: the Brier score (0 = perfect, 0.25 = a coin flip). ----
  // ---- projection scorecard: Basketball Monster, Yahoo and their average, each against what players did per game over the
  // same Monday-to-Sunday week. Error is games-weighted root mean square per category; lower is better. ----
  const nkey = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');
  function projScore(ST) { const CATS = ['p', '3', 'r', 'a', 's', 'b', 'fg%', 'ft%', 'to']; const IX = { p: 1, 3: 2, r: 3, a: 4, s: 5, b: 6, to: 11 }; const acc = {}; const weeks = [];
    ['bbm', 'yh', 'blend'].forEach(src => acc[src] = Object.fromEntries(CATS.map(c => [c, { e: 0, w: 0 }])));
    Object.keys(ST).filter(k => k.startsWith('pjlog:')).forEach(k => { const L = ST[k], A = ST['pjact:' + (L && L.start)]; if (!L || !A || !A.by) return; if (weeks.includes(L.start)) return; weeks.push(L.start);
      const act = {}; Object.entries(A.by).forEach(([n, r]) => act[nkey(n)] = r); const yh = {}; Object.entries(L.yh || {}).forEach(([n, r]) => yh[nkey(n)] = r);
      Object.entries(L.bbm || {}).forEach(([n, b]) => { const kk = nkey(n), y = yh[kk], a = act[kk]; if (!y || !a || !a[0]) return; const g = a[0];
        const per = i => a[i] / g; const bl = b.map((x, i) => i ? (x + y[i]) / 2 : x);
        [['bbm', b], ['yh', y], ['blend', bl]].forEach(([src, P]) => {
          Object.entries(IX).forEach(([c, i]) => { const e = P[i] - per(i); acc[src][c].e += g * e * e; acc[src][c].w += g; });
          [['fg%', 7, 8], ['ft%', 9, 10]].forEach(([c, mi, ai]) => { if (!a[ai] || !P[ai]) return; const e = P[mi] / P[ai] - a[mi] / a[ai]; acc[src][c].e += a[ai] * e * e; acc[src][c].w += a[ai]; }); }); }); });
    const out = { weeks: weeks.length }; ['bbm', 'yh', 'blend'].forEach(src => out[src] = Object.fromEntries(CATS.map(c => [c, acc[src][c].w ? Math.sqrt(acc[src][c].e / acc[src][c].w) : null])));
    out.blendWins = CATS.filter(c => out.blend[c] != null && out.bbm[c] != null && out.blend[c] < out.bbm[c] * 0.98).length; out.cats = CATS.length; return out; }
  const ordinal = n => n ? n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th') : '–';
  // ---- trade finder ----
  // ---- live matchup ----
  // live (7.53.0): Yahoo's score and totals so far are the facts; the chances at the finish are Basketball Monster's Matchup Monster
  // (V from bbmView in season.js: its Win Probability per category and projected totals, games already played included)
  function liveCard(M, ST, lid, y, V) {
    const lv = ST['ylive:' + lid]; if (!lv || !y || !V || lv.week !== y.week || !lv.me || !lv.opp) return '';
    const played = Object.values(lv.me.st || {}).some(v => v > 0) || Object.values(lv.opp.st || {}).some(v => v > 0); if (!played) return '';
    const me = M.L.teams.find(t => t.tid === M.L.me), op = M.L.teams.find(t => t.tid === String(y.oppTid)); if (!me || !op) return '';
    const r0 = H.live(M.ctx, me.ids, op.ids, { me: lv.me.st, opp: lv.opp.st }); const NOW = Object.fromEntries(r0.cats.map(c => [c.c, c]));
    const r = { E: V.Ecats, need: V.need, lean: V.lean, cats: V.cats.filter(c => NOW[c.c]).map(c => { const n = NOW[c.c], u = n.unit; const gap = n.nowMe == null || n.nowOpp == null ? 0 : c.c === 'to' ? n.nowOpp - n.nowMe : n.nowMe - n.nowOpp;
      return { c: c.c, label: n.label, p: c.p, me: c.me, opp: c.opp, unit: u, nowMe: n.nowMe, nowOpp: n.nowOpp, gap }; }) };
    const now = r.cats.reduce((a, c) => { const d = c.nowMe == null || c.nowOpp == null ? 0 : c.c === 'to' ? c.nowOpp - c.nowMe : c.nowMe - c.nowOpp; if (d > 0) a[0]++; else if (d < 0) a[1]++; else a[2]++; return a; }, [0, 0, 0]);
    // Yahoo's own score when the matchup page gave one (the rest are ties), so the panel always matches Yahoo
    if (lv.me && lv.opp && typeof lv.me.score === 'number' && typeof lv.opp.score === 'number' && lv.me.score + lv.opp.score > 0) { now[0] = lv.me.score; now[1] = lv.opp.score; now[2] = Math.max(0, r.cats.length - now[0] - now[1]); }
    const fmt = (c, v) => v == null ? '–' : c.unit === 'pct' ? (v > 1 ? v / 100 : v).toFixed(3).replace(/^0/, '') : Math.round(v);
    const vk = r.lean.k, vt = r.lean.t;
    const yg = lv.me.games && lv.opp.games ? [lv.me.games.remaining, lv.opp.games.remaining] : null; // Yahoo's own count when available, else Matchup Monster's ticked games
    const mml = side => V.bbm.players.filter(x => x.side === side && x.type === 'cur').reduce((a, x) => a + x.games.filter(g => g && g.on && !g.fin && !g.zero).length, 0);
    let h = `<div class="hero hv-${vk} live"><div class="hero-top"><div class="hero-pct">${r.E.toFixed(1)}<small>/${V.ncat}</small></div><div class="hero-vs">categories expected at the finish against<br><b>${esc(lv.opp.name || y.oppName || 'opponent')}</b></div><div class="score"><b>${now[0]}–${now[1]}${now[2] ? '–' + now[2] : ''}</b><span>right now</span></div></div>
      <div class="hvk" style="margin:4px 0 0"><span class="fk ${vk}">${vt}</span></div>
      <div class="h" style="margin-top:12px"><span>Chance to win each category</span><span class="sub">at the finish</span></div>
      <div class="cgrid">${r.cats.slice().sort((a, b) => b.p - a.p).map(c => `<div class="tile ${c.p > 0.6 ? 'cs-a' : c.p >= 0.4 ? 'cs-c' : 'cs-b'}"><b>${esc(c.label.charAt(0).toUpperCase() + c.label.slice(1))}</b><span>${Math.round(c.p * 100)}%</span><i>now ${fmt(c, c.nowMe)} v ${fmt(c, c.nowOpp)}</i></div>`).join('')}</div>
      <div class="sub">Games left: <b>${yg ? yg[0] : mml(0)}</b> for you, <b>${yg ? yg[1] : mml(1)}</b> for them${yg ? ' (Yahoo)' : ' (Matchup Monster)'}. ${(() => { const mins = Math.round((Date.now() - (lv.ts || 0)) / 60000); const when = mins < 2 ? 'just now' : mins < 90 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago'; return mins > 45 ? `<span class="warnt">Yahoo's totals read ${when}: open your matchup on Yahoo to refresh them.</span>` : `Yahoo's totals read ${when}${lv.src === 'tab' ? ' from the open matchup page' : ''}.`; })()}</div>
      <details class="hwhy" data-k="lwhy"><summary>Why</summary><div class="sub">Now: Yahoo's totals so far. Projected totals and category chances: Matchup Monster (${esc(ago(V.bbm.ts))}). Expected categories: the sum of Matchup Monster's chance in each; you need ${r.need}. Basketball Monster gives no chance for the whole week, so none is shown.</div><table class="stt2 inv"><thead><tr><th></th><th>You now</th><th>Them now</th><th>You at the end</th><th>Them at the end</th></tr></thead><tbody>${r.cats.slice().sort((a, b) => b.p - a.p).map(c => `<tr><td>${esc(c.label.charAt(0).toUpperCase() + c.label.slice(1))}</td><td>${fmt(c, c.nowMe)}</td><td>${fmt(c, c.nowOpp)}</td><td>${fmt(c, c.me)}</td><td>${fmt(c, c.opp)}</td></tr>`).join('')}</tbody></table></details></div>`;
    return h;
  }
  // ---- a week Matchup Monster hasn't opened yet (usually next week), built from the same Basketball Monster data:
  // the Weekly Projections "Next Week" view (per-game stats and projected games), Yahoo rosters and the NBA schedule.
  // Shaped like a Matchup Monster week so the weekly planner treats it exactly the same way.
  // a Yahoo roster player Matchup Monster doesn't list at all (BBM's copy of your roster can lag a pickup): built from BBM's
  // projections for this week and the real NBA schedule, so the lineup still knows the days he plays
  function fillRows(M, ST, m, rows, side, today) {
    const V = (M.bx && M.bx.views) || {}; const SCH = (ST.nbasched && ST.nbasched.by) || (globalThis.NBA_SCHED && globalThis.NBA_SCHED.by); if (!SCH || !m || !m.days) return [];
    const key = t => t === 'NOP' ? 'NOR' : t === 'PHX' ? 'PHO' : t;
    // (someone BBM has no projection for at all is left out: the lineup card lists him separately as your call)
    return rows.map(r => { const id = M.find(r.name, r.team); const p = id && M.P[id]; const rv = id && V.rest && V.rest[id]; const vw = rv || (id && V.ros && V.ros[id]); if (!vw) return null;
      const team = (p && p.t) || tc(r.team); const L0 = SCH[key(team)] || SCH[team] || [];
      const plays = m.days.map(d => !!(d.date && (!today || d.date >= today) && L0.includes(d.date))); const n = plays.filter(Boolean).length;
      const st = Object.assign({}, (vw && vw.st) || {}); if (st['2d'] == null && M.bx.dd && id && M.bx.dd[id] != null) st['2d'] = M.bx.dd[id];
      const g = rv ? rv.g : null; const out = /^(O|OUT|INJ|SUSP)$/i.test(r.inj || '') || (g === 0 && n > 0); const f = n > 0 && g > 0 ? Math.min(1, g / n) : 1;
      if (f < 1) Object.keys(st).forEach(k => { if (k !== 'fgp' && k !== 'ftp' && typeof st[k] === 'number') st[k] = st[k] * f; });
      const games = m.days.map((d, i) => plays[i] ? { day: i, opp: '', cb: null, on: false, fin: false, zero: out, val: vw ? vw.lv : null, min: vw ? vw.m : null } : null);
      return { side, type: /^IL/.test(r.slot || '') ? 'ir' : 'cur', name: r.name, bbm: id || null, team, pos: String((p && p.pos) || r.pos || '').split(/[\s,\/]+/).filter(Boolean), rank: (p && p.rank) || null, leagV: vw ? vw.lv : null, inj: (p && p.inj) || r.inj || '',
        st, games, sv: p && p.ros ? p.ros.lv : null, sr: (p && p.rank) || null, bars: [], cv: {}, catV: null, notes: (p && p.notes) || [], _filled: true }; }).filter(Boolean); }
  function weekModel(M, ST, y, cur, wk) {
    const V = (M.bx && M.bx.views) || {}; const VV = wk && wk.view === 'rest' ? V.rest : V.next; if (!VV || !wk || !wk.oppTid || !wk.start) return null; const from = wk.view === 'rest' ? (wk.today || '') : '';
    const SCH = (ST.nbasched && ST.nbasched.by) || (globalThis.NBA_SCHED && globalThis.NBA_SCHED.by); if (!SCH) return null;
    const key = t => t === 'NOP' ? 'NOR' : t === 'PHX' ? 'PHO' : t; const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const end = wk.end || addDay(wk.start, 6); const days = [];
    for (let i = 0; i < 14; i++) { const d = addDay(wk.start, i); if (d > end) break; const dt = new Date(d + 'T12:00:00Z'); days.push({ label: DN[dt.getUTCDay()] + ' ' + dt.getUTCDate(), dom: dt.getUTCDate(), date: d }); }
    const me = M.L.teams.find(t => t.tid === M.L.me), op = M.L.teams.find(t => t.tid === String(wk.oppTid)); if (!me || !op) return null;
    const ir = new Set(((y && y.rows) || []).filter(r => /^IL/.test(r.slot)).map(r => M.find(r.name, r.team)).filter(Boolean));
    const mk = (id, side, type) => { const p = M.P[id]; if (!p) return null; const nx = VV[id];
      const st = Object.assign({}, (nx && nx.st) || (p.ros && p.ros.st) || {}); if (st['2d'] == null && M.bx.dd && M.bx.dd[id] != null) st['2d'] = M.bx.dd[id];
      const L0 = SCH[key(p.t)] || SCH[p.t] || []; const plays = days.map(d => L0.includes(d.date) && d.date >= from); const n = plays.filter(Boolean).length;
      // BBM projecting no games means he's out all week; fewer games than his team plays (rest, minor knocks) is spread across
      // the week so his weekly total matches BBM's projection exactly
      const g = (nx && nx.g) || 0; const out = n > 0 && g <= 0; const f = n > 0 && g > 0 ? Math.min(1, g / n) : 1;
      if (f < 1) Object.keys(st).forEach(k => { if (k !== 'fgp' && k !== 'ftp' && typeof st[k] === 'number') st[k] = st[k] * f; });
      const games = days.map((d, i) => plays[i] ? { day: i, opp: '', cb: null, on: false, fin: false, zero: out, val: nx ? nx.lv : null, min: nx ? nx.m : null } : null);
      return { side, type: type || (ir.has(id) ? 'ir' : 'cur'), name: p.n, bbm: id, team: p.t, pos: String(p.pos || '').split(/[\s,\/]+/).filter(Boolean), rank: p.rank || null, leagV: nx ? nx.lv : null, inj: p.inj || '',
        st, games, sv: p.ros ? p.ros.lv : null, sr: p.rank || null, bars: [], cv: {}, catV: null, notes: p.notes || [] }; };
    const players = me.ids.map(id => mk(id, 0)).concat(op.ids.map(id => mk(id, 1, 'cur'))).filter(Boolean);
    M.L.fas.filter(id => VV[id] && VV[id].g > 0).sort((a, b) => (VV[b].lv || -9) - (VV[a].lv || -9)).slice(0, 120).forEach(id => { const x = mk(id, 0, 'fa'); if (x) players.push(x); });
    const oppName = M.teamName(wk.oppTid);
    return { league: cur.league, me: cur.me, opp: oppName, t1: { id: String(M.L.me), name: cur.me }, t2: { id: String(wk.oppTid), name: oppName }, start: wk.start, end, cats: cur.cats, totals: {}, bbmWin: {}, teams: [cur.me, oppName], days, players, ts: (M.bx.ts || {})[wk.view === 'rest' ? 'rest' : 'next'] || Date.now(), synthetic: true, from: wk.view === 'rest' ? 'bbm-rest' : 'bbm-next' };
  }
  // ---- next week (7.53.0): Basketball Monster's Matchup Monster for next week (V from bbmView in season.js), as set on Yahoo ----
  function nextCard(M, y, V) {
    if (!y || !y.next || !y.next.oppTid) return '';
    if (!V) return `<div class="card"><div class="h"><span>Next week vs ${esc(M.teamName(y.next.oppTid))}</span></div><div class="strnone">Basketball Monster's Matchup Monster hasn't been read for next week yet. It's read with the sync.</div></div>`;
    const T = V.bbm.totals || {}; const r = { E: V.Ecats, lean: V.lean, cats: V.cats, games: { me: (T[V.bbm.me] || {}).g ?? '–', opp: (T[V.bbm.opp] || {}).g ?? '–' } };
    let h = `<div class="card"><div class="h"><span>Next week vs ${esc(M.teamName(y.next.oppTid))}</span><span class="sub">${esc(y.next.start || '')} to ${esc(y.next.end || '')}</span></div>`;
    h += `<div class="hl3"><i class="fd ${r.lean.k}"></i><span><b>${r.E.toFixed(1)} of ${V.ncat}</b> categories expected (Matchup Monster; you need ${V.need}) · <b>${r.games.me}</b> games for you, <b>${r.games.opp}</b> for them</span></div>`;
    // their actual Yahoo results so far (shown as facts; the forecast above comes from BBM projections only)
    const pf = M.prof && M.prof.teams[String(y.next.oppTid)];
    if (pf && pf.weeks) { const lb = c => ((H && H.LBL) || {})[c] || c; const by = M.ctx.cats.filter(c => pf.cat[c] && pf.cat[c].n).map(c => ({ c, r: (pf.cat[c].w + pf.cat[c].t / 2) / pf.cat[c].n }));
      const won = by.filter(x => x.r > 0.6).map(x => lb(x.c)), lost = by.filter(x => x.r < 0.4).map(x => lb(x.c)); const one = pf.weeks === 1;
      h += `<div class="sub" style="margin-top:8px">Their Yahoo results so far (${pf.weeks} week${one ? '' : 's'}, ${pf.w}-${pf.l}-${pf.t}):${won.length ? ` ${one ? 'won' : 'won most weeks in'} <b>${esc(won.join(', '))}</b>` : ''}${won.length && lost.length ? ';' : ''}${lost.length ? ` ${one ? 'lost' : 'lost most weeks in'} <b>${esc(lost.join(', '))}</b>` : ''}${!won.length && !lost.length ? ' even across categories' : ''}.</div>`; }
    return h + '</div>';
  }
  root.CTX = { tmReading, otherLine, sameInputs, tmVerdict, periodEvidence, tradeDetails, tradeRankScreen, playoffSchedule, projScore, fillRows, profiles, schedOf, curWeek, weekModel, model, freshness, tradeCard, addCard, listCard, liveCard, nextCard };
})(typeof window !== 'undefined' ? window : globalThis);
