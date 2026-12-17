// Roster moves on Yahoo (owner, 17 Dec 2026): an add with a drop, or an add into an open spot, sent only when you press Confirm on that
/* global content */
// exact move. Three parts, one file:
//   the Yahoo page (content script)  opens Yahoo's own add page, asks for its review of the swap, and, on Confirm, sends it once
//   the background (bg.js)           opens that page, keeps the state in `yMove`, and reads your roster again: only that says "done"
//   the desktop (desk.js)            shows Yahoo's review and the Confirm button
// Yahoo's add form, as read on 17 Dec 2026: stage 2 with a drop ticked only returns a review (stage 3, with Yahoo's own words for the move);
// posting stage 3 makes the move. "Don't drop anyone" goes straight to stage 3. Nothing here is ever sent twice: an answer that can't be
// checked reads "check Yahoo".
if (!globalThis.browser && globalThis.chrome) globalThis.browser = chrome;
(function (root) {
  const txt = el => (el ? el.textContent.replace(/ /g, ' ').replace(/\s+/g, ' ').trim() : '');
  const oops = (msg, sent) => Object.assign(new Error(msg), { plain: true, sent: !!sent });
  // ---- Yahoo's add page, read ----
  function readForm(doc) {
    const f = doc.querySelector('form[action*="/addplayer"]'); if (!f) return null; const am = (f.getAttribute('action') || '').match(/\/nba\/(\d+)\/(\d+)\/addplayer/); if (!am) return null;
    const v = n => { const i = f.querySelector(`input[type=hidden][name=${n}]`); return i ? i.value : null; };
    const c = f.querySelector('#add-drop-submit-container'); const box = c ? [...c.querySelectorAll('div')].map(txt).filter(Boolean).join(' ') || txt(c) : '';
    const used = txt(f).match(/You have used (\d+) of the (\d+) moves/i); const day = box.match(/reflected in your lineup for (?:[A-Za-z]+,? )?([A-Z][a-z]{2})[a-z]* (\d{1,2})/);
    const go = f.querySelector('input[name=submit_add_player]'), plain = f.querySelector('input[name=submit_add_drop]'), bid = f.querySelector('#faab-bid-amount');
    const pid = i => String(i.value).trim();
    return { form: f, lid: am[1], tid: am[2], stage: v('stage'), apid: v('apid'), dpid: v('dpid'), claim: /waiver/i.test(txt(f.querySelector('header'))) || !!(go && /claim/i.test(go.value)),
      drops: [...f.querySelectorAll('input[type=checkbox][name=dpid]')].map(pid), label: go ? go.value : null, plain: plain ? plain.value : null, bid: !!bid,
      note: box, used: used ? { used: +used[1], max: +used[2] } : null, day: day ? day[1] + ' ' + day[2] : null }; }
  // what Yahoo says when it refuses ("This player is currently on another team's roster. (Error #177) Back to previous page"), else its alert
  const ERR = '.F-error, .Alert-critical:not(.Hidden), .Alert-warning:not(.Hidden), .Alert-error:not(.Hidden), .errors, .ysf-error'; const full = sel => doc => [...doc.querySelectorAll(sel)].map(txt).find(t => t.length > 3) || '';
  const refusal = doc => full(ERR)(doc).replace(/\s*\(Error #\d+\).*$/, '').slice(0, 200), said = doc => refusal(doc) || full('.Alert:not(.Hidden)')(doc).slice(0, 200);
  // "Dec 19" on Yahoo's review -> a date, from today (New York)
  function dayOf(s, today) { const m = String(s || '').match(/^([A-Z][a-z]{2}) (\d{1,2})$/); if (!m) return null; const i = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(m[1]); if (i < 0) return null;
    const y = +today.slice(0, 4), md = String(i + 1).padStart(2, '0') + '-' + m[2].padStart(2, '0'); return (md < today.slice(5) && i < 6 && +today.slice(5, 7) > 6 ? y + 1 : y) + '-' + md; }

  // ---- the Yahoo page's part. c = { step: 'review' | 'send', lid, apid, dpid, label }; io = { fetch, parse, base } ----
  async function run(c, io) {
    const url = `${io.base}/nba/${c.lid}/addplayer?apid=${c.apid}`; const page = async (u, o) => { const r = await io.fetch(u, Object.assign({ credentials: 'include' }, o)); return { ok: r.ok, status: r.status, doc: io.parse(await r.text()) }; };
    const post = (F, extra, stage) => { const b = new URLSearchParams(); F.form.querySelectorAll('input[type=hidden]').forEach(i => b.append(i.name, i.name === 'stage' && stage ? stage : i.value)); Object.entries(extra || {}).forEach(([k, v]) => b.append(k, v));
      return [new URL(F.form.getAttribute('action'), io.base).href, { method: 'POST', body: b.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }]; };
    const p = await page(url); let F = readForm(p.doc); if (!F) throw oops(said(p.doc) || 'Yahoo doesn\'t offer him: he may have just joined a team, or you\'re signed out of Yahoo.');
    if (F.lid !== String(c.lid) || F.apid !== String(c.apid)) throw oops('Yahoo opened another player\'s page.'); if (F.stage !== '2') throw oops('Yahoo\'s add page has changed. Use Yahoo for this one.');
    const drops = F.drops, plainOk = !!F.plain; let R = F;
    if (c.dpid) { if (!drops.includes(String(c.dpid))) throw oops('Yahoo won\'t let you drop him: he is on its can\'t-drop list, or no longer on your team.');
      const q = await page(...post(F, { dpid: c.dpid })); R = readForm(q.doc); if (!R) throw oops(said(q.doc) || 'Yahoo didn\'t give a review of this move.');
      if (R.stage !== '3' || R.apid !== String(c.apid) || R.dpid !== String(c.dpid) || !R.label) throw oops(said(q.doc) || 'Yahoo\'s review doesn\'t match this move.'); }
    else if (!plainOk) throw oops('Yahoo needs a drop for this add.');
    const label = c.dpid ? R.label : F.plain; const out = { label, claim: F.claim || R.claim, bid: F.bid || R.bid, note: c.dpid ? R.note : '', day: R.day, used: R.used, drops, plainOk };
    if (c.step !== 'send') return out;
    // the same move you confirmed, word for word, or nothing is sent
    if (label !== c.label) throw oops('Yahoo now words this move differently ("' + label + '"). Nothing was sent: look again before confirming.');
    let a; try { a = await page(...post(R, {}, '3')); } catch (e) { throw oops('The connection dropped while sending.', true); }
    const bad = !a.ok || !!readForm(a.doc) || !!refusal(a.doc);
    return Object.assign(out, { sent: true, status: a.status, bad, said: said(a.doc) || (a.ok ? '' : 'Yahoo answered with error ' + a.status) }); }

  // ---- the background's part ----
  const idle = st => !['reviewing', 'sending'].includes(st);
  // env = { get, set, ask(cmd) (the Yahoo page), team(lid, tid, date), today(), now(), wait(ms), after(lid) }
  function mover(env) { let busy = false;
    const put = m => env.set({ yMove: m }).then(() => m);
    const addDay = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    async function review(m) { if (busy) return { busy: true }; busy = true;
      const cur = { id: env.now() + '-' + m.apid, lid: String(m.lid), tid: String(m.tid), league: m.league || '', add: { pid: String(m.apid), n: m.add }, drop: m.dpid ? { pid: String(m.dpid), n: m.drop } : null, st: 'reviewing', ts: env.now() };
      try { await put(cur); const r = await env.ask({ step: 'review', lid: cur.lid, apid: cur.add.pid, dpid: cur.drop && cur.drop.pid }); const full = r.used && r.used.used >= r.used.max && !r.claim;
        return await put(Object.assign(cur, { st: r.claim || r.bid ? 'claim' : full ? 'blocked' : 'review', label: r.label, note: r.note, date: dayOf(r.day, env.today()), used: r.used, plainOk: r.plainOk, drops: r.drops, msg: full ? `No adds left this week (${r.used.used} of ${r.used.max} used).` : '', ts: env.now() })); }
      catch (e) { return await put(Object.assign(cur, { st: 'failed', msg: e.message || String(e), ts: env.now() })); } finally { busy = false; } }
    // where the roster stands for this move: 'done', 'none' (unchanged) or 'part'
    const where = (rows, m) => { const on = p => rows.some(r => String(r.pid) === p); const a = on(m.add.pid), d = m.drop ? !on(m.drop.pid) : true; return a && d ? 'done' : !a && (!m.drop || !d) ? 'none' : 'part'; };
    async function look(m) { const t = env.today(); const days = m.date ? [m.date] : [t, addDay(t, 1), addDay(t, 2)]; let last = null;
      for (const d of days) { const y = await env.team(m.lid, m.tid, d).catch(() => null); if (!y || !y.rows || !y.rows.length || y.date !== d) continue; last = where(y.rows, m); if (last !== 'none') return last; } return last; }
    async function confirm(id) { const m = (await env.get('yMove')).yMove; if (busy || !m || m.id !== id || m.st !== 'review') return { refused: true }; busy = true;
      try { if (env.now() - m.ts > 10 * 60e3) return await put(Object.assign(m, { st: 'failed', msg: 'This review is over 10 minutes old. Nothing was sent: look again.', ts: env.now() }));
        // written down before anything is sent, so a restart in between never sends it again
        await put(Object.assign(m, { st: 'sending', ts: env.now() })); let r = null, err = null;
        try { r = await env.ask({ step: 'send', lid: m.lid, apid: m.add.pid, dpid: m.drop && m.drop.pid, label: m.label }); } catch (e) { err = e; }
        if (err && err.sent === false) return await put(Object.assign(m, { st: 'failed', msg: err.message + (/nothing was sent/i.test(err.message) ? '' : ' Nothing was sent.'), ts: env.now() }));
        let st = null; for (let i = 0; i < 4 && st !== 'done'; i++) { if (i) await env.wait(2500); st = await look(m).catch(() => null) || st; }
        const yahoo = (r && r.said) || '';
        Object.assign(m, st === 'done' ? { st: 'done', msg: '' } : st === 'none' && r && r.bad && yahoo ? { st: 'refused', msg: 'Yahoo said: ' + yahoo } : { st: 'unclear', msg: (err ? err.message + ' ' : yahoo ? 'Yahoo said: ' + yahoo + ' ' : '') + (st === 'none' ? 'Your roster doesn\'t show the move yet.' : st === 'part' ? 'Your roster shows only part of the move.' : 'Your roster couldn\'t be read.') }, { ts: env.now() });
        const k = 'ymoves:' + m.lid, L = (await env.get(k))[k] || []; await env.set({ [k]: L.concat([{ ts: m.ts, add: m.add, drop: m.drop, st: m.st, msg: m.msg, date: m.date, label: m.label }]).slice(-60) });
        await put(m); if (env.after) env.after(m); return m; } finally { busy = false; } }
    // Firefox was closed mid-way: a review is simply dropped, a move that may have gone out is looked up on your roster
    async function start() { const m = (await env.get('yMove')).yMove; if (!m || idle(m.st)) return; if (m.st === 'reviewing') return put(Object.assign(m, { st: 'failed', msg: 'Firefox closed before Yahoo answered. Nothing was sent.', ts: env.now() }));
      const st = await look(m).catch(() => null); return put(Object.assign(m, st === 'done' ? { st: 'done', msg: '' } : { st: 'unclear', msg: 'Firefox closed while this was being sent.', ts: env.now() })); }
    return { review, confirm, start, busy: () => busy }; }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { readForm, dayOf, run, mover, said }; return; }
  const ext = /^(moz|chrome)-extension:/.test(location.protocol);
  if (!ext) { // the Yahoo page: answers only the background, only for this tab
    if (location.hostname !== 'basketball.fantasysports.yahoo.com') return;
    const pf = (typeof content !== 'undefined' && content && content.fetch) ? content.fetch.bind(content) : fetch.bind(window);
    browser.runtime.onMessage.addListener(m => { if (!m || !m.ymove) return; if (m.ymove === 'ping') return Promise.resolve({ here: true });
      return run(m.c, { fetch: pf, parse: h => new DOMParser().parseFromString(h, 'text/html'), base: location.origin }).then(r => ({ r }), e => ({ err: e.plain ? e.message : 'Yahoo could not be reached (' + (e.message || e) + ').', sent: !!e.sent })); });
    return; }
  const L = browser.storage.local, wait = ms => new Promise(z => setTimeout(z, ms));
  // one background Yahoo tab of its own for each step, so the move runs in exactly one place
  async function ask(c) { const url = `https://basketball.fantasysports.yahoo.com/nba/${c.lid}/players`; let tab = null, win = null;
    for (let i = 0; i < 60; i++) { const w = (await L.get('yWeek')).yWeek; if (!w || w.done || Date.now() - w.id > 5 * 60e3) break; await wait(1000); } // a lineup being set finishes first
    try { const w = (await browser.windows.getAll({ windowTypes: ['normal'] }))[0]; if (w) tab = await browser.tabs.create({ url, active: false, windowId: w.id }); else { win = await browser.windows.create({ url, state: 'minimized' }); tab = win.tabs && win.tabs[0]; }
      let here = false; const t0 = Date.now(); while (tab && !here && Date.now() - t0 < 25e3) { await wait(400); here = await browser.tabs.sendMessage(tab.id, { ymove: 'ping' }).then(r => !!(r && r.here), () => false); }
      if (!here) throw oops('Couldn\'t open Yahoo. Check you\'re signed in to Yahoo in Firefox.');
      let a; try { a = await Promise.race([browser.tabs.sendMessage(tab.id, { ymove: 'run', c }), wait(60e3).then(() => null)]); } catch (e) { a = null; }
      if (!a) throw c.step === 'send' ? Object.assign(oops('The Yahoo page closed or stopped answering while sending.'), { sent: true }) : oops('Yahoo didn\'t answer.');
      if (a.err) throw oops(a.err, a.sent); return a.r; }
    finally { try { if (win) await browser.windows.remove(win.id); else if (tab) await browser.tabs.remove(tab.id); } catch (e) { /* closed already */ } } }
  root.YMOVE = mover({ get: k => L.get(k), set: o => L.set(o), ask, wait, now: () => Date.now(), today: () => root.SYNC.usToday(), team: (lid, tid, d) => root.SYNC.yTeam(lid, tid, 'Yahoo roster after a move', d),
    // your roster as Yahoo now has it, then a sync (bg.js starts one when the roster changes) and the lineup, which Yahoo resets for later days
    after: async m => { try { const k = 'yr:' + m.lid, f = await root.SYNC.yTeam(m.lid, m.tid, 'Yahoo roster after a move'); if (f) await L.set({ [k]: Object.assign({}, (await L.get(k))[k], f) }); } catch (e) { console.error('roster after a move', e); } } });
  root.YMOVE.start().catch(e => console.error('roster move', e));
})(typeof window !== 'undefined' ? window : globalThis);
