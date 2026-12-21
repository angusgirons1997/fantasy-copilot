// Yahoo team page reader: lineup slots + eligibility for the shown date; applies a planned lineup.
if (!globalThis.browser && globalThis.chrome) globalThis.browser = chrome;
(function () {
  const txt = el => (el ? el.textContent.replace(/ /g, ' ').replace(/\s+/g, ' ').trim() : '');
  // Yahoo's Pending Transactions box: your waiver claims ({ claim, line }) and trades ({ trid, line, dir: in / out while it's only an offer,
  // null once it's accepted and waiting on the league })
  function pending(doc) { const out = []; doc.querySelectorAll('a[href*="viewwaiver"], a[href*="viewtrade"]').forEach(a => { const h = a.getAttribute('href') || '', c = h.match(/claim_id=([\w-]+)/), t = h.match(/trid=([^&#]+)/); if (!c && !t) return; if (out.some(x => c ? x.claim === c[1] : x.trid === t[1])) return;
      // the line is inside the link itself (read live, 18 Dec), or beside a plain "View Proposed Trade" link
      const own = e => txt(e).replace(/View (Details|Proposed Trade|Trade)/gi, '').trim(); let row = a; while (row.parentElement && row !== doc.body && !/\b(add|drop|trade)\b/i.test(own(row))) row = row.parentElement; const line = row === doc.body || own(row).length > 500 ? '' : own(row);
      out.push(c ? { claim: c[1], line } : { trid: t[1], line, dir: /proposed a trade to you/i.test(line) ? 'in' : /you have proposed a trade/i.test(line) ? 'out' : null }); }); return out; }
  function parse(doc) {
    const form = doc.querySelector('form[action*="/editroster"]'); if (!form) return null;
    const am = form.getAttribute('action').match(/\/nba\/(\d+)\/(\d+)\/editroster/); if (!am) return null;
    const date = (form.querySelector('input[name=date]') || {}).value || null;
    const title = txt(doc.querySelector('title'));
    const tm = title.match(/^(.+?) - (.+?) \|/);
    const rows = [], empty = [];
    form.querySelectorAll('tr').forEach(tr => {
      // a player whose game has started (or finished) today has no position menu: Yahoo has locked him in place
      const sel = tr.querySelector('select'); const pl = tr.querySelector('.pos-label[data-pos]'); if (!pl) return;
      const a = tr.querySelector('.ysf-player-name a.name') || tr.querySelector('a.name[data-ys-playerid]') || tr.querySelector('a.name');
      // a starting spot with nobody in it ("(Empty)"): it still has to be counted and can be filled
      if (!a && /\(?\s*empty\s*\)?/i.test(txt(tr))) { empty.push(pl.getAttribute('data-pos')); return; }
      const pid = sel ? sel.getAttribute('name') : (a && a.getAttribute('data-ys-playerid')); if (!pid || !a) return;
      const tpm = txt(tr.querySelector('.ysf-player-name')).match(/\b([A-Z]{2,4}) - ([A-Z]{1,2}(?:,[A-Z]{1,2})*)\b/); const tp = tpm ? tpm[1] + ' - ' + tpm[2] : '';
      const gs = txt(tr.querySelector('.ysf-game-status'));
      const st = txt(tr.querySelector('.ysf-player-status, .F-injury, abbr.F-injury'));
      const slot = pl.getAttribute('data-pos');
      rows.push({ pid, name: a.getAttribute('title') || txt(a), slot, elig: sel ? [...sel.options].map(o => o.value) : [slot], locked: !sel,
        team: (tp.split(' - ')[0] || '').trim(), pos: (tp.split(' - ')[1] || '').trim(), game: gs, hasGame: /\d|@|vs/i.test(gs) && !/no game/i.test(gs), inj: st });
    });
    // Yahoo's own counters above the roster: "You have used 1 of your 2 player adds for this week", IL spots, waiver priority
    const bt = txt(doc.body); const am2 = bt.match(/You have used (\d+) of your (\d+) player adds/i), il2 = bt.match(/You have used (\d+) of (\d+) IL positions/i), wp = bt.match(/Waiver Priority:\s*(\d+)/i);
    // Yahoo's own warning when the roster is illegal (a player back from injury still on the IL pushes you over the roster size):
    // "You are over the max roster size... (Error #160)". While it shows, Yahoo refuses every lineup change
    const em = bt.match(/You are over the max roster size[^(]{0,240}\(Error #\d+\)/i) || bt.match(/[A-Z][^.!?()]{10,200}[.!]?\s*\(Error #\d+\)/); const illegal = em ? em[0].replace(/\s+/g, ' ').trim() : null;
    const card = doc.querySelector('#team-card-matchup'); const ca = card && card.querySelector('a[href*="/nba/"]'); const wk = card && txt(card).match(/Week (\d+)/);
    const om = ca && (ca.getAttribute('href') || '').match(/\/nba\/\d+\/(\d+)/);
    return { lid: am[1], tid: am[2], date, league: tm ? tm[1] : '', teamName: tm ? tm[2] : '', rows, empty, adds: am2 ? { used: +am2[1], max: +am2[2] } : null, il: il2 ? { used: +il2[1], max: +il2[2] } : null, waiverPriority: wp ? +wp[1] : null, illegal, pend: pending(doc), week: wk ? +wk[1] : null, oppTid: om ? om[1] : null, oppName: ca ? txt(ca) : null, ts: Date.now(), url: (doc.location || {}).href || '' };
  }
  // the visible alert Yahoo shows after a lineup post (e.g. why a move was refused)
  function yahooMsg(doc) { const el = [...doc.querySelectorAll('.Alert-critical, .Alert-warning, .Alert-error, .errors, .ysf-error, .Alert')].find(e => !e.classList.contains('Hidden') && txt(e.querySelector('.Message') || e).length > 3);
    return el ? txt(el.querySelector('.Message') || el).slice(0, 160) : ''; }
  const NM = globalThis.NAMES || require('./names.js');
  // planned starters -> Yahoo slots for one day's roster. Names are matched by the panel's one rule (names.js), so a
  // "Nic"/"Nicolas" difference never leaves a starter on the bench, and two players with one surname are never mixed up.
  // later: a day after today. Yahoo's out tag is about today, so a starter the plan lists there goes in (Basketball Monster has him active that day)
  function assign(rows, start, bench, il, empty, later) {
    const rowFor = n => NM.pick(rows, n);
    const pidsOf = list => [...new Set((list || []).map(rowFor).filter(Boolean).map(r => r.pid))];
    const startP = pidsOf(start), benchP = pidsOf(bench).filter(x => !startP.includes(x)), ilP = new Set(pidsOf(il));
    const isAct = x => x && x !== 'BN' && !/^IL/.test(x);
    // locked players (game started) keep their slot; only the remaining slots can be filled (empty starting spots included)
    const lockedRows = rows.filter(r => r.locked); const act = rows.filter(r => isAct(r.slot)).map(r => r.slot).concat((empty || []).filter(isAct));
    lockedRows.forEach(r => { const i = act.indexOf(r.slot); if (i >= 0) act.splice(i, 1); });
    const free = rows.filter(r => !r.locked);
    const st = new Set(startP), playing = new Set(startP.concat(benchP));
    // only the players the panel lists to start go into starting spots. A planned starter who isn't on this day's roster leaves his
    // spot to the panel's next plan: it is never filled from the bench list here (that list includes players who are out)
    const hardOut = r => /^(O|OUT|INJ|SUSP|NA|OFS)$/i.test(String(r.inj || '').trim().split(/\s/)[0]);
    const stale = later ? [] : free.filter(r => st.has(r.pid) && hardOut(r)).map(r => r.name);
    const want = free.filter(r => st.has(r.pid) && !/^IL/.test(r.slot) && (later || !hardOut(r)));
    const match = new Array(act.length).fill(-1);
    const tryP = (i, seen) => { for (let j = 0; j < act.length; j++) { if (seen[j] || !want[i].elig.includes(act[j])) continue; seen[j] = true; if (match[j] < 0 || tryP(match[j], seen)) { match[j] = i; return true; } } return false; };
    want.forEach((_, i) => tryP(i, new Array(act.length).fill(false)));
    const asg = {}; free.forEach(r => { asg[r.pid] = /^IL/.test(r.slot) ? r.slot : (ilP.has(r.pid) && r.elig.some(e => /^IL/.test(e)) ? r.elig.find(e => /^IL/.test(e)) : 'BN'); });
    const used = {}; match.forEach((i, j) => { if (i >= 0) { asg[want[i].pid] = act[j]; used[act[j]] = (used[act[j]] || 0) + 1; } });
    const cap = {}; act.forEach(x => cap[x] = (cap[x] || 0) + 1);
    // someone the panel didn't mention (no game that day, usually) keeps his starting spot if it's still free, unless Yahoo has
    // him out and he has a game: then he goes to the bench
    const outY = r => hardOut(r) && r.hasGame;
    free.forEach(r => { if (!playing.has(r.pid) && !outY(r) && asg[r.pid] === 'BN' && isAct(r.slot) && (used[r.slot] || 0) < cap[r.slot]) { asg[r.pid] = r.slot; used[r.slot] = (used[r.slot] || 0) + 1; } });
    const changes = free.filter(r => (ilP.has(r.pid) && asg[r.pid] !== r.slot) || (playing.has(r.pid) && isAct(r.slot) !== isAct(asg[r.pid]))).length;
    lockedRows.forEach(r => { asg[r.pid] = r.slot; });
    return { asg, changes, stale };
  }
  // one change to your Yahoo roster at a time: a lineup day (read, post, read again) or a roster move being sent. Both send whole pages back to
  // Yahoo, so two at once would undo each other. A turn that was never given back (Firefox closed) runs out by itself
  const turn = { async take(L, id, ms, max, onWait) { const t0 = Date.now();
      for (;;) { const r = (await L.get('yRun')).yRun; if (!r || r.id === id || r.until < Date.now()) { await L.set({ yRun: { id, until: Date.now() + ms } }); await new Promise(z => setTimeout(z, 120)); const q = (await L.get('yRun')).yRun; if (q && q.id === id) return true; }
        if (Date.now() - t0 > max) return false; if (onWait) await onWait(); await new Promise(z => setTimeout(z, 500)); } },
    async end(L, id) { const r = (await L.get('yRun')).yRun; if (r && r.id === id) await L.set({ yRun: null }); } };
  if (typeof module !== 'undefined') { module.exports = { parse, assign, yahooMsg, turn }; return; }
  if (/^(moz|chrome)-extension:/.test(location.protocol)) { globalThis.YPARSE = parse; globalThis.YASSIGN = assign; globalThis.YTURN = turn; return; }
  // Firefox: content.fetch runs as the page (same origin, cookies, referer); Chrome content scripts already do
  const pfetch = (typeof content !== 'undefined' && content && content.fetch) ? content.fetch.bind(content) : fetch.bind(window);
  // each day's lineup as Yahoo now has it goes straight to the panel, so its day markers turn green as each day is done
  const luRow = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });
  async function saveDay(lid, r) { try { const k = 'ylu:' + lid; const cur = Object.assign({}, (await browser.storage.local.get(k))[k] || {}); cur[r.date] = { ts: Date.now(), rows: r.rows.map(luRow), empty: r.empty || [] }; await browser.storage.local.set({ [k]: cur }); } catch (e) {} }
  async function setWeek(c) {
    // a run that was interrupted (the Yahoo page it ran in was left or reloaded) carries on where it stopped: days already set
    // are kept, only the rest are done
    const prev = (await browser.storage.local.get('yWeek')).yWeek; const prior = prev && prev.id === c.ts ? (prev.results || []).filter(r => r.ok) : [];
    const out = prior.slice(); const base = location.origin; const todo = c.days.filter(d => !prior.some(r => r.date === d.date));
    const L = browser.storage.local, me = c.ts + ':' + Math.random().toString(36).slice(2); const starts = (rows, slotOf) => rows.filter(x => x.hasGame && /^(?!BN|IL)./.test(slotOf(x) || '')).map(x => String(x.pid)).sort();
    // stop as soon as a newer command (you pressed Set lineups), or the one that sent this, has moved on
    const live = async () => { const o = await L.get(['yWeek', 'yCmd']), w = o.yWeek; return !(w && w.id > c.ts) && !(o.yCmd && o.yCmd.ts > c.ts) && !(w && w.id === c.ts && w.done); };
    // what reached Yahoo, day by day and per league: the automatic lineup tells its own changes and your Set from what you change on Yahoo
    const note = async (date, x) => { const k = 'lurun:' + c.lid, all = Object.assign({}, (await L.get(k))[k] || {}); Object.keys(all).forEach(d => { all[d] = all[d].filter(y => Date.now() - y.ts < 8 * 864e5 && !(d === date && y.run === x.run)); if (!all[d].length) delete all[d]; });
      all[date] = (all[date] || []).concat([x]).slice(-8); await L.set({ [k]: all }); };
    const report = async () => !await live() ? null : browser.storage.local.get('yWeek').then(o => browser.storage.local.set({ yWeek: Object.assign({}, o.yWeek && o.yWeek.id === c.ts ? o.yWeek : {}, { id: c.ts, lid: c.lid, days: c.days.map(d => d.date), done: out.length >= c.days.length, results: out.slice().sort((a, b) => a.date < b.date ? -1 : 1), beat: Date.now() }) }));
    await report();
    for (const d of todo) { if (!await live()) return;
      const w0 = (await L.get('yWeek')).yWeek, did = w0 && w0.id === c.ts && (w0.results || []).find(r => r.date === d.date && r.ok); if (did) { out.push(did); await report(); continue; } // another Yahoo tab did it
      let beat = Date.now(); if (!await turn.take(L, me, 45e3, 120e3, async () => { if (Date.now() - beat > 5e3) { beat = Date.now(); await report(); } })) { out.push({ date: d.date, ok: false, msg: 'another change to your roster was still going' }); await report(); continue; }
      try { if (!await live()) return;
        const url = `${base}/nba/${c.lid}/${c.tid}/team?date=${d.date}`;
        const html = await (await pfetch(url, { credentials: 'include' })).text();
        const doc = new DOMParser().parseFromString(html, 'text/html'); const r = parse(doc); const form = doc.querySelector('form[action*="/editroster"]');
        if (!r || !form || r.date !== d.date || r.lid !== String(c.lid) || r.tid !== String(c.tid)) { out.push({ date: d.date, ok: false, msg: 'could not open that day' }); report(); continue; }
        const pre = starts(r.rows, x => x.slot), run = { run: c.ts, auto: !!c.auto, pre };
        // the automatic lineup was worked out on another lineup than Yahoo now has: you changed it meanwhile, so nothing is sent
        if (d.was != null && pre.join() !== d.was) { await saveDay(c.lid, r); out.push({ date: d.date, ok: false, moved: true, msg: 'your lineup changed on Yahoo meanwhile' }); await report(); continue; }
        const { asg, changes, stale } = assign(r.rows, d.start, d.bench, d.il, r.empty, d.later);
        if (stale.length) { await saveDay(c.lid, r); out.push({ date: d.date, ok: false, msg: "Yahoo now lists " + stale.join(", ") + " as out. Review the updated lineup." }); await report(); continue; }
        if (!changes) { out.push({ date: d.date, ok: true, changes: 0 }); await note(d.date, Object.assign(run, { ts: Date.now(), act: pre, ok: true })); await saveDay(c.lid, r); await report(); continue; }
        const body = new URLSearchParams(); form.querySelectorAll('input[type=hidden]').forEach(i => body.append(i.name, i.value));
        r.rows.forEach(x => { if (!x.locked) body.append(x.pid, asg[x.pid] || x.slot); });
        if (!await live()) return;
        await note(d.date, Object.assign(run, { ts: Date.now(), act: starts(r.rows, x => asg[x.pid] || x.slot), ok: null })); // written down first: a restart in between is told apart from a change of yours
        const res = await pfetch(new URL(form.getAttribute('action'), base).href, { method: 'POST', credentials: 'include', body: body.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        let yErr = ''; try { const rd = new DOMParser().parseFromString(await res.text(), 'text/html'); yErr = yahooMsg(rd); } catch (e) {}
        // verify by re-reading the day
        const html2 = await (await pfetch(url, { credentials: 'include' })).text(); const r2 = parse(new DOMParser().parseFromString(html2, 'text/html'));
        const changed = r.rows.filter(x => !x.locked && asg[x.pid] && x.slot !== asg[x.pid]);
        const bad = r2 && r2.date === d.date ? changed.filter(x => !r2.rows.some(z => z.pid === x.pid && z.slot === asg[x.pid])).length : -1;
        if (r2 && r2.date === d.date) { await note(d.date, Object.assign(run, { ts: Date.now(), act: starts(r2.rows, x => x.slot), ok: res.ok && bad === 0 })); await saveDay(c.lid, r2); }
        out.push({ date: d.date, ok: res.ok && bad === 0, changes, msg: bad < 0 ? 'Could not verify that day on Yahoo' : bad > 0 ? (yErr ? 'Yahoo said: ' + yErr : bad + ' slot(s) did not stick') : (res.ok ? '' : 'Yahoo refused (' + res.status + ')' + (yErr ? ': ' + yErr : '')) });
      } catch (e) { out.push({ date: d.date, ok: false, msg: String(e.message || e) }); } finally { await turn.end(L, me); }
      await report(); await new Promise(z => setTimeout(z, 700));
    }
    if (out.some(x => x.date === (parse(document) || {}).date && x.changes)) setTimeout(() => location.reload(), 600);
  }
  // the page is re-read when Yahoo changes it, but only written to storage when something you'd see actually changed
  // (Yahoo's pages change constantly for ads and clocks, and every write would make the panel redraw)
  let lastSig = '';
  function push() { try { const r = parse(document); if (!r) return; r.src = 'page'; const sig = JSON.stringify(Object.assign({}, r, { ts: 0 })); if (sig === lastSig) return; lastSig = sig;
      browser.storage.local.set({ ['yr:' + r.lid]: r, yrLast: r.lid }); } catch (e) {} }
  push(); const mo = new MutationObserver(() => { clearTimeout(push.t); push.t = setTimeout(push, 800); }); mo.observe(document.documentElement, { childList: true, subtree: true });
  // the day you pick on your Yahoo team page shows in the panel at once: the date is sent the moment you click, before Yahoo
  // has loaded that day (previous / next arrows, the day menu, or any link to your team page for a date)
  { const me = (() => { const f = document.querySelector('form[action*="/editroster"]'); const am = f && (f.getAttribute('action') || '').match(/\/nba\/(\d+)\/(\d+)\//); return am ? { lid: am[1], tid: am[2] } : null; })();
    const dateOf = u => { const m = String(u || '').match(/[?&]date=(\d{4}-\d{2}-\d{2})/); return m ? m[1] : null; };
    const mine = u => me && new RegExp('/nba/' + me.lid + '/' + me.tid + '(/team)?\\b').test(String(u || ''));
    let lastSent = ''; const tell = date => { if (!me || !date || date === lastSent) return; lastSent = date; try { browser.storage.local.set({ ydate: { lid: me.lid, tid: me.tid, date, ts: Date.now() } }); } catch (e) {} };
    if (me) {
      document.addEventListener('click', e => { const el = e.target && e.target.closest && e.target.closest('a[href*="date="], [data-value*="date="], option[value*="date="]'); if (!el) return;
        const u = el.getAttribute('href') || el.getAttribute('data-value') || el.getAttribute('value'); if (mine(u)) tell(dateOf(u)); }, true);
      document.addEventListener('change', e => { const t = e.target; if (t && t.tagName === 'SELECT' && t.name === 'date' && mine(t.value)) tell(dateOf(t.value)); }, true);
      const d0 = (parse(document) || {}).date; if (d0) tell(d0); } }
  // several Yahoo tabs may be open: one is elected with a short storage lock to run the week
  // an older command's claim landing on top of this one's (Set pressed while an automatic command was being picked up) makes this one try again,
  // so neither is lost; the lock still lets only one tab run it
  function claimWeek(c, n) { const me = Math.random().toString(36).slice(2); const lid = c.ts + ':' + (c.rs || 0);
    setTimeout(() => browser.storage.local.get('yLock').then(o => { if (o.yLock && o.yLock.id === lid) return; browser.storage.local.set({ yLock: { id: lid, who: me } }).then(() => setTimeout(() => browser.storage.local.get(['yLock', 'yCmd']).then(o2 => { const k = o2.yLock, y = o2.yCmd;
      if (k && k.who === me && !(y && y.ts > c.ts)) { browser.storage.local.set({ yCmd: Object.assign({}, c, { done: true }) }); setWeek(c); }
      else if (k && k.id !== lid && parseFloat(k.id) < c.ts && y && y.ts === c.ts && !y.done && (n || 0) < 5) claimWeek(c, (n || 0) + 1); }), 350)); }), Math.random() * 250); }
  // a page opened just to run a waiting job (the co-pilot opens one in the background when no Yahoo tab is open) picks it up on load
  browser.storage.local.get('yCmd').then(o => { const c = o.yCmd; if (c && !c.done && c.cmd === 'week' && c.tid && Date.now() - (c.rs || c.ts) < 90e3 && location.hostname === 'basketball.fantasysports.yahoo.com') claimWeek(c); }).catch(() => {});
  browser.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !ch.yCmd || !ch.yCmd.newValue) return; const c = ch.yCmd.newValue; if (c.done) return;
    // the panel only ever sends "week" (Set lineups); every Yahoo tab offers, one is elected
    if (c.cmd === 'week' && c.tid && location.hostname === 'basketball.fantasysports.yahoo.com') claimWeek(c);
  });
})();
