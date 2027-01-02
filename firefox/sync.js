// Sync: reads Yahoo (official API when connected, else your signed-in Yahoo pages) and drives BBM Matchup Monster with your BBM session.
// Runs from the add-on's background (no tabs needed) and from the panel. Full sync every ~6 h: this week, next week, league rosters,
// settings, transactions, NBA schedule, last week's result. Light sync every ~30 min: this week. Every request is logged for diagnostics.
if (!globalThis.browser && globalThis.chrome) globalThis.browser = chrome;
(function (root) {
  const BBM = 'https://basketballmonster.com/matchupmonster.aspx';
  const YH = 'https://basketball.fantasysports.yahoo.com';
  const NBA = 'https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json';
  const usToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  const addDay = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  // the dates a week covers in the daily log of Yahoo week numbers: startSure / endSure when the day before / after is logged as the next week over
  function SYNC_weekSpan(days, w) { if (!w || !days) return null; const ds = Object.keys(days).filter(d => days[d] === w).sort(); if (!ds.length) return null;
    const start = ds[0], end = ds[ds.length - 1]; return { start, end, startSure: days[addDay(start, -1)] === w - 1, endSure: days[addDay(end, 1)] === w + 1 }; }
  const mondayOf = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const strip = s => String(s || '').replace(/\s*\((Yahoo|ESPN|Fantrax|Sleeper)!?\)\s*$/i, '').replace(/\s+/g, ' ').trim();
  const ST = () => root.STORE || browser.storage.local;
  const put = o => ST().set(o);
  // ---------- traced HTTP ----------
  let TR = null; // current trace array
  // the sync lock is refreshed as steps happen, so a long sync is never mistaken for a dead one (two syncs at once would scramble BBM's page state)
  let beat = 0;
  const trace = (step, ok, info) => { if (TR) TR.push({ t: Date.now(), step, ok, info: info == null ? '' : String(info).slice(0, 300) });
    if (lockBy && Date.now() - beat > 20e3) { beat = Date.now(); try { put({ syncLock: { ts: beat, by: lockBy, step } }); } catch (e) {} } };
  const NM = globalThis.NAMES || require('./names.js'); const nk = NM.key; // one name rule for every page (names.js)
  // a sign-in problem (as opposed to a site or network problem): the sync stops asking and the panel shows one button to fix it
  const authErr = (site, msg) => { const e = new Error(msg); e.auth = site; return e; };
  const sleep = ms => new Promise(z => setTimeout(z, ms));
  // ---------- Basketball Monster asks side by side (owner, 21 Dec: a sync took 15 minutes) ----------
  // Find Free Agents, Find Trades and Analyze Add/Drop each post one ask per player from the same page copy, so the asks don't depend on
  // each other. Each takes Basketball Monster about 3.5 seconds to work out. The first list of a session measures it: one ask alone, then four
  // at once; four at once is kept only when it comes back in under twice the time of one (the site really answers them side by side),
  // otherwise one at a time, as before. Measured again every 6 hours. Every answer still goes through its own checks (period, echo, player).
  let PAR = null; // { w, t1, t4, ts }
  let DEEP = null; // the slow part of a sync while it runs: { stop, tick }
  const pauseErr = () => { const e = new Error('Paused for a newer sync'); e.pause = true; return e; };
  async function each(items, fn) { const n = items.length; let done = 0; const tick = () => { done++; if (DEEP && DEEP.tick) DEEP.tick(done, n); };
    const stop = () => { if (DEEP && DEEP.stop) throw pauseErr(); };
    let i = 0; if (DEEP && DEEP.tick) DEEP.tick(0, n);
    if ((!PAR || Date.now() - PAR.ts > 6 * 3600e3) && n >= 5) { stop(); let t = Date.now(); await fn(items[0], 0); tick(); const t1 = Date.now() - t;
      stop(); t = Date.now(); await Promise.all([1, 2, 3, 4].map(k => fn(items[k], k).then(tick))); const t4 = Date.now() - t;
      PAR = { w: t4 < 2 * t1 ? 4 : 1, t1, t4, ts: Date.now() }; i = 5;
      trace('Basketball Monster side by side', true, (PAR.w > 1 ? 'four at once' : 'one at a time') + ': one ask ' + (t1 / 1000).toFixed(1) + ' s, four at once ' + (t4 / 1000).toFixed(1) + ' s');
      try { await put({ bbmPar: PAR }); } catch (e) {} }
    const w = PAR ? PAR.w : 1; let next = i;
    const worker = async () => { while (next < n) { stop(); const k = next++; await fn(items[k], k); tick(); } };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(w, n - i)) }, worker)); }
  // the leagues Basketball Monster has (its league menu, saved whenever one of its pages opens). A league it doesn't have gets nothing from
  // Sixth Man (every number comes from it), so it is never synced or shown (owner, 21 Dec: the practice league). No list seen yet: every league.
  let bbmNames = null;
  const onBbm = (name, names) => { const s = strip(name); if (!s || !names || !names.length) return true; return names.some(n => n === s || s.indexOf(n) === 0 || n.indexOf(s) === 0); };
  // every request: 45 s timeout, up to 3 tries with a pause when a site is slow, down or busy (network, 5xx, 429, Yahoo's 999)
  async function req(url, opt, label) {
    const t0 = Date.now(); let r = null, text = '', lastErr = null;
    for (let i = 0; i < 3; i++) {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; const tm = ctl && setTimeout(() => ctl.abort(), 45e3);
      try { r = await fetch(url, Object.assign({ credentials: 'include', cache: 'no-store' }, opt || {}, ctl ? { signal: ctl.signal } : {})); text = await r.text(); lastErr = null; }
      catch (e) { r = null; lastErr = e; }
      finally { if (tm) clearTimeout(tm); }
      const busy = !r || r.status >= 500 || r.status === 429 || r.status === 999;
      if (!busy || i === 2) break;
      trace(label, true, (r ? 'status ' + r.status : 'network ' + (lastErr && lastErr.name === 'AbortError' ? 'timeout' : 'error')) + ', trying again'); await sleep(i ? 8000 : 2500);
    }
    if (!r) { trace(label, false, 'network error: ' + (lastErr && lastErr.name === 'AbortError' ? 'timed out' : lastErr && lastErr.message));
      // a Yahoo page that won't load is usually Yahoo bouncing you to its sign-in page
      if (/fantasysports\.yahoo\.com/.test(url) && await yahooSignedOut()) throw authErr('yahoo', 'Yahoo signed you out');
      throw new Error(label + ': network error'); }
    trace(label, r.ok, (opt && opt.method || 'GET') + ' ' + url.replace(/^https?:\/\/[^/]+/, '') + ' → ' + r.status + ', ' + Math.round(text.length / 1024) + ' KB, ' + (Date.now() - t0) + ' ms');
    if (/fantasysports\.yahoo\.com/.test(url) && /login\.yahoo\.com/.test(r.url || '')) throw authErr('yahoo', 'Yahoo signed you out');
    if (!r.ok) throw new Error(label + ' returned ' + r.status); return text;
  }
  async function yahooSignedOut() { try { const r = await fetch(YH + '/nba', { credentials: 'include', cache: 'no-store', redirect: 'manual' }); return r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400); } catch (e) { return false; } }
  // ---------- Basketball Monster sign-in: signed-in pages carry a Logout link; if it's missing, sign in again with your saved details ----------
  const BBMH = 'https://basketballmonster.com';
  const bbmIn = t => /Logout\.aspx/i.test(t);
  const unhide = s => { try { const k = s.split('.'); return decodeURIComponent(escape(atob(k[1]).split('').map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ k[0].charCodeAt(i % k[0].length))).join(''))); } catch (e) { return ''; } };
  async function bbmLogin() {
    const a = (await ST().get('bbmAuth')).bbmAuth; if (!a || !a.user || !a.pass) return { ok: false, why: 'none' };
    // don't hammer BBM with a wrong password: after two failures wait an hour before trying again
    if ((a.fails || 0) >= 2 && Date.now() - (a.failTs || 0) < 3600e3) return { ok: false, why: 'paused' };
    let ok = false, why = '';
    try {
      const page = await req(BBMH + '/Login.aspx', null, 'BBM sign-in page'); if (bbmIn(page)) ok = true;
      else { const d = html(page); const pw = d.querySelector('input[type=password]'); if (!pw) throw new Error('no sign-in form on Basketball Monster');
        const form = pw.closest('form') || d.querySelector('form'); const all = [...form.querySelectorAll('input')];
        const user = all.slice(0, all.indexOf(pw)).reverse().find(i => i.name && /^(text|email|)$/i.test(i.getAttribute('type') || '') && !/search/i.test(i.name + (i.id || '')));
        if (!user) throw new Error('no email box on the sign-in form');
        const b = serialize(d, { __EVENTTARGET: '', __EVENTARGUMENT: '' }, null); b.set(user.name, a.user); b.set(pw.name, unhide(a.pass));
        all.filter(i => i.getAttribute('type') === 'checkbox' && /remember|persist|keep|stay/i.test((i.name || '') + (i.id || '') + ((d.querySelector('label[for="' + i.id + '"]') || {}).textContent || ''))).forEach(i => b.set(i.name, i.getAttribute('value') || 'on'));
        const btn = [...form.querySelectorAll('input[type=submit], button')].find(x => /log ?in|sign ?in|submit/i.test((x.getAttribute('value') || '') + (x.textContent || '') + (x.name || ''))) || form.querySelector('input[type=submit]');
        if (btn && btn.name) b.set(btn.name, btn.getAttribute('value') || '');
        const link = !btn && [...form.querySelectorAll('a[href*="__doPostBack"]')].find(x => /log ?in|sign ?in/i.test(x.textContent || '')); if (link) b.set('__EVENTTARGET', (link.getAttribute('href').match(/__doPostBack\('([^']+)'/) || [])[1] || '');
        const action = new URL(form.getAttribute('action') || 'Login.aspx', BBMH + '/Login.aspx').href;
        // the password only ever goes to Basketball Monster, over https, whatever the sign-in form says
        { const u = new URL(action); if (u.protocol !== 'https:' || !/^(www\.)?basketballmonster\.com$/i.test(u.hostname)) throw new Error('the sign-in form points away from Basketball Monster (' + u.hostname + '): password not sent'); }
        const t = await req(action, { method: 'POST', body: b, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 'BBM sign-in');
        ok = bbmIn(t) || bbmIn(await req(BBMH + '/default.aspx', null, 'BBM sign-in check')); if (!ok) why = 'Basketball Monster didn\'t accept the saved email and password'; }
    } catch (e) { why = e.message; }
    trace('BBM automatic sign-in', ok, ok ? 'signed in' : why);
    const cur = (await ST().get('bbmAuth')).bbmAuth || a; await put({ bbmAuth: Object.assign({}, cur, ok ? { fails: 0, failTs: null, lastOk: Date.now(), lastErr: null } : { fails: (cur.fails || 0) + 1, failTs: Date.now(), lastErr: why }) });
    return { ok, why };
  }
  // open a members page; if BBM has signed you out, sign in again and reopen it
  async function bbmGet(url, label) {
    let t = await req(url, null, label); if (bbmIn(t)) return t;
    const r = await bbmLogin(); if (r.ok) { t = await req(url, null, label + ' (after signing in)'); if (bbmIn(t)) return t; }
    throw authErr('bbm', r.why === 'none' ? 'Basketball Monster signed you out' : 'Basketball Monster signed you out and automatic sign-in failed' + (r.why && r.why !== 'paused' ? ': ' + r.why : ''));
  }
  const html = t => new DOMParser().parseFromString(t, 'text/html');
  // ---------- ASP.NET WebForms postbacks (exactly what the page sends when you click) ----------
  function serialize(doc, over, click, skip) {
    const f = doc.getElementById('form1') || doc.querySelector('form'); const b = new URLSearchParams();
    f.querySelectorAll('input, select, textarea').forEach(el => {
      const n = el.getAttribute('name'); if (!n || el.disabled || (skip && skip.test(n))) return; const t = (el.getAttribute('type') || '').toLowerCase();
      if (['submit', 'button', 'image', 'reset', 'file'].includes(t)) return;
      if ((t === 'checkbox' || t === 'radio') && !el.hasAttribute('checked')) return;
      if (el.tagName === 'SELECT') { const o = el.querySelector('option[selected]') || el.querySelector('option'); if (o) b.append(n, o.getAttribute('value') != null ? o.getAttribute('value') : o.textContent); return; }
      b.append(n, el.getAttribute('value') != null ? el.getAttribute('value') : (t === 'checkbox' || t === 'radio' ? 'on' : (el.textContent || '')));
    });
    Object.entries(over || {}).forEach(([k, v]) => v === null ? b.delete(k) : b.set(k, v)); if (click) b.set(click[0], click[1]);
    return b;
  }
  const val = (d, id) => { const s = d.querySelector('select[name="' + id + '"], input[name="' + id + '"]') || d.getElementById(id); if (!s) return null; if (s.tagName === 'SELECT') { const o = s.querySelector('option[selected]'); return o ? o.getAttribute('value') : null; } return s.getAttribute('value'); };
  // any message BBM shows on the page (validation errors etc.), for diagnostics
  const bbmMsg = d => { const el = [...d.querySelectorAll('.alert, .text-danger, .validation-summary-errors, .error, [id$=ErrorLabel], [id$=MessageLabel], span[style*="Red"], font[color=red]')].map(e => (e.textContent || '').replace(/\s+/g, ' ').trim()).filter(t => t.length > 3 && t.length < 300); return el[0] || ''; };
  // what the main part of a Matchup Monster page says (after the menus), for diagnostics
  const pageText = d => { const t = ((d.body || d.documentElement || {}).textContent || '').replace(/\s+/g, ' '); const i = Math.max(t.indexOf('Clear All'), t.indexOf('Show Help')); return (i >= 0 ? t.slice(i, i + 260) : t.slice(-260)).trim(); };
  async function post(doc, over, click, label, skip) {
    const t = await req(BBM, { method: 'POST', body: serialize(doc, Object.assign({ __EVENTTARGET: '', __EVENTARGUMENT: '' }, over), click, skip), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, label);
    const d = html(t); if (!d.getElementById('Team1DD')) { trace(label, false, 'response was not Matchup Monster'); if (!bbmIn(t)) throw authErr('bbm', 'Basketball Monster signed you out'); throw new Error('Basketball Monster did not return Matchup Monster'); }
    if (t.length < 400e3) { const msg = bbmMsg(d); trace(label + ' page', true, 'short page' + (msg ? ': ' + msg : '') + ' · dates ' + val(d, 'StartDateTB') + '→' + val(d, 'EndDateTB')); }
    return d;
  }
  // move Matchup Monster to a date range the way you would: its own This/Next/Previous Week buttons when they fit, else typed dates
  async function setDates(d, t, tag) {
    const cur = val(d, 'StartDateTB'); const wk = t.end === addDay(t.start, 6);
    const btn = !wk ? null : cur && addDay(cur, 7) === t.start ? ['NextWeekButon', 'Next Week'] : cur && addDay(cur, -7) === t.start ? ['PreviousWeekButon', 'Previous Week'] : t.start === mondayOf(usToday()) ? ['ThisWeekButon', 'This Week'] : null;
    if (btn) { d = await post(d, {}, btn, tag + ' dates (' + btn[1].toLowerCase() + ')'); if (val(d, 'StartDateTB') === t.start && val(d, 'EndDateTB') === t.end) return d; }
    // typed dates; leave out the old week's game ticks, which don't belong to the new range
    return post(d, { StartDateTB: t.start, EndDateTB: t.end }, ['SetDatesButon', 'Update'], tag + ' dates', /^MD_/);
  }
  // drive Matchup Monster to: league, you, opponent, dates; import Yahoo lineups; process; read
  // tick your Matchup Monster games (in the page d, before it's posted) to the plan: started = ticked, benched = not; days already
  // played, and players the plan doesn't list that day, are left alone. Returns how many ticks changed.
  function tickPlan(d, m, pl, today, changes) { const D = new Map(pl.days.filter(x => x.open !== false && x.date >= today).map(x => [x.date, x])); let n = 0;
    m.players.filter(p => p.side === 0 && p.type === 'cur').forEach(p => p.games.forEach(gm => { const dd = gm && !gm.fin && gm.cb && m.days[gm.day] && D.get(m.days[gm.day].date); if (!dd) return;
      const on = dd.start.some(x => NM.same(x, p.name)); if (!on && !dd.bench.some(x => NM.same(x, p.name))) return; const el = d.getElementById(gm.cb); if (!el || el.hasAttribute('checked') === on) return;
      if (on) el.setAttribute('checked', 'checked'); else el.removeAttribute('checked');
      if (changes) changes.set(gm.cb, on);
      n++; }));
    return n; }
  function matchupChecks(m, t) {
    return [['league', strip(m.league) === strip(t.league)], ['you', !t.myTid || (m.t1 && m.t1.id === String(t.myTid))],
      ['opponent', !t.oppTid || (m.t2 && m.t2.id === String(t.oppTid))], ['dates', m.start === t.start && m.end === t.end]];
  }
  function confirmsPlan(d, changes) {
    return changes.size > 0 && [...changes].every(([id, expected]) => {
      const tick = d.getElementById(id);
      return tick && tick.checked === expected;
    });
  }
  // (2 Jan) Basketball Monster's Import Provider Selections ticks no games since 31 Dec, in either league or any week, so both teams' games are
  // ticked here from Yahoo's own daily lineups, the thing it imported. Same as its old import on every game of 21-27 Dec (241 of 241).
  // A finished game with no stats (he didn't play) is never ticked. L = { me, opp }: date -> names starting on Yahoo.
  function tickLineups(d, L) { const m = root.MMPARSE(d, true); let n = 0; if (!m || m.error) return 0;
    m.players.filter(p => p.type !== 'fa').forEach(p => p.games.forEach(g => { const day = g && g.cb && m.days[g.day], st = day && (p.side === 0 ? L.me : L.opp)[day.date]; if (!st) return;
      const el = d.getElementById(g.cb); if (!el) return; const on = st.some(x => NM.same(x, p.name)) && !(g.fin && g.val == null && g.min == null);
      if (on) { el.setAttribute('checked', 'checked'); n++; } else el.removeAttribute('checked'); }));
    return n; }
  // who a team starts on a day, from its Yahoo page for that date (any team's page; the page must say it's showing that date)
  function dayStarters(d, date) {
    const shown = (d.querySelector('input[name=date]') || {}).value === date || [...d.querySelectorAll('a.Navtarget[href*="date="]')].some(a => (a.getAttribute('href') || '').includes('date=' + date));
    const rows = [...d.querySelectorAll('tr')].map(tr => ({ pl: tr.querySelector('.pos-label[data-pos]'), a: tr.querySelector('.ysf-player-name a.name, a.name') })).filter(r => r.pl && r.a);
    if (!shown || !rows.length) return null;
    return rows.filter(r => !/^(BN|IL\+?|NA)$/.test(r.pl.getAttribute('data-pos'))).map(r => (r.a.getAttribute('title') || r.a.textContent || '').trim()).filter(Boolean); }
  // both teams' starters for every day of a matchup, kept in oplu:<lid> (a past day for good, today 10 minutes, later days 2 hours). null = a day couldn't be read
  async function weekLineups(lid, myTid, oppTid, start, end) { const k = 'oplu:' + lid, t0 = usToday(), got = await ST().get([k, 'ylu:' + lid]), kept = got[k] || {}, ylu = got['ylu:' + lid] || {}, out = {}; let fail = null, read = 0;
    for (const [side, tid] of [['me', String(myTid)], ['opp', String(oppTid)]]) { const T = kept[tid] = kept[tid] || {}, o = out[side] = {};
      for (let date = start; date <= end; date = addDay(date, 1)) { const y = side === 'me' && ylu[date], e = T[date], fresh = x => x && (x.final || Date.now() - x.ts < (date === t0 ? 10 : 120) * 60e3);
        if (y && y.rows && fresh(y)) { o[date] = y.rows.filter(r => !/^(BN|IL\+?|NA)$/.test(r.slot)).map(r => r.name); continue; }
        if (fresh(e)) { o[date] = e.start; continue; }
        try { const st = dayStarters(html(await req(`${YH}/nba/${lid}/${tid}/team?date=${date}`, null, 'Yahoo lineup ' + tid + ' ' + date)), date); read++;
          if (!st) throw new Error('no lineup for ' + date + ' on the page'); o[date] = st; T[date] = Object.assign({ ts: Date.now(), start: st }, date < t0 ? { final: true } : {}); }
        catch (x) { if (x.auth) throw x; fail = 'team ' + tid + ' ' + date + ': ' + x.message; break; } }
      if (fail) break; }
    Object.values(kept).forEach(T => Object.keys(T).forEach(x => { if (x < addDay(t0, -15)) delete T[x]; })); if (read) await put({ [k]: kept });
    trace('Yahoo lineups ' + start, !fail, fail || read + ' days read'); return fail ? null : out; }
  // (2 Jan, owner) Matchup Monster shows the results table after Save Selections; its Process button stopped giving one on 31 Dec. Save first,
  // which also keeps the ticks just set; the old Process only when the page has no Save button or still shows no results
  const noTable = d => { const m = root.MMPARSE(d); return !!(m && m.error && /Final/.test(m.error)); };
  async function score(d, label) {
    if (!d.querySelector('[name="SaveButton"]')) return post(d, {}, null, label);
    const s = await post(d, {}, ['SaveButton', 'Save Selections'], label + ' (save selections)');
    return noTable(s) ? post(s, {}, null, label) : s;
  }
  async function bbmWeek(t, tag) {
    // the lineups to add up: Yahoo's, ticked here; only when Yahoo can't be read, Basketball Monster's own import
    const L = !t.noImport && t.lid && t.myTid && t.oppTid ? await weekLineups(t.lid, t.myTid, t.oppTid, t.start, t.end) : null;
    const fill = async lbl => { if (L) { const n = tickLineups(d, L); trace(lbl + ' (ticked from Yahoo)', n > 0, n + ' games'); if (n) return d; } return post(d, {}, ['ImportButton', 'Import Provider Selections'], lbl); };
    let d = html(await bbmGet(BBM, tag + ' open'));
    if (!d.getElementById('Team1DD')) { trace(tag + ' open', false, 'no Matchup Monster form'); throw new Error('Matchup Monster page looks different (Basketball Monster may be updating)'); }
    const opts = [...d.querySelectorAll('#pageTitleRowLeague option')].map(o => ({ id: o.getAttribute('value'), name: strip(o.textContent) }));
    const lo = opts.find(o => o.name === strip(t.league)) || opts.find(o => strip(t.league).indexOf(o.name) === 0 || o.name.indexOf(strip(t.league)) === 0);
    if (opts.length && !lo) { trace(tag + ' league', false, 'BBM leagues: ' + opts.map(o => o.name).join(', ')); throw new Error('Basketball Monster has no league called "' + t.league + '"'); }
    if (lo && val(d, 'pageTitleRowLeague') !== lo.id) d = await post(d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: lo.id }, null, tag + ' league');
    if (t.myTid && val(d, 'Team1DD') !== String(t.myTid)) d = await post(d, { __EVENTTARGET: 'Team1DD', Team1DD: String(t.myTid) }, null, tag + ' your team');
    if (val(d, 'StartDateTB') !== t.start || val(d, 'EndDateTB') !== t.end) d = await setDates(d, t, tag);
    // (14 Dec) Matchup Monster can switch your team when the dates or the opponent change (Mad dogs, week of 14 Dec: the page came back
    // as Tall White and chopped v your opponent). Re-check both teams after every change, not only before the dates
    const teamsRight = async (lbl) => { for (let i = 0; i < 2; i++) { let moved = false;
        if (t.myTid && val(d, 'Team1DD') !== String(t.myTid)) { d = await post(d, { __EVENTTARGET: 'Team1DD', Team1DD: String(t.myTid) }, null, tag + ' your team' + lbl); moved = true; }
        if (t.oppTid && val(d, 'Team2DD') !== String(t.oppTid)) { d = await post(d, { __EVENTTARGET: 'Team2DD', Team2DD: String(t.oppTid) }, null, tag + ' opponent' + lbl); moved = true; }
        if (!moved) return; } };
    await teamsRight(' (after dates)');
    if (t.oppTid && ![...d.querySelectorAll('select[name="Team2DD"] option')].some(o => o.getAttribute('value') === String(t.oppTid))) trace(tag + ' opponent', false, 'team ' + t.oppTid + " isn't in Basketball Monster's team list: " + [...d.querySelectorAll('select[name="Team2DD"] option')].map(o => o.getAttribute('value') + '=' + (o.textContent || '').trim()).join(', '));
    if (t.oppTid && val(d, 'Team2DD') !== String(t.oppTid)) d = await post(d, { __EVENTTARGET: 'Team2DD', Team2DD: String(t.oppTid) }, null, tag + ' opponent');
    const fa = val(d, 'TopFreeAgentsDD'); if (fa != null && +fa < 50) d = await post(d, { __EVENTTARGET: 'TopFreeAgentsDD', TopFreeAgentsDD: '50' }, null, tag + ' free agents 50');
    if (!t.noImport) d = await fill(tag + ' import Yahoo lineups');
    d = await score(d, tag + ' process');
    const teams = [...d.querySelectorAll('#Team1DD option')].map(o => ({ tid: o.getAttribute('value'), name: (o.textContent || '').trim() })).filter(x => x.tid);
    let m = root.MMPARSE(d), selections = t.noImport ? null : "yahoo";
    // a week that hasn't started can come back without the results table until games are ticked: tick all remaining games and process again
    if (m && m.error && /Final/.test(m.error)) { try { trace(tag + ' empty page', true, pageText(d)); d = await post(d, {}, ['SelectAllRemainingButton', 'Select All Remaining'], tag + ' select all remaining games'); d = await score(d, tag + ' process again'); m = root.MMPARSE(d); selections = "all"; } catch (e) { trace(tag + ' select all', false, e.message); } }
    // still nothing: let BBM rebuild the week its own way (its week buttons instead of typed dates), then refresh the league's
    // rosters from Yahoo and try once more. Each attempt re-applies league, team, dates and opponent, ticks the remaining games and processes
    if (m && m.error && /Final/.test(m.error)) {
      const redo = async (how) => { try {
          if (how === 'refresh') d = await post(d, {}, ['pageTitleRowRefresh', ''], tag + ' refresh rosters');
          if (lo && val(d, 'pageTitleRowLeague') !== lo.id) d = await post(d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: lo.id }, null, tag + ' league (again)');
          if (t.myTid && val(d, 'Team1DD') !== String(t.myTid)) d = await post(d, { __EVENTTARGET: 'Team1DD', Team1DD: String(t.myTid) }, null, tag + ' your team (again)');
          const wkBtn = t.start === mondayOf(usToday()) ? ['ThisWeekButon', 'This Week'] : t.start === addDay(mondayOf(usToday()), 7) ? ['ThisWeekButon', 'This Week'] : null;
          if (wkBtn) { d = await post(d, {}, wkBtn, tag + ' this week button'); if (t.start !== mondayOf(usToday()) && val(d, 'StartDateTB') !== t.start) d = await post(d, {}, ['NextWeekButon', 'Next Week'], tag + ' next week button'); }
          if (val(d, 'StartDateTB') !== t.start || val(d, 'EndDateTB') !== t.end) d = await post(d, { StartDateTB: t.start, EndDateTB: t.end }, ['SetDatesButon', 'Update'], tag + ' dates (again)');
          if (t.oppTid && val(d, 'Team2DD') !== String(t.oppTid)) d = await post(d, { __EVENTTARGET: 'Team2DD', Team2DD: String(t.oppTid) }, null, tag + ' opponent (again)');
          if (!t.noImport) d = await fill(tag + ' import Yahoo lineups (again)');
          if (!L) d = await post(d, {}, ['SelectAllRemainingButton', 'Select All Remaining'], tag + ' select all remaining (again)'); d = await score(d, tag + ' process (' + how + ')');
          const m2 = root.MMPARSE(d); trace(tag + ' retry: ' + how, !!(m2 && !m2.error), m2 && m2.error ? m2.error : m2 ? m2.players.length + ' rows' : 'parse failed'); return m2; } catch (e) { trace(tag + ' retry: ' + how, false, e.message); return null; } };
      for (const how of ['week buttons', 'refresh']) { const m2 = await redo(how); if (m2 && !m2.error) { m = m2; selections = L ? 'yahoo' : 'all'; break; } } }
    // every remaining game ticked but none already played: part of the week passed off as all of it. Not used (the last good copy stays)
    if (m && !m.error && selections === 'all') { const g = m.players.filter(p => p.type !== 'fa').flatMap(p => p.games).filter(x => x && x.fin && x.val != null); if (g.length && !g.some(x => x.on)) m = { error: 'No Final table for the whole week: games already played are missing.' }; }
    if (!m || m.error) {
      // what Basketball Monster showed, kept for the diagnostics report: the dropdowns' choices and how many game ticks and tables came back
      const opt = id => [...d.querySelectorAll('select[name="' + id + '"] option')].map(o => (o.hasAttribute('selected') ? '*' : '') + o.getAttribute('value') + '=' + (o.textContent || '').trim().slice(0, 24)).join(', ');
      const info = { ts: Date.now(), tag, want: { league: t.league, me: t.myTid, opp: t.oppTid, start: t.start, end: t.end }, league: opt('pageTitleRowLeague'), team1: opt('Team1DD'), team2: opt('Team2DD'), dates: val(d, 'StartDateTB') + '→' + val(d, 'EndDateTB'),
        gameTicks: d.querySelectorAll('input[name^="MD_"]').length, tables: d.querySelectorAll('table').length, msg: bbmMsg(d), text: pageText(d) };
      try { await put({ ['bbmFail:' + (t.league || '')]: info }); } catch (e) {}
      trace(tag + ' read', false, ((m && m.error) || 'parse failed') + ' · team 1 ' + val(d, 'Team1DD') + ', team 2 ' + val(d, 'Team2DD') + ' (wanted ' + t.myTid + ' v ' + t.oppTid + ') · ' + info.gameTicks + ' game ticks · ' + pageText(d));
      throw new Error(/Final/.test((m && m.error) || '') ? 'Basketball Monster showed no results for this matchup (team ' + val(d, 'Team1DD') + ' v ' + val(d, 'Team2DD') + ', ' + t.start + ' to ' + t.end + ')' : (m && m.error) || 'Could not read Matchup Monster'); }
    // BBM can lag behind Yahoo pickups: if your Yahoo roster has players BBM doesn't, ask BBM to refresh rosters and read again
    if (t.yNames && t.yNames.length) { const bb = m.players.filter(p => p.side === 0 && p.type !== 'fa'); const miss = t.yNames.filter(n => !bb.some(p => NM.same(p.name, n)));
      if (miss.length) { trace(tag + ' roster check', false, 'BBM missing ' + miss.join(', ') + ': refreshing rosters');
        try { d = await post(d, {}, ['pageTitleRowRefresh', ''], tag + ' refresh rosters'); if (!t.noImport) d = await fill(tag + ' import Yahoo lineups'); d = await score(d, tag + ' process');
          const m2 = root.MMPARSE(d); if (m2 && !m2.error) { m = m2; selections = t.noImport ? null : 'yahoo'; } } catch (e) { trace(tag + ' refresh rosters', false, e.message); } }
      else trace(tag + ' roster check', true, 'BBM roster matches Yahoo'); }
    // the co-pilot's planned lineup (plan:<league>, under 12 hours old): tick your games for exactly the days and players it
    // plans, and process again, so Matchup Monster's win chances are for the lineup the Lineup page shows. Anyone the plan
    // doesn't mention that day keeps Yahoo's imported tick.
    const pl = t.planOf && t.planOf(m.league);
    if (pl && pl.days && Date.now() - (pl.ts || 0) < 12 * 3600e3 && (pl.me == null || pl.me === m.me)) {
      const changes = new Map();
      const n = tickPlan(d, m, pl, usToday(), changes);
      if (!n) m.planned = { ts: pl.ts, changed: 0 }; // Yahoo already has it
      if (n) {
        try {
          d = await score(d, tag + ' process your planned lineup');
          const updated = root.MMPARSE(d);
          if (updated && !updated.error && matchupChecks(updated, t).every(([, ok]) => ok) && confirmsPlan(d, changes)) {
            m = updated;
            m.planned = { ts: pl.ts, changed: n };
            trace(tag + ' planned lineup', true, n + ' game ticks confirmed');
          } else trace(tag + ' planned lineup', false, 'Basketball Monster did not confirm the planned selections');
        } catch (e) { trace(tag + ' planned lineup', false, e.message); }
      }
    }
    // the read came back for the wrong teams: set both again (Team 1 forced even if the form claims it's right), import, process, read once more
    // first on this page, then once more from a fresh page load with every step again
    const wrongTeams = () => matchupChecks(m, t).some(([name, ok]) => !ok && (name === 'you' || name === 'opponent'));
    for (let att = 0; att < 2 && wrongTeams(); att++) {
      try { trace(tag + ' wrong teams', false, 'read ' + (m.t1 || {}).id + ' v ' + (m.t2 || {}).id + ', wanted ' + t.myTid + ' v ' + t.oppTid + (att ? ': reopening Matchup Monster' : ': setting them again'));
        if (att) { d = html(await bbmGet(BBM, tag + ' reopen'));
          if (lo && val(d, 'pageTitleRowLeague') !== lo.id) d = await post(d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: lo.id }, null, tag + ' league (reopen)');
          if (val(d, 'StartDateTB') !== t.start || val(d, 'EndDateTB') !== t.end) d = await setDates(d, t, tag + ' (reopen)'); }
        if (t.myTid) d = await post(d, { __EVENTTARGET: 'Team1DD', Team1DD: String(t.myTid) }, null, tag + ' your team (forced)');
        await teamsRight(' (again)');
        if (!t.noImport) d = await fill(tag + ' import Yahoo lineups (teams)');
        d = await score(d, tag + ' process (teams)'); const m2 = root.MMPARSE(d); if (m2 && !m2.error) { m = m2; selections = t.noImport ? null : 'yahoo'; } } catch (e) { trace(tag + ' wrong teams', false, e.message); } }
    const bad = matchupChecks(m, t).filter(([, ok]) => !ok).map(([name]) => name);
    trace(tag + ' read', !bad.length, `${m.league} · ${m.me} vs ${m.opp} · ${m.start}→${m.end} · ${m.players.length} rows · ${m.cats.length} cats${bad.length ? ' · WRONG: ' + bad.join(', ') : ''}`);
    if (bad.length) throw new Error('Matchup Monster did not switch ' + bad.join(' / ') + ' (stayed on ' + m.start + ', ' + m.me + ' vs ' + m.opp + ')');
    m.ts = Date.now(); m.src = 'sync'; m.teams = teams; m.selections = selections; return m;
  }
  // ---------- BBM projections exports (Weekly Projections views, projections CSV, Josh comments) ----------
  const WEEKLY = 'https://basketballmonster.com/weeklyprojections.aspx', PROJ = 'https://basketballmonster.com/projections.aspx';
  // how old each piece may get before it's fetched again (minutes)
  const FRESH = { rest: 180, next: 180, ros: 180, po: 1440, form: 1440, season: 720, proj: 1440, com: 1440 };
  async function postAt(url, doc, over, click, label, expectCsv) {
    const r = await req(url, { method: 'POST', body: serialize(doc, Object.assign({ __EVENTTARGET: '', __EVENTARGUMENT: '' }, over), click), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, label);
    if (expectCsv) { if (/^\s*</.test(r)) { trace(label, false, 'got a web page instead of a CSV (signed out?)'); throw new Error('BBM export did not return a CSV'); } return r; }
    const d = html(r); if (!d.querySelector('[name=pageTitleRowLeague]')) { trace(label, false, 'response was not a BBM page (signed out?)'); throw new Error('Basketball Monster did not return the page (signed out?)'); }
    // the league menu is kept by Basketball Monster per account: another computer syncing at the same time can switch it mid-read
    const want = (over && over.pageTitleRowLeague) || val(doc, 'pageTitleRowLeague'), got = val(d, 'pageTitleRowLeague');
    if (want && got && want !== got) { trace(label, false, 'Basketball Monster answered for another league'); throw new Error('Basketball Monster answered for another league (is another computer syncing?)'); } return d;
  }
  async function bbmOpen(url, league, tag) {
    let d = html(await bbmGet(url, tag + ' open'));
    if (!d.querySelector('[name=pageTitleRowLeague]')) { trace(tag + ' open', false, 'no league menu on the page'); throw new Error(tag + ' page looks different (Basketball Monster may be updating)'); }
    const opts = [...d.querySelectorAll('[name=pageTitleRowLeague] option')].map(o => ({ id: o.getAttribute('value'), name: strip(o.textContent) }));
    { const ns = opts.map(o => o.name).filter(Boolean).sort(); if (ns.length && ns.join('|') !== (bbmNames || []).join('|')) { bbmNames = ns; try { await put({ bbmLeagues: { ts: Date.now(), names: ns } }); } catch (e) {} } }
    const lo = opts.find(o => o.name === strip(league)) || opts.find(o => strip(league).indexOf(o.name) === 0 || o.name.indexOf(strip(league)) === 0);
    if (!lo) { trace(tag + ' league', false, 'BBM leagues: ' + opts.map(o => o.name).join(', ')); throw new Error('Basketball Monster has no league called "' + league + '"'); }
    if (val(d, 'pageTitleRowLeague') !== lo.id) d = await postAt(url, d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: lo.id }, null, tag + ' league');
    if (url === TM) { const rs = rosBox(d); if (rs && !rs.hasAttribute('checked')) { d = await postAt(url, d, { __EVENTTARGET: rs.getAttribute('name'), [rs.getAttribute('name')]: rs.getAttribute('value') || 'on' }, null, tag + ' rest of season');
      const r2 = rosBox(d); trace(tag + ' rest of season', !!(r2 && r2.hasAttribute('checked')), 'Trade Monster was left on a date range: ticked Rest of Season again');
      if (!(r2 && r2.hasAttribute('checked'))) throw new Error("Trade Monster's Rest of Season box could not be ticked again"); } }
    return d;
  }
  // Trade Monster's "Rest of Season" box (unticked = a future date range: owner's screenshots, 7 Dec): found by its words, never its id
  function rosBox(d) { return [...d.querySelectorAll('input[type=checkbox]')].find(el => { const id = el.getAttribute('id'); const lab = id && d.querySelector('label[for="' + id + '"]');
    const near = (lab ? lab.textContent : '') + ' ' + ((el.parentElement || {}).textContent || '') + ' ' + ((el.nextSibling || {}).textContent || '');
    return /Rest of Season/i.test(near) && !/Replacement|Good Health|Monster Bar|Punt/i.test((lab ? lab.textContent : '') || ((el.nextSibling || {}).textContent || '')); }) || null; }
  // horizon integrity (9.5 core review): the analysis period an answer page shows. 'ros' = Rest of Season ticked (Basketball Monster's
  // own end date: the page shows no dates for it); 'range' = unticked, with the two dates the page kept; 'unknown' = no such box.
  function tmPeriod(d) { const rs = rosBox(d); if (!rs) return { mode: 'unknown', start: null, end: null }; if (rs.hasAttribute('checked')) return { mode: 'ros', start: null, end: null };
    const b = rangeBoxes(d); return { mode: 'range', start: b ? b[0].getAttribute('value') : null, end: b ? b[1].getAttribute('value') : null }; }
  // a rest-of-season read must come back on Rest of Season; anything else is never filed as rest of season (no silent substitution)
  function rosKept(d, tag) { const p = tmPeriod(d); if (p.mode === 'ros') return true;
    trace(tag, false, 'the answer is not for Rest of Season (' + (p.mode === 'range' ? 'dates ' + p.start + ' to ' + p.end : 'no Rest of Season box on the page') + ')'); return false; }
  const ROS = () => ({ mode: 'ros', start: null, end: null, asked: usToday() });
  // the two date fields of the range (start, end), and how this page writes a date (ISO for date inputs; else d/m or m/d, told apart by today's start)
  function rangeBoxes(d) { const f = [...d.querySelectorAll('input')].filter(el => { const t = (el.getAttribute('type') || '').toLowerCase(), v = el.getAttribute('value') || '', n = el.getAttribute('name') || '';
      return n && (t === 'date' || (t === 'text' && /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(v))); }); return f.length >= 2 ? f.slice(0, 2) : null; }
  function dateWriter(sample, today) { if (!sample || /^\d{4}-\d{2}-\d{2}$/.test(sample)) return iso => iso;
    const m = sample.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); if (!m) return null; const [y, mo, da] = today.split('-').map(Number);
    const dm = +m[1] === da && +m[2] === mo, md = +m[1] === mo && +m[2] === da; const sep = sample.match(/[/.-]/)[0], pad = m[1].length === 2;
    const two = v => pad ? String(v).padStart(2, '0') : String(v); void y;
    if (dm && !md) return iso => { const [a, b, c] = iso.split('-'); return two(+c) + sep + two(+b) + sep + a; };
    if (md && !dm) return iso => { const [a, b, c] = iso.split('-'); return two(+b) + sep + two(+c) + sep + a; };
    return null; }
  const r3 = x => x == null ? null : Math.round(x * 1000) / 1000;
  function projectionRows(rows, full) {
    const out = {};
    for (const r of rows) {
      const st = Object.fromEntries(Object.entries(r.st || {}).filter(([k, v]) => k !== 'm' && Number.isFinite(v)).map(([k, v]) => [k, r3(v)]));
      const row = { g: r.g, lv: r3(r.lv), m: r.m, st };
      if (full) Object.assign(row, { n: r.n, t: r.t, pos: r.pos, inj: r.inj, rank: r.rank }, r.injd ? { injd: r.injd } : {}, r.pv != null ? { pv: r3(r.pv) } : {});
      const cv = Object.fromEntries(Object.entries(r.cv || {}).filter(([, v]) => Number.isFinite(v)));
      if (Object.keys(cv).length) row.cv = cv;
      if (r.notes && r.notes.length) row.notes = r.notes;
      if (r.status) row.status = r.status;
      if (r.role) row.role = r.role;
      if (r.opp) row.opp = r.opp;
      out[r.id] = row;
    }
    return out;
  }
  // your BBM punt settings: PuntV is the average of the category values that aren't punted, so the punted set is the one that reproduces it
  function detectPunt(rows) {
    const R = rows.filter(r => r.cv && r.pv != null && Object.keys(r.cv).length >= 8).slice(0, 200); if (R.length < 30) return null; const cats = Object.keys(R[0].cv);
    const err = S => { let e = 0; R.forEach(r => { let sum = 0, n = 0; cats.forEach(c => { if (!S.includes(c) && r.cv[c] != null) { sum += r.cv[c]; n++; } }); e += Math.abs(sum / Math.max(n, 1) - r.pv); }); return e / R.length; };
    const subs = [[]]; cats.forEach(a => subs.push([a])); cats.forEach((a, i) => cats.slice(i + 1).forEach(b => subs.push([a, b]))); cats.forEach((a, i) => cats.slice(i + 1).forEach((b, j) => cats.slice(i + j + 2).forEach(c => subs.push([a, b, c]))));
    const sc = subs.map(S => ({ S, e: err(S) })).sort((a, b) => a.e - b.e); const best = sc[0];
    return best.e < 0.02 ? { cats: best.S, err: +best.e.toFixed(4), ts: Date.now() } : { cats: [], err: +best.e.toFixed(4), unsure: true, ts: Date.now() };
  }
  // fetch whatever is stale for one league; returns the merged store entry
  // projection revisions (owner, 9 Dec, decision E): one copy a day of Basketball Monster's rest-of-season games, minutes and per-game
  // stats for its top 300 players by value, kept 8 days (bx:<lid>.rev). Display only (what changed since a day); never used in advice.
  const REV_SKIP = new Set(['fga', 'fta', 'fg', 'ft', 'fgm', 'ftm']);
  function revSnap(cur, rows, day) { const top = Object.entries(rows || {}).filter(([, r]) => r && Number.isFinite(r.lv)).sort((a, b) => b[1].lv - a[1].lv).slice(0, 300);
    const snap = {}; top.forEach(([id, r]) => { const st = {}; Object.entries(r.st || {}).forEach(([k, v]) => { if (!REV_SKIP.has(k) && Number.isFinite(v)) st[k] = v; }); snap[id] = { g: r.g, m: r.m, st }; });
    if (!top.length) return; const R = cur.rev || (cur.rev = {}); R[day] = snap; Object.keys(R).sort().slice(0, -8).forEach(d => delete R[d]); }
  async function bx(y0, opt) {
    opt = opt || {}; const key = 'bx:' + y0.lid; const all = await ST().get(key); const cur = all[key] || { ts: {}, views: {}, dd: {}, com: {} };
    const maxAge = Object.assign({}, FRESH, opt.maxAge || {}); const stale = k => opt.force || !cur.ts[k] || Date.now() - cur.ts[k] > maxAge[k] * 60e3;
    const want = ['rest', 'next', 'ros', 'po', 'form', 'season'].filter(k => (!opt.only || opt.only.includes(k)) && stale(k));
    const BTN = { rest: ['RESTWEEK', 'Remaining Week'], next: ['NEXTWEEK', 'Next Week'], ros: ['ROS', 'Remaining Season'], po: ['PLAYOFFS', 'Playoffs Week 1'] };
    const log = []; const Tsave = TR; if (!TR) TR = [];
    const viewMetadata = (d, table) => ({ dateFilter: val(d, 'DateFilterControl'), playerFilter: val(d, 'PlayerFilterControl'), columns: table.cols });
    const saveView = (key, d, table, meta = viewMetadata(d, table)) => {
      cur.views[key] = projectionRows(table.rows, key === 'rest' || key === 'ros');
      if (key === 'ros') revSnap(cur, cur.views.ros, usToday());
      cur.ts[key] = Date.now();
      (cur.viewInfo ||= {})[key] = meta;
      log.push(key);
    };
    try {
      if (want.length) {
        let d = await bbmOpen(WEEKLY, y0.league, 'Weekly projections');
        const pf0 = val(d, 'PlayerFilterControl'), df0 = val(d, 'DateFilterControl');
        if (pf0 !== 'AllPlayers') d = await postAt(WEEKLY, d, { __EVENTTARGET: 'PlayerFilterControl', PlayerFilterControl: 'AllPlayers' }, null, 'Weekly projections all players');
        if (df0 !== 'WeeklyProjections') d = await postAt(WEEKLY, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: 'WeeklyProjections' }, null, 'Weekly projections mode');
        for (const k of want.filter(k => BTN[k])) { d = await postAt(WEEKLY, d, {}, BTN[k], 'Weekly projections ' + k); const t = root.BBMX.parseTable(d);
          if (t && (k === 'rest' || k === 'ros') && t.rows.length > 100) { const pu = detectPunt(t.rows); if (pu) { cur.punt = pu; trace('BBM punt settings', true, pu.cats.length ? 'punting ' + pu.cats.join(', ') : 'no punt'); } }
          trace('Weekly projections ' + k + ' read', !!(t && t.rows.length > 100), t ? t.rows.length + ' players, stats ' + t.stats.join(',') : 'no table'); if (t && t.rows.length > 100) { saveView(k, d, t); } }
        for (const key of want.filter(k => root.BBMX.historyFilter[k])) {
          const filter = root.BBMX.historyFilter[key];
          const label = { l7: 'Last week', form: 'Last two weeks', l21: 'Last three weeks', season: 'Season so far' }[key];
          d = await postAt(WEEKLY, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: filter }, null, label);
          const table = root.BBMX.parseTable(d, true);
          const meta = table && { ...viewMetadata(d, table), historicalTable: true };
          const ok = !!meta && root.BBMX.historyMetadataOK(key, meta) && table.rows.some(row => Number.isInteger(row.g) && row.g > 0);
          trace(label + ' read', ok, 'filter ' + (val(d, 'DateFilterControl') || 'unconfirmed') +
            (table ? ', ' + table.rows.length + ' rows with historical columns' : ', no unambiguous historical table'));
          if (ok) saveView(key, d, table, meta);
        }
        const history = root.BBMX.historyPeriods(cur);
        if (history.warning) trace('Historical projection views', false, history.warning);
        // put your BBM page settings back the way they were
        if (want.some(k => root.BBMX.historyFilter[k]) || df0 !== 'WeeklyProjections') { const back = df0 || 'WeeklyProjections'; d = await postAt(WEEKLY, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: back }, null, 'Weekly projections restore view'); }
        if (pf0 && pf0 !== 'AllPlayers') await postAt(WEEKLY, d, { __EVENTTARGET: 'PlayerFilterControl', PlayerFilterControl: pf0 }, null, 'Weekly projections restore filter');
      }
      if ((!opt.only || opt.only.includes('proj')) && (stale('proj') || stale('com'))) {
        let d = await bbmOpen(PROJ, y0.league, 'Projections');
        if (stale('proj')) { const t = root.BBMX.csv(await postAt(PROJ, d, {}, ['CSVBUTTON', ''], 'Projections CSV', true)); const dd = {};
          // rest-of-season totals to each league's final week: the source for long-term value (per game + games left)
          const tot = {}; const n = x => +x || 0;
          t.forEach(r => { const g = +r.games; if (!r.player_id || !(g > 0)) return; dd[r.player_id] = r3(n(r.double_doubles) / g);
            tot[r.player_id] = { g, m: r3(n(r.minutes) / g), n: ((r.first_name || '') + ' ' + (r.last_name || '')).trim(), st: { p: r3((2 * n(r.field_goals) + n(r.threes) + n(r.free_throws)) / g), 3: r3(n(r.threes) / g), r: r3((n(r.offensive_rebounds) + n(r.defensive_rebounds)) / g), a: r3(n(r.assists) / g), s: r3(n(r.steals) / g), b: r3(n(r.blocks) / g), to: r3(n(r.turnovers) / g), '2d': r3(n(r.double_doubles) / g), fg: r3(n(r.field_goals) / g), fga: r3(n(r.field_goals_attempted) / g), ft: r3(n(r.free_throws) / g), fta: r3(n(r.free_throws_attempted) / g) } }; });
          trace('Projections CSV read', t.length > 100, t.length + ' players'); if (t.length > 100) { cur.dd = dd; cur.tot = tot; cur.ts.proj = Date.now(); log.push('proj'); } }
        if (stale('com')) { const t = root.BBMX.csv(await postAt(PROJ, d, {}, ['JoshCommentsButton', 'Josh Comments CSV'], 'Josh comments CSV', true)); const com = {};
          t.forEach(r => { const n = ((r.first_name || '') + ' ' + (r.last_name || '')).trim(); if (n) com[nk(n) + '|' + String(r.team || '').toUpperCase()] = { rank: +r.rank || null, text: r.comment || '' }; });
          trace('Josh comments read', t.length > 100, t.length + ' players'); if (t.length > 100) { cur.com = com; cur.ts.com = Date.now(); log.push('com'); } }
      }
    } catch (e) { trace('BBM exports', false, e.message); cur.err = e.message; cur.errTs = Date.now(); }
    if (log.length) { cur.err = null; await put({ [key]: cur }); } else if (cur.err) await put({ [key]: cur });
    const steps = TR; TR = Tsave; if (Tsave && steps !== Tsave) Tsave.push.apply(Tsave, steps); else if (!Tsave) await put({ ['bxTrace:' + y0.lid]: { ts: Date.now(), trace: steps } });
    return { updated: log, err: cur.err || null };
  }
  // ---------- Yahoo ----------
  async function yTeam(lid, tid, label, date) { const d = html(await req(`${YH}/nba/${lid}/${tid}/team${date ? '?date=' + date : ''}`, null, label || 'Yahoo team page')); const r = root.YPARSE(d); if (!r) { trace(label || 'Yahoo team page', false, 'no roster form (signed out, or not your team)'); return null; } r.src = 'sync'; return r; }
  async function yOpp(lid, tid, week) {
    try { const t = await req(`${YH}/nba/${lid}/matchup?week=${week}&mid1=${tid}`, null, 'Yahoo next opponent');
      const m = t.match(new RegExp('mid1=' + tid + '(?:&|&amp;)mid2=(\\d+)')) || t.match(new RegExp('mid2=(\\d+)(?:&|&amp;)mid1=' + tid)); trace('Yahoo next opponent', !!m, m ? 'team ' + m[1] : 'not found'); return m ? m[1] : null; } catch (e) { return null; }
  }
  // Yahoo's own ranking of each player on a team page: the Current rank, what other managers see when judging a trade.
  // Owner's rule (25 Nov): NEVER the Pre-Season rank, not even as a fallback. Current = the column labelled Current, else the rank
  // column beside Pre-Season (the "Rank" group in the header row above); none found = no Yahoo rank.
  function parseRanks(d) { return Object.fromEntries(rankRows(d).map(r => [r.name, r.rank])); }
  // the same two columns on a team page and on the players list: [{ name, yid, rank }]
  function rankRows(d) { const out = []; [...d.querySelectorAll('table')].filter(t => /Pre-Season/.test((t.querySelector('thead') || {}).textContent || '')).forEach(tb => {
      const flat = tr => [...tr.querySelectorAll('th')].flatMap(th => Array(+th.getAttribute('colspan') || 1).fill((th.textContent || '').replace(/\s+/g, ' ').trim()));
      const rows = [...tb.querySelectorAll('thead tr')]; const hd = flat(rows[rows.length - 1]), top = rows.length > 1 ? flat(rows[rows.length - 2]) : [];
      const iP = hd.indexOf('Pre-Season'); let iC = hd.findIndex(x => /^current/i.test(x));
      if (iC < 0) iC = [iP - 1, iP + 1].find(i => i >= 0 && top[i] === top[iP] && /rank/i.test(top[iP] || '') && !/pre-?season/i.test(hd[i] || '')); if (iC == null) iC = -1;
      tb.querySelectorAll('tbody tr').forEach(tr => { const own = x => /\/players\/\d+\/?$/.test(x.getAttribute('href') || '') && (x.textContent || '').trim(); const a = [...tr.querySelectorAll('a.name, .ysf-player-name a')].find(own) || [...tr.querySelectorAll('a[href]')].find(own) || tr.querySelector('a.name, .ysf-player-name a'); if (!a) return; const tds = tr.querySelectorAll('td'); const num = i => i >= 0 && tds[i] ? +((tds[i].textContent || '').replace(/[^\d]/g, '')) || null : null;
        const r = num(iC); if (r) out.push({ name: (a.getAttribute('title') || a.textContent || '').trim(), yid: ((a.getAttribute('href') || '').match(/players\/(\d+)/) || [])[1] || null, rank: r }); }); }); return out; }
  // ---- Yahoo's Average Stats ranks by period (owner, 10 Dec): Current rank over the last 7, 14 and 30 days (Yahoo has no 21) and the
  // season, for every rostered player and the top free agents, from Yahoo's players list. Display only: trades' Yahoo rank filter
  // stays on the season average (lgscan). yrk:<lid> = { names: { yid: name }, [k]: { ts, by: { yid: rank } }, tried: { k: ts } }
  const YRK = ['7', '14', '30', 'season']; const yrkStat = k => k === 'season' ? 'S_AS_' + (() => { const n = new Date(); return n.getMonth() >= 7 ? n.getFullYear() : n.getFullYear() - 1; })() : 'S_AL' + k;
  // which to read now: the one your ranges show first, then the oldest; each every 8 hours, a failed one again after an hour
  function yrkDue(X, want, now) { X = X || {}; return YRK.filter(k => now - ((X[k] || {}).ts || 0) > 8 * 3600e3 && now - ((X.tried || {})[k] || 0) > 3600e3).sort((a, b) => want.includes(b) - want.includes(a) || ((X[a] || {}).ts || 0) - ((X[b] || {}).ts || 0)); }
  // a page that shows another period than the one asked, or the season's ranks under a shorter one's name, is refused
  function yrkCheck(by, season) { const ids = Object.keys(by).filter(i => season && season[i]); if (ids.length >= 40 && ids.filter(i => by[i] === season[i]).length > ids.length * 0.9) throw new Error("Yahoo's list showed season ranks, not this period's"); }
  async function yPeriodRanks(lid, teams, k) { const by = {}, names = {}; const stat = yrkStat(k);
    for (const [st, pages] of [['T', Math.ceil(Math.max(8, teams) * 17 / 25)], ['A', 8]]) for (let i = 0; i < pages; i++) {
      const d = html(await req(`${YH}/nba/${lid}/players?status=${st}&pos=P&cut_type=33&stat1=${stat}&myteam=0&sort=AR&sdir=1&count=${i * 25}`, null, 'Yahoo ranks ' + k + ' ' + st + (i + 1)));
      const o = d.querySelector('select[name="stat1"] option[selected]'); if (o && o.getAttribute('value') && o.getAttribute('value') !== stat) throw new Error('Yahoo showed ' + o.getAttribute('value') + ', not ' + stat);
      const rows = rankRows(d).filter(r => r.yid); rows.forEach(r => { by[r.yid] = r.rank; names[r.yid] = r.name; }); if (rows.length < 20) break; await sleep(250); }
    return { by, names }; }
  async function yRanks(y, all, log) { const key = 'yrk:' + y.lid; let X = all[key] || {}; const s = all['sset:' + y.league] || {}; const pk = h => h === '7' || h === '14' ? h : h === '21' ? '30' : 'season'; const want = [pk(s.hz), pk(s.tpz)];
    const n = ((all['ystand:' + y.lid] || {}).teams || []).length || 12;
    for (const k of yrkDue(X, want, Date.now()).slice(0, 2)) { log('Yahoo ranks'); X = Object.assign({}, X, { tried: Object.assign({}, X.tried, { [k]: Date.now() }) });
      try { const r = await yPeriodRanks(y.lid, n, k); const c = Object.keys(r.by).length; if (c < 40) throw new Error(c + ' players ranked'); if (k !== 'season') yrkCheck(r.by, (X.season || {}).by || Object.fromEntries((((all['lgscan:' + y.lid] || {}).rk === 'avg' && all['lgscan:' + y.lid].teams) || []).flatMap(t => Object.entries(t.ranks || {}).map(([nm, v]) => [(t.yids || {})[nm], v]))));
        X = Object.assign({}, X, { [k]: { ts: Date.now(), by: r.by }, names: Object.assign({}, X.names, r.names), err: null }); trace('Yahoo ranks, ' + (k === 'season' ? 'season' : 'last ' + k + ' days'), true, c + ' players'); }
      catch (e) { X = Object.assign({}, X, { err: e.message }); await put({ [key]: X }); trace('Yahoo ranks, ' + k, false, e.message); if (e.auth) throw e; }
      await put({ [key]: X }); } }
  // every team's roster (names + Yahoo ids) for league-wide category strength
  // one Yahoo team page → its players (names + Yahoo ids) and ranks. Player links are the ones to a player's own page
  // (…/players/6512): note icons (…/players/6512/news), "Video Forecast" (#) and the rest sit in the same cell, and since
  // Nov 2026 the name link and the note icons share the class "playernote", so classes can't tell them apart. Test: t_yahoo.js
  function teamPage(d) {
    const links = [...d.querySelectorAll('a.name, .ysf-player-name a')].filter(a => /\/players\/\d+\/?$/.test(a.getAttribute('href') || ''));
    const nm = a => (a.getAttribute('title') || a.textContent || '').trim(); const names = links.map(nm).filter(n => n && n.length > 3);
    // each player's Yahoo id (for opening a suggested trade on Yahoo with the players already ticked)
    const yids = {}; links.forEach(a => { const m = (a.getAttribute('href') || '').match(/players\/(\d+)/); if (nm(a)) yids[nm(a)] = m[1]; });
    const roster = [...d.querySelectorAll('table')].find(table => {
      const headings = [...table.querySelectorAll('thead tr:last-child th')].map(th => sq(th.textContent));
      return /^(Pos|Position)$/i.test(headings[0] || '') && /^Players?$/i.test(headings[1] || '');
    });
    const rosterRows = roster ? [...roster.querySelectorAll('tbody tr')].filter(tr => tr.cells.length > 1) : [];
    const slots = rosterRows.filter(tr => links.some(a => tr.contains(a)) || /^\(?empty\)?$/i.test(sq(tr.cells[1].textContent))).length;
    return { players: [...new Set(names)].slice(0, 30), ranks: parseRanks(d), yids, slots }; }
  // every team in the standings read whole: each page's own roster table accounts for every player found on it, nobody is on two teams, every starting
  // spot (min) is there, filled or empty, and no team is over the league's roster size. Teams keep different numbers of players (empty spots, unused injured-list spots: 22 Dec, this used
  // to ask for exactly the full size, so no scan ever passed). Your own page is the editable one, with no such table: it must match your
  // roster as read from its form (mine: Yahoo ids).
  function completeRosterScan(teams, standings, me, slots, mine, min) {
    if (!(slots > 0) || !teams || !standings || standings.length < 4 || teams.length !== standings.length) return false;
    const expected = new Set(standings.map(t => String(t.tid)));
    if (expected.size !== standings.length || !expected.has(String(me))) return false;
    const ids = new Set();
    for (const team of teams) {
      if (!expected.delete(String(team.tid)) || team.err || !team.players.length || team.players.length > slots) return false;
      const own = String(team.tid) === String(me) && !team.slots, tids = team.players.map(n => String((team.yids || {})[n]));
      if (own ? !mine || mine.length !== tids.length || !mine.every(p => tids.includes(String(p))) : !(team.slots >= team.players.length && team.slots >= (min || 1))) return false;
      for (const name of team.players) {
        const id = (team.yids || {})[name];
        if (!id || ids.has(id)) return false;
        ids.add(id);
      }
    }
    return expected.size === 0;
  }
  async function yLeague(lid, teams) {
    const out = [];
    for (const tm of teams) {
      try { const d = html(await req(`${YH}/nba/${lid}/${tm.tid}`, null, 'Yahoo roster ' + tm.tid)); const t = teamPage(d); t.observed = Date.now();
        // owner's rules: Yahoo's Current rank only, never Pre-Season (25 Nov), and always the "Average Stats" view's (7 Dec): the
        // default view's Current is on season totals, so missed games pull a player down. Follow Yahoo's own link to that view (by its
        // words), else the same view by its address. No Average Stats rank = no rank. Every Yahoo rank the add-on uses comes from here.
        t.ranks = {}; { const a = [...d.querySelectorAll('a')].find(x => /^\s*Average Stats\s*$/i.test(x.textContent || '')); const href = a && a.getAttribute('href');
          const now = new Date(), season = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
          const urls = [href && !/^(#|javascript:)/i.test(href) ? new URL(href, YH + '/').href : null, `${YH}/nba/${lid}/${tm.tid}?stat1=AS&stat2=AS_${season}`].filter(Boolean);
          for (const u of urls) { try { const r = parseRanks(html(await req(u, null, 'Yahoo average stats ' + tm.tid))); if (Object.keys(r).length) { t.ranks = r; break; } } catch (e) { if (e.auth) throw e; } } }
        out.push(Object.assign({ tid: tm.tid, name: tm.name }, t)); } catch (e) { out.push({ tid: tm.tid, name: tm.name, players: [], err: e.message }); }
      await new Promise(z => setTimeout(z, 250));
    }
    trace('Yahoo league rosters', out.filter(t => t.players.length >= 10).length >= teams.length - 1, out.map(t => t.tid + ':' + t.players.length).join(' '));
    return out;
  }
  // every team's adds/drops from Yahoo's transactions page. Each row has one icon per player ("Added Player",
  // "Dropped Player", "Traded Player"), the players in the same order, the team, and a timestamp like "Oct 18, 7:15 am".
  const MON = 'JanFebMarAprMayJunJulAugSepOctNovDec';
  function txWhen(w) { const m = (w || '').match(/([A-Z][a-z]{2}) (\d{1,2}),? (\d{1,2}):(\d{2}) ?([ap]m)/i); if (!m) return null; const mo = MON.indexOf(m[1]) / 3; if (mo < 0 || mo % 1) return null;
    const t = usToday(); let yr = +t.slice(0, 4); if (mo > +t.slice(5, 7)) yr--; let h = +m[3] % 12; if (/pm/i.test(m[5])) h += 12;
    return { date: yr + '-' + String(mo + 1).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0'), mins: h * 60 + +m[4] }; }
  // trades (League page, 8 Dec) go in their own list (rows.trades), never among the adds and drops other pages count
  function parseTx(d, lid) { const rows = []; const trades = [];
    d.querySelectorAll('tr').forEach(tr => {
      const icons = [...tr.querySelectorAll('[title="Added Player"], [title="Dropped Player"], [title="Traded Player"]')].map(e => e.getAttribute('title').split(' ')[0].toLowerCase()); if (!icons.length) return;
      const blocks = [...tr.querySelectorAll('td div.Pbot-xs')].filter(b => b.querySelector('a[href*="/nba/players/"]'));
      const teams = [...tr.querySelectorAll('a.Tst-team-name, a[href]')].map(a => (a.getAttribute('href') || '').match(new RegExp('/nba/' + lid + '/(\\d+)/?$'))).filter(Boolean).map(m => m[1]);
      const ts = (tr.querySelector('.F-timestamp') || {}).textContent || ''; const w = txWhen(ts.replace(/\s+/g, ' ').trim()); const tid = teams[0]; if (!tid || !w) return;
      blocks.forEach((b, i) => { const a = b.querySelector('a[href*="/nba/players/"]'); const name = (a.textContent || '').trim(); const kind = icons[i] || icons[0]; const how = ((b.querySelector('h6') || {}).textContent || '').trim();
        const pm = (a.getAttribute('href') || '').match(/players\/(\d+)/); if (!name) return;
        if (kind === 'traded') { let t = trades.find(x => x.row === tr); if (!t) trades.push(t = { row: tr, tids: [...new Set(teams)], players: [], date: w.date, mins: w.mins, when: ts.trim() }); t.players.push({ name, pid: pm ? pm[1] : null, how }); return; }
        rows.push({ tid, players: [name], pid: pm ? pm[1] : null, add: kind === 'added', drop: kind === 'dropped', date: w.date, mins: w.mins, when: ts.trim(), src: how }); }); });
    // a completed trade as Yahoo really shows it (first real one read 10 Dec): the trade icon spans one row per team, each row giving the
    // players and the team they were "Traded to"
    d.querySelectorAll('tr .F-trade').forEach(ic => { const tr0 = ic.closest('tr'), n = +((ic.closest('td') || {}).rowSpan || (ic.closest('td') && ic.closest('td').getAttribute('rowspan')) || 1); if (!tr0 || trades.some(t => t.row === tr0)) return;
      const t = { row: tr0, tids: [], players: [] }; let tr = tr0;
      for (let i = 0; i < n && tr; i++, tr = tr.nextElementSibling) { if (!/Traded to/i.test(tr.textContent || '')) continue;
        const to = [...tr.querySelectorAll('a[href]')].map(a => (a.getAttribute('href') || '').match(new RegExp('/nba/' + lid + '/(\\d+)/?$'))).filter(Boolean).map(m => m[1])[0]; const ts = ((tr.querySelector('.F-timestamp') || {}).textContent || '').replace(/\s+/g, ' ').trim(), w = txWhen(ts); if (!to || !w) continue;
        if (!t.date) Object.assign(t, { date: w.date, mins: w.mins, when: ts }); if (!t.tids.includes(to)) t.tids.push(to);
        tr.querySelectorAll('a[href*="/nba/players/"]').forEach(a => { const m = (a.getAttribute('href') || '').match(/players\/(\d+)\/?$/), name = (a.textContent || '').trim(); if (m && name && !t.players.some(p => p.pid === m[1])) t.players.push({ name, pid: m[1], to }); }); }
      if (t.date && t.tids.length > 1 && t.players.length > 1) trades.push(t); });
    rows.trades = trades.map(t => { delete t.row; return t; }); return rows; }
  // every move and trade this season (owner, 10 Dec): Yahoo's page shows the newest 25 or so, so older pages are followed by Yahoo's own
  // "Next 25" link until it has none. Kept in txall:<lid>; after that only new moves are added (older pages again only when a whole page is new).
  const txKeyOf = r => [r.date, r.mins, r.tid, r.pid, r.add ? 'a' : r.drop ? 'd' : 'm'].join('|'), trKeyOf = t => [t.date, t.mins, (t.players || []).map(p => p.pid).sort().join('+')].join('|');
  function txMerge(H, rows, trades) { H = H || { rows: [], trades: [] }; const kr = new Set(H.rows.map(txKeyOf)), kt = new Set(H.trades.map(trKeyOf)); const nr = rows.filter(r => !kr.has(txKeyOf(r))), nt = trades.filter(t => !kt.has(trKeyOf(t)));
    const by = (a, b) => b.date.localeCompare(a.date) || b.mins - a.mins; return { H: Object.assign({}, H, { rows: H.rows.concat(nr).sort(by), trades: H.trades.concat(nt).sort(by) }), fresh: nr.length + nt.length, overlap: nr.length + nt.length < rows.length + trades.length }; }
  const txOlder = (d, at) => { const a = [...d.querySelectorAll('a[href]')].find(a => /^(next|older)\b/i.test((a.textContent || '').replace(/\s+/g, ' ').trim()) && /transactions/.test(a.getAttribute('href') || '')); if (!a) return null; try { const u = new URL(a.getAttribute('href'), at); return u.origin === new URL(YH).origin ? u.href : null; } catch (e) { return null; } };
  async function txHistory(lid, prev, first) { let { H, overlap } = txMerge(prev, first.rows, first.trades || []); const base = `${YH}/nba/${lid}/transactions?count=`; let guess = !first.older && first.rows.length >= 20 ? 25 : 0; // no link found: Yahoo's usual paging, kept only while it brings new moves
    let next = first.older || (guess ? base + guess : null), pages = 1, done = !!(prev && prev.done);
    const seen = new Set();
    while (!(done && overlap) && next && !seen.has(next) && pages < 40) { seen.add(next); await sleep(250); const d = html(await req(next, null, 'Yahoo transactions (older)')); const rows = parseTx(d, lid); if (!rows.length && !rows.trades.length) { next = null; break; }
      const m = txMerge(H, rows, rows.trades); H = m.H; overlap = m.overlap; pages++; next = txOlder(d, next) || (guess && m.fresh ? (guess += 25, base + guess) : null); }
    if (!next) done = true; trace('Yahoo season transactions', true, H.rows.length + ' moves, ' + H.trades.length + ' trades' + (done ? '' : ', older pages still to read')); return Object.assign(H, { ts: Date.now(), done, pages }); }
  async function yTransactions(lid) {
    try { const d = html(await req(`${YH}/nba/${lid}/transactions`, null, 'Yahoo transactions')); const rows = parseTx(d, lid);
      trace('Yahoo transactions read', rows.length > 0, rows.length + ' moves' + (rows.length ? ', newest ' + rows[0].when : ''));
      // if Yahoo changes the layout, keep a small anonymous sample of the page structure for the diagnostics report
      const sample = rows.length ? null : [...d.querySelectorAll('tr')].slice(0, 6).map(tr => tr.outerHTML.replace(/<(img|svg|script)[^>]*>/g, '').replace(/\s+/g, ' ').slice(0, 600));
      // a row that says "trade" with two or more players, which the reader above didn't take: kept for Diagnostics (no real one seen yet)
      const unread = [...d.querySelectorAll('tr')].filter(tr => !(rows.trades || []).length && !tr.querySelector('tr, [title="Added Player"], [title="Dropped Player"], [title="Traded Player"]') && /\btrade/i.test(tr.outerHTML) && new Set([...tr.querySelectorAll('a[href*="/nba/players/"]')].map(a => a.getAttribute('href'))).size >= 2)
        .slice(0, 2).map(tr => tr.outerHTML.replace(/<(img|svg|script)[^>]*>/g, '').replace(/crumb=[^&"]*/g, 'crumb=').replace(/\s+/g, ' ').slice(0, 3000));
      if (unread.length) trace('Yahoo trades', false, unread.length + ' trade row(s) on the transactions page not read');
      return { ts: Date.now(), rows, trades: rows.trades || [], src: rows.length ? 'page' : 'none', sample, tradeSample: unread.length ? unread : null, older: txOlder(d, `${YH}/nba/${lid}/transactions`) };
    } catch (e) { return { ts: Date.now(), rows: [], err: e.message, src: 'none' }; }
  }
  // trade offers (owner, 8 Dec): your team page links each pending trade (sent or received) to its own page. Links are found by
  // what they are (a trade page of this league with a trade's id in it), never by class names; each offer page gives the players
  // (player links), the other team (team links) and, from its buttons, whether it was sent to you (Accept / Reject) or by you
  // (Cancel / Withdraw). Which side each player is on is decided in the panel from whose roster he's on. Unverified against a
  // live offer until the first real one: an empty read keeps a small sample of the page for Diagnostics.
  function offerLinks(d, lid) { const out = [];
    d.querySelectorAll('a[href]').forEach(a => { const h = a.getAttribute('href') || ''; let u; try { u = new URL(h, YH + '/'); } catch (e) { return; }
      if (!new RegExp('^/nba/' + lid + '/').test(u.pathname) || !/trade/i.test(u.pathname) || /proposetrade|playertrades|transactions|tradeblock/i.test(u.pathname)) return;
      if (!/(trid|trade_?id|transaction|tid2|key)=/i.test(u.search) && !/\/\d+\/?$/.test(u.pathname.replace(/^\/nba\/\d+\/\d+/, ''))) return;
      if (!out.includes(u.href)) out.push(u.href); });
    return out; }
  // Yahoo's "Pending Transactions" box on your team page (owner's screenshot, 8 Dec): one line per trade, "You have proposed a trade to
  // <team>" (sent) or "<team> has proposed a trade to you" (received), each with a "View Proposed Trade" link. Found by its words.
  function pendingTrades(d, lid) { const txt = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(); const out = [];
    d.querySelectorAll('a[href]').forEach(a => { if (!/\b(view|review|respond)\b.*\btrade\b|\btrade\b.*\b(view|respond)\b/i.test(txt(a))) return;
      let u; try { u = new URL(a.getAttribute('href'), YH + '/'); } catch (e) { return; } if (!new RegExp('^/nba/' + lid + '/').test(u.pathname)) return;
      // the wording can be inside the link itself or beside it
      let row = a; while (row && row !== d.body && !/proposed a trade|trade (offer|proposal)/i.test(txt(row))) row = row.parentElement;
      if (!row || row === d.body || txt(row).length > 400) return; const line = (row === a ? txt(a) : txt(row).split(txt(a)).join('')).replace(/\s*View (Proposed Trade|Details)/gi, '').trim();
      const mo = line.match(/You have proposed a trade to (.+?)\s*$/i), mi = line.match(/^(.+?) (?:has|have) proposed a trade to you/i);
      if (!out.some(x => x.url === u.href)) out.push({ url: u.href, line, dir: mo ? 'out' : mi ? 'in' : null, team: (mo || mi || [])[1] || null }); });
    return out; }
  function parseOffer(d, lid, myTid) { const txt = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    const players = []; d.querySelectorAll('a[href*="/nba/players/"]').forEach(a => { const n = txt(a), m = (a.getAttribute('href') || '').match(/players\/(\d+)/); if (n && m && !players.some(p => p.yid === m[1])) players.push({ yid: m[1], name: n }); });
    const teams = []; d.querySelectorAll('a[href]').forEach(a => { const m = (a.getAttribute('href') || '').match(new RegExp('/nba/' + lid + '/(\\d+)/?$')); if (m && m[1] !== String(myTid) && !teams.includes(m[1])) teams.push(m[1]); });
    const btn = [...d.querySelectorAll('button, input[type=submit], input[type=button], a')].map(b => txt(b) || b.getAttribute('value') || '').join(' | ');
    const dir = /\b(Accept|Reject)\b/.test(btn) ? 'in' : /\b(Cancel|Withdraw)\b/.test(btn) ? 'out' : null;
    d.querySelectorAll('script, style, noscript').forEach(x => x.remove()); // after the buttons and links are read: scripts mention "expired" too
    const ex = (d.body ? txt(d.body) : '').match(/(?:expires?|expiration)[^.|]{0,40}/i);
    // when it was sent, if the page says so: its one timestamp, or a date after "proposed" / "sent" / "offered"
    const stamps = [...new Set([...d.querySelectorAll('.F-timestamp')].map(txt).filter(txWhen))]; const words = (d.body ? txt(d.body) : ''); const sm = words.match(/\b(?:proposed|sent|offered|created)\b[^.|]{0,40}?([A-Z][a-z]{2} \d{1,2},? \d{1,2}:\d{2} ?[ap]m)/i);
    const sent = stamps.length === 1 ? stamps[0] : sm ? sm[1] : null;
    return players.length >= 2 && teams.length ? { tid: teams[0], players, dir, expires: ex ? ex[0].trim() : null, sent, words: words.slice(0, 900) } : null; }
  // what Yahoo says became of an offer it no longer lists: only a plain statement ("has been rejected"), never a button or a condition
  function offerEnd(d) { d.querySelectorAll('script, style, noscript').forEach(x => x.remove()); const t = (d.body ? d.body.textContent : '').replace(/\s+/g, ' ');
    for (const s of t.split(/(?<=[.!?])\s/)) { if (/\b(if|when|once|until|unless|will|may|can)\b/i.test(s)) continue; const m = s.match(/\b(?:trade|offer|proposal)\b.{0,60}\b(?:was|is|has been|have been|been)\s+(?:already\s+)?(rejected|declined|accepted|withdrawn|cancell?ed|expired|vetoed|processed|completed)\b/i) || s.match(/\b(?:trade|offer|proposal)\b.{0,30}\b(?:has\s+)?(expired)\b/i);
      if (m) { const w = m[1].toLowerCase(); return /reject|declin/.test(w) ? 'rejected' : /withdraw|cancel/.test(w) ? 'withdrawn' : /expire/.test(w) ? 'expired' : /veto/.test(w) ? 'vetoed' : 'accepted'; } } return null; }
  async function yOffers(y) { const seen = {};
    try { const d = html(await req(`${YH}/nba/${y.lid}/${y.tid}`, null, 'Yahoo team page (trade offers)'));
      // Pending Transactions first (its lines say who and which way), then any other offer link on the page
      const pend = pendingTrades(d, y.lid); const links = pend.map(p => p.url).concat(offerLinks(d, y.lid).filter(u => !pend.some(p => p.url === u))).slice(0, 8); const rows = [];
      for (const u of links) { const pl = pend.find(p => p.url === u) || {}; let o = null;
        try { o = parseOffer(html(await req(u, null, 'Yahoo trade offer')), y.lid, y.tid); } catch (e) { if (e.auth) throw e; }
        // the line alone still lists the offer (who, which way, Yahoo's link) when its page can't be read
        if (!seen[u] && (o || pl.line)) { seen[u] = 1; rows.push(Object.assign({ url: u, players: [], tid: null }, o || {}, { dir: (o && o.dir) || pl.dir || null, team: pl.team || null, line: pl.line || null })); }
        await sleep(250); }
      trace('Yahoo trade offers', true, rows.length + ' pending' + (links.length > rows.length ? ', ' + (links.length - rows.length) + ' link(s) unread' : ''));
      const sample = links.length && !rows.length ? links.slice(0, 3) : null;
      return { ts: Date.now(), rows, links: links.length, src: 'page', sample };
    } catch (e) { if (e.auth) throw e; return { ts: Date.now(), rows: [], err: e.message, src: 'none' }; } }
  // every trade you've sent (owner, 10 Dec; Yahoo keeps no list): added while Yahoo shows it as pending, with the sides from your roster at the
  // time. Once Yahoo no longer lists it: accepted when a player you asked for is on your roster and one you offered isn't; otherwise "not
  // accepted", as Yahoo doesn't say whether it was declined, withdrawn or expired. A read with unread links closes nothing. Never trimmed.
  // seen: when each offer, sent or received, first showed up, and whether an earlier read didn't have it (so it was sent in between).
  function offerLog(log, of, rows, now) { const L = ((log || {}).rows || []).map(o => Object.assign({}, o)); if (!of || of.err) return Object.assign({ ts: (log || {}).ts || null, rows: L }, log && log.seen ? { seen: log.seen } : {});
    const NM = window.NAMES, have = n => (rows || []).some(r => NM.same(r.name, n)); const idOf = u => (String(u).match(/trid=([^&]+)/) || [])[1] || u; const open = new Set(), seen = Object.assign({}, (log || {}).seen || {}), had = !!(log && log.ts && log.seen);
    (of.rows || []).forEach(o => { const k = idOf(o.url); open.add(k); if (!seen[k]) seen[k] = { ts: (L.find(x => x.k === k) || {}).first || now, by: !had }; if (o.sent) seen[k].sent = o.sent; if (o.dir !== 'out') return; let e = L.find(x => x.k === k); if (!e) L.unshift(e = { k, first: now });
      const t = String(o.team || '').replace(/s*View Proposed Trade/i, '').trim(); Object.assign(e, { last: now, url: o.url, state: 'open', by: !!seen[k].by }); if (seen[k].sent) e.sent = seen[k].sent; if (t) e.team = t; if (o.tid) e.tid = o.tid;
      if (!e.give && (o.players || []).length >= 2 && (rows || []).length) { const n = o.players.map(p => p.name); e.give = n.filter(have); e.get = n.filter(x => !have(x)); } });
    if (!(of.links > (of.rows || []).length)) L.forEach(e => { if (e.state !== 'open' || open.has(e.k)) return; e.closed = now; delete e.end; delete e.endTry; e.state = (e.get || []).some(have) && (e.give || []).some(n => !have(n)) ? 'accepted' : 'closed'; });
    // Yahoo can take the offer down a sync before your roster shows the new player
    L.forEach(e => { if (e.state === 'closed' && now - e.closed < 3 * 864e5 && (e.get || []).length && e.get.every(have) && (e.give || []).every(n => !have(n))) e.state = 'accepted'; });
    Object.keys(seen).forEach(k => { if (!open.has(k) && now - seen[k].ts > 60 * 864e5) delete seen[k]; });
    return { ts: now, rows: L, seen }; }
  // this week's category totals from Yahoo's matchup page (the same numbers the API scoreboard gives)
  const MKEY = { 'FG%': 'fg%', 'FT%': 'ft%', '3PTM': '3', 'PTS': 'p', 'REB': 'r', 'AST': 'a', 'ST': 's', 'STL': 's', 'BLK': 'b', 'TO': 'to', 'DD': '2d', 'FGM': 'fg', 'FTM': 'ft', 'FGA': 'fga', 'FTA': 'fta' };
  // Yahoo writes 1,000 and up with a comma (points in a two-week matchup): '1,019' is 1019, never dropped (15 Dec)
  const numY = v => +String(v).replace(/[,*]/g, '');
  function parseLive(d, lid) { const tb = [...d.querySelectorAll('table')].find(t => /FG%|PTS|REB/.test((t.querySelector('thead') || {}).textContent || '') && t.querySelectorAll('tbody tr').length === 2 && !t.id); if (!tb) return null;
    const hd = [...tb.querySelectorAll('thead th')].map(th => (th.textContent || '').replace(/\*/g, '').trim());
    const teams = [...tb.querySelectorAll('tbody tr')].map(tr => { const tds = [...tr.querySelectorAll('td')]; const a = tr.querySelector('a[href*="/nba/' + lid + '/"]'); const m = a && (a.getAttribute('href') || '').match(/\/nba\/\d+\/(\d+)/);
      const o = { tid: m ? m[1] : null, name: a ? (tr.querySelector('span a') || a).textContent.trim() : '', st: {} };
      hd.forEach((h, i) => { const v = ((tds[i] || {}).textContent || '').trim(); if (!v || v === '-' || v === '-/-') return;
        if (h === 'FGM/A' || h === 'FTM/A') { const [x, y] = v.split('/').map(numY); if (isNaN(x) || isNaN(y)) return; if (h === 'FGM/A') { o.st.fg = x; o.st.fga = y; } else { o.st.ft = x; o.st.fta = y; } }
        else if (MKEY[h] && !isNaN(numY(v))) o.st[MKEY[h]] = numY(v); });
      // some leagues show FGM and FG% but not attempts: attempts = made / percentage (needed for the percentage maths)
      // (worked out, not read: marked in est, so the performance replay uses Yahoo's shown percentage and never calls these exact)
      if (o.st.fg != null && o.st.fga == null && o.st['fg%'] > 0) { o.st.fga = Math.round(o.st.fg / o.st['fg%']); (o.st.est = o.st.est || []).push('fga'); }
      if (o.st.ft != null && o.st.fta == null && o.st['ft%'] > 0) { o.st.fta = Math.round(o.st.ft / o.st['ft%']); (o.st.est = o.st.est || []).push('fta'); }
      o.score = +((tds[tds.length - 1] || {}).textContent || '').trim() || 0; return o; });
    // Yahoo's games count for each side (first team on the page = mid1 = you): played / possible, and remaining
    const rg = d.getElementById('remaining-games'); if (rg && teams.length === 2) { const n = [...rg.querySelectorAll('span')].map(x => (x.textContent || '').trim()).filter(x => /^\d+(\/\d+)?$/.test(x));
      if (n.length >= 4) { const pp = x => { const [a, b] = x.split('/').map(Number); return { played: a, total: b }; }; const a = pp(n[1]), b = pp(n[2]);
        teams[0].games = { played: a.played, total: a.total, remaining: +n[0] }; teams[1].games = { played: b.played, total: b.total, remaining: +n[3] }; } }
    return teams.every(t => t.tid) ? teams : null; }
  async function yLive(y) {
    // date=totals: while games are on the page opens on its Live tab, whose scores are drawn by scripts after it loads (2 Jan)
    // without a week number Yahoo opens the current week, so live totals keep coming even when the roster read had no week
    const d = html(await req(`${YH}/nba/${y.lid}/matchup?${y.week ? 'week=' + y.week + '&' : ''}mid1=${y.tid}&date=totals`, null, 'Yahoo matchup page')); const teams = parseLive(d, y.lid);
    const wk = y.week || (() => { const m = ((d.querySelector('#matchup-wall-header, .matchup-nav, [class*="week"]') || d.body || {}).textContent || '').match(/Week\s+(\d+)/); return m ? +m[1] : null; })();
    if (!teams) { trace('Yahoo live totals', false, 'category table not found; tables: ' + ([...d.querySelectorAll('table')].map(t => (t.id ? '#' + t.id + ' ' : '') + t.querySelectorAll('tbody tr').length + ' rows [' + sq((t.querySelector('thead') || {}).textContent || '').slice(0, 60) + ']').slice(0, 8).join(' ') || 'none')); return null; }
    const me = teams.find(t => String(t.tid) === String(y.tid)), op = teams.find(t => String(t.tid) !== String(y.tid)); if (!me || !op) return null;
    trace('Yahoo live totals', true, 'week ' + wk + ' · ' + Object.keys(me.st).length + ' stats · ' + me.score + '–' + op.score); return { me, op, week: wk };
  }
  // league settings from Yahoo's Settings page (the official rules): scoring type, weekly adds, waivers, playoffs, roster spots
  function parseSettings(d) { const o = {}; d.querySelectorAll('table tr').forEach(tr => { const c = [...tr.querySelectorAll('td, th')].map(x => (x.textContent || '').replace(/\s+/g, ' ').trim()); if (c.length === 2 && c[0].length < 60) o[c[0].replace(/:$/, '')] = c[1]; });
    if (!o['Scoring Type']) return null; const po = (o['Playoffs'] || '').match(/(\d+) teams - Weeks? ([\d, and]+)/); const weeks = po ? po[2].match(/\d+/g).map(Number) : [];
    const pos = (o['Roster Positions'] || '').split(',').map(x => x.trim()).filter(Boolean);
    return { ts: Date.now(), scoring: /Categories/i.test(o['Scoring Type']) ? 'cats' : /One Win|Most/i.test(o['Scoring Type']) ? 'win' : o['Scoring Type'], scoringText: o['Scoring Type'],
      addLimit: +(o['Max Acquisitions per Week'] || '').match(/\d+/) || null, waiverDays: /No waivers/i.test(o['Waiver Time'] || '') ? 0 : (+((o['Waiver Time'] || '').match(/\d+/) || [])[0] || null),
      poTeams: po ? +po[1] : null, poWeeks: weeks, poEndText: ((o['Playoffs'] || '').match(/ends ([^)]+)/) || [])[1] || null, tiebreak: o['Playoff Tie-Breaker'] || null, tradeEnd: o['Trade End Date'] || null,
      ilSlots: pos.filter(x => /^IL/.test(x)).length, bench: pos.filter(x => x === 'BN').length, slots: pos.filter(x => x !== 'BN' && !/^IL/.test(x)), cats: o['Players Stat Categories'] || null }; }
  async function ySettings(lid) { const d = html(await req(`${YH}/nba/${lid}/settings`, null, 'Yahoo league settings')); const st = parseSettings(d);
    trace('Yahoo settings read', !!st, st ? st.scoringText + ' · ' + st.addLimit + ' adds a week · playoffs weeks ' + st.poWeeks.join(', ') : 'settings table not found'); return st; }
  // league table from the league home page: record, rank order, waiver order and season moves per team
  function parseStand(d, lid) { const tb = [...d.querySelectorAll('table')].find(t => /W-L-T/.test((t.querySelector('tr') || {}).textContent || '')); if (!tb) return null;
    const hd = [...tb.querySelectorAll('tr')[0].querySelectorAll('th')].map(th => (th.textContent || '').trim());
    const ix = n => hd.findIndex(h => h === n);
    const teams = [...tb.querySelectorAll('tr[data-target], tr')].filter(tr => tr.querySelector('td')).map((tr, i) => { const tds = [...tr.querySelectorAll('td')]; const a = [...tr.querySelectorAll('a[href]')].find(x => new RegExp('/nba/' + lid + '/\\d+$').test(x.getAttribute('href') || ''));
      const tid = a ? a.getAttribute('href').split('/').pop() : null; const cell = n => ix(n) >= 0 ? ((tds[ix(n)] || {}).textContent || '').trim() : '';
      const [w, l, t] = cell('W-L-T').split('-').map(Number); return { tid, name: a ? [...tr.querySelectorAll('a[href]')].map(x => x.textContent.trim()).filter(Boolean)[0] || '' : '', rank: i + 1, w: w || 0, l: l || 0, t: t || 0, pct: +cell('Pct') || 0, gb: cell('GB'), waiver: +cell('Waiver') || null, moves: +cell('Moves') || 0 }; }).filter(t => t.tid);
    return teams.length >= 4 ? teams : null; }
  async function yStand(lid) {
    const d = html(await req(`${YH}/nba/${lid}`, null, 'Yahoo league page')); const teams = parseStand(d, lid);
    trace('Yahoo standings read', !!teams, teams ? teams.length + ' teams' : 'standings table not found'); return teams ? { ts: Date.now(), teams, src: 'page' } : null;
  }
  // ---------- NBA schedule (public JSON) ----------
  const TRI = { NOP: 'NOR', PHX: 'PHO', SAS: 'SAS', GSW: 'GSW', NYK: 'NYK', BKN: 'BKN', UTA: 'UTA' }; // NBA -> BBM style
  async function nbaSchedule() {
    const t = await req(NBA, { credentials: 'omit' }, 'NBA schedule'); const j = JSON.parse(t); const by = {};
    ((j.leagueSchedule || {}).gameDates || []).forEach(gd => (gd.games || []).forEach(g => {
      const dt = (g.gameDateEst || gd.gameDate || '').slice(0, 10).replace(/^(\d{2})\/(\d{2})\/(\d{4}).*/, '$3-$1-$2'); if (!dt || (g.gameLabel || '').match(/Preseason/i) || (g.gameId || '').startsWith('001')) return;
      [g.homeTeam, g.awayTeam].forEach(tm => { if (!tm || !tm.teamTricode) return; const k = TRI[tm.teamTricode] || tm.teamTricode; (by[k] = by[k] || []).push(dt); }); }));
    Object.keys(by).forEach(k => by[k] = [...new Set(by[k])].sort());
    trace('NBA schedule read', Object.keys(by).length >= 30, Object.keys(by).length + ' teams, ' + (by.LAL || []).length + ' Lakers games'); return { ts: Date.now(), by };
  }
  // ---------- BBM player news (injury status + notes); public page, merged into a rolling 14-day store ----------
  // Only the official updates (status, reason, source link). Signed in, the page adds users' comments, and those were all that was kept
  // until 31 Dec 2026 (424 of 424 stored items): so it is read signed out, and a block without a status and a source is never news.
  const NEWS_ST = /^(OUT FOR SEASON|OUT INDEFINITELY|OUT|DOUBTFUL|QUESTIONABLE|PROBABLE|GTD|DAY-TO-DAY|SUSPENDED|ACTIVE|AVAILABLE|PLAYING|OFF INJURY REPORT)$/i;
  function parseNews(d, now) { const tx = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(), items = [];
    d.querySelectorAll('.news-card').forEach(c => {
      const a = [...c.querySelectorAll('a[href]')].filter(x => /playerinfo\.aspx\?i=\d+/i.test(x.getAttribute('href'))), src = c.querySelector('a[aria-label="Source"][href^="http"]');
      const status = [...c.querySelectorAll('span')].filter(e => !e.children.length).map(tx).find(x => NEWS_ST.test(x)); if (a.length !== 1 || !src || !status) return;
      const am = tx(c.querySelector('.time-since')).match(/^(\d+(?:\.\d+)?)\s*([mhd])/), ts = am ? Math.round(now - am[1] * { m: 6e4, h: 36e5, d: 864e5 }[am[2]]) : null;
      items.push({ bbm: a[0].getAttribute('href').match(/i=(\d+)/i)[1], name: tx(a[0]), status: status.toUpperCase(), detail: tx(c.querySelector('.news-card-test-body')), text: [...c.querySelectorAll('.news-card-tag')].map(tx).filter(Boolean).join(', '),
        game: tx(c.querySelector('.news-card-test-game')), official: true, publishedAt: ts, ts: ts || now }); });
    return items; }
  async function bbmNews(prev) { const now = Date.now(); const items = parseNews(html(await req('https://basketballmonster.com/playernews.aspx', { credentials: 'omit' }, 'BBM player news')), now);
    const seen = new Set(); const merged = items.concat(((prev && prev.items) || []).filter(x => x.official)).filter(x => now - x.ts < 14 * 864e5).sort((a, b) => b.ts - a.ts)
      .filter(x => { const k = [x.bbm, x.status, x.detail, x.text, x.game].join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
    trace('BBM player news read', items.length > 0, items.length + ' official updates, ' + merged.length + ' kept (14 days)'); return { ts: now, items: merged }; }
  // ---------- one league ----------
  // ---- the whole league, week by week (Yahoo pages) ----
  // every pairing in one week, read from the league home page's Matchups module ("View matchup" links)
  function parsePairs(t, lid, week) { t = String(t || '').replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/&amp;/g, '&');
    const re = new RegExp('/nba/' + lid + '/matchup\\?week=' + week + '&mid1=(\\d+)&mid2=(\\d+)', 'g'); const seen = new Set(), out = []; let m;
    while ((m = re.exec(t))) { const k = [m[1], m[2]].sort((a, b) => a - b).join('-'); if (!seen.has(k)) { seen.add(k); out.push([m[1], m[2]]); } } return out; }
  async function yPairs(lid, week) { const t = await req(`${YH}/nba/${lid}?matchup_week=${week}&module=matchups&lhst=matchups`, null, 'Yahoo week ' + week + ' matchups'); return parsePairs(t, lid, week); }
  // the regular-season schedule (who plays whom each week): read once, a few weeks per sync, and kept for the season
  // (if the league page won't show other weeks, your own matchup page for that week still names your opponent)
  async function ySched(lid, myTid, curWeek, lastWeek, nTeams, prev) {
    const out = { ts: Date.now(), weeks: Object.assign({}, (prev && prev.weeks) || {}), mine: Object.assign({}, (prev && prev.mine) || {}), last: lastWeek }; let n = 0, bad = 0;
    for (let w = Math.max(1, curWeek - 1); w <= lastWeek && n < 6; w++) { if ((out.weeks[w] && out.weeks[w].length) || out.mine[w]) continue; n++;
      try { const pr = await yPairs(lid, w); if (pr.length && (!nTeams || pr.length === Math.floor(nTeams / 2))) out.weeks[w] = pr;
        else { const o = await yOpp(lid, myTid, w); if (o) out.mine[w] = String(o); else bad++; } } catch (e) { bad++; } await sleep(300); }
    out.bad = bad; const have = new Set(Object.keys(out.weeks).concat(Object.keys(out.mine))).size; trace('Yahoo league schedule', bad === 0, have + ' weeks known' + (bad ? ', ' + bad + ' could not be read' : '')); return out; }
  // one finished week for every team: category totals, games and score from each matchup page
  // (with the pairings known, one page per matchup; otherwise each team's own matchup page, skipping teams already covered)
  async function yWeekAll(lid, week, pairs, tids) { const teams = {}; const todo = pairs && pairs.length ? pairs.map(p => p.map(String)) : (tids || []).map(t => [String(t)]);
    for (const [a, b] of todo) { if (teams[a]) continue; const d = html(await req(`${YH}/nba/${lid}/matchup?week=${week}&mid1=${a}${b ? '&mid2=' + b : ''}&date=totals`, null, 'Yahoo week ' + week + ' matchup ' + a + (b ? ' v ' + b : ''))); const t = parseLive(d, lid);
      if (!t || t.length !== 2 || t.some(x => Object.keys(x.st).length < 5)) { trace('Yahoo league week ' + week, false, 'matchup for team ' + a + ' not readable'); return null; }
      t.forEach((x, i) => { teams[x.tid] = { name: x.name, st: x.st, score: x.score, games: x.games || null, opp: t[1 - i].tid }; }); await sleep(250); }
    const n = Object.keys(teams).length; if (tids && tids.length && n < tids.length) { trace('Yahoo league week ' + week, false, n + ' of ' + tids.length + ' teams'); return null; }
    trace('Yahoo league week ' + week, true, n + ' teams'); return { ts: Date.now(), week, teams }; }
  // Yahoo's Transaction Trends page for free agents in your league, most added first: Yahoo-wide adds and drops today,
  // % rostered, and the waiver date for players on waivers
  function parseTrend(d) { const tb = d.querySelector('table.Tst-table') || [...d.querySelectorAll('table')].find(t => /% Ros/.test((t.querySelector('thead') || {}).textContent || '')); if (!tb) return null;
    const hd = [...tb.querySelectorAll('thead th')].map(th => (th.textContent || '').replace(/\s+/g, ' ').trim()); const ix = n => hd.indexOf(n);
    const num = s => +String(s || '').replace(/[,%\s]/g, '') || 0; const t0 = usToday(); const players = {};
    tb.querySelectorAll('tbody tr').forEach(tr => { const tds = [...tr.querySelectorAll('td')]; const a = tr.querySelector('a.name, .ysf-player-name a'); if (!a) return; const n = (a.getAttribute('title') || a.textContent || '').trim(); if (!n) return;
      const cell = h => ix(h) >= 0 ? ((tds[ix(h)] || {}).textContent || '').replace(/\s+/g, ' ').trim() : '';
      const rs = cell('Roster Status'); const wm = rs.match(/W \(([A-Z][a-z]{2}) (\d{1,2})\)/); let wv = null;
      if (wm) { const mo = MON.indexOf(wm[1]) / 3; if (mo >= 0 && mo % 1 === 0) { let yr = +t0.slice(0, 4); const mk = y => y + '-' + String(mo + 1).padStart(2, '0') + '-' + String(+wm[2]).padStart(2, '0'); let dt = mk(yr);
        const gap = (new Date(dt) - new Date(t0)) / 864e5; if (gap < -180) dt = mk(yr + 1); else if (gap > 180) dt = mk(yr - 1); wv = dt; } }
      const tp = ((((tr.querySelector('.ysf-player-name') || {}).textContent || '').match(/\b([A-Z]{2,4}) - [A-Z]/) || [])[1] || ''); const pm = (a.getAttribute('href') || '').match(/players\/(\d+)/);
      const adds = num(cell('Adds')), drops = num(cell('Drops'));
      players[n] = { pct: num(cell('% Ros')), start: num(cell('% Start')), adds, drops, net: adds - drops, wv, fa: /^FA/.test(rs), team: tp || null, yid: pm ? pm[1] : null }; });
    const list = Object.entries(players).sort((a, b) => b[1].net - a[1].net); list.forEach(([n, v], i) => { v.rank = i + 1; v.hot = i < 10 && v.net > 0; });
    return list.length ? { ts: Date.now(), players, src: 'page' } : null; }
  async function yTrend(lid) { const d = html(await req(`${YH}/nba/${lid}/buzzindex?sort=BI_A&src=combined&bimtab=A&trendtab=O&pos=ALL`, null, 'Yahoo transaction trends')); const r = parseTrend(d);
    trace('Yahoo transaction trends', !!r, r ? Object.keys(r.players).length + ' free agents, most added ' + (Object.entries(r.players).find(([n, v]) => v.rank === 1) || ['?'])[0] : 'trends table not found'); return r; }
  // your own players on Yahoo's Transaction Trends page ("My Players"): how many Yahoo managers are adding and dropping each of
  // them, today and yesterday added together (a player being dropped all over Yahoo is an easy drop for a stream)
  async function yTrendMine(lid) { const out = {}; const t0 = usToday();
    for (const date of [t0, addDay(t0, -1)]) { try { const d = html(await req(`${YH}/nba/${lid}/buzzindex?sort=BI_D&src=combined&bimtab=MY&trendtab=O&pos=ALL&date=${date}`, null, 'Yahoo trends for your players'));
      const r = parseTrend(d); if (!r) continue; Object.entries(r.players).forEach(([n, v]) => { const o = out[n] || (out[n] = { adds: 0, drops: 0, pct: v.pct }); o.adds += v.adds; o.drops += v.drops; }); } catch (e) { trace('Yahoo trends for your players', false, e.message); } }
    trace('Yahoo trends for your players', Object.keys(out).length > 0, Object.keys(out).length + ' players'); return Object.keys(out).length ? { ts: Date.now(), players: out } : null; }
  // ---- Basketball Monster's Analysis Monster: projected H2H standings for the rest of the season ----
  // It counts only the games each team can actually start (bench players at the share of games BBM expects them to get, IR left out),
  // which is why it differs from the Projected Standings page (that one counts every rostered player's games).
  const AM = 'https://basketballmonster.com/analysismonster.aspx';
  function parseAM(d) { const head = [...d.querySelectorAll('.q-heading')].find(e => /Projected Standings/i.test(e.textContent || '')); if (!head) return null;
    let tb = head.closest('div'); tb = tb && tb.parentElement && tb.parentElement.querySelector('table'); if (!tb) return null;
    const hd = [...tb.querySelectorAll('thead th')].map(th => (th.textContent || '').replace(/\s+/g, ' ').trim()); const ix = n => hd.indexOf(n); if (ix('Win%') < 0) return null;
    const iBn = ix('bn g%'), iVal = ix('Value'); const cats = hd.slice(iBn + 1, iVal), vcats = hd.slice(iVal + 1).filter(h => /V$/.test(h));
    const num = s => { const t = String(s || '').replace(/[,%\s]/g, ''); return t === '' || isNaN(+t) ? null : +t; };
    const CK = { pts: 'p', '3': '3', reb: 'r', ast: 'a', stl: 's', blk: 'b', 'fg%': 'fg%', 'ft%': 'ft%', to: 'to', '2d': '2d', fg: 'fg', ft: 'ft' };
    const teams = [...tb.querySelectorAll('tbody tr')].map(tr => { const td = [...tr.querySelectorAll('td')]; if (td.length < hd.length - 1) return null;
      const name = (td[ix('Name')].textContent || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim(); if (!name) return null;
      const me = !!td[ix('Name')].querySelector('[data-original-title="Your Team"], [title="Your Team"]');
      const vs = td[ix('You vs Team')]; const rec = ((vs && vs.querySelector('span') || {}).textContent || '').trim().match(/^(\d+)-(\d+)-(\d+)$/);
      // the coloured letters after the record: green means you're projected to win that category against them, red to lose it
      const vcat = {}; if (vs) [...vs.querySelectorAll('span')].slice(1).forEach(sp => { const k = CK[(sp.textContent || '').trim()] || (sp.textContent || '').trim(); const m = (sp.getAttribute('style') || '').match(/background-color:\s*#([0-9a-f]{6})/i); if (!m) return;
        const r = parseInt(m[1].slice(0, 2), 16), g = parseInt(m[1].slice(2, 4), 16); vcat[k] = g > r + 8 ? 1 : r > g + 8 ? -1 : 0; });
      const tot = {}; cats.forEach((c, i) => { tot[CK[c] || c] = num(td[iBn + 1 + i].textContent); });
      const val = {}; vcats.forEach((c, i) => { const k = c.replace(/V$/, ''); val[CK[k] || ({ p: 'p', r: 'r', a: 'a', s: 's', b: 'b' }[k]) || k] = num(td[iVal + 1 + i].textContent); });
      return { name, me, winPct: num(td[ix('Win%')].textContent), left: num(td[ix('Left')].textContent), vsMe: rec ? { w: +rec[1], l: +rec[2], t: +rec[3] } : null, vcat, tot, val, value: num(td[iVal].textContent) }; }).filter(Boolean);
    return teams.length >= 4 ? { ts: Date.now(), teams, cats: cats.map(c => CK[c] || c), src: 'analysismonster' } : null; }
  async function bbmStand(y0) { let d = await bbmOpen(AM, y0.league, 'Analysis Monster');
    // rest-of-season projections with the H2H table showing (BBM remembers these settings, so this only happens once)
    if (val(d, 'DateFilterControl') && val(d, 'DateFilterControl') !== 'RemainingProjections') d = await postAt(AM, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: 'RemainingProjections' }, null, 'Analysis Monster rest of season');
    let r = parseAM(d); if (!r) { d = await postAt(AM, d, { StandingsControlH2H: 'on' }, null, 'Analysis Monster H2H standings'); r = parseAM(d); }
    trace('Analysis Monster standings', !!r, r ? r.teams.length + ' teams' : 'standings table not found'); if (!r) throw new Error('Analysis Monster standings not found'); return r; }
  // ---- Basketball Monster's Team Lineup Schedule (owner, 29 Nov): who it has active each day from your active roster spots. A game cell
  // shaded beige is active, unshaded is benched, pink (#ffcccc) is out on Basketball Monster's injury news. Sixth Man ranks nobody: these
  // are the starters. A day whose beige count doesn't match the page's own Active row is not used (unreadable). ----
  const TLS = 'https://basketballmonster.com/teamschedule.aspx';
  function parseTLS(d, ref) {
    const tb = [...d.querySelectorAll('table')].find(t => { const h = t.querySelector('tr'); return h && /^\s*Player\s*$/.test((h.cells[0] || {}).textContent || '') && [...h.cells].some(c => /^\d{1,2}\/\d{1,2}/.test((c.textContent || '').trim())); });
    if (!tb) return null; const head = [...tb.querySelector('tr').cells]; const ry = +ref.slice(0, 4), rm = +ref.slice(5, 7);
    const cols = head.map((c, i) => { const m = (c.textContent || '').trim().match(/^(\d{1,2})\/(\d{1,2})/); if (!m) return null; const mo = +m[1];
      const yr = mo - rm > 6 ? ry - 1 : rm - mo > 6 ? ry + 1 : ry; return { i, date: yr + '-' + String(mo).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0') }; }).filter(Boolean);
    const days = {}; cols.forEach(c => days[c.date] = { start: [], bench: [], out: [] }); const order = []; let activeRow = null;
    [...tb.querySelectorAll('tr')].slice(1).forEach(tr => { const td = [...tr.cells]; const a = td[0] && td[0].querySelector('a[href*="playerinfo"]');
      if (!a) { if (/^\s*Active\s*$/.test((td[0] || {}).textContent || '')) activeRow = td; return; }
      const p = { id: ((a.getAttribute('href') || '').match(/[?&]i=(\d+)/) || [])[1] || null, name: (a.textContent || '').trim() }; order.push(p);
      cols.forEach(c => { const cell = td[c.i]; if (!cell || !(cell.textContent || '').trim()) return; const bg = (cell.getAttribute('style') || '').toLowerCase().replace(/\s/g, '');
        days[c.date][/background-color:beige/.test(bg) ? 'start' : /background-color:#ffcccc/.test(bg) ? 'out' : 'bench'].push(p); }); });
    cols.forEach(c => { const n = activeRow && activeRow[c.i] ? +((activeRow[c.i].textContent || '').trim()) : NaN; if (!(n === days[c.date].start.length)) days[c.date].bad = 'Basketball Monster shows ' + (isNaN(n) ? 'no' : n) + ' active, ' + days[c.date].start.length + ' shaded'; });
    return order.length ? { days, order } : null; }
  async function bbmLineups(y, team) { let d = await bbmOpen(TLS, y.league, 'Team Lineup Schedule'); const tag = 'Team Lineup Schedule';
    const sel = [...d.querySelectorAll('select[name="TEAMDD"] option')]; const mine = sel.find(o => strip(o.textContent) === strip(team));
    if (!mine) { trace(tag + ' team', false, 'no team called "' + team + '"'); throw new Error('Team Lineup Schedule has no team called "' + team + '"'); }
    const was = val(d, 'TEAMDD'); if (was !== mine.getAttribute('value')) d = await postAt(TLS, d, { __EVENTTARGET: 'TEAMDD', TEAMDD: mine.getAttribute('value') }, null, tag + ' team');
    if (val(d, 'TEAMDD') !== mine.getAttribute('value')) { trace(tag + ' team', false, 'the page stayed on another team'); throw new Error('Team Lineup Schedule would not show your team'); } // never read another team's lineup as yours
    const btn = (doc, w) => { const b = [...doc.querySelectorAll('input[type=submit]')].find(x => (x.getAttribute('value') || '').trim() === w); return b ? [b.getAttribute('name'), b.getAttribute('value')] : null; };
    const ref = y.weekStart || mondayOf(y.date || usToday()); const out = { ts: Date.now(), team, days: {}, order: [] };
    const take = r => { if (!r) return; Object.assign(out.days, r.days); r.order.forEach(p => { if (!out.order.some(q => q.id === p.id)) out.order.push(p); }); };
    // this week as the page opens. Next week from Saturday: checked live 29 Nov, the page only moves on the second Next Week postback
    // (the first returns the same week), so it is pressed until next Monday's column shows, at most twice. A fresh page load always
    // opens on this week again, so nothing needs putting back.
    take(parseTLS(d, ref));
    if (new Date(usToday() + 'T12:00:00Z').getUTCDay() % 6 === 0) { try { const mon = addDay(ref, 7); let dn = d;
      for (let i = 0; i < 2; i++) { const nw = btn(dn, 'Next Week'); if (!nw) break; dn = await postAt(TLS, dn, {}, nw, tag + ' next week'); const r = parseTLS(dn, mon); if (r && r.days[mon]) { take(r); break; } }
      if (!out.days[mon]) trace(tag + ' next week', false, 'the page did not move to next week'); } catch (e) { trace(tag + ' next week', false, e.message); } }
    if (was && was !== mine.getAttribute('value')) { try { await postAt(TLS, d, { __EVENTTARGET: 'TEAMDD', TEAMDD: was }, null, tag + ' team restored'); } catch (e) { trace(tag + ' team restored', false, e.message); } }
    const n = Object.keys(out.days).length; trace(tag, n > 0, n + ' days, ' + out.order.length + ' players'); if (!n) throw new Error('Team Lineup Schedule table not found'); return out; }
  // ---- Basketball Monster's Trade Monster "Find Trades": for each of your players, every one-for-one swap in the league at a similar
  // BBM trade value, with how much the swap changes your projected Win% and the other team's (Team1+ / Team2+, in % points: × 0.99
  // is Win% points as shown). The Trades page starts from this list (7.50.0). Team 2 is left blank so the whole league is searched. ----
  const TM = 'https://basketballmonster.com/trademonster.aspx';
  function parseTM(d) { const head = [...d.querySelectorAll('.q-heading')].find(e => /^Trade:/i.test((e.textContent || '').trim())); if (!head) return null;
    const tb = head.parentElement && head.parentElement.querySelector('table'); if (!tb) return null; const num = s => { const t = String(s || '').replace(/[,%+\s]/g, '').replace('−', '-'); return t === '' || isNaN(+t) ? null : +t; };
    const pid = a => ((a && a.getAttribute('href') || '').match(/[?&]i=(\d+)/) || [])[1] || null; let give = null; const rows = [];
    tb.querySelectorAll('tbody tr').forEach(tr => { const td = [...tr.querySelectorAll('td')]; if (td.length < 6) return; const id = pid(td[5].querySelector('a[href*="playerinfo"]')); if (!id) return;
      if (!(td[0].textContent || '').trim().replace(/ /g, '')) { give = id; return; }
      rows.push({ id, diff: num(td[0].textContent), give: num(td[1].textContent), get: num(td[2].textContent), t1: num(td[3].textContent), t2: num(td[4].textContent), team: ((td[6] || {}).textContent || '').replace(/\s*\(\d+\)\s*$/, '').trim() }); });
    return give ? { give, rows } : null; }
  function nativeInputs(y, scan, sp, tx) {
    const roster = y && Array.isArray(y.rows) ? JSON.stringify(y.rows.map(r => [nk(r.name), /^IL/.test(r.slot || '')]).sort()) : null;
    const teams = scan && scan.complete ? JSON.stringify(scan.teams.map(t => [t.tid, (t.players || []).map(nk).sort()]).sort()) : null;
    const rules = sp ? JSON.stringify([sp.scoring, sp.cats, sp.slots, sp.bench, sp.ilSlots, sp.addLimit, sp.waiverDays, sp.poWeeks, sp.tradeEnd]) : null;
    const transactions = tx && tx.src === 'page' && Array.isArray(tx.rows) ?
      JSON.stringify(tx.rows.slice(0, 1).map(r => [r.pid, r.when])) : null;
    return { roster, teams, rules, transactions };
  }
  // pkey 'po': Find Trades over today to the end of your fantasy playoffs (owner, 9 Dec: its own period, bbmtmH:<lid>.po)
  async function bbmTrades(y0, max, previous, inputs, pkey) {
    if (!pkey) return tradesOn(await bbmOpen(TM, y0.league, 'Trade Monster'), {}, (pg, id) => rosKept(pg, 'Trade Monster ' + id), ROS(), max, previous, inputs, 'Trade Monster');
    const P = await rangeP(y0.lid, pkey), tag = 'Find Trades ' + rangeW(pkey);
    return onRange(y0, P.start, P.end, tag, (d, dates, kept) => tradesOn(d, dates, pg => kept(pg), P.period, max, previous, inputs, tag)); }
  // one window per player (C03, 10 Dec): a player's list keeps the period it was read on (periodBy). A failed re-read keeps his old
  // list only when that window is the same as this read's (same mode; a date range needs both dates, equal); otherwise it is dropped.
  const samePeriod = (a, b) => !!a && !!b && a.mode === b.mode && (a.mode !== 'range' || (!!a.start && !!a.end && a.key === b.key && a.start === b.start && a.end === b.end));
  // the window a stored list's player was read on: his own periodBy; a list saved before 9.6.2 has none, so only a Rest of Season list
  // (its key never holds another period; one saved before 9.6.0 has no period at all, and only Rest of Season lists existed then) falls
  // back to Rest of Season; a date-range list without it has no provenance
  const periodOf = (tm, id) => { const p = tm && tm.periodBy && tm.periodBy[id]; if (p) return p; return tm && !tm.periodBy && (!tm.period || tm.period.mode === 'ros') ? { mode: 'ros' } : null; };
  async function tradesOn(d0, dates, kept, period, max, previous, inputs, tag) { const out = {}, read = {}, batchRead = {}, inputsBy = {}, periodBy = {}, pending = [], dropped = [];
    // your players as Trade Monster lists them (best first); the first few are the ones worth asking about
    const mine = [...d0.querySelectorAll('select[name^="DD1"]')].map(s => s.getAttribute('name').slice(3)).filter(x => /^\d+$/.test(x)).slice(0, max || undefined); // every player (owner's review, 25 Nov: the old cap of 16 left the ones you'd shop unread)
    if (!mine.length) throw new Error('No roster players were available to check');
    const old = previous || {};
    await each(mine, async id => {
      try {
        const pg = await postAt(TM, d0, Object.assign({ ['DD1' + id]: 'Trade', DD2: '0' }, dates), ['FINDTRADES', 'Find Trades'], tag + ' ' + id); const r = kept(pg, id) ? parseTM(pg) : null;
        if (r && String(r.give) === id) { out[id] = r.rows; read[id] = Date.now(); inputsBy[id] = inputs; periodBy[id] = period; return; }
      } catch (e) { if (e.auth) throw e; trace(tag + ' ' + id, false, e.message); }
      pending.push(id);
      if (!old.by || !Array.isArray(old.by[id])) return;
      const was = periodOf(old, id); if (!samePeriod(was, period)) { dropped.push(id); return; } // another window, or none recorded: never filed under this one
      out[id] = old.by[id]; periodBy[id] = was;
      if (old.read && old.read[id]) read[id] = old.read[id];
      else batchRead[id] = (old.batchRead || {})[id] || old.ts;
      if (old.inputsBy && old.inputsBy[id]) inputsBy[id] = old.inputsBy[id];
    });
    const fresh = mine.length - pending.length, retained = pending.filter(id => Object.hasOwn(out, id)).length;
    trace(tag, fresh > 0, fresh + ' of ' + mine.length + ' players' + (period.mode === 'range' ? ', ' + period.start + ' to ' + period.end : '') + (dropped.length ? ', ' + dropped.length + ' old lists dropped (another period)' : ''));
    const attempted = Date.now();
    return { ts: fresh ? attempted : old.ts, attempted, period, periodBy, by: out, read, batchRead, inputsBy,
      coverage: { expected: mine.length, fresh, retained, pending, dropped } };
  }
  // Trade Monster's "Analyze Trade" for one deal (the Yahoo trade card): both teams' Win% before and after, as category matchups
  // in Win% points, and Basketball Monster's own category gains (its "Gains" row: what you get less what you give, in its values)
  const sq = s => String(s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const tableAfter = (d, text) => { const all = [...d.querySelectorAll('.q-heading, table')]; const i = all.findIndex(e => e.tagName !== 'TABLE' && sq(e.textContent) === text); return i < 0 ? null : all.slice(i + 1).find(e => e.tagName === 'TABLE') || null; };
  const rowsOf = tb => { const tr = [...tb.querySelectorAll('tr')]; const hd = [...tr[0].children].map(c => sq(c.textContent)); return { hd, rows: tr.slice(1).map(r => [...r.children].map(c => sq(c.textContent))) }; };
  function parseAnalyze(d) { const win = h => { const tb = tableAfter(d, h); if (!tb) return null; const { hd, rows } = rowsOf(tb); const n = hd.indexOf('Name'), w = hd.indexOf('Win%'); if (n < 0 || w < 0) return null;
      const o = {}; rows.forEach(r => {
        const raw = (r[w] || '').trim();
        if (!r[n] || !/^\d+(?:\.\d+)?%?$|^\.\d+$/.test(raw)) return;
        const fraction = parseFloat(raw) / (raw.endsWith('%') ? 100 : 1);
        if (fraction >= 0 && fraction <= 1) o[r[n]] = fraction;
      }); return o; };
    const before = win('Projected Standings - Before'), after = win('Projected Standings - After'); if (!before || !after) return null;
    const gains = {}; const ts = tableAfter(d, 'Trade Summary'); if (ts) { const { hd, rows } = rowsOf(ts); const g = rows.find(r => r.includes('Gains'));
      if (g) hd.forEach((h, i) => { const m = h.match(/^(p|3|r|a|s|b|fg%|ft%|2d|fg|ft|to)V$/); if (m && g[i] !== '' && !isNaN(parseFloat(g[i]))) gains[m[1]] = parseFloat(g[i]); }); }
    return { before, after, gains }; }
  const tn = s => sq(s).replace(/\s*\(\d+\)$/, ''); // a team name, without the standing BBM may add
  function tradeOutlook(response, mine, theirs) {
    if (!response || !mine || !theirs || tn(mine) === tn(theirs)) return null;
    const rate = (table, name) => {
      if (Number.isFinite(table[name])) return table[name];
      const matches = Object.keys(table).filter(k => tn(k) === tn(name));
      return matches.length === 1 ? table[matches[0]] : null;
    };
    const pair = team => ({ before: rate(response.before, team), after: rate(response.after, team) });
    const you = pair(mine), them = pair(theirs);
    if (![you.before, you.after, them.before, them.after].every(Number.isFinite)) return null;
    return { you: (you.after - you.before) * 100, them: (them.after - them.before) * 100, u: 'pp',
      outlook: { you, them }, gains: response.gains };
  }
  // drop: one of your players you name to make room (Trade Monster's own Drop setting). pkey 'po' = asked over today to the end of your
  // fantasy playoffs (owner, 9 Dec: its own period, never in place of Rest of Season); anything else = Rest of Season.
  async function bbmAnalyze(y0, them, give, get, drop, pkey) { const ctx0 = await rosterCtx(y0.lid, them);
    if (!pkey) return analyzeTrade(y0, them, give, get, drop, ctx0, await bbmOpen(TM, y0.league, 'Analyze Trade'), {}, rd => rosKept(rd, 'Analyze Trade'), ROS());
    const P = await rangeP(y0.lid, pkey);
    return onRange(y0, P.start, P.end, 'Analyze Trade ' + rangeW(pkey), (d, dates, kept) => analyzeTrade(y0, them, give, get, drop, ctx0, d, dates, kept, P.period)); }
  async function analyzeTrade(y0, them, give, get, drop, ctx0, d, dates, kept, period) {
    const me = sq((d.querySelector('select[name="DD1"] option[selected]') || {}).textContent);
    const o = [...d.querySelectorAll('select[name="DD2"] option')].find(o => tn(o.textContent) === tn(them)); if (!me || !o) throw new Error('Trade Monster has no team called "' + them + '"');
    d = await postAt(TM, d, Object.assign({ __EVENTTARGET: 'DD2', DD2: o.getAttribute('value') }, dates), null, 'Analyze Trade team');
    const over = {}, miss = []; give.forEach(id => d.querySelector('select[name="DD1' + id + '"]') ? over['DD1' + id] = 'Trade' : miss.push(id)); get.forEach(id => d.querySelector('select[name="DD2' + id + '"]') ? over['DD2' + id] = 'Trade' : miss.push(id));
    if (drop) { if (d.querySelector('select[name="DD1' + drop + '"] option[value="Drop"]')) over['DD1' + drop] = 'Drop'; else miss.push(drop); }
    if (miss.length) return { miss };
    const rd = await postAt(TM, d, Object.assign({}, over, dates), ['AnalyzeChangesButton', 'Analyze Trade'], 'Analyze Trade'); const echo = echoOk(rd, Object.assign({ DD2: o.getAttribute('value') }, over));
    if (echo === false) throw new Error("Trade Monster's answer is for a different deal (the page didn't keep the players asked about)");
    if (!kept(rd)) throw new Error(period.mode === 'ros' ? "Trade Monster's answer is not for the rest of the season (the page didn't keep Rest of Season)" : "Trade Monster's answer is not for " + period.start + ' to ' + period.end + " (the page didn't keep the dates)");
    const r = parseAnalyze(rd); const answer = tradeOutlook(r, me, them);
    if (!answer) throw new Error('Trade analysis did not return before-and-after results for both teams');
    // what the answer was asked on (review N04): both rosters as Sixth Man last read them; Basketball Monster's own settings are not
    // readable from this page, so they stay "unknown" rather than assumed
    // review 3: captured before the ask, checked again after it; any change in between marks it moved (never used, tmxState)
    const ctx1 = await rosterCtx(y0.lid, them); const ctx = ['mine', 'theirs', 'tid', 'scan'].every(k => ctx0[k] === ctx1[k]) ? ctx0 : Object.assign({}, ctx0, { moved: true });
    const out = Object.assign({ ts: Date.now(), echo, ctx, period }, answer);
    // one reading everywhere (owner, 1 Dec): the newest exact answer for a deal is kept, so every page and device shows it; a playoff
    // answer has its own key (…@po), so it is never read as a rest-of-season one
    try { const k = 'tmx:' + y0.lid, all = (await ST().get(k))[k] || {}; const cut = Date.now() - 3 * 864e5;
      Object.keys(all).forEach(x => { if (!(all[x].ts > cut)) delete all[x]; });
      all[tmxKey(give, get, drop, period.key)] = { ts: out.ts, you: out.you, them: out.them, u: 'pp', team: them, outlook: out.outlook, gains: out.gains, echo: out.echo, ctx, period }; await put({ [k]: all }); } catch (e) {}
    return out; }
  // the rosters an exact answer was asked on: yours and theirs from the last league read (lgscan:), as sorted name keys
  async function rosterCtx(lid, them) { try { const sc = (await ST().get('lgscan:' + lid))['lgscan:' + lid]; if (!sc || !sc.teams) return { mine: null, theirs: null, tid: null, settings: 'unknown' };
      const sig = t => t && t.players && t.players.length ? t.players.map(nk).sort().join('|') : null; const th = sc.teams.find(t => tn(t.name).toLowerCase() === tn(them).toLowerCase());
      return { mine: sig(sc.teams.find(t => String(t.tid) === String(sc.myTid))), theirs: sig(th), tid: th ? String(th.tid) : null, scan: sc.ts || null, settings: 'unknown' }; }
    catch (e) { return { mine: null, theirs: null, tid: null, settings: 'unknown' }; } }
  // review F05 / N02: after a postback the page shows the form as Trade Monster used it. Every selection we made (players, drop, the
  // other team) must still show our choice. true = every one shown and kept (confirmed); false = some kept and some changed (a mixed
  // or stale page: refused); null = anything else, including a page that resets its form or doesn't show a selection (unconfirmed).
  // Only a confirmed answer enters rankings; an unconfirmed one is shown as such. Review 3: any other player's selection showing one of
  // the actions we use (Trade, Drop, To Team 1/2) is an extra player in the deal: refused, whatever else the page kept.
  const ACTS = /^(Trade|Drop|To Team [12])$/;
  function echoOk(d, over) { const ks = Object.keys(over).filter(k => /^DD[012](\d|$)/.test(k)); if (!ks.length) return null; let seen = 0, bad = 0;
    const extra = [...d.querySelectorAll('select[name^="DD"]')].some(s => { const n = s.getAttribute('name'); if (!/^DD[012]\d+$/.test(n) || Object.hasOwn(over, n)) return false;
      const o = s.querySelector('option[selected]'); return !!o && ACTS.test(o.getAttribute('value') || sq(o.textContent)); });
    if (extra) return false;
    ks.forEach(k => { const s = d.querySelector('select[name="' + k + '"]'); const o = s && s.querySelector('option[selected]'); if (!o) return;
      if ((o.getAttribute('value') || sq(o.textContent)) === over[k] || sq(o.textContent) === over[k]) seen++; else bad++; });
    return seen && bad ? false : seen === ks.length ? true : null; }
  // the key for one exact deal: your players > theirs, and your drop if you named one
  function tmxKey(give, get, drop, pkey) { return give.map(String).sort().join('+') + '>' + get.map(String).sort().join('+') + (drop ? '-' + drop : '') + (RANGES.includes(pkey) ? '@' + pkey : ''); }
  // Trade Monster's "Find Free Agents" with one of your players set to Drop: its top free agents for that drop, each with your
  // projected Win% after the swap (the change in Win% points, rest of season)
  function parseFF(d) { const h = [...d.querySelectorAll('.q-heading')].find(e => /^Drop:/.test(sq(e.textContent))); const tb = h && tableAfter(d, sq(h.textContent)); if (!tb) return null;
    const headers = [...tb.querySelectorAll('thead th')].map(x => sq(x.textContent));
    if (!headers.includes('Win%') || !headers.includes('Player')) return null;
    const rows = []; let malformed = false;
    [...tb.querySelectorAll('tr')].forEach(tr => { const a = tr.querySelector('a[href*="playerinfo"]'); const id = a && ((a.getAttribute('href') || '').match(/[?&]i=(\d+)/) || [])[1]; if (!id) return;
      const m = sq((tr.children[1] || {}).textContent).replace('−', '-').match(/^(\d*\.\d+)\s*([+-]\d*\.\d+)$/); if (m) rows.push({ id, d: +m[2], after: +m[1] }); else malformed = true; });
    if (malformed || (!rows.length && ![...tb.querySelectorAll('td')].some(td => sq(td.textContent) === 'Current'))) return null;
    return rows; }
  const FA_AGE = 2.5 * 3600e3;
  async function bbmFAs(y0, previous, tx, retryOnly, inputs) {
    const d0 = await bbmOpen(TM, y0.league, 'Find Free Agents');
    const mine = [...new Set([...d0.querySelectorAll('select[name^="DD1"]')]
      .map(s => s.getAttribute('name').slice(3)).filter(id => /^\d+$/.test(id)))];
    if (!mine.length) throw new Error('No roster players were available to check');
    const now = Date.now(), by = {}, read = {}, batchRead = {}, inputsBy = {};
    const old = previous || {};
    mine.forEach(id => {
      const at = (old.read && old.read[id]) || (old.batchRead || {})[id] || (old.by && old.by[id] && old.ts);
      if (at && now - at < 24 * 3600e3 && old.by && Array.isArray(old.by[id])) {
        by[id] = old.by[id];
        if (old.read && old.read[id]) read[id] = at;
        else batchRead[id] = at;
        if (old.inputsBy && old.inputsBy[id]) inputsBy[id] = old.inputsBy[id];
      }
    });
    const priorMissing = new Set((old.coverage && old.coverage.pending) || []);
    const asked = mine.filter(id => !retryOnly || priorMissing.has(id) || !(read[id] || batchRead[id]) || now - (read[id] || batchRead[id]) >= FA_AGE);
    const pending = [];
    await each(asked, async id => {
      let rows = null;
      // asked side by side (21 Dec): an answer page showing another player set to Drop is refused, never filed under this one
      try { const pg = await postAt(TM, d0, { ['DD1' + id]: 'Drop', DD2: '0' }, ['FINDFREEAGENTS', 'Find Free Agents'], 'Find Free Agents ' + id); rows = rosKept(pg, 'Find Free Agents ' + id) && echoOk(pg, { ['DD1' + id]: 'Drop' }) !== false ? parseFF(pg) : null; }
      catch (e) { if (e.auth) throw e; trace('Find Free Agents ' + id, false, e.message); }
      if (!rows) { pending.push(id); return; }
      by[id] = rows; read[id] = Date.now(); delete batchRead[id]; inputsBy[id] = inputs;
    });
    const fresh = mine.filter(id => (read[id] || batchRead[id]) && !pending.includes(id)).length;
    trace('Find Free Agents', !pending.length, fresh + ' of ' + mine.length + ' drops checked');
    return { ts: Date.now(), fullAttempt: retryOnly ? old.fullAttempt : now, tx, period: ROS(), by, read, batchRead, inputsBy,
      coverage: { expected: mine.length, fresh, retained: pending.filter(id => read[id] || batchRead[id]).length, pending } };
  }
  // Trade Monster's "Analyze Add/Drop" for one pickup (the Yahoo add card): your Win% before and after, x 99. No drop: a plain add.
  // Find Free Agents over the next N days (owner, 7 Dec: pickups on 7, 14 and 21 days as well as the rest of the season). Trade Monster's
  // own Win% change for that range: untick Rest of Season, set the dates, ask for each of your players, then tick it again. A page that
  // doesn't show the range we set is a failure, never a rest-of-season number filed under a horizon.
  async function bbmFAsRange(y0, days) { const po = days === 'po' ? await poRange(y0.lid) : null; const start = po ? po.start : usToday(), end = po ? po.end : addDay(start, days - 1);
    const tag = po ? 'Find Free Agents to end of playoffs' : 'Find Free Agents ' + days + ' days';
    return onRange(y0, start, end, tag, async (d, dates, kept) => { const out = {}, read = {}, pending = [];
      const mine = [...new Set([...d.querySelectorAll('select[name^="DD1"]')].map(x => x.getAttribute('name').slice(3)).filter(id => /^\d+$/.test(id)))];
      if (!mine.length) throw new Error('No roster players were available to check');
      await each(mine, async id => {
        try { const r = await postAt(TM, d, Object.assign({ ['DD1' + id]: 'Drop', DD2: '0' }, dates), ['FINDFREEAGENTS', 'Find Free Agents'], tag + ' ' + id);
          const rows = kept(r) && echoOk(r, { ['DD1' + id]: 'Drop' }) !== false ? parseFF(r) : null;
          if (rows) { out[id] = rows; read[id] = Date.now(); } else pending.push(id);
        } catch (e) { if (e.auth) throw e; trace(tag + ' ' + id, false, e.message); pending.push(id); } });
      trace(tag, !pending.length, (mine.length - pending.length) + ' of ' + mine.length + ' drops checked, ' + start + ' to ' + end);
      return { ts: Date.now(), days, start, end, period: po ? po.period : { mode: 'range', key: String(days), start, end, asked: start }, by: out, read, coverage: { expected: mine.length, fresh: mine.length - pending.length, retained: 0, pending } }; }); }
  // every free agent scored (owner, 8 Dec: "all FAs shown are scored, more reads of BBM are fine"). Find Free Agents keeps only its top
  // 20 for each drop, and those overlap, so the next free agents in Basketball Monster's rest-of-season value order (up to 40, with games
  // left) are asked one by one in Analyze Add/Drop, each with your likeliest drops (never an
  // injured player or one you keep). The answers are rows like Find Free Agents' own, filed under that drop (bbmfaX:<lid>).
  const FA_MORE = 40, SPOTS = 4; // owner, 8 Dec: every 12 hours and after a league add or drop, against each streaming spot
  // your streaming spots (owner, 28 Dec): the players a pickup may replace. The bottom few of your healthy, unprotected players on Basketball
  // Monster's ranks, each judged on his BEST of three (rest of season, last 21 days, season so far), so a star who's cold, back from injury or
  // under-projected is never one; plus your own recent adds unless they rank in your top half. Worst first. ranks(id) = the three ranks.
  function streamSpots(ids, ranks, ok, recent) { const L = ids.filter(ok).map(id => { const r = (ranks(id) || []).filter(x => Number.isFinite(x) && x > 0); return { id, best: r.length ? Math.min(...r) : Infinity }; }).sort((a, b) => b.best - a.best || 0);
    const half = Math.ceil(L.length / 2); return L.filter((x, i) => i < SPOTS || (i < half && recent && recent.has(x.id))); }
  async function bbmFAsMore(y0, fa, all) {
    const ros = ((all['bx:' + y0.lid] || {}).views || {}).ros || {}; const s = all['sset:' + y0.league] || {};
    const keep = new Set((s.protect || []).map(nk)); const il = new Set(((all['yr:' + y0.lid] || {}).rows || []).filter(r => r.inj || /^IL/.test(r.slot || '')).map(r => nk(r.name))); // injured players are never a drop (owner, 28 Dec)
    const ok = id => ros[id] && !keep.has(nk(ros[id].n)) && !il.has(nk(ros[id].n));
    // the same players the page may drop (streamSpots)
    const ord = {}; Object.keys(ros).filter(id => ros[id].g > 0 && ros[id].lv != null).sort((a, b) => ros[b].lv - ros[a].lv).forEach((id, i) => { ord[id] = i + 1; }); const past = all.bbmpast || {}; const rk = (k, id) => ((past[k] || {})[id] || {}).rank;
    const drops = streamSpots(Object.keys(fa.by || {}).filter(id => (fa.by[id] || []).length), id => [ord[id], rk('l21', id), rk('season', id)], ok).map(x => x.id); const drop = drops[0];
    if (!drop) throw new Error('Find Free Agents has no drop to pair with');
    const listed = new Set(Object.values(fa.by || {}).flatMap(rows => (rows || []).map(r => r.id)));
    let d = await bbmOpen(TM, y0.league, 'Analyze Add/Drop more'); const me = sq((d.querySelector('select[name="DD1"] option[selected]') || {}).textContent);
    if (!me) throw new Error("Trade Monster's page looks different (Basketball Monster may be updating)");
    d = await postAt(TM, d, { __EVENTTARGET: 'FADD', FADD: '150', DD2: '0' }, null, 'Analyze Add/Drop list');
    const use = drops.filter(x => d.querySelector('select[name="DD1' + x + '"]')); if (!use.length) throw new Error('Trade Monster has no Drop for ' + ((ros[drop] || {}).n || drop));
    const want = [...new Set([...d.querySelectorAll('select[name^="DD0"]')].map(x => x.getAttribute('name').slice(3)).filter(id => /^\d+$/.test(id)))]
      .filter(id => !listed.has(id) && ros[id] && ros[id].g > 0 && ros[id].lv != null).sort((a, b) => ros[b].lv - ros[a].lv).slice(0, FA_MORE);
    const rows = [], miss = [];
    await each(want.flatMap(id => use.map(dr => [id, dr])), async ([id, dr]) => { const over = { ['DD0' + id]: 'To Team 1', ['DD1' + dr]: 'Drop' };
      try { const rd = await postAt(TM, d, over, ['AnalyzeChangesButton', 'Analyze Add/Drop'], 'Analyze Add/Drop ' + id); const v = echoOk(rd, over); const r = v === false || !rosKept(rd, 'Analyze Add/Drop ' + id) ? null : parseAnalyze(rd);
        // each answer keeps its own time, confirmation and source (review N06); only confirmed ones enter rankings (season.js faMore)
        if (r && Number.isFinite(r.before[me]) && Number.isFinite(r.after[me])) rows.push({ id, drop: dr, d: r.after[me] - r.before[me], after: r.after[me], ts: Date.now(), v, period: ROS(), src: 'Analyze Add/Drop' }); else miss.push(id + '|' + dr); }
      catch (e) { if (e.auth) throw e; miss.push(id + '|' + dr); } });
    trace('Free agents beyond Find Free Agents', !miss.length, rows.length + ' of ' + want.length * use.length + ' answered (' + rows.filter(r => r.v === true).length + ' confirmed for the exact add) against ' + use.map(x => (ros[x] || {}).n || x).join(', '));
    return { ts: Date.now(), base: fa.ts, tx: fa.tx, drop, drops: use, rows, miss }; }
  // today to the last day of your fantasy playoffs, from Yahoo's settings ("ends <date>"); unknown or already over = no playoff period
  function poEndOf(sp, today) { const MO = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const m = String((sp && sp.poEndText) || '').match(/([A-Z][a-z]{2})\w*\.?\s+(\d{1,2})/); if (!m || !MO[m[1]] || !(sp.poWeeks || []).length) return null;
    const y0 = +today.slice(0, 4), mo = MO[m[1]]; const yr = mo < 8 && +today.slice(5, 7) >= 8 ? y0 + 1 : y0;
    return yr + '-' + String(mo).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0'); }
  async function poRange(lid) { const sp = (await ST().get('ysetp:' + lid))['ysetp:' + lid]; const start = usToday(), end = poEndOf(sp, start);
    if (!end) throw new Error("Your fantasy playoffs' end date isn't known yet (Yahoo settings not read)"); if (end < start) throw new Error('Your fantasy playoffs are over');
    return { start, end, period: { mode: 'range', key: 'po', start, end, asked: start } }; }
  // the ranges trades are read over (owner, 10 Dec: the same as free agents): the next 7, 14 or 21 days, or to the end of your playoffs
  const RANGES = ['7', '14', '21', 'po']; const rangeW = k => k === 'po' ? 'to end of playoffs' : k + ' days';
  async function rangeP(lid, k) { if (k === 'po') return poRange(lid); if (!RANGES.includes(String(k))) throw new Error('Unknown trade range ' + k); const start = usToday(), end = addDay(start, +k - 1); return { start, end, period: { mode: 'range', key: String(k), start, end, asked: start } }; }
  // Trade Monster on a date range (7/14/21 days, or to the end of your fantasy playoffs): untick Rest of Season, send the dates with every
  // ask, check each answer kept them (kept), and tick the box again afterwards (owner's rule: Basketball Monster's settings are put back)
  async function onRange(y0, start, end, tag, fn) { let d = await bbmOpen(TM, y0.league, tag); const rs = rosBox(d); if (!rs) throw new Error("Trade Monster's Rest of Season box wasn't found");
    const rn = rs.getAttribute('name');
    try {
      d = await postAt(TM, d, { __EVENTTARGET: rn, [rn]: null }, null, tag + ' date range');
      // 9.6.1 review: the page must show date-range mode explicitly (Rest of Season present and unticked, both date fields), or nothing is asked
      { const p0 = tmPeriod(d); if (p0.mode !== 'range' || !p0.start || !p0.end) throw new Error("Trade Monster didn't switch to a date range (" + (p0.mode === 'ros' ? 'Rest of Season still ticked' : p0.mode === 'unknown' ? 'no Rest of Season box' : 'no date fields') + ')'); }
      const bx0 = rangeBoxes(d); if (!bx0) throw new Error("Trade Monster's date range fields weren't found");
      const w = dateWriter(bx0[0].getAttribute('value'), start); if (!w) throw new Error("Trade Monster's date format wasn't recognised: " + bx0[0].getAttribute('value'));
      const dates = { [bx0[0].getAttribute('name')]: w(start), [bx0[1].getAttribute('name')]: w(end), [rn]: null };
      const kept = r => { const b = rangeBoxes(r), on = rosBox(r); const ok = !!b && !!on && !on.hasAttribute('checked') && b[0].getAttribute('value') === w(start) && b[1].getAttribute('value') === w(end);
        if (!ok) trace(tag, false, 'the page did not keep the date range ' + start + ' to ' + end); return ok; };
      return await fn(d, dates, kept);
    } finally { // owner's rule: Basketball Monster's settings are put back after every read
      try { const d2 = await bbmGet(TM, tag + ' restore'); const back = rosBox(html(d2)); if (back && !back.hasAttribute('checked')) await bbmOpen(TM, y0.league, tag + ' restore'); }
      catch (e) { trace(tag + ' restore', false, e.message); } } }
  async function bbmAnalyzeAdd(y0, add, drop, pkey) {
    if (!pkey || pkey === 'ros') return analyzeAdd(add, drop, await bbmOpen(TM, y0.league, 'Analyze Add/Drop'), {}, rd => rosKept(rd, 'Analyze Add/Drop'), ROS());
    const P = await rangeP(y0.lid, pkey);
    return onRange(y0, P.start, P.end, 'Analyze Add/Drop ' + rangeW(pkey), (d, dates, kept) => analyzeAdd(add, drop, d, dates, kept, P.period)); }
  // an open roster spot (owner, 28 Dec: the list named a drop for every free agent though none was needed): Trade Monster's plain add, nobody
  // dropped, for the free agents its own lists name most often, on the range picked and on the rest of the season. Kept as bbmfaP:<lid>.
  const PLAIN_N = 24;
  const spotOpen = (y, sp) => { if (!sp || !sp.slots || sp.bench == null) return false; const rows = y.rows || [], il = rows.filter(r => /^IL/.test(r.slot || '')).length, act = rows.length - il;
    const max = y.il && y.il.max != null ? y.il.max : sp.ilSlots || 0; const can = rows.filter(r => !/^IL/.test(r.slot || '') && !r.locked && (r.elig || []).some(e => /^IL/.test(e))).length;
    return act - Math.min(Math.max(0, max - il), can) < sp.slots.length + sp.bench; };
  function plainIds(by) { const c = {}; Object.values(by || {}).forEach(rows => (rows || []).forEach(r => { const x = c[r.id] = c[r.id] || { n: 0, d: 0 }; x.n++; x.d += r.d; })); return Object.keys(c).sort((a, b) => c[b].n - c[a].n || c[b].d / c[b].n - c[a].d / c[a].n).slice(0, PLAIN_N); }
  async function bbmPlain(y0, ids, key) { const tag = 'Plain adds' + (key === 'ros' ? '' : ' ' + rangeW(key));
    const go = async (d, dates, kept, period) => { d = await postAt(TM, d, Object.assign({ __EVENTTARGET: 'FADD', FADD: '150', DD2: '0' }, dates), null, tag + ' list'); const rows = [], miss = [];
      await each(ids, async id => { try { const r = await analyzeAdd(id, null, d, dates, kept, period); if (r.miss) miss.push(id); else rows.push(Object.assign({ id }, r)); } catch (e) { if (e.auth || e.pause) throw e; miss.push(id); } });
      trace(tag, !miss.length, rows.length + ' of ' + ids.length + ' answered'); return { ts: Date.now(), period, rows, miss }; };
    if (key === 'ros') return go(await bbmOpen(TM, y0.league, tag), {}, rd => rosKept(rd, tag), ROS());
    const P = await rangeP(y0.lid, key); return onRange(y0, P.start, P.end, tag, (d, dates, kept) => go(d, dates, kept, P.period)); }
  async function analyzeAdd(add, drop, d, dates, kept, period) {
    const me = sq((d.querySelector('select[name="DD1"] option[selected]') || {}).textContent); if (!me) throw new Error("Trade Monster's page looks different (Basketball Monster may be updating)");
    if (!d.querySelector('select[name="DD0' + add + '"]')) d = await postAt(TM, d, Object.assign({ __EVENTTARGET: 'FADD', FADD: '150', DD2: '0' }, dates), null, 'Analyze Add/Drop list');
    if (!d.querySelector('select[name="DD0' + add + '"]')) return { miss: [add] }; if (drop && !d.querySelector('select[name="DD1' + drop + '"]')) return { miss: [drop] };
    const over = { ['DD0' + add]: 'To Team 1' }; if (drop) over['DD1' + drop] = 'Drop';
    const rd = await postAt(TM, d, Object.assign({}, over, dates), ['AnalyzeChangesButton', 'Analyze Add/Drop'], 'Analyze Add/Drop'); const echo = echoOk(rd, over); if (echo === false) throw new Error("Trade Monster's answer is for a different add (the page didn't keep the players asked about)");
    if (!kept(rd)) throw new Error(period.mode === 'ros' ? "Trade Monster's answer is not for the rest of the season (the page didn't keep Rest of Season)" : "Trade Monster's answer is not for " + period.start + ' to ' + period.end + " (the page didn't keep the dates)");
    const r = parseAnalyze(rd);
    if (!r || !Number.isFinite(r.before[me]) || !Number.isFinite(r.after[me])) throw new Error("Trade Monster's answer looks different (Basketball Monster may be updating)");
    const delta = r.after[me] - r.before[me];
    return { ts: Date.now(), delta, you: delta * 100, u: 'pp', echo, hz: period.key || 'ros', period,
      outlook: { you: { before: r.before[me], after: r.after[me] } }, gains: r.gains }; }
  // ---- is a player really available? Yahoo's player search shows his roster status in your league ----
  function parseStatus(d) { const tb = [...d.querySelectorAll('table')].find(t => /Roster Status/.test((t.querySelector('thead') || {}).textContent || '')); if (!tb) return null;
    const hr = [...tb.querySelectorAll('thead tr')].pop(); const hd = [...hr.querySelectorAll('th')].map(th => (th.textContent || '').replace(/\s+/g, ' ').trim()); const ix = hd.indexOf('Roster Status'); if (ix < 0) return null;
    return [...tb.querySelectorAll('tbody tr')].map(tr => { const a = tr.querySelector('a.name, .ysf-player-name a'); const tds = [...tr.querySelectorAll('td')]; if (!a || !tds[ix]) return null;
      const st = (tds[ix].textContent || '').replace(/\s+/g, ' ').trim(); const w = st.match(/^W \(([A-Z][a-z]{2}) (\d{1,2})\)/);
      return { name: (a.getAttribute('title') || a.textContent || '').trim(), status: /^FA/.test(st) ? 'FA' : w ? 'W' : st ? 'taken' : null, team: /^(FA|W)/.test(st) ? null : st, wv: w ? w[1] + ' ' + w[2] : null }; }).filter(x => x && x.status); }
  async function yAvail(lid, names) { const out = {};
    for (const n of names) { try { const d = html(await req(`${YH}/nba/${lid}/playersearch?&search=${encodeURIComponent(n)}`, null, 'Yahoo availability ' + n)); const rows = parseStatus(d) || [];
        const hit = rows.find(r => nk(r.name) === nk(n)) || (rows.length === 1 ? rows[0] : null); out[n] = hit ? { st: hit.status, team: hit.team, wv: hit.wv, ts: Date.now() } : { st: 'unknown', ts: Date.now() }; }
      catch (e) { if (e.auth) throw e; out[n] = { st: 'unknown', ts: Date.now(), err: e.message }; } await sleep(200); }
    const k = 'yavail:' + lid; const cur = ((await ST().get(k))[k]) || {}; const merged = Object.assign({}, cur, out); Object.keys(merged).forEach(n => { if (Date.now() - merged[n].ts > 24 * 3600e3) delete merged[n]; }); await put({ [k]: merged }); return out; }
  // ---------- projection scorecard: both sources' per-game projections before a Monday-to-Sunday week, and what players did ----------
  // order of the stored numbers: games, points, threes, rebounds, assists, steals, blocks, FG made, FG attempts, FT made, FT attempts, turnovers
  const PJ = ['p', '3', 'r', 'a', 's', 'b', 'fg', 'fga', 'ft', 'fta', 'to'];
  const RANK = 'https://basketballmonster.com/playerrankings.aspx';
  const num = x => { const v = parseFloat(String(x).replace(/[^0-9.-]/g, '')); return isNaN(v) ? 0 : v; };
  // Yahoo's "Next 7 Days (proj)" for every player on a team in the league, per game (Yahoo's own projections)
  async function yProj(lid, teams) { const out = {}; const pages = Math.ceil(Math.max(10, teams) * 16 / 25);
    for (let i = 0; i < pages; i++) { const d = html(await req(`${YH}/nba/${lid}/players?status=T&pos=P&cut_type=33&stat1=S_PS7&myteam=0&sort=AR&sdir=1&count=${i * 25}`, null, 'Yahoo projections ' + (i + 1)));
      const t = [...d.querySelectorAll('table')].find(x => /GP\*?/.test((x.querySelector('thead') || {}).textContent || '') && /PTS/.test((x.querySelector('thead') || {}).textContent || '')); if (!t) break;
      const head = [...t.querySelectorAll('thead tr:last-child th')].map(x => x.textContent.trim().replace(/\*$/, '')); const ix = k => head.indexOf(k);
      const rows = [...t.querySelectorAll('tbody tr')]; rows.forEach(r => { const c = [...r.querySelectorAll('td')]; const a = c[ix('Players')] && c[ix('Players')].querySelector('a.name, a[class*="name"]'); const name = a ? a.textContent.trim() : null; if (!name) return;
        const gp = num(c[ix('GP')] && c[ix('GP')].textContent); if (!gp) return; const fg = String(c[ix('FGM/A')] ? c[ix('FGM/A')].textContent : '').split('/').map(num), ft = String(c[ix('FTM/A')] ? c[ix('FTM/A')].textContent : '').split('/').map(num);
        const v = { p: num(c[ix('PTS')].textContent), 3: num(c[ix('3PTM')].textContent), r: num(c[ix('REB')].textContent), a: num(c[ix('AST')].textContent), s: num(c[ix('ST')].textContent), b: num(c[ix('BLK')].textContent), fg: fg[0] || 0, fga: fg[1] || 0, ft: ft[0] || 0, fta: ft[1] || 0, to: num(c[ix('TO')].textContent) };
        out[name] = [gp].concat(PJ.map(k => r3(v[k] / gp))); }); if (rows.length < 25) break; }
    return out; }
  // what every player did over a date range, from Basketball Monster's player rankings (totals); your page settings are put back after
  // the totals table of a date range: { by: { name: [g,p,3,r,a,s,b,fg,fga,ft,fta,to] }, missing: columns not shown, core }. A page with no
  // table at all is a day without games (by = {}). A column the page doesn't show is null, never 0. The name is the player's own link:
  // Basketball Monster adds a "fouls" mark after it, which was being read as part of the name and lost those players (16 Dec).
  function rangeTable(d) { const heads = t => { const r = t.querySelector('tr'); return r ? [...r.children].map(c => c.textContent.trim()) : []; };
    const tables = [...d.querySelectorAll('table')]; const t = tables.find(x => { const h = heads(x); return h.includes('Name') && h.includes('g') && h.includes('pts'); });
    if (!t) return tables.some(x => heads(x).includes('Name')) ? null : { by: {}, missing: [], core: true };
    const H = heads(t), ix = k => H.indexOf(k), has = k => ix(k) >= 0; const CORE = ['pts', '3', 'reb', 'ast', 'stl', 'blk', 'to'];
    const missing = CORE.concat(['fg%', 'fga', 'ft%', 'fta']).filter(k => !has(k)); const by = {}; const iMin = ['min', 'm', 'mins', 'mp'].find(has); // minutes: the 13th number, only when the page has them
    [...t.querySelectorAll('tr')].slice(1).forEach(r => { const c = [...r.children]; const v = k => has(k) && c[ix(k)] ? num(c[ix(k)].textContent.trim()) : null; const cell = c[ix('Name')]; if (!cell) return;
      const a = cell.querySelector('a[href*="layerinfo" i]'); const n = ((a || cell).textContent || '').trim().replace(/\s{2,}\S.*$/, ''); const g = v('g'); if (!n || n === 'Name' || !g) return;
      const made = (pct, att, own) => has(pct) && has(att) ? Math.round(v(pct) * v(att)) : has(own) ? v(own) : null;
      by[n] = [g, v('pts'), v('3'), v('reb'), v('ast'), v('stl'), v('blk'), made('fg%', 'fga', 'fg'), v('fga'), made('ft%', 'fta', 'ft'), v('fta'), v('to')]; if (iMin) by[n].push(v(iMin)); });
    return { by, missing, core: CORE.every(has) }; }
  // minutes from the same page's per-game view (m/g): on a single day that is the game's own minutes
  function minuteTable(d) { const heads = t => { const r = t.querySelector('tr'); return r ? [...r.children].map(c => c.textContent.trim()) : []; }; const out = {};
    const t = [...d.querySelectorAll('table')].find(x => { const h = heads(x); return h.includes('Name') && h.includes('m/g'); }); if (!t) return out; const H = heads(t), iN = H.indexOf('Name'), iM = H.indexOf('m/g');
    [...t.querySelectorAll('tr')].slice(1).forEach(r => { const c = r.children[iN]; if (!c || !r.children[iM]) return; const a = c.querySelector('a[href*="layerinfo" i]'); const n = ((a || c).textContent || '').trim().replace(/\s{2,}\S.*$/, ''), m = parseFloat(r.children[iM].textContent); if (n && n !== 'Name' && Number.isFinite(m)) out[n] = m; });
    return out; }
  async function bbmRange(start, end) { let d = html(await bbmGet(RANK, 'Player rankings open'));
    const now = x => ({ DateFilterControl: val(x, 'DateFilterControl'), PlayerFilterControl: val(x, 'PlayerFilterControl'), StatDisplayType: val(x, 'StatDisplayType'), DataSetControl: val(x, 'DataSetControl'), s: val(x, 'DateFilterControlSTART'), e: val(x, 'DateFilterControlEND') });
    const o1 = d.querySelector('[name=DataSetControl] option'), cur = o1 ? o1.getAttribute('value') : null; const orig = now(d), home = val(d, 'pageTitleRowLeague'); let out = null, why = '';
    const kept = x => val(x, 'DateFilterControlSTART') === start && val(x, 'DateFilterControlEND') === end && val(x, 'StatDisplayType') === 'Total';
    const set = async (x, k, v, label) => val(x, k) === v || v == null ? x : postAt(RANK, x, { __EVENTTARGET: k, [k]: v }, null, label);
    // this season, the dates, every player, totals: on whichever league the page shows (switching league can bring back that league's own view)
    const view = async x => { x = await set(x, 'DataSetControl', cur, 'Player rankings this season');
      x = await set(x, 'DateFilterControl', 'DateRange', 'Player rankings date range'); x = await set(x, 'PlayerFilterControl', 'AllPlayers', 'Player rankings all players'); x = await set(x, 'StatDisplayType', 'Total', 'Player rankings totals');
      return kept(x) ? x : postAt(RANK, x, { DateFilterControlSTART: start, DateFilterControlEND: end }, ['pageTitleRowRefresh', ''], 'Player rankings ' + start); };
    // the page as it was, in reverse
    const back = async (x, o) => { x = await set(x, 'StatDisplayType', o.StatDisplayType, 'Player rankings restore stats'); x = await set(x, 'PlayerFilterControl', o.PlayerFilterControl, 'Player rankings restore players');
      if (o.DateFilterControl === 'DateRange' && o.s) x = await postAt(RANK, x, { DateFilterControlSTART: o.s, DateFilterControlEND: o.e }, ['pageTitleRowRefresh', ''], 'Player rankings restore dates');
      else x = await set(x, 'DateFilterControl', o.DateFilterControl, 'Player rankings restore view');
      return set(x, 'DataSetControl', o.DataSetControl, 'Player rankings restore season'); };
    try {
      d = await view(d);
      if (kept(d)) { let t = rangeTable(d);
        // Basketball Monster shows each league's own columns: a league that doesn't count free throw percentage has no ft% or fta, and another
        // league of yours may need them. 22 Dec: 17 of 26 days had no free throw attempts because the other league didn't keep the dates and totals
        if (t && t.missing.length) { const others = [...d.querySelectorAll('[name=pageTitleRowLeague] option')].map(o => o.getAttribute('value')).filter(v => v && v !== home); const tried = [];
          for (const id of others) { try { d = await postAt(RANK, d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: id }, null, 'Player rankings another league'); const his = now(d);
              try { d = await view(d); const u = kept(d) ? rangeTable(d) : null; tried.push(u ? Object.keys(u.by).length + ' players, missing ' + (u.missing.join(' ') || 'nothing') : 'dates or totals not kept');
                if (u && u.core && Object.keys(u.by).length && u.missing.length < t.missing.length) t = u; } finally { d = await back(d, his); } }
            catch (e) { if (e.auth) throw e; tried.push(e.message); } if (!t.missing.length) break; }
          trace('Player rankings another league', !t.missing.length, tried.join(' | ')); }
        // a day's minutes (owner, 28 Dec), when the totals don't show them; never stops the results themselves
        if (t && t.core && start === end && Object.keys(t.by).length && Object.values(t.by).every(r => r[12] == null)) try { d = await set(d, 'StatDisplayType', 'PerGame', 'Player rankings minutes');
          const ok = val(d, 'StatDisplayType') === 'PerGame' && val(d, 'DateFilterControlSTART') === start && val(d, 'DateFilterControlEND') === end; const mt = ok ? minuteTable(d) : {}; Object.keys(t.by).forEach(n => { if (mt[n] != null) t.by[n][12] = mt[n]; });
          trace('Player rankings minutes ' + start, Object.keys(mt).length > 0, Object.keys(mt).length + ' players'); } catch (e) { if (e.auth || e.pause) throw e; trace('Player rankings minutes ' + start, false, e.message); }
        if (t && t.core) { out = { by: t.by, missing: t.missing }; if (t.missing.length) trace('Player rankings columns', true, 'not shown for any of your leagues: ' + t.missing.join(', ')); }
        else why = t ? 'columns missing: ' + t.missing.join(', ') : 'no table'; }
      else why = 'the page did not keep the dates';
    } finally { // put your league and page settings back
      try { if (home && val(d, 'pageTitleRowLeague') !== home) d = await postAt(RANK, d, { __EVENTTARGET: 'pageTitleRowLeague', pageTitleRowLeague: home }, null, 'Player rankings restore league'); await back(d, orig); }
      catch (e) { trace('Player rankings restore', false, e.message); } }
    trace('Player rankings ' + start + '→' + end, !!out, out ? Object.keys(out.by).length + ' players' : why); return out; }
  // Both sites' forecasts under one spelling (22 Dec: the exact match dropped 12 to 18 players a week, Jokić and Dončić among them): each
  // Yahoo player is found among Basketball Monster's by the names.js rule and both rows are filed under Basketball Monster's name, which
  // the week's results use too. A Yahoo player it can't place keeps Yahoo's name and is listed in `miss`, never guessed.
  function pairProj(yh, rows) { const out = { bbm: {}, yh: {}, miss: [] }, used = new Set(), left = [];
    const file = (v, r) => { used.add(r); out.bbm[r.name] = r.v; out.yh[r.name] = v; };
    const ex = new Map(); rows.forEach(r => { const q = nk(r.name); ex.set(q, ex.has(q) ? null : r); }); // the same name first, so a looser fit never takes another player's row
    Object.entries(yh).forEach(([n, v]) => { const r = ex.get(nk(n)); if (r && !used.has(r)) file(v, r); else left.push([n, v]); });
    left.forEach(([n, v]) => { const r = NM.pick(rows.filter(x => !used.has(x)), n); if (r) file(v, r); else { out.yh[n] = v; out.miss.push(n); } });
    return out; }
  // the days Yahoo's "Next 7 Days" covers: its own today (it moves on at about 3 am New York time) and the six after
  const yahooNext7 = now => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now - 3 * 3600e3)); return { from: d, to: addDay(d, 6) }; };
  // before a Monday (the Saturday and Sunday before it): log both projections; after a Sunday: log what happened (one week per sync)
  async function projLog(y, all, log) { const t0 = usToday(); const mon = addDay(mondayOf(t0), 7); const k = 'pjlog:' + y.lid + ':' + mon;
    if (t0 >= addDay(mon, -2) && (!all[k] || Date.now() - all[k].ts > 12 * 3600e3)) { const bx = all['bx:' + y.lid] || {}; const V = bx.views || {}; const nx = V.next || V.rest, ros = V.ros || {};
      if (nx) { log('projection scorecard'); const rows = []; const win = yahooNext7(Date.now()); const teams = ((all['ystand:' + y.lid] || {}).teams || []).length || 12; const yh = await yProj(y.lid, teams);
        Object.entries(nx).forEach(([id, r]) => { const n = (ros[id] || {}).n || r.n; if (!n || !r.st) return; const st = r.st; rows.push({ name: n, v: [r.g || 0].concat(PJ.map(q => r3(q === 'fg' && st.fg == null && st.fgp != null ? st.fgp * (st.fga || 0) : q === 'ft' && st.ft == null && st.ftp != null ? st.ftp * (st.fta || 0) : st[q] || 0))) }); });
        // `yhFrom`/`yhTo`: Yahoo's game count is for these days, not the Monday-to-Sunday week that Basketball Monster's is for
        const pr = pairProj(yh, rows); if (Object.keys(yh).length > 30) await put({ [k]: { ts: Date.now(), start: mon, end: addDay(mon, 6), bbm: pr.bbm, yh: pr.yh, miss: pr.miss, yhFrom: win.from, yhTo: win.to } }); } }
    const want = new Set(Object.keys(all).filter(q => q.startsWith('pjlog:' + y.lid + ':')).map(q => q.split(':').pop()));
    // the advice backtest needs the 4 weeks after each logged decision, whether or not the scorecard logged them
    (((all['advlog:' + y.lid] || {}).log) || []).forEach(e => { if (e.weekEnd) for (let i = 0; i < 4; i++) want.add(addDay(e.weekEnd, 1 + 7 * i)); });
    // only once the Sunday's late games are over; a copy taken before that (14 Dec's missed Pacers v Clippers) is read again
    const early = st => !!all['pjact:' + st] && !dayOver(addDay(st, 6), all['pjact:' + st].ts || 0) && (all['pjact:' + st].again || 0) < 5;
    const done = [...want].filter(st => dayOver(addDay(st, 6), Date.now()) && (!all['pjact:' + st] || early(st) || redo(all['pjact:' + st]))).sort((a, b) => !!all['pjact:' + a] - !!all['pjact:' + b] || (all['pjactTry:' + a] || 0) - (all['pjactTry:' + b] || 0) || (a < b ? -1 : 1));
    if (done.length) { const st = done[0]; const tk = 'pjactTry:' + st; if (all[tk] && Date.now() - all[tk] < 6 * 3600e3) return; log('last week\'s results');
      const r = await bbmRange(st, addDay(st, 6)); await put(r && Object.keys(r.by).length ? { ['pjact:' + st]: better(all['pjact:' + st], r, { start: st }, early(st)), [tk]: Date.now() } : { [tk]: Date.now() }); } }
  // Finished days still missing a record (16 Dec): never-tried days first, newest first, then the one tried longest ago; a day that
  // failed waits 12 hours. Before this only the two newest failures were retried, in turn, so older days never came back.
  const RETRY = 12 * 3600e3;
  function dueDays(days, tries, now) { return days.filter(d => now - (tries[d] || 0) > RETRY).sort((a, b) => (tries[a] || 0) - (tries[b] || 0) || (a < b ? 1 : -1)); }
  // results already kept that lack a column (free throw attempts): read again up to 5 times, never replaced by a worse read
  const lacks = v => { const L = Object.values((v && v.by) || {}); return L.length ? [8, 10].filter(i => L.every(r => r[i] == null)).length : 0; };
  const thin = v => { const L = Object.values((v && v.by) || {}); return lacks(v) + (L.length && !v.start && L.every(r => r[12] == null) ? 1 : 0); }; // and a day's minutes (28 Dec): days kept before are read again for them
  const redo = v => !!v && thin(v) > 0 && (v.again || 0) < 5;
  const better = (old, r, extra, early) => { const v = Object.assign({ ts: Date.now() }, extra, { by: r.by }); if (!old) return v; return (early ? thin(v) <= thin(old) : thin(v) < thin(old)) && Object.keys(v.by).length >= Object.keys(old.by || {}).length * 0.9 ? v : Object.assign({}, old, { again: (old.again || 0) + 1 }); };
  // Yahoo moves on to the next day at about 3 am New York time and then no longer shows the old day's lineup in a form that can be read (22 Dec:
  // nothing had been saved since the wait until 4 am came in on 16 Dec). So the last copy taken before that is the finished lineup, once it can't
  // change any more: taken after midnight, every game of your players over, and every starter with a game locked.
  const settled = (d, e) => { if (!e || !e.rows || !e.rows.length || !(e.ts - Date.parse(d + 'T00:00:00Z') >= 29 * 3600e3)) return false;
    return e.rows.filter(r => r.hasGame).every(r => /^[WLT]\b/.test(String(r.game || '').trim()) && (r.locked || /^(BN|IL)/.test(r.slot))); };
  // copies already kept that meet that rule: 34 days from 22 Nov to 20 Dec came back this way
  // A day nobody could read again (the computer was off on 24 and 25 Dec 2026, and Yahoo doesn't show an old day): the last copy before it stands,
  // marked rebuilt, only when nothing was left to change: everyone with a game was already starting, and a later finished day has the same roster.
  // The Performance replay still checks the whole week against Yahoo's own totals before it counts anything.
  function rebuilt(d, e, L) { if (!e || !e.rows || !e.rows.length || !(e.ts - Date.parse(d + 'T00:00:00Z') >= -30 * 3600e3)) return false; const who = x => (x.rows || []).map(r => r.name).sort().join('|');
    const next = [1, 2, 3].map(i => L[addDay(d, i)]).find(x => x && x.final && !x.rebuilt); return !!next && who(next) === who(e) && e.rows.filter(r => r.hasGame).every(r => r.slot && !/^(BN|IL)/.test(r.slot)); }
  function settleDays(lineups) { const out = {}, L = lineups || {}; Object.entries(L).forEach(([d, e]) => { if (!e || e.final) return; if (settled(d, e)) out[d] = Object.assign({}, e, { final: true }); else if (rebuilt(d, e, L)) out[d] = Object.assign({}, e, { final: true, rebuilt: true }); }); return out; }
  // finished days (the last n) without a finished lineup or full player results: said out loud
  function dayGaps(lineups, all, today, n) { const first = Object.keys(lineups || {}).sort()[0], out = { lineup: [], results: [] }; if (!first) return out;
    for (let i = 2; i <= n + 1; i++) { const d = addDay(today, -i); if (d < first) break; const e = lineups[d]; if (!e || !e.final) out.lineup.push(d); const p = all['pjday:' + d]; if (!p || lacks(p)) out.results.push(d); } return out; }
  // player results are read once the day is over for good: 4 am New York time the next morning (about 09:00 UTC)
  const dayOver = (d, now) => now - Date.parse(d + 'T00:00:00Z') >= 33 * 3600e3;
  // Yahoo's lineup as it stood for a finished day (an earlier preview cannot prove who started), back to your first recorded day
  function finishedLineupDates(today, lineups, tries, now) { const first = Object.keys(lineups).sort()[0]; if (!first) return []; const need = [];
    for (let i = 1; i <= 42; i++) { const d = addDay(today, -i); if (d < first) break; if ((!lineups[d] || !lineups[d].final) && dayOver(d, now)) need.push(d); }
    return dueDays(need, tries || {}, now); }
  function dailyResultDates(today, all, now) { const cutoff = addDay(today, -42), need = new Set();
    Object.keys(all).filter(k => k.startsWith('ylu:')).forEach(k => Object.keys(all[k] || {}).forEach(d => { if (d >= cutoff && d < today && dayOver(d, now) && (!all['pjday:' + d] || redo(all['pjday:' + d]))) need.add(d); }));
    const due = dueDays([...need], all.pjdayTries || {}, now); return due.filter(d => !all['pjday:' + d]).concat(due.filter(d => all['pjday:' + d])); }
  // the player card's periods (owner, 8 Dec): Basketball Monster's Player Rankings, per game, all players, this season, for the last
  // week, two weeks, three weeks and the full season: its own stats, category values and Rank for each. Twice a day at most, for every
  // league at once (the rankings page isn't tied to a league). A period whose page doesn't confirm the filter, or whose games exceed the
  // season's for many players, is not kept. Your page settings are put back afterwards.
  const PAST = { l7: 'LastWeek', l14: 'LastTwoWeeks', l21: 'LastThreeWeeks', season: 'FullSeason' };
  async function bbmPast(all, log) {
    if (all.bbmpast && Date.now() - all.bbmpast.ts < 12 * 3600e3) return; if (Date.now() - (all.bbmpastTry || 0) < 3 * 3600e3) return;
    await put({ bbmpastTry: Date.now() }); log('recent form'); let d = html(await bbmGet(RANK, 'Player rankings open'));
    const orig = { DateFilterControl: val(d, 'DateFilterControl'), PlayerFilterControl: val(d, 'PlayerFilterControl'), StatDisplayType: val(d, 'StatDisplayType'), DataSetControl: val(d, 'DataSetControl'), s: val(d, 'DateFilterControlSTART'), e: val(d, 'DateFilterControlEND') };
    const cur = (d.querySelector('[name=DataSetControl] option') || {}).getAttribute ? d.querySelector('[name=DataSetControl] option').getAttribute('value') : null; const out = {};
    try {
      if (cur && orig.DataSetControl !== cur) d = await postAt(RANK, d, { __EVENTTARGET: 'DataSetControl', DataSetControl: cur }, null, 'Player rankings this season');
      if (orig.PlayerFilterControl !== 'AllPlayers') d = await postAt(RANK, d, { __EVENTTARGET: 'PlayerFilterControl', PlayerFilterControl: 'AllPlayers' }, null, 'Player rankings all players');
      if (orig.StatDisplayType !== 'PerGame') d = await postAt(RANK, d, { __EVENTTARGET: 'StatDisplayType', StatDisplayType: 'PerGame' }, null, 'Player rankings per game');
      for (const [k, fl] of Object.entries(PAST)) {
        d = await postAt(RANK, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: fl }, null, 'Player rankings ' + fl);
        const t = val(d, 'DateFilterControl') === fl && val(d, 'StatDisplayType') === 'PerGame' ? root.BBMX.parseTable(d) : null; const ok = !!(t && t.rows.length > 100);
        trace('Player rankings ' + fl + ' read', ok, t ? t.rows.length + ' players, stats ' + t.stats.join(',') : 'filter not confirmed or no table');
        if (ok) { const o = {}; t.rows.forEach(x => { if (!(x.g > 0)) return; const st = {}; Object.entries(x.st || {}).forEach(([q, v]) => { if (Number.isFinite(v)) st[q] = r3(v); });
          const cv = {}; Object.entries(x.cv || {}).forEach(([q, v]) => { if (Number.isFinite(v)) cv[q] = v; }); o[x.id] = { g: x.g, m: x.m != null ? x.m : st.m, rank: x.rank, st, cv }; }); out[k] = o; } }
      // a shorter period can't have more games than the season: if it does for many players, that period's page wasn't what it said
      if (out.season) ['l7', 'l14', 'l21'].forEach(k => { const o = out[k]; if (!o) return; const ids = Object.keys(o); const bad = ids.filter(id => out.season[id] && o[id].g > out.season[id].g).length;
        if (bad > ids.length * 0.05) { trace('Player rankings ' + PAST[k] + ' check', false, bad + ' players with more games than the season'); delete out[k]; } });
    } finally {
      try { if (orig.DateFilterControl === 'DateRange' && orig.s) d = await postAt(RANK, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: 'DateRange' }, null, 'Player rankings restore range'), d = await postAt(RANK, d, { DateFilterControlSTART: orig.s, DateFilterControlEND: orig.e }, ['pageTitleRowRefresh', ''], 'Player rankings restore dates');
        else if (orig.DateFilterControl && orig.DateFilterControl !== val(d, 'DateFilterControl')) d = await postAt(RANK, d, { __EVENTTARGET: 'DateFilterControl', DateFilterControl: orig.DateFilterControl }, null, 'Player rankings restore view');
        if (orig.StatDisplayType && orig.StatDisplayType !== 'PerGame') d = await postAt(RANK, d, { __EVENTTARGET: 'StatDisplayType', StatDisplayType: orig.StatDisplayType }, null, 'Player rankings restore stats');
        if (orig.PlayerFilterControl && orig.PlayerFilterControl !== 'AllPlayers') d = await postAt(RANK, d, { __EVENTTARGET: 'PlayerFilterControl', PlayerFilterControl: orig.PlayerFilterControl }, null, 'Player rankings restore players');
        if (orig.DataSetControl && cur && orig.DataSetControl !== cur) await postAt(RANK, d, { __EVENTTARGET: 'DataSetControl', DataSetControl: orig.DataSetControl }, null, 'Player rankings restore season');
      } catch (e) { trace('Player rankings restore', false, e.message); } }
    if (Object.keys(out).length) await put({ bbmpast: Object.assign({ ts: Date.now() }, out) }); }
  const winner = (c, a, b) => a == null || b == null ? null : c === 'to' ? (a < b ? 1 : a > b ? 0 : 0.5) : (a > b ? 1 : a < b ? 0 : 0.5);
  // past weeks kept with a category missing, from Yahoo's final totals: the week whose dates hold this start, against that week's own opponent
  function trackFix(all, lid, league, wl) { const out = {}; const me0 = String((all['yr:' + lid] || {}).tid);
    Object.keys(all).filter(k => k.startsWith('track:' + league + ':')).forEach(k => { const t = all[k], cats = Object.keys((t.first || t.last || {}).cats || {}), start = k.split(':').pop(); if (!t.actual || !cats.length || cats.every(c => t.actual[c] != null)) return;
      const W = Object.keys(all).filter(q => q.startsWith('lgweek:' + lid + ':')).map(q => all[q]); let w = W.find(x => { const sp = SYNC_weekSpan(wl, x.week); return sp && start >= sp.start && start <= sp.end; });
      // before the week log (16 Dec): the only week against that opponent whose totals were read after this start
      if (!w) { const c = W.filter(x => x.ts > Date.parse(start) + 6 * 864e5 && !SYNC_weekSpan(wl, x.week) && String(((x.teams || {})[me0] || {}).opp) === String(t.oppTid)); if (c.length === 1) w = c[0]; } if (!w) return;
      const me = (w.teams || {})[me0], op = me && w.teams[String(me.opp)]; if (!op || String(me.opp) !== String(t.oppTid)) return;
      const actual = {}; cats.forEach(c => { const v = winner(c, (me.st || {})[c], (op.st || {})[c]); if (v != null) actual[c] = v; });
      if (cats.every(c => actual[c] != null)) out[k] = Object.assign({}, t, { actual, final: Object.assign({}, t.final, { me: me.st, op: op.st, score: [me.score, op.score] }), ts2: Date.now() }); }); return out; }
  // how many category totals other teams have and one lacks (a percentage with its makes and attempts isn't missing)
  // attempts worked out from the percentage count as missing too: Yahoo shows them (FGA*), the reader had dropped the column (2 Jan)
  function weekGaps(L) { const T = Object.values((L && L.teams) || {}).map(t => { const s = Object.assign({}, t.st); (s.est || []).forEach(k => { s[k] = null; }); return s; }); const keys = new Set(T.flatMap(s => Object.keys(s).filter(k => k !== 'est')));
    return T.reduce((n, s) => n + [...keys].filter(k => s[k] == null && !(k === 'fg%' && s.fg != null && s.fga != null) && !(k === 'ft%' && s.ft != null && s.fta != null)).length, 0); }
  async function dailyPlayerResults(all, log) { const now = Date.now();
    if (now - (all.pjdayTry || 0) < 3600e3) return;
    const dates = dailyResultDates(usToday(), all, now).slice(0, 3); if (!dates.length) return; let tries = Object.assign({}, all.pjdayTries);
    for (const date of dates) { tries = Object.assign({}, tries, { [date]: Date.now() }); await put({ pjdayTry: Date.now(), pjdayTries: tries });
      log('daily player results'); const r = await bbmRange(date, date); if (!r) continue; const by = r.by;
      // no games on the page: kept as an empty day only when none of your players had a game either
      const played = Object.keys(all).some(k => k.startsWith('ylu:') && (((all[k] || {})[date] || {}).rows || []).some(r => r.hasGame));
      if (!Object.keys(by).length && played) { trace('Daily player results ' + date, false, 'no results listed on a day your players had games'); continue; }
      const v = better(all['pjday:' + date], r, { date }); tries = Object.assign({}, tries); if (!redo(v)) delete tries[date]; await put({ ['pjday:' + date]: v, pjdayTries: tries }); }
  }
  // ---- roster changes (owner, 10 Dec: an approved trade showed on his own team only) ----
  // rosterSig: your Yahoo roster by name; txSigOf: the league's newest move or trade on Yahoo's transactions page
  const rosterSig = rows => (rows || []).map(r => nk(r.name)).sort().join('|');
  const txSigOf = tx => { const r = ((tx && tx.rows) || [])[0], t = ((tx && tx.trades) || [])[0]; return (r ? r.pid + '|' + r.when : '') + '#' + (t ? t.when + '|' + (t.players || []).map(p => p.pid).join(',') : ''); };
  function scanDue(sc, mySig, moveSig, mode) { if (!sc) return true; const age = Date.now() - (sc.ts || 0), noRk = sc.rk !== 'avg';
    if (sc.mySig !== mySig || sc.moveSig !== moveSig) return true;
    if (noRk) return !sc.rkTry || Date.now() - sc.rkTry > 3600e3 || (mode === 'full' && Date.now() - sc.rkTry > 10 * 60e3);
    return age > 3600e3 || (mode === 'full' && age > 10 * 60e3); }
  // a Basketball Monster list read per player of yours is out of date once your roster changes. When Basketball Monster itself still had
  // the old roster (behind), or the re-read failed, it is asked again after an hour.
  function listDue(o, sig) { if (!o) return true; const at = o.attempted || o.attempt || o.ts || 0;
    if (o.sig !== sig) return o.trySig !== sig || Date.now() - at >= 3600e3; return !!o.behind && Date.now() - at >= 3600e3; }
  // Find Trades also records the league it was read on (t.scan, t.moveSig): the other teams' rosters, so a swap with a team that has
  // changed since isn't shown. A player whose re-read failed keeps his old list only if neither changed; nothing read = the old signature.
  function markRoster(r, y, sig, all, t) { const ros = ((all['bx:' + y.lid] || {}).views || {}).ros || {}; const ids = new Set(Object.keys(r.by || {}).concat((r.coverage && r.coverage.pending) || []));
    const have = new Set((y.rows || []).map(x => nk(x.name)));
    const gone = [...ids].filter(id => ros[id] && !have.has(nk(ros[id].n)) && !(y.rows || []).some(x => NM.same(x.name, ros[id].n)));
    r.sig = sig; r.behind = !!gone.length;
    if (t) { const pv = t.prev || {}, cv = r.coverage || {}; if (!(pv.sig === sig && pv.moveSig === t.moveSig)) (cv.pending || []).forEach(id => { if (r.by[id]) { delete r.by[id]; if (cv.dropped && !cv.dropped.includes(id)) cv.dropped.push(id); } });
      r.moveSig = t.moveSig; r.teamSigs = {}; ((t.scan && t.scan.teams) || []).forEach(x => { if (x.players && x.players.length) r.teamSigs[String(x.tid)] = x.players.map(nk).sort().join('|'); });
      if (cv.expected && !cv.fresh) { r.sig = pv.sig; r.trySig = sig; } } if (r.behind) trace('Basketball Monster roster', false, 'still the old roster: asked again in an hour'); return r; }
  async function syncLeague(y0, mode, onStep, deep) {
    if (lockBy) await put({ syncLock: { ts: Date.now(), by: lockBy } });
    TR = []; const st = { lid: y0.lid, league: y0.league, mode, ts: Date.now(), ok: false }; const log = s => { if (DEEP) return; if (onStep) onStep((y0.league || 'league') + ': ' + s); };
    const all = await ST().get(null); st.via = 'pages';
    try {
      log('Yahoo'); let y;
      y = await yTeam(y0.lid, y0.tid);
      if (!y) { if (await yahooSignedOut()) throw authErr('yahoo', 'Yahoo signed you out'); throw new Error('Could not read your Yahoo team page'); }
      // a league Basketball Monster doesn't have (owner, 21 Dec): nothing is stored for it and it isn't synced again for a day
      if (!onBbm(y.league, (all.bbmLeagues || {}).names)) { trace('Not on Basketball Monster', true, y.league + ': not synced or shown');
        await put({ notBbm: Object.assign({}, all.notBbm, { [y.lid]: { ts: Date.now(), league: y.league } }) }); TR = null; return { lid: y0.lid, league: y.league, skipped: true }; }
      st.yOk = true; st.league = y.league || st.league; await put({ ['yr:' + y.lid]: y });
      // Yahoo's week number on your team page, logged per day (15 Dec): the only verified source of matchup dates. A week starts the day
      // after a day logged as the week before; until that is seen, Monday. A matchup still on after its first 7 days (a two-week matchup)
      // runs on a week at a time, so Matchup Monster and the live totals cover all of it.
      const wl = Object.assign({}, (all['ywk:' + y.lid] || {}).days); if (y.week && y.date) { wl[y.date] = y.week; Object.keys(wl).sort().slice(0, -200).forEach(d => delete wl[d]); if ((((all['ywk:' + y.lid] || {}).days) || {})[y.date] !== y.week) await put({ ['ywk:' + y.lid]: { ts: Date.now(), days: wl } }); }
      const span = SYNC_weekSpan(wl, y.week);
      let start = y.weekStart || (span && span.startSure ? span.start : mondayOf(y.date || usToday())), end = y.weekEnd || addDay(start, 6);
      while (!y.weekEnd && end < (y.date || usToday())) end = addDay(end, 7);
      // each day left this week as Yahoo has it (slots, injury tags, who has a game): today on every sync, other days every
      // 2 hours or after a roster change. Day copies that went stale were what started injured players (8.0.5).
      try { const k = 'ylu:' + y.lid, d0 = y.date || usToday(), up = {}; const sig = rows => (rows || []).map(r => r.name).sort().join('|'), ySig = sig(y.rows), old = all[k] || {};
        const luRow = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });
        Object.assign(up, settleDays(old)); if (Object.keys(up).length) trace('Finished lineups kept', true, Object.keys(up).sort().join(', '));
        if (y.date) { const e = { ts: Date.now(), rows: y.rows.map(luRow), empty: y.empty || [] }; up[y.date] = settled(y.date, e) ? Object.assign(e, { final: true }) : e; }
        for (let d = addDay(d0, 1); d <= end; d = addDay(d, 1)) { const e = old[d]; if (e && sig(e.rows) === ySig && Date.now() - e.ts < 2 * 3600e3) continue;
          try { const r = root.YPARSE(html(await req(`${YH}/nba/${y.lid}/${y.tid}/team?date=${d}`, null, 'Yahoo lineup ' + d))); if (r && r.date === d && r.rows.length) up[d] = { ts: Date.now(), rows: r.rows.map(luRow), empty: r.empty || [] }; }
          catch (e) { if (e.auth) throw e; trace('Yahoo lineup ' + d, false, e.message); } }
        const retryKey = 'yluFinalTry:' + y.lid;
        const attempt = all[retryKey] || {}; const tries = Object.assign({}, attempt.tries);
        const finished = Date.now() - (attempt.ts || 0) >= 3600e3 ? finishedLineupDates(usToday(), Object.assign({}, old, up), tries, Date.now()).slice(0, 4) : [];
        for (const day of finished) { tries[day] = Date.now(); await put({ [retryKey]: { ts: Date.now(), date: day, tries: Object.assign({}, tries) } });
          try {
            const r = root.YPARSE(html(await req(`${YH}/nba/${y.lid}/${y.tid}/team?date=${day}`, null, 'Yahoo finished lineup ' + day)));
            if (r && r.date === day && r.rows.length) { up[day] = { ts: Date.now(), rows: r.rows.map(luRow), empty: r.empty || [], final: true }; delete tries[day]; }
            else trace('Yahoo finished lineup ' + day, false, r ? 'Yahoo showed ' + (r.date || 'no date') + ', ' + r.rows.length + ' players' : 'no lineup that can be read on that day\'s page');
          } catch (e) { if (e.auth) throw e; trace('Yahoo finished lineup ' + day, false, e.message); }
        }
        if (Object.keys(up).length) {
          const cur = (await ST().get(k))[k] || {};
          Object.entries(up).forEach(([date, snapshot]) => {
            if (!cur[date] || !cur[date].final || snapshot.final) cur[date] = snapshot;
          });
          await put({ [k]: cur });
        }
      } catch (e) { if (e.auth) throw e; }
      // this week's Matchup Monster: if it fails (BBM down or showing no results), the Yahoo side of the sync still runs, and the
      // panel builds the week from BBM's projections instead
      log('this week'); let m; const wkPlan = root.AUTOLU && root.AUTOLU.weekPlan ? root.AUTOLU.weekPlan(await ST().get(null), y.lid, usToday()) : null;
      try { m = await bbmWeek({ lid: y.lid, league: y.league, myTid: y.tid, oppTid: y.oppTid, start, end, yNames: y.rows.map(r => r.name), planOf: k => (wkPlan || all['plan:' + k]) }, 'This week');
        await put({ ['mmw:' + m.league + ':' + m.start]: m, ['mm:' + m.league]: m }); st.mmOk = true; st.this = { opp: m.opp }; }
      catch (e) { if (e.auth) throw e; st.mmErr = e.message; m = { league: strip(y.league), start, end, teams: null, failed: true }; }
      const old = (k, h) => !all[k] || Date.now() - (all[k].ts || 0) > (h || 6) * 3600e3;
      const nStart = y.next && y.next.start || addDay(end, 1), nEnd = y.next && y.next.end || addDay(nStart, 6);
      const nextKey = 'mmw:' + m.league + ':' + nStart;
      if (y.week && (mode === 'full' || old(nextKey))) {
        log('next week'); const on = y.next ? y.next.oppTid : await yOpp(y.lid, y.tid, y.week + 1);
        if (on) await put({ ['ynext:' + y.lid]: { week: (y.week || 0) + 1, oppTid: String(on), start: nStart, end: nEnd, ts: Date.now() } });
        if (on) { try { const n = await bbmWeek({ lid: y.lid, league: y.league, myTid: y.tid, oppTid: on, start: nStart, end: nEnd }, 'Next week'); await put({ [nextKey]: n }); st.next = { opp: n.opp }; } catch (e) { st.nextErr = e.message; } }
        else st.nextErr = 'next opponent not found on Yahoo';
      }
      // the league's moves first: a new one means the rosters below are out of date
      if (old('tx:' + y.lid, 0.15)) { log('transactions'); const tx = await yTransactions(y.lid); if (tx.rows.length || !all['tx:' + y.lid] || (all['tx:' + y.lid].src !== 'page')) await put({ ['tx:' + y.lid]: tx });
        // the whole season's moves and trades (League page), never stops the rest of the sync
        if (tx.src === 'page') { try { const hk = 'txall:' + y.lid; await put({ [hk]: await txHistory(y.lid, (await ST().get(hk))[hk], tx) }); } catch (e) { if (e.auth) throw e; trace('Yahoo season transactions', false, e.message); } } }
      const mySig = rosterSig(y.rows), moveSig = txSigOf((await ST().get('tx:' + y.lid))['tx:' + y.lid]);
      // league rosters and Yahoo's Average Stats ranks: whenever your roster or the league's newest move changed (a trade, 10 Dec), hourly
      // otherwise, and on a full sync (the Sync button) once 10 minutes old; with no ranks yet, at most hourly
      { const sc0 = all['lgscan:' + y.lid];
        if (scanDue(sc0, mySig, moveSig, mode)) { log('league rosters'); let teams = null;
          const standings = (all['ystand:' + y.lid] || {}).teams || [];
          const tl = standings.length ? standings : m.teams || [];
          const started = Date.now();
          if (tl.length) teams = await yLeague(y.lid, tl);
          const settings = all['ysetp:' + y.lid];
          const slots = settings && settings.slots && settings.slots.length ? settings.slots.length + (settings.bench || 0) + (settings.ilSlots || 0) : 0;
          const complete = completeRosterScan(teams, standings, y.tid, slots, y.rows.map(r => String(r.pid)), slots && settings.slots.length);
          // a scan where most teams came back short (Yahoo changed the page) never replaces the last good one
          const okScan = teams && teams.filter(t => t.players.length >= 10).length >= Math.max(4, teams.length - 1);
          // loud: with no Current rank every trade's Yahoo check is skipped (never fall back to Pre-Season)
          const nr = teams ? teams.reduce((a, t) => a + Object.keys(t.ranks || {}).length, 0) : 0; if (teams) trace('Yahoo Current ranks', nr > 0, nr + ' players ranked' + (nr ? '' : ": no Current rank found on Yahoo's team pages (Average Stats)"));
          // rk 'avg': Yahoo's Current rank on the Average Stats view (older copies held Pre-Season or the season-totals Current: the panel ignores them); rkTry paces the retries
          if (okScan || (teams && !sc0)) await put({ ['lgscan:' + y.lid]: { ts: Date.now(), league: y.league, teams, started, complete, myTid: y.tid, rk: nr ? 'avg' : null, rkTry: Date.now(), mySig, moveSig } });
          else await put({ ['lgscan:' + y.lid]: Object.assign({}, sc0, { rkTry: Date.now() }, teams ? { bad: teams.map(t => t.players.length).join(' ') } : {}) }); } }
      if (mode === 'full') {
        // last week's result for the track record (once, after the week ends)
        const pw = SYNC_weekSpan(wl, y.week - 1); const prev = (y.weeks || []).find(w => w.end === addDay(start, -1)) || (pw && pw.startSure && pw.end === addDay(start, -1) ? pw : null); const pStart = prev ? prev.start : addDay(start, -7), pEnd = prev ? prev.end : addDay(start, -1), tk = 'track:' + m.league + ':' + pStart;
        if (all[tk] && !all[tk].actual && !all[tk].bbmTry) { try { log('last week result'); const lw = await bbmWeek({ league: y.league, myTid: y.tid, oppTid: all[tk].oppTid, start: pStart, end: pEnd, noImport: true }, 'Last week');
          const me = lw.totals[lw.me] || {}, op = lw.totals[lw.opp] || {}; const actual = {}; lw.cats.forEach(c => { if (me[c] == null || op[c] == null) return; actual[c] = c === 'to' ? (me[c] < op[c] ? 1 : me[c] > op[c] ? 0 : 0.5) : (me[c] > op[c] ? 1 : me[c] < op[c] ? 0 : 0.5); });
          // a category missing = not the final result: Yahoo's own totals settle it below
          const want = Object.keys((all[tk].first || all[tk].last || {}).cats || {}), whole = want.length > 0 && want.every(c => actual[c] != null); all[tk] = Object.assign({}, all[tk], whole ? { actual, final: { me, op }, ts2: Date.now() } : { bbmTry: Date.now() }); await put({ [tk]: all[tk] }); } catch (e) { trace('Last week', false, e.message); } }
      }
      // transactions (adds this week, opponent moves), live totals, settings, the league table and trends come from Yahoo's pages
      {
        if (y.tid && (mode === 'full' || old('yoffers:' + y.lid, 0.15))) { log('trade offers'); const of = await yOffers(y); if (!of.err || !all['yoffers:' + y.lid]) await put({ ['yoffers:' + y.lid]: of });
          const K = 'offlog:' + y.lid, yn = 'yr:' + y.lid, g = await ST().get([K, yn]); const lg1 = offerLog(g[K], of, (g[yn] || y).rows, Date.now());
          // an offer Yahoo no longer lists: its own page may say whether it was rejected, withdrawn or expired (asked up to three times)
          for (const e of lg1.rows.filter(e => e.state === 'closed' && !e.end && (e.endTry || 0) < 3 && e.url).slice(0, 4)) { e.endTry = (e.endTry || 0) + 1; try { const r = offerEnd(html(await req(e.url, null, 'Yahoo closed offer'))); if (r) e.end = r; } catch (x) { if (x.auth) throw x; } }
          await put({ [K]: lg1 }); }
        // every matchup's score this week (League page, owner 8 Dec): every 30 minutes from noon to 2 am New York time, when games
        // are on, every 3 hours otherwise; one Yahoo matchup page per pair
        { const lk = 'lglive:' + y.lid, L0 = all[lk]; const hr = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date());
          const gap = (hr >= 12 || hr < 2 ? 30 : 180) * 60e3; const pr = ((all['ysched:' + y.lid] || {}).weeks || {})[y.week];
          if (y.week && pr && pr.length && (!L0 || L0.week !== y.week || Date.now() - (L0.attempt || L0.ts || 0) >= gap)) {
            log('league scores'); try { const lw = await yWeekAll(y.lid, y.week, pr); await put({ [lk]: lw ? Object.assign(lw, { attempt: Date.now() }) : Object.assign({}, L0 || {}, { attempt: Date.now() }) }); }
            catch (e) { if (e.auth) throw e; trace('Yahoo league scores', false, e.message); await put({ [lk]: Object.assign({}, L0 || {}, { attempt: Date.now() }) }); } } }
        { try { const lv = await yLive(y); if (lv && (lv.week || y.week)) await put({ ['ylive:' + y.lid]: { ts: Date.now(), week: lv.week || y.week, start, end, status: 'live', me: lv.me, opp: lv.op, src: 'page' } }); else if (!lv) trace('Yahoo live totals', false, 'no totals on the matchup page'); } catch (e) { trace('Yahoo live totals', false, e.message); } }
        // last week's final result, straight from Yahoo's matchup page (once per week): feeds the track record and teaches the
        // co-pilot how sure its forecasts should be
        if (y.week > 1) { const ps = SYNC_weekSpan(wl, y.week - 1), pStart = ps && ps.startSure ? ps.start : addDay(start, -7), tk = 'track:' + m.league + ':' + pStart, rk = 'h2hres:' + y.lid + ':' + pStart;
          if (all[tk] && !all[tk].actual) { try { const lw = await yLive(Object.assign({}, y, { week: y.week - 1 }));
            if (lw && Object.keys(lw.me.st).length >= 5) { const cats = Object.keys((all[tk].first || all[tk].last || {}).cats || {}); const actual = {};
              const val = (st, c) => c === 'fg%' ? (st['fg%'] != null ? st['fg%'] : st.fga ? st.fg / st.fga : null) : c === 'ft%' ? (st['ft%'] != null ? st['ft%'] : st.fta ? st.ft / st.fta : null) : st[c];
              cats.forEach(c => { const a = val(lw.me.st, c), b = val(lw.op.st, c); if (a == null || b == null) return; actual[c] = c === 'to' ? (a < b ? 1 : a > b ? 0 : 0.5) : (a > b ? 1 : a < b ? 0 : 0.5); });
              if (cats.length && Object.keys(actual).length === cats.length) { await put({ [tk]: Object.assign({}, all[tk], { actual, final: { me: lw.me.st, op: lw.op.st, score: [lw.me.score, lw.op.score], meGames: lw.me.games || null, opGames: lw.op.games || null }, ts2: Date.now() }), [rk]: { ts: Date.now(), start: pStart, me: lw.me.st, opp: lw.op.st } });
                trace('Last week result', true, 'week ' + (y.week - 1) + ' · ' + lw.me.score + '–' + lw.op.score); } } } catch (e) { trace('Last week result', false, e.message); } } }
        // a past week kept with a category missing is filled in from Yahoo's final totals for that week
        { const fix = trackFix(await ST().get(null), y.lid, m.league, wl); if (Object.keys(fix).length) { await put(fix); trace('Past results completed', true, Object.keys(fix).join(', ')); } }
        if (old('ysetp:' + y.lid, 7 * 24)) { try { const sp = await ySettings(y.lid); if (sp) await put({ ['ysetp:' + y.lid]: sp }); } catch (e) { trace('Yahoo league settings', false, e.message); } }
        if (mode === 'full' || old('ystand:' + y.lid, 6) || (all['ystand:' + y.lid] || {}).week !== y.week) { try { const sd = await yStand(y.lid); if (sd) { sd.week = y.week || null; await put({ ['ystand:' + y.lid]: sd }); } } catch (e) { trace('Yahoo standings', false, e.message); } }        if (old('ytrend:' + y.lid, 3)) { try { log('trends'); const tr = await yTrend(y.lid); if (tr) await put({ ['ytrend:' + y.lid]: tr }); } catch (e) { trace('Yahoo transaction trends', false, e.message); } }
        { const nk0 = 'ynotes:' + y.lid, N0 = all[nk0]; const more = N0 && (y.rows || []).some(r => r.pid && !(N0.by || {})[r.pid]); // Yahoo's newest note on each of your players: every 2 hours, and at once for someone new
          if (old(nk0, 2) || (more && old(nk0, 0.25))) { try { log('player notes'); const N = await yNotes(y, N0); if (N.bad < N.n || !N0) await put({ [nk0]: N }); trace('Yahoo player notes', !N.bad, N.n - N.bad + ' of ' + N.n + ' read'); } catch (e) { trace('Yahoo player notes', false, e.message); } } }
        if (old('ytrendMy:' + y.lid, 3)) { try { const tm = await yTrendMine(y.lid); if (tm) await put({ ['ytrendMy:' + y.lid]: tm }); } catch (e) { trace('Yahoo trends for your players', false, e.message); } }
        const resultInputs = async () => {
          const scanKey = 'lgscan:' + y.lid, rulesKey = 'ysetp:' + y.lid, txKey = 'tx:' + y.lid;
          const latest = await ST().get([scanKey, rulesKey, txKey]);
          return nativeInputs(y, latest[scanKey], latest[rulesKey], latest[txKey]);
        };
        // Basketball Monster's own lineup for each day (Team Lineup Schedule): every hour, after a roster change or a new injury tag on your roster, and next week from Saturday
        { const k = 'bbmlu:' + y.lid, o = all[k]; const team = (((all['ystand:' + y.lid] || {}).teams || []).find(t => String(t.tid) === String(y.tid)) || {}).name || y.teamName;
          const sig = (y.rows || []).map(r => r.name).sort().join('|'), tags = (y.rows || []).filter(r => r.inj).map(r => r.name + ' ' + r.inj).sort().join('|'), wkend = new Date(usToday() + 'T12:00:00Z').getUTCDay() % 6 === 0;
          const noNext = !o || !Object.keys(o.days || {}).some(d => d >= addDay(start, 7));
          if (team && (!o || Date.now() - o.ts >= 3600e3 || o.sig !== sig || (o.tags != null && o.tags !== tags) || (wkend && noNext && Date.now() - o.ts >= 20 * 60e3))) { try { log('Team Lineup Schedule'); const r = await bbmLineups(y, team); r.sig = sig; r.tags = tags; await put({ [k]: r }); } catch (e) { trace('Team Lineup Schedule', false, e.message); } } }
        if (old('bbmstand:' + y.lid, 12) || listDue(all['bbmstand:' + y.lid], mySig) || all['bbmstand:' + y.lid].moveSig !== moveSig) { try { log('projected standings'); const sd = Object.assign(await bbmStand(y), { sig: mySig, moveSig }); await put({ ['bbmstand:' + y.lid]: sd }); } catch (e) { trace('Analysis Monster standings', false, e.message); } } // never stops the rest of the sync
        // the slow Basketball Monster lists (owner, 21 Dec: "I don't open the app to sit there waiting for 15 minutes"). They are queued as tasks
        // and run after the quick part of the sync (Yahoo, lineups, the matchup, the standings) for every league, so the Sync button finishes
        // first. Free agents come first (the page used most), then the trade lists. Each task looks at the store again when it runs and only
        // reads what is due, by the same rules as before. A newer sync pauses them between asks; a paused task stores nothing and runs again.
        const tradesDue = (o, at) => listDue(o, mySig) || (o.moveSig !== moveSig && Date.now() - at >= 10 * 60e3) || Date.now() - at >= FA_AGE;
        const halt = e => { if (e.auth || e.pause) throw e; };
        const txSigOf_ = async () => { const tk = 'tx:' + y.lid, t0 = ((await ST().get(tk))[tk] || {}).rows || []; return (t0[0] ? t0[0].pid + '|' + t0[0].when : '') + '#' + mySig; };
        const faDue = async A => { const fa0 = A['bbmfa:' + y.lid], txSig = await txSigOf_(); const full = !fa0 || Date.now() - (fa0.fullAttempt || fa0.ts || 0) >= FA_AGE || (txSig && fa0.tx !== txSig);
          const retry = !full && fa0.coverage && fa0.coverage.pending.length && Date.now() - fa0.ts >= 30 * 60e3; return { full, retry, txSig, fa0 }; };
        const hzDue = A => { const H = A['bbmfaH:' + y.lid] || {}; const poEndNow = poEndOf(A['ysetp:' + y.lid], usToday()); const pick = String((A['sset:' + y.league] || {}).hz || '');
          const due = [7, 14, 21, 'po'].filter(n => !H[n] || listDue(H[n], mySig) || (n === 'po' && H[n].end && poEndNow && H[n].end !== poEndNow) || Date.now() - (H[n].attempt || H[n].ts || 0) >= 12 * 3600e3 || H[n].start !== usToday() && Date.now() - (H[n].attempt || 0) >= 3600e3)
            .sort((a, b) => (String(b) === pick) - (String(a) === pick) || ((H[a] || {}).ts || 0) - ((H[b] || {}).ts || 0));
          const moved = due.filter(n => H[n] && listDue(H[n], mySig)); return moved.length ? moved : due.slice(0, 1); };
        const ftDue = A => { const PH = A['bbmtmH:' + y.lid] || {}, poEndT = poEndOf(A['ysetp:' + y.lid], usToday()), pick = (A['sset:' + y.league] || {}).tpz;
          const due = RANGES.filter(k => { const o = PH[k]; if (!o) return true; const at = o.attempted || o.ts || 0; if (tradesDue(o, at)) return true; const p = o.period; return !!p && ((k === 'po' ? !!poEndT && p.end !== poEndT : p.start !== usToday()) && Date.now() - at >= 600e3); })
            .sort((a, b) => (b === pick) - (a === pick) || ((PH[a] || {}).attempted || 0) - ((PH[b] || {}).attempted || 0));
          const moved = due.filter(k => PH[k] && listDue(PH[k], mySig)); return moved.length ? moved : due.slice(0, 2); };
        // an open spot: due when it opens, when the range picked changes, or every 2.5 hours
        const plDue = A => { const Y = A['yr:' + y.lid] || y; if (!spotOpen(Y, A['ysetp:' + y.lid]) || !(A['bbmfa:' + y.lid] || {}).by) return []; const X = A['bbmfaP:' + y.lid] || {}, hz = String((A['sset:' + y.league] || {}).hz || 'ros'); const by = X.sig === mySig ? X.by || {} : {};
          return [...new Set([RANGES.includes(hz) ? hz : 'ros', 'ros'])].filter(k => { const o = by[k]; return !o || Date.now() - o.ts >= (o.err ? 30 * 60e3 : FA_AGE); }); };
        const tasks = [
          { pri: 0, key: 'fap', label: 'Your open spot', due: async A => plDue(A).length > 0,
            run: async A => { const pk = 'bbmfaP:' + y.lid; for (const k of plDue(A)) { let r; try { log('open roster spot'); const L = k === 'ros' ? A['bbmfa:' + y.lid] : ((A['bbmfaH:' + y.lid] || {})[k] || {}); const ids = plainIds(L.by && Object.keys(L.by).length ? L.by : A['bbmfa:' + y.lid].by); r = await bbmPlain(y, ids, k); if (!r.rows.length) r.err = 'no answers'; }
              catch (e) { halt(e); trace('Plain adds', false, e.message); r = { ts: Date.now(), rows: [], err: e.message }; }
              const cur = (await ST().get(pk))[pk] || {}; await put({ [pk]: { sig: mySig, by: Object.assign({}, cur.sig === mySig ? cur.by : {}, { [k]: r }) } }); } } },
          // free agents every 2.5 hours, and straight after any add or drop in the league (the newest Yahoo transaction changed) or any
          // change to your own roster (a trade)
          { pri: 1, key: 'fa', label: 'Free agents', due: async A => { const f = await faDue(A); return !!(f.full || f.retry); },
            run: async A => { const f = await faDue(A); if (!(f.full || f.retry)) return; try { log('Find Free Agents'); await put({ ['bbmfa:' + y.lid]: await bbmFAs(y, f.fa0, f.txSig, !!f.retry, await resultInputs()) }); }
              catch (e) { halt(e); trace('Find Free Agents', false, e.message); } } },
          // short-term Find Free Agents (owner, 7 Dec): 7, 14 and 21 days and to the end of the playoffs, each re-read after 12 hours, one a pass
          // (the range picked on the Free agents page first), or every one after your roster changed
          { pri: 2, key: 'fah', label: 'Free agents over your range', due: async A => hzDue(A).length > 0,
            run: async A => { const hk = 'bbmfaH:' + y.lid; for (const n of hzDue(A)) { const tag = n === 'po' ? 'Find Free Agents to end of playoffs' : 'Find Free Agents ' + n + ' days';
              try { log(tag); const r = markRoster(await bbmFAsRange(y, n), y, mySig, A); const cur = ((await ST().get(hk))[hk]) || {}; await put({ [hk]: Object.assign({}, cur, { [n]: Object.assign(r, { attempt: Date.now() }) }) }); }
              catch (e) { halt(e); trace(tag, false, e.message); const cur = ((await ST().get(hk))[hk]) || {}; await put({ [hk]: Object.assign({}, cur, { [n]: Object.assign({}, cur[n] || {}, { attempt: Date.now(), err: e.message, trySig: mySig }) }) }); } } } },
          // the free agents after its lists: every 12 hours, and again once Find Free Agents re-reads after a league add or drop
          { pri: 3, key: 'fax', label: 'More free agents', due: async A => { const fa1 = A['bbmfa:' + y.lid], X0 = A['bbmfaX:' + y.lid]; return !!(fa1 && fa1.by && (!X0 || X0.tx !== fa1.tx || Date.now() - (X0.attempt || X0.ts || 0) >= 12 * 3600e3)); },
            run: async A => { const fa1 = A['bbmfa:' + y.lid], X0 = A['bbmfaX:' + y.lid]; if (!(fa1 && fa1.by && (!X0 || X0.tx !== fa1.tx || Date.now() - (X0.attempt || X0.ts || 0) >= 12 * 3600e3))) return;
              try { log('more free agents'); await put({ ['bbmfaX:' + y.lid]: Object.assign(await bbmFAsMore(y, fa1, Object.assign({}, A, { ['yr:' + y.lid]: y })), { attempt: Date.now() }) }); }
              catch (e) { halt(e); trace('Free agents beyond Find Free Agents', false, e.message); await put({ ['bbmfaX:' + y.lid]: Object.assign({}, X0 || {}, { attempt: Date.now(), err: e.message }) }); } } },
          // trades: every 2.5 hours, and after any league move (a daily list showed +5 for a swap Analyze Trade scored -2, owner 10 Dec)
          { pri: 4, key: 'tm', label: 'Trades', due: async A => { const o = A['bbmtm:' + y.lid]; return !o || tradesDue(o, o.attempted || o.ts || 0); },
            run: async A => { const o = A['bbmtm:' + y.lid]; if (o && !tradesDue(o, o.attempted || o.ts || 0)) return; const tScan = A['lgscan:' + y.lid];
              try { log('Trade Monster'); const tm = markRoster(await bbmTrades(y, undefined, o, await resultInputs()), y, mySig, A, { prev: o, scan: tScan, moveSig }); await put({ ['bbmtm:' + y.lid]: tm }); } catch (e) { halt(e); trace('Trade Monster', false, e.message); } } },
          // Find Trades over 7, 14 and 21 days and to the end of your fantasy playoffs (owner, 9 and 10 Dec: each its own list, bbmtmH:<lid>). The
          // range picked on the Trades page is read first; two a pass, or every one after your roster changed
          { pri: 5, key: 'ft', label: 'Trades over your range', due: async A => ftDue(A).length > 0,
            run: async A => { const pk = 'bbmtmH:' + y.lid, PH = A[pk] || {}, tScan = A['lgscan:' + y.lid];
              for (const k of ftDue(A)) { let r; try { log('Find Trades ' + rangeW(k)); r = markRoster(await bbmTrades(y, undefined, PH[k], await resultInputs(), k), y, mySig, A, { prev: PH[k], scan: tScan, moveSig }); }
                catch (e) { halt(e); trace('Find Trades ' + rangeW(k), false, e.message); r = Object.assign({}, PH[k] || {}, { attempted: Date.now(), err: e.message, trySig: mySig }); }
                await put({ [pk]: Object.assign({}, (await ST().get(pk))[pk] || {}, { [k]: r }) }); } } }
        ].map(t => Object.assign(t, { lid: y.lid, league: y.league }));
        if (deep) deep.push(...tasks);
        else for (const t of tasks) { const A = await ST().get(null); if (await t.due(A)) await t.run(A); } // a caller with no queue: as before, in the sync
      }
      // the league week by week: the regular-season schedule (once) and every team's category results for each finished week
      if (y.week) { try {
        const sp = all['ysetp:' + y.lid] || (await ST().get('ysetp:' + y.lid))['ysetp:' + y.lid] || {}; const lastReg = ((sp.poWeeks || [])[0] || 19) - 1;
        const nTeams = ((all['ystand:' + y.lid] || {}).teams || []).length || ((m.teams || []).length) || 0; let sch = all['ysched:' + y.lid];
        const need = w => !(sch && ((sch.weeks && sch.weeks[w] && sch.weeks[w].length) || (sch.mine && sch.mine[w])));
        let missing = false; for (let w = Math.max(1, y.week - 1); w <= lastReg; w++) if (need(w)) { missing = true; break; }
        if (missing && (!sch || Date.now() - (sch.ts || 0) > (sch.bad ? 24 : 1) * 3600e3 || (mode === 'full' && !sch.bad))) { log('league schedule'); sch = await ySched(y.lid, y.tid, y.week, lastReg, nTeams, sch); await put({ ['ysched:' + y.lid]: sch }); }
        for (let w = 1; w < y.week; w++) { const k = 'lgweek:' + y.lid + ':' + w; const had = all[k]; if (had && !(weekGaps(had) && (had.reread || 0) < 3)) continue; // a finished week with a category total missing is read again (16 Dec)
          let pr = sch && sch.weeks && sch.weeks[w]; if ((!pr || !pr.length) && !(sch && sch.mine && sch.mine[w])) { pr = await yPairs(y.lid, w); if (pr.length) { sch = Object.assign({ ts: Date.now(), weeks: {} }, sch); sch.weeks = Object.assign({}, sch.weeks, { [w]: pr }); await put({ ['ysched:' + y.lid]: sch }); } }
          const tk = 'lgwkTry:' + y.lid, tr = all[tk]; if (tr && tr.w === w && Date.now() - tr.ts < 2 * 3600e3) break; // a failed read waits 2 hours before trying again
          const tids = ((all['ystand:' + y.lid] || (await ST().get('ystand:' + y.lid))['ystand:' + y.lid] || {}).teams || []).map(t => String(t.tid));
          if ((pr && pr.length) || tids.length >= 4) { log('league week ' + w); const lw = await yWeekAll(y.lid, w, pr, tids); if (lw && had && !(Object.keys(lw.teams || {}).length >= Object.keys(had.teams).length && weekGaps(lw) <= weekGaps(had))) await put({ [k]: Object.assign({}, had, { reread: (had.reread || 0) + 1 }), [tk]: null }); else if (lw) await put({ [k]: had ? Object.assign({}, lw, { reread: (had.reread || 0) + 1 }) : lw, [tk]: null }); else await put({ [tk]: { w, ts: Date.now() } }); }
          else await put({ [tk]: { w, ts: Date.now() } });
          break; } // one finished week per sync
      } catch (e) { trace('Yahoo league weeks', false, e.message); } }
      // the projection scorecard (Basketball Monster against Yahoo, against what players did); never stops the rest of the sync
      try { await projLog(y, Object.assign({}, all, await ST().get(null)), log); } catch (e) { trace('Projection scorecard', false, e.message); }
      try { await dailyPlayerResults(await ST().get(null), log); } catch (e) { trace('Daily player results', false, e.message); }
      try { await yRanks(y, await ST().get(null), log); } catch (e) { if (e.auth) throw e; trace('Yahoo ranks by period', false, e.message); }
      try { await bbmPast(await ST().get(null), log); } catch (e) { if (e.auth) throw e; trace('Recent form (Player rankings)', false, e.message); }
      // the NBA schedule (every team's game dates for the season): fetched whenever it's missing or 3 days old
      // the NBA schedule ships with the add-on (it doesn't change); once a week the sync also tries NBA's own file, which adds
      // the NBA Cup knockout games once they're set. If NBA's site refuses, nothing changes and nothing is reported.
      const okS = x => x && x.by && Object.keys(x.by).length >= 30;
      if (!okS(all.nbasched) && okS(root.NBA_SCHED)) await put({ nbasched: root.NBA_SCHED, nbaErr: null });
      if (mode === 'full' && (!all.nbaTry || Date.now() - all.nbaTry > 7 * 864e5)) { await put({ nbaTry: Date.now() }); try { const s2 = await nbaSchedule(); if (okS(s2)) await put({ nbasched: Object.assign(s2, { src: 'nba' }) }); } catch (e) {} }
      // your opponent's moves this week: a heads-up the first time each one is seen
      try { const tx = (await ST().get('tx:' + y.lid))['tx:' + y.lid]; const prevSeen = all['oppSeen:' + y.lid] || {}; const seen = Object.assign({}, prevSeen); const news = [];
        if (tx && tx.rows && y.oppTid) tx.rows.filter(r => String(r.tid) === String(y.oppTid) && r.add && r.date && r.date >= start && r.date <= end).forEach(r => { const k = (r.ts || r.date) + '|' + r.players[0]; if (seen[k]) return; seen[k] = Date.now(); news.push(r.players[0]); });
        if (news.length) { const first = !Object.keys(prevSeen).length; await put({ ['oppSeen:' + y.lid]: seen });
          if (!first) { const msg = (y.oppName || 'Your opponent') + ' added ' + news.join(', ') + '. The matchup numbers include them from the next sync.'; const al = (all.alerts || []).filter(a => Date.now() - a.ts < 36 * 3600e3).concat([{ key: 'opp|' + Date.now(), league: y.league, title: y.league + ': opponent move', msg, ts: Date.now(), kind: 'opp' }]).slice(-20); await put({ alerts: al }); try { root.NOTIFY && root.NOTIFY('opp|' + y.lid + '|' + Date.now(), y.league + ': opponent move', msg); } catch (e) {} } } } catch (e) {}
    } catch (e) { st.err = e.message; if (e.auth) st.auth = e.auth; }
    try { log('projections'); st.bx = await bx(y0); } catch (e) { trace('BBM exports', false, e.message); }
    // a sync counts as good when Yahoo was read and no sign-in is needed: a Matchup Monster failure is covered by BBM's projections
    st.ok = !!(st.yOk && !st.auth && !st.err); st.ts = Date.now(); st.trace = TR; TR = null;
    const entry = { lid: st.lid, league: st.league, mode, via: st.via, ts: st.ts, ok: st.ok, mmOk: !!st.mmOk, err: st.err || st.mmErr || null, nextErr: st.nextErr || null, trace: st.trace };
    const diag = (all.diag || []).concat([entry]).slice(-8); const o = { ['sync:' + y0.lid]: st, diag }; if (mode === 'full') o['diagFull:' + y0.lid] = entry; // the last full sync is kept so its trace isn't pushed out
    // health: when each league last synced cleanly, failures in a row, and any sign-in that needs you
    const hp = (await ST().get('health')).health || {}; const H = { lastGood: Object.assign({}, hp.lastGood), fails: Object.assign({}, hp.fails), auth: Object.assign({}, hp.auth), notified: Object.assign({}, hp.notified) };
    if (st.ok) { H.lastGood[st.lid] = st.ts; H.fails[st.lid] = 0; } else H.fails[st.lid] = (H.fails[st.lid] || 0) + 1;
    if (st.yOk) H.auth.yahoo = null; if (st.mmOk || (st.bx && !st.bx.err)) H.auth.bbm = null;
    if (st.auth) { const fresh = !H.auth[st.auth]; H.auth[st.auth] = H.auth[st.auth] || Date.now();
      if (fresh && Date.now() - (H.notified[st.auth] || 0) > 12 * 3600e3) { H.notified[st.auth] = Date.now(); try { root.NOTIFY && root.NOTIFY('auth-' + st.auth, st.auth === 'bbm' ? 'Basketball Monster signed you out' : 'Yahoo signed you out', st.auth === 'bbm' ? 'Click to sign in again. Saving your BBM sign-in in the co-pilot settings stops this happening.' : 'Click to sign in again (tick "Stay signed in"). The co-pilot carries on by itself once you have.'); } catch (e) {} } }
    o.health = H; if (st.yOk) { const ll = (all.leagueList || []).filter(l => l.lid !== st.lid); const yr = (await ST().get('yr:' + st.lid))['yr:' + st.lid]; if (yr) ll.push({ lid: yr.lid, tid: yr.tid, league: yr.league }); o.leagueList = ll; }
    await put(o); return st;
  }
  let running = null, lockBy = null;
  async function syncAll(leagues, mode, onStep, deep) { if (running) return running; running = (async () => { const out = []; for (const y of leagues) out.push(await syncLeague(y, mode || 'full', onStep, deep)); return out; })(); try { return await running; } finally { running = null; } }
  // the slow part of a sync (21 Dec): the queued Basketball Monster lists, free agents first, every league, one task at a time. Progress
  // ("Free agents · Mad dogs · 37 of 120") and the time left (this run's pace, else how long each task took last time) go to onStep as
  // { deep: true, msg, left }; null when it ends. A newer sync sets DEEP.stop: the task in hand stops between asks and stores nothing.
  let deepRun = null;
  async function runDeep(q, onStep) {
    q.sort((a, b) => a.pri - b.pri); const times = Object.assign({}, (await ST().get('deepTimes')).deepTimes); const D = DEEP = { stop: false }; const runs = {};
    const tk = t => t.lid + ':' + t.key; const est = t => times[tk(t)] != null ? times[tk(t)] : 60e3; const wait = []; let cur = null, last = 0;
    const emit = force => { if (!onStep || !cur || (!force && Date.now() - last < 1000)) return; last = Date.now(); const el = Date.now() - cur.t0;
      let left = cur.n ? el / cur.n * (cur.of - cur.n) : Math.max(0, est(cur.t) - el); left += wait.reduce((s, t) => s + est(t), 0);
      onStep({ deep: true, msg: cur.t.label + ' · ' + cur.t.league + (cur.of ? ' · ' + cur.n + ' of ' + cur.of : ''), left: Math.round(left) }); };
    D.tick = (n, of) => { if (!cur) return; cur.n = n; cur.of = of; cur.asks = true; emit(n === 0); };
    try {
      { const A = await ST().get(null); for (const t of q) { try { if (await t.due(A)) wait.push(t); } catch (e) {} } }
      for (const t of q) { if (D.stop) break; const A = await ST().get(null); let due = false; try { due = await t.due(A); } catch (e) {} const wi = wait.indexOf(t); if (wi >= 0) wait.splice(wi, 1); if (!due) continue;
        cur = { t, t0: Date.now(), n: 0, of: 0 }; emit(true); TR = []; let err = null;
        try { await t.run(A); } catch (e) { err = e; }
        const rec = runs[t.lid] = runs[t.lid] || { ts: Date.now(), trace: [] }; rec.trace.push(...(TR || [])); TR = null;
        if (err && err.pause) { rec.paused = t.label; break; }
        if (err) { rec.err = err.message; rec.auth = err.auth || null; if (err.auth) break; }
        if (cur.asks) times[tk(t)] = Date.now() - cur.t0; }
    } finally { DEEP = null; cur = null; const o = { deepTimes: times }; Object.entries(runs).forEach(([lid, r]) => { r.ts = Date.now(); r.trace = r.trace.slice(-400); o['syncDeep:' + lid] = r; });
      try { await put(o); } catch (e) {} if (onStep) onStep(null); } }
  // ---------- late-scratch alerts: a starter today ruled out in BBM news -> notification with the bench swap ----------
  const ALERT_RE = /^(OUT|OUT FOR SEASON|OUT INDEFINITELY|DOUBTFUL|SUSPENDED)$/;
  async function newsCheck(opt) {
    opt = opt || {}; const all = await ST().get(null); let news = all.bbmnews;
    if (!news || Date.now() - news.ts > (opt.maxAgeMin || 12) * 60e3) { const t0 = TR; TR = []; try { news = await bbmNews(news); await put({ bbmnews: news }); } catch (e) {} TR = t0; }
    const today = usToday(); const sent = Object.assign({}, all.alerted || {}); const out = [];
    // Yahoo's own injury status for your roster today (often first), merged with BBM news
    const yflags = {}; Object.keys(all).filter(k => k.startsWith('yr:') && all[k] && all[k].rows && Date.now() - all[k].ts < 3 * 3600e3).forEach(k => all[k].rows.forEach(r => { if (/^(O|INJ|SUSP|OUT)$/i.test(r.inj || '')) yflags[nk(r.name)] = { status: 'OUT', detail: r.inj === 'SUSP' ? 'suspended' : 'Yahoo: ' + r.inj }; }));
    news = news || { items: [] };
    // 8.0.8: from today's Yahoo lineup itself (a saved plan can be days old); the swap is a bench player who is healthy, off the
    // injured list, has a game today and can play the out starter's spot
    // each player's newest official update only, and only when it's about today's game ("Wed vs WAS")
    const wd = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }), last = new Set();
    const fresh = news.items.filter(n => n.official).sort((a, b) => b.ts - a.ts).filter(n => !last.has(n.bbm) && last.add(n.bbm)).filter(n => Date.now() - n.ts < 6 * 3600e3 && ALERT_RE.test(n.status || '') && String(n.game || '').startsWith(wd + ' '));
    const outOf = name => NM.pick(fresh, name) || (yflags[nk(name)] && Object.assign({ name }, yflags[nk(name)]));
    Object.keys(all).filter(k => k.startsWith('yr:')).map(k => all[k]).filter(y => y && y.rows && y.date === today && Date.now() - y.ts < 3 * 3600e3).forEach(y => {
      // who should come in (owner, 17 Dec: the alert named Duncan Robinson, the first on the bench, with Tatum sitting there): a player Basketball
      // Monster starts today first, then its highest rest-of-season value
      const lu = ((all['bbmlu:' + y.lid] || {}).days || {})[today], on = lu && !lu.bad ? lu.start || [] : [], ros = Object.values(((all['bx:' + y.lid] || {}).views || {}).ros || {}).map(p => ({ name: p.n, lv: p.lv }));
      const rank = b => (NM.pick(on, b.name) ? 1000 : 0) + ((NM.pick(ros, b.name) || {}).lv ?? -99);
      const subs = y.rows.filter(b => b.slot === 'BN' && b.hasGame && !b.locked && !/^(O|INJ|SUSP|OUT|NA)/i.test(b.inj || '') && !outOf(b.name)).sort((a, b) => rank(b) - rank(a)); const named = [];
      y.rows.filter(s => s.slot && s.slot !== 'BN' && !/^IL/.test(s.slot) && s.hasGame && !s.locked).forEach(s => { const name = s.name; const n = outOf(name); if (!n) return; const key = today + '|' + nk(name) + '|' + (/OUT|SUSP/.test(n.status) ? 'out' : n.status); if (sent[key]) return;
        const swap = (subs.find(b => !named.includes(b.name) && (b.elig || []).includes(s.slot)) || {}).name; if (swap) named.push(swap);
        const msg = name + ' is ' + n.status.toLowerCase() + (n.detail ? ' (' + n.detail + ')' : '') + '. ' + (swap ? 'Start ' + swap + ' instead.' : 'Nobody on your bench can take his spot today: consider a pickup.');
        sent[key] = Date.now(); out.push({ key, league: y.league, title: y.league + ': lineup change', msg, ts: Date.now() }); });
      // a healthy player Basketball Monster starts today is on your bench while a spot it would free is still open to change
      const sit = subs.filter(b => NM.pick(on, b.name) && !named.includes(b.name)), room = (y.empty || []).length || y.rows.some(s => s.slot && s.slot !== 'BN' && !/^IL/.test(s.slot) && !s.locked && !NM.pick(on, s.name));
      if (sit.length && room) { const key = today + '|' + sit.map(b => nk(b.name)).join('+') + '|benched'; if (!sent[key]) { const n = sit.map(b => b.name); sent[key] = Date.now();
        out.push({ key, league: y.league, title: y.league + ': starter on your bench', msg: n.join(', ') + (n.length > 1 ? ' are healthy and play' : ' is healthy and plays') + ' today, but ' + (n.length > 1 ? 'they are' : 'he is') + ' on your bench. Open Sixth Man, Roster, and press Set lineups.', ts: Date.now() }); } } });
    if (out.length) { const recent = (all.alerts || []).filter(a => Date.now() - a.ts < 36 * 3600e3).concat(out).slice(-20); await put({ alerted: sent, alerts: recent }); out.forEach(a => { try { root.NOTIFY && root.NOTIFY(a.key, a.title, a.msg); } catch (e) {} }); }
    return out;
  }
  // ---------- self-test: does every source still return sensible data? (catches Yahoo/BBM page changes early) ----------
  function selfTest(all, ls) {
    const checks = []; const ck = (name, ok, info) => checks.push({ name, ok: !!ok, info: info || '' });
    ls.forEach(l => { const bx = all['bx:' + l.lid] || {}; const V = bx.views || {}; const rest = Object.values(V.rest || {});
      const nx = Object.values(V.next || {}); const big = nx.length > rest.length ? nx : rest; // late in the week only players with games left are listed, so judge by the bigger view
      ck(l.league + ': BBM projections', big.length > 300 && big.some(r => r.st && r.st.p > 20) && big.some(r => r.st && r.st.r > 8), rest.length + ' this week, ' + nx.length + ' next week');
      const tot = Object.values(bx.tot || {}); ck(l.league + ': BBM season file', tot.length > 300 && tot.some(r => r.g > 0), tot.length + ' players');
      const y = all['yr:' + l.lid]; ck(l.league + ': Yahoo roster', y && y.rows && y.rows.length >= 10, y && y.rows ? y.rows.length + ' players' : 'missing');
      // owner's rule (25 Nov): trades are judged on Yahoo's Current rank, never Pre-Season; without it the Yahoo checks can't run
      { const sc = all['lgscan:' + l.lid] || {}; const nr = (sc.teams || []).reduce((a, t) => a + Object.keys(t.ranks || {}).length, 0);
        ck(l.league + ': Yahoo Current ranks', sc.rk === 'avg' && nr >= 50, sc.rk === 'avg' ? nr + ' players' : "not read yet from Yahoo's Average Stats view"); }
      // this week's Matchup Monster copy: both rosters, and the free agents the pickups are chosen from
      const t0 = usToday(); const m = Object.keys(all).filter(k => k.startsWith('mmw:' + l.league + ':') && all[k] && all[k].start <= t0 && all[k].end >= t0).map(k => all[k]).sort((a, b) => b.ts - a.ts)[0] || all['mm:' + l.league];
      const ros = m && m.players ? m.players.filter(p => p.type !== 'fa').length : 0, fas = m && m.players ? m.players.filter(p => p.type === 'fa').length : 0;
      // late in the week Matchup Monster lists only free agents with games left, so the last two days can rightly show only a few
      const dLeft = m && m.end ? Math.round((new Date(m.end) - new Date(t0)) / 864e5) : 7;
      ck(l.league + ': Matchup Monster', ros >= 16 && fas >= (dLeft >= 2 ? 10 : 0) && m.cats && m.cats.length >= 8, m && m.players ? ros + ' rostered, ' + fas + ' free agents' : 'missing');
      const yk = all['yrk:' + l.lid]; if (yk && yk.tried) ck(l.league + ': Yahoo ranks by period', !yk.err, yk.err || YRK.filter(k => yk[k]).length + ' of 4 read');
      const lg = all['lgscan:' + l.lid]; ck(l.league + ': league rosters', lg && lg.teams && !lg.bad && lg.teams.filter(t => t.players.length >= 10).length >= Math.max(4, lg.teams.length - 1), lg && lg.teams ? (lg.bad ? 'players per team: ' + lg.bad : lg.teams.length + ' teams') : 'missing'); });
    ls.forEach(l => { const of = all['yoffers:' + l.lid]; if (of) ck(l.league + ': Yahoo trade offers', !of.err && !(of.links && !of.rows.length), of.err || (of.links && !of.rows.length ? of.links + ' offer link(s) found, none readable' : of.rows.length + ' pending')); });
    ls.forEach(l => { const tx = all['tx:' + l.lid]; ck(l.league + ': Yahoo transactions', tx && tx.src === 'page', tx ? (tx.rows || []).length + ' moves' : 'missing'); });
    ls.forEach(l => { const L = all['ylu:' + l.lid]; if (!L) return; const g = dayGaps(L, all, usToday(), 7); const say = a => a.length ? 'missing ' + a.sort().join(', ') : 'last 7 days all kept';
      ck(l.league + ': finished lineups', !g.lineup.length, say(g.lineup)); ck(l.league + ': daily player results', !g.results.length, say(g.results)); });
    ck('NBA schedule', (all.nbasched && Object.keys(all.nbasched.by || {}).length >= 30) || (root.NBA_SCHED && Object.keys(root.NBA_SCHED.by).length >= 30), all.nbasched ? Object.keys(all.nbasched.by || {}).length + ' teams' : (all.nbaErr ? all.nbaErr.err : 'missing'));
    const n = all.bbmnews; { const o = ((n && n.items) || []).filter(x => x.official).length; ck('BBM news', o > 0, n ? o + ' official updates' : 'missing'); }
    // Performance phase: the evidence archive's last write (only once an archive exists in this build)
    if (all.evhealth) ck('Evidence archive', all.evhealth.ok, all.evhealth.ok ? (all.evhealth.added || 0) + ' new records' : all.evhealth.err);
    return { ts: Date.now(), checks, ok: checks.every(c => c.ok) };
  }
  // ---- Yahoo's player notes (owner, 31 Dec 2026): the newest note on each player on your roster, never the older ones. Yahoo's note window
  // answers with { content: html }; its first note item is the newest: a mark (new or recent), a date, the note, then "Advice: …" ----
  // Yahoo writes the date in words ("Today, 6:00 am", "Friday, 5:06 pm", "Dec 20, 9:45 pm"): day = that day, worked out from the day it was read
  function noteDate(when, read) { const w = String(when || '').split(',')[0].trim(); if (/^today$/i.test(w) || /^\d+ (min|hour)/i.test(w)) return read; if (/^yesterday$/i.test(w)) return addDay(read, -1);
    const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(w.slice(0, 3).toLowerCase()); if (wd >= 0 && /day$/i.test(w)) { const now = new Date(read + 'T12:00:00Z').getUTCDay(); return addDay(read, -(((now - wd + 7) % 7) || 7)); }
    const mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(w.slice(0, 3).toLowerCase()), d = (w.match(/^[a-z]+\.? (\d{1,2})\b/i) || [])[1]; if (mo < 0 || !d) return null;
    const y = +read.slice(0, 4), at = n => n + '-' + String(mo + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return at(y) <= read ? at(y) : at(y - 1); }
  function parseNote(content, read) { const doc = html(content); const li = doc.querySelector('li.noteitem'); if (!li) return { none: true };
    const ps = [...li.querySelectorAll('p')], tx = e => sq(e ? e.textContent : ''); const when = tx(li.querySelector('.date')), adv = ps.find(p => /^advice\b/i.test(tx(p.querySelector('em')))), text = ps.filter(p => p !== adv && !p.querySelector('.date')).map(tx).filter(Boolean)[0] || '';
    if (!text) return null; return { text, adv: adv ? tx(adv).replace(/^advice\s*:?\s*/i, '') : '', when, day: noteDate(when, read), fresh: !!li.querySelector('.playernote-new') }; }
  // four at a time; a note that can't be read keeps its last good copy
  async function yNotes(y, old, get) { const by = {}, prev = (old && old.by) || {}, ids = [...new Set((y.rows || []).map(r => r.pid).filter(Boolean).map(String))], read = usToday(); let bad = 0, i = 0;
    get = get || (async pid => req(YH + '/nba/playernote?pid=' + pid, {}, 'Yahoo player note'));
    const one = async () => { while (i < ids.length) { const pid = ids[i++]; let v = null; try { const j = JSON.parse(await get(pid)); if (typeof j.content === 'string' && j.content) v = parseNote(j.content, read); } catch (e) { if (e.auth) throw e; }
      if (v) by[pid] = Object.assign(v, { ts: Date.now() }); else { bad++; if (prev[pid]) by[pid] = prev[pid]; } } };
    await Promise.all([one(), one(), one(), one()]); return { ts: Date.now(), by, bad, n: ids.length }; }
  // which leagues to sync: from Yahoo team pages already read, Yahoo's top bar, or Yahoo's fantasy home page
  async function leagues(all, force) {
    // your leagues: rosters already read, your teams in Yahoo's top bar, the saved league list; if none of
    // those exist (fresh install, or the browser cleared the add-on's data), find them on Yahoo's fantasy home page
    const seen = {}; const add = (lid, tid, league) => { if (lid && tid && !seen[lid]) seen[lid] = { lid: String(lid), tid: String(tid), league: league || '' }; };
    Object.keys(all).filter(k => k.startsWith('yr:') && all[k] && all[k].lid).map(k => all[k]).forEach(y => { add(y.lid, y.tid, y.league); });
    (all.leagueList || []).forEach(l => add(l.lid, l.tid, l.league)); Object.entries(all.ymine || {}).forEach(([lid, tid]) => add(lid, tid, ''));
    // Yahoo's fantasy home page is also re-read every 6 hours (or on Sync, at most every 10 minutes) when some leagues are already
    // known: a fresh install that first saw one league's page found only that one, and never looked for the other (10 Dec 2026)
    const fage = Date.now() - (all.yFindTs || 0);
    if (Object.keys(seen).length ? (fage > 6 * 36e5 || (force && fage > 10 * 60e3)) : (force || !all.yFindTs || fage > 10 * 60e3)) { const f = await findLeagues(); f.forEach(l => add(l.lid, l.tid, '')); }
    const names = (all.bbmLeagues || {}).names, nb = all.notBbm || {};
    return Object.values(seen).filter(l => onBbm(l.league, names) && !(nb[l.lid] && Date.now() - nb[l.lid].ts < 864e5)).sort((a, b) => (a.league || a.lid) < (b.league || b.lid) ? -1 : 1);
  }
  async function findLeagues() {
    const t0 = TR; TR = []; let out = [];
    try { const t = await req(YH + '/nba', null, 'Yahoo fantasy home'); const mine = {};
      for (const m of t.matchAll(/href="https:\/\/basketball\.fantasysports\.yahoo\.com\/nba\/(\d+)\/(\d+)"[^>]*data-ylk="[^"]*(navtray-fantasy|slk:My Team)/g)) mine[m[1]] = m[2];
      out = Object.entries(mine).map(([lid, tid]) => ({ lid, tid })); trace('Yahoo leagues found', out.length > 0, out.map(l => l.lid + '/' + l.tid).join(', ') || 'none on the page');
      if (out.length) await put({ ymine: Object.assign({}, (await ST().get('ymine')).ymine, mine) });
    } catch (e) { trace('Yahoo leagues found', false, e.message); if (e.auth) { const H = (await ST().get('health')).health || {}; H.auth = Object.assign({}, H.auth, { yahoo: (H.auth || {}).yahoo || Date.now() }); await put({ health: H }); } }
    await put({ yFindTs: Date.now(), yFindTrace: TR }); TR = t0; return out;
  }
  // ---------- housekeeping, once a day: drop what's no longer used or too old to matter (a smaller store loads faster) ----------
  // Performance phase (Stage 1): old Matchup Monster weeks, daily player results and day lineups are evidence. They are copied to
  // the evidence archive first and only removed here when the archive verifiably holds identical content; if the archive can't be
  // written, they stay (and the status line says so). No archive at all = nothing evidential is removed.
  async function tidy(all, AR) { const t0 = usToday(), cut14 = addDay(t0, -14), lineupCutoff = addDay(t0, -42); const rm = []; const set = {}; const ev = [], evDays = [];
    Object.keys(all).forEach(k => { const v = all[k];
      if (/^(yauth|ydisc|ydiscErr|yconnDraft|yReadOnly|yThrottle|ylabels|mmCmd|dockMode|dockOpen|dockKey|dockZoom|dockBlocked|lgwkTry:.*)$/.test(k) || /^(yadds|ywaiv|yset):/.test(k)) rm.push(k);
      else if (/^mmw:/.test(k) && v && v.end && v.end < cut14) ev.push(k);
      else if (/^bbmFail:/.test(k) && v && Date.now() - v.ts > 7 * 864e5) rm.push(k);
      else if (k.startsWith('pjday:') && k.slice(6) < lineupCutoff) ev.push(k);
      else if (/^ylu:/.test(k) && v) { const old = Object.keys(v).filter(d => d < lineupCutoff); if (old.length) evDays.push([k, old]); }
      else if (k === 'yCmd' && v && (v.done || Date.now() - v.ts > 864e5)) rm.push(k); });
    AR = AR || (root.EVID && root.EVID.local && root.EVID.local()); let gate = null, held = 0;
    if (AR && (ev.length || evDays.length)) { try { await AR.ingest(all); gate = AR; } catch (e) { await put({ evhealth: { ts: Date.now(), ok: false, err: 'Archive before cleanup failed: ' + ((e && e.message) || e) } }); } }
    for (const k of ev) { let ok = false; try { ok = !!gate && await gate.covers(k, all[k], all); } catch (e) { ok = false; } if (ok) rm.push(k); else held++; }
    for (const [k, days] of evDays) { const v = all[k]; const keep = Object.assign({}, v); let changed = false;
      for (const d of days) { let ok = false; try { ok = !!gate && await gate.coversLineupDate(k.slice(4), d, v[d]); } catch (e) { ok = false; } if (ok) { delete keep[d]; changed = true; } else held++; }
      if (changed) set[k] = keep; }
    if (held) set.evTidyHeld = { ts: Date.now(), n: held };
    if (rm.length) await ST().remove(rm); set.tidyTs = Date.now(); await put(set); return rm.length; }
  // Performance phase: what this sync read, into the evidence archive, then the decision snapshot (owner, 10 Dec): what Find Free Agents tested,
  // each league, whether or not a page opens. After the quick part, and again once the slow lists are in (22 Dec: they waited for the next sync)
  async function keep(ls) { if (!(root.EVID && root.EVID.local && root.EVID.local())) return;
    try { const all1 = await ST().get(null); await root.EVID.afterSync(all1, put);
      if (root.EVHOOK) ls.forEach(l => { root.EVHOOK('background', { all: all1, lid: l.lid }); }); } catch (e) { /* recorded in evhealth */ } }
  // one entry point for the panel and the background: decides full vs light, skips if fresh, one sync at a time
  async function auto(force, onStep, opt) {
    opt = opt || {}; const all = await ST().get(null);
    const lk = all.syncLock; if (lk && Date.now() - lk.ts < 4 * 60e3 && !running) return { skipped: 'busy' };
    // the slow part of the last sync still running: a scheduled sync waits for it; Sync pressed (or a roster change) pauses it, runs the quick
    // part, and starts the slow part again (a paused task stored nothing, so it is due again)
    if (deepRun) { if (!force && !opt.now) return { skipped: 'busy' }; if (DEEP) DEEP.stop = true; try { await deepRun; } catch (e) {} }
    // quiet while you're asleep (1–6 am on this computer's clock), as long as there was a sync in the last 8 hours
    if (!force && !opt.now && opt.by === 'background') { const h = new Date().getHours();
      const lastAny = Math.max(0, ...Object.keys(all).filter(k => k.startsWith('sync:')).map(k => (all[k] || {}).ts || 0));
      if (h >= 1 && h < 6 && Date.now() - lastAny < 8 * 3600e3) return { skipped: 'quiet hours' }; }
    if (!all.tidyTs || Date.now() - all.tidyTs > 864e5) { try { await tidy(all); } catch (e) {} }
    let ls = await leagues(all, force); if (!ls.length) return { skipped: 'no leagues' };
    const lastFull = Math.min(...ls.map(l => all['fullsync:' + l.lid] || 0));
    const mode = force || Date.now() - lastFull > 6 * 3600e3 ? 'full' : 'light';
    const every = (opt.lightMin || 15) * 60e3; const st = l => all['sync:' + l.lid]; const H = all.health || {};
    // when each league is next due: on schedule when the last sync worked; after a failure, retry in 5, 10, 20, 40, then every 60 min
    const dueAt = l => { const s0 = st(l); if (!s0) return 0; if (s0.ok) return s0.ts + every; const n = Math.max(1, (H.fails || {})[l.lid] || 1); return s0.ts + Math.min(60, 5 * Math.pow(2, n - 1)) * 60e3; };
    const nextDue = Math.min(...ls.map(dueAt));
    const backingOff = ls.some(l => st(l) && !st(l).ok && Date.now() < dueAt(l));
    if (!force && !opt.now && ((mode === 'light' && Date.now() < nextDue) || (mode === 'full' && backingOff))) { if (all.nextDue !== nextDue) await put({ nextDue }); return { skipped: mode === 'full' ? 'waiting to retry' : 'fresh' }; }
    lockBy = opt.by || 'panel'; await put({ syncLock: { ts: Date.now(), by: lockBy } });
    const deep = [];
    try { const res = await syncAll(ls, mode, onStep, deep); ls = ls.filter(l => !res.some(r => r && r.skipped && r.lid === l.lid)); if (!ls.length) return { mode, res };
      // Performance phase: copy what this sync read into the evidence archive (no extra reads; a failure never stops the sync)
      await keep(ls);
      if (mode === 'full' || !all.bbmnews || Date.now() - all.bbmnews.ts > 30 * 60e3) { TR = []; try { await put({ bbmnews: await bbmNews(all.bbmnews) }); } catch (e) { trace('BBM player news', false, e.message); } await put({ bbmnewsTrace: TR }); TR = null; }
      if (mode === 'full') { const o = {}; res.forEach(r => { if (r.ok) o['fullsync:' + r.lid] = Date.now(); }); await put(o); try { const a0 = await ST().get(null); const t = selfTest(a0, ls); await put({ selftest: t });
          // a read that has just started failing (usually Yahoo or Basketball Monster changed a page): say so once, straight away
          const was = new Set(((a0.selftest || {}).checks || []).filter(c => !c.ok).map(c => c.name)); const now = t.checks.filter(c => !c.ok && !was.has(c.name));
          if (now.length && root.NOTIFY) root.NOTIFY('selftest', 'Co-pilot: a page didn\'t read properly', now.map(c => c.name).join(', ') + '. Using the last good copy; details in the panel.'); } catch (e) {} }
      try { const a2 = await ST().get(null); const H2 = a2.health || {}; const due = ls.map(l => { const s0 = a2['sync:' + l.lid]; if (!s0) return Date.now(); if (s0.ok) return s0.ts + every; const n = Math.max(1, (H2.fails || {})[l.lid] || 1); return s0.ts + Math.min(60, 5 * Math.pow(2, n - 1)) * 60e3; }); await put({ nextDue: Math.min(...due) }); } catch (e) {}
      return { mode, res }; }
    finally { lockBy = null; await put({ syncLock: null });
      // the quick part is done (the Sync button stops here); the slow lists carry on in the background with their own progress line
      if (deep.length && !deepRun) { const p = runDeep(deep, onStep).then(r => keep(ls).then(() => r)); deepRun = p; p.catch(e => console.error('slow part of the sync', e)).finally(() => { if (deepRun === p) deepRun = null; }); } }
  }
  // Settings → Notifications (uiprefs): sign-in and failed-read notices always show
  async function notifyOk(id) { const k = /^(auth-|selftest|pc-checks)|^autolu\|.*\|(failed|illegal)$/.test(id) ? null : /^opp\|/.test(id) ? 'opp' : id === 'perf-own-pick' ? 'pick' : 'lineup'; if (!k) return true;
    try { const u = (await ST().get('uiprefs')).uiprefs; return !(u && u.notify && u.notify[k] === false); } catch (e) { return true; } }
  root.SYNC = { tickLineups, dayStarters, weekLineups, parseNews, parseNote, noteDate, yNotes, streamSpots, spotOpen, plainIds, bbmPlain, _minutes: minuteTable, pairProj, yahooNext7, _projLog: projLog, _better: better, onBbm, deepBusy: () => !!deepRun, _each: each, _runDeep: runDeep, _stopDeep: () => { if (DEEP) DEEP.stop = true; }, _par: p => (p === undefined ? PAR : (PAR = p)), yTeam, yOffers, rangeTable, bbmRange, settled, settleDays, dayGaps, trackFix, finishedLineupDates, dailyResultDates, weekGaps, weekSpan: SYNC_weekSpan, parseLive, bbmWeek, rankRows, yrkDue, yrkCheck, yPeriodRanks, notifyOk, offerLog, offerEnd, txMerge, txHistory, RANGES, leagues, rosterSig, txSigOf, scanDue, listDue, markRoster, samePeriod, periodOf, tradesOn, tmPeriod, rosKept, poEndOf, bbmTrades, revSnap, tidy, selfTest, echoOk, parseTx, offerLinks, pendingTrades, parseOffer, bbmFAsRange, rosBox, rangeBoxes, dateWriter, tmxKey, parseTLS, nativeInputs, usToday, tickPlan, confirmsPlan, matchupChecks, completeRosterScan, unhide, parseTM, parseAnalyze, bbmAnalyze, parseFF, bbmFAs, bbmAnalyzeAdd, parseAM, parseRanks, teamPage, yAvail, parseStatus, parsePairs, parseTrend, parseSettings, bbmLogin, req, parseTx, parseLive, parseStand, txWhen, syncAll, syncLeague, serialize, mondayOf, nbaSchedule, auto, leagues, bbmNews, bx, FRESH, newsCheck };
})(typeof window !== 'undefined' ? window : globalThis);
