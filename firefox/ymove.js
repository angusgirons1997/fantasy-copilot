/* global content */
// Roster moves on Yahoo (owner, 17 Dec 2026): adds, drops, waiver claims, the injured list and trades, each sent only when you press Confirm
// on that exact move. Three parts, one file:
//   the Yahoo page (content script)  opens Yahoo's own add page, asks for its review of the swap, and, on Confirm, sends it once
//   the background (bg.js)           opens that page, keeps the state in `yMove`, and reads your roster (or Yahoo's pending list) again: only that says "done"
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

  // ---- Yahoo's other pages ----
  const ids = (f, n) => [...f.querySelectorAll('input[name="' + n + '"]')].map(i => String(i.value).trim()); const sort = a => a.map(String).slice().sort();
  const bodyOf = (form, over, extra) => { const b = new URLSearchParams(); form.querySelectorAll('input[type=hidden]').forEach(i => b.append(i.name, over && i.name in over ? over[i.name] : i.value)); (extra || []).forEach(([k, v]) => b.append(k, v)); return b.toString(); };
  const isIL = s => /^IL/.test(s || '');
  // why Yahoo wants players dropped, and who it lets you pick: the uneven-trade page (offer: dpids[], accept: dpids2[])
  const dropForm = (doc, act, n) => { const f = [...doc.querySelectorAll('form[action*="/' + act + '"]')].find(x => x.querySelector('input[type=checkbox][name="' + n + '"]')); return f ? { form: f, drops: ids(f, n) } : null; };

  // a trade's or a claim's own page: which answer Yahoo still offers on it (open), the players and teams it lists, its words
  function readDeal(doc, lid, tid, id) { const f = k => [...doc.querySelectorAll('form[action*="/' + k + '"]')].find(x => ids(x, k === 'editwaiver' ? 'claim_id' : 'trid').includes(String(id)));
    const who = [...new Set([...doc.querySelectorAll('a[href*="/nba/players/"]')].filter(a => txt(a)).map(a => ((a.getAttribute('href') || '').match(/players\/(\d+)/) || [])[1]).filter(Boolean))].sort();
    const teams = [...new Set([...doc.querySelectorAll('a[href]')].map(a => ((a.getAttribute('href') || '').match(new RegExp('/nba/' + lid + '/(\\d+)/?$')) || [])[1]).filter(x => x && x !== String(tid)))];
    return { open: f('canceltrade') ? 'out' : f('accepttrade') || f('rejecttrade') ? 'in' : f('editwaiver') ? 'claim' : null, who, teams, text: txt(doc.body).slice(0, 3000), login: !!doc.querySelector('form[action*="login.yahoo.com"]') }; }

  // ---- the Yahoo page's part. c = { step: 'review' | 'send', kind, lid, tid, label, … }; io = { fetch, parse, roster (yroster.js), base } ----
  // Each kind reads Yahoo's own page again for the review and again before sending; the label must be word for word the one confirmed.
  async function run(c, io) {
    const page = async (u, o) => { const r = await io.fetch(u, Object.assign({ credentials: 'include' }, o)); return { ok: r.ok, status: r.status, doc: io.parse(await r.text()) }; };
    const T = io.base + '/nba/' + c.lid + '/' + c.tid; const send = c.step === 'send';
    const post = (form, body) => page(new URL(form.getAttribute('action'), io.base).href, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const mine = form => { const m = (form.getAttribute('action') || '').match(/\/nba\/(\d+)\/(\d+)\//); if (!m || m[1] !== String(c.lid) || m[2] !== String(c.tid)) throw oops('Yahoo opened this for another of your teams.'); };
    const same = label => { if (send && label !== c.label) throw oops('Yahoo now words this move differently ("' + label + '"). Nothing was sent: look again before confirming.'); };
    // the one post that makes the move. still(doc): Yahoo showed the form again, so nothing happened
    const fire = async (out, form, body, still) => { let a; try { a = await post(form, body); } catch (e) { throw oops('The connection dropped while sending.', true); }
      const bad = !a.ok || !!refusal(a.doc) || !!(still && still(a.doc)); return Object.assign(out, { sent: true, status: a.status, bad, said: said(a.doc) || (a.ok ? '' : 'Yahoo answered with error ' + a.status), doc: a.doc }); };
    const clean = o => { delete o.doc; return o; };
    const kind = c.kind || 'add';

    if (kind === 'add') { const p = await page(io.base + '/nba/' + c.lid + '/addplayer?apid=' + c.apid + '&mid=' + c.tid); const F = readForm(p.doc); if (!F) throw oops(said(p.doc) || 'Yahoo doesn\'t offer him: he may have just joined a team, or you\'re signed out of Yahoo.');
      if (F.lid !== String(c.lid) || F.apid !== String(c.apid)) throw oops('Yahoo opened another player\'s page.'); if (F.tid !== String(c.tid)) throw oops('Yahoo opened this for another of your teams.'); if (F.stage !== '2') throw oops('Yahoo\'s add page has changed. Use Yahoo for this one.');
      const drops = F.drops, plainOk = !!F.plain; let R = F;
      if (c.dpid) { if (!drops.includes(String(c.dpid))) throw oops('Yahoo won\'t let you drop him: he is on its can\'t-drop list, or no longer on your team.');
        const q = await post(F.form, bodyOf(F.form, null, [['dpid', c.dpid]])); R = readForm(q.doc); if (!R) throw oops(said(q.doc) || 'Yahoo didn\'t give a review of this move.');
        if (R.stage !== '3' || R.apid !== String(c.apid) || R.dpid !== String(c.dpid) || R.lid !== F.lid || R.tid !== F.tid || !R.label) throw oops(said(q.doc) || 'Yahoo\'s review doesn\'t match this move.'); }
      else if (!plainOk) throw oops('Yahoo needs a drop for this add.');
      const claim = F.claim || R.claim; const label = (c.dpid ? R.label : F.plain) + (claim && !c.dpid ? ' (waiver claim)' : ''); const out = { label, claim, bid: F.bid || R.bid, note: c.dpid ? R.note : '', day: R.day, used: R.used, drops, plainOk };
      if (!send) return out; same(label);
      return clean(await fire(out, R.form, bodyOf(R.form, { stage: '3' }), d => !!readForm(d))); }

    if (kind === 'drop') { const p = await page(T + '/dropplayer?dpid=' + c.dpid); const f = p.doc.querySelector('form[action*="/dropplayer"]'); const b = f && f.querySelector('input[name=submit_drop_player], button[name=submit_drop_player]');
      if (!f || !b) throw oops(said(p.doc) || 'Yahoo won\'t let you drop him: he is on its can\'t-drop list, or no longer on your team.'); mine(f); if (!ids(f, 'dpid').includes(String(c.dpid))) throw oops('Yahoo opened another player\'s page.');
      const label = b.value || txt(b); if (!send) return { label }; same(label);
      return clean(await fire({ label }, f, bodyOf(f, null, [[b.name, label]]), d => !!d.querySelector('form[action*="/dropplayer"]'))); }

    if (kind === 'unclaim') { const p = await page(T + '/viewwaiver?claim_id=' + encodeURIComponent(c.claim)); const f = p.doc.querySelector('form[action*="/editwaiver"]'); const b = f && [...f.querySelectorAll('input[type=submit], button')].find(x => /cancel waiver/i.test(x.value || txt(x)));
      if (!f || !b) throw oops(said(p.doc) || 'Yahoo no longer lists this claim: it may have gone through already.'); mine(f); if (!ids(f, 'claim_id').includes(String(c.claim))) throw oops('Yahoo opened another claim.');
      const label = 'Cancel claim ' + c.claim; if (!send) return { label }; same(label);
      return clean(await fire({ label }, f, bodyOf(f, null, b.name ? [[b.name, b.value || txt(b)]] : []), d => !!d.querySelector('form[action*="/editwaiver"]'))); }

    // the injured list: on / off are Yahoo ids, moved together, so a swap works with a full roster. Today while nobody in it has started, else tomorrow
    if (kind === 'il') { const on = (c.on || []).map(String), off = (c.off || []).map(String), all = on.concat(off); let hit = null, r = null, locked = false;
      for (const d of send ? [c.date] : c.days) { const p = await page(T + '/team?date=' + d); r = io.roster(p.doc); if (!r) throw oops(said(p.doc) || 'Yahoo didn\'t show your roster: check you\'re signed in.'); if (r.lid !== String(c.lid) || r.tid !== String(c.tid)) throw oops('Yahoo opened this for another of your teams.'); if (r.date !== d) continue;
        const who = all.map(x => r.rows.find(y => String(y.pid) === x)); if (who.some(x => !x)) throw oops('One of these players is no longer on your team.'); if (who.some(x => x.locked)) { locked = true; continue; } hit = { d, p, who }; break; }
      if (!hit) throw oops(locked ? 'His game has started, so Yahoo has locked him in place. Try again after tonight\'s games.' : 'Yahoo didn\'t open that day.');
      const to = {}; for (const x of hit.who) { const id = String(x.pid); if (on.includes(id)) { if (isIL(x.slot)) throw oops(x.name + ' is already on the injured list.'); const s = x.elig.find(isIL); if (!s) throw oops('Yahoo doesn\'t allow ' + x.name + ' on the injured list: he has no injury tag it accepts.'); to[id] = s; } else { if (!isIL(x.slot)) throw oops(x.name + ' is already off the injured list.'); to[id] = 'BN'; } }
      const label = hit.who.map(x => x.name + ' ' + x.slot + '>' + to[x.pid]).join(', ') + ' ' + hit.d; const out = { label, date: hit.d }; if (!send) return out; same(label);
      const f = hit.p.doc.querySelector('form[action*="/editroster"]'); mine(f);
      return clean(await fire(out, f, bodyOf(f, null, r.rows.filter(x => !x.locked).map(x => [x.pid, to[x.pid] || x.slot])))); }

    // a trade offer: tpids = yours, tpids2 = theirs. Yahoo asks for drops first when you'd get more than your roster holds
    if (kind === 'offer') { const p = await page(T + '/proposetrade?stage=1&mid2=' + c.mid2); const f = p.doc.querySelector('#proposetradeform'); if (!f) throw oops(said(p.doc) || 'Yahoo didn\'t open a trade with this team: the trade deadline may have passed.'); mine(f);
      const no = c.get.find(x => !ids(f, 'tpids2[]').includes(String(x))), no2 = c.give.find(x => !ids(f, 'tpids[]').includes(String(x))); if (no || no2) throw oops((no ? 'One of the players you want is no longer on their team' : 'One of the players you\'re giving is no longer on your team') + ', or Yahoo won\'t let him be traded.');
      let q = await post(f, bodyOf(f, null, c.get.map(x => ['tpids2[]', x]).concat(c.give.map(x => ['tpids[]', x]), [['jsubmit', 'Continue']])));
      const D = dropForm(q.doc, 'proposetrade', 'dpids[]'); const dr = (c.dpids || []).map(String);
      if (D) mine(D.form);
      if (D) { if (!dr.length) { if (send) throw oops('Yahoo now needs a drop for this trade. Nothing was sent: look again.'); return { needDrop: D.drops, said: said(q.doc) }; }
        if (dr.some(x => !D.drops.includes(x))) throw oops('Yahoo won\'t let you drop one of these players.'); q = await post(D.form, bodyOf(D.form, null, dr.map(x => ['dpids[]', x]).concat([['jsubmit', 'Continue']]))); const again = dropForm(q.doc, 'proposetrade', 'dpids[]'); if (again) { if (send) throw oops('Yahoo needs another drop. Nothing was sent: look again.'); return { needDrop: again.drops, said: refusal(q.doc) || 'Yahoo needs more drops than that.' }; } }
      const g = [...q.doc.querySelectorAll('form[action*="/proposetrade"]')].find(x => [...x.querySelectorAll('input[type=submit], button')].some(b => /send trade proposal/i.test(b.value || txt(b)))); if (!g) throw oops(said(q.doc) || 'Yahoo didn\'t give a review of this trade.'); mine(g);
      const hid = n => sort([...g.querySelectorAll('input[type=hidden][name="' + n + '"]')].map(i => i.value)).join(','); const need = D ? sort(dr).join(',') : '';
      if (hid('tpids2[]') !== sort(c.get).join(',') || hid('tpids[]') !== sort(c.give).join(',') || hid('mid2') !== String(c.mid2) || hid('dpids[]') !== need) throw oops('Yahoo\'s review doesn\'t match this trade.');
      const label = 'Offer ' + hid('tpids[]') + ' for ' + hid('tpids2[]') + (need ? ' dropping ' + need : '') + ' to ' + c.mid2; const out = { label, unused: !D && dr.length > 0 }; if (!send) return out; same(label);
      return clean(await fire(out, g, bodyOf(g, null, [['note', c.note || ''], ['jsubmit', 'Send Trade Proposal']]), d => !!d.querySelector('form[action*="/proposetrade"] [value="Send Trade Proposal"], #proposetradeform'))); }

    if (['accept', 'reject', 'cancel'].includes(kind)) { const p = await page(T + '/viewtrade?trid=' + encodeURIComponent(c.trid)); const f = p.doc.querySelector('form[action*="/' + kind + 'trade"]'); if (!f) throw oops(said(p.doc) || 'Yahoo no longer lists this offer: it may have been answered or withdrawn.'); mine(f); if (!ids(f, 'trid').includes(String(c.trid))) throw oops('Yahoo opened another trade.');
      const who = readDeal(p.doc, c.lid, c.tid, c.trid).who.join(','); const dr = sort(c.dpids || []);
      if ((c.give || []).length && (c.get || []).length && sort([...new Set(c.give.concat(c.get).map(String))]).join(',') !== who) throw oops('Yahoo\'s page for this trade doesn\'t list the same players as Sixth Man. Answer this one on Yahoo.');
      const label = kind + ' ' + c.trid + ' ' + who + (dr.length ? ' dropping ' + dr.join(',') : ''); if (!send) return { label, who: who.split(',') }; same(label);
      const b = [...f.querySelectorAll('input[type=submit], button')].find(x => x.name === 'jsubmit'); const out = await fire({ label }, f, bodyOf(f, null, b ? [['jsubmit', b.value || txt(b)]] : []));
      const D = kind === 'accept' && dropForm(out.doc, 'accepttrade', 'dpids2[]'); if (!D) return clean(out);
      // Yahoo accepts nothing yet: it wants to know who goes to make room. With your drops already picked they're sent now
      if (!dr.length) return { label, needDrop: D.drops, sent: false }; if (dr.some(x => !D.drops.includes(x))) throw oops('Yahoo won\'t let you drop one of these players. The trade wasn\'t accepted.');
      mine(D.form); if (!ids(D.form, 'trid').includes(String(c.trid))) throw oops('Yahoo asked about another trade. The trade wasn\'t accepted.');
      const o2 = await fire({ label }, D.form, bodyOf(D.form, null, dr.map(x => ['dpids2[]', x]).concat([['jsubmit', 'Accept Trade']])));
      const again = dropForm(o2.doc, 'accepttrade', 'dpids2[]'); return again ? { label, needDrop: again.drops, sent: false, said: refusal(o2.doc) || 'Yahoo needs more drops than that.' } : clean(o2); }
    throw oops('Sixth Man doesn\'t know this move.'); }

  // ---- the background's part ----
  const idle = st => !['reviewing', 'sending'].includes(st);
  // env = { get, set, ask(cmd) (the Yahoo page), team(lid, tid, date), today(), now(), wait(ms), after(m) }
  function mover(env) { let busy = false;
    const put = m => env.set({ yMove: m }).then(() => m);
    const addDay = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    // what the Yahoo page needs to know, from the move as kept
    const cmd = (m, step) => Object.assign({ step, kind: m.kind === 'claim' ? 'add' : m.kind, lid: m.lid, tid: m.tid, label: m.label, apid: m.add && m.add.pid, dpid: m.drop && m.drop.pid, days: [env.today(), addDay(env.today(), 1)], date: m.date }, m.x || {});
    async function review(m) { if (busy) return { busy: true }; busy = true; const kind = m.kind || 'add';
      const x = {}; ['claim', 'on', 'off', 'mid2', 'give', 'get', 'dpids', 'note', 'trid'].forEach(k => { if (m[k] != null) x[k] = m[k]; });
      const cur = { id: env.now() + '-' + (m.apid || m.dpid || m.trid || kind), kind, lid: String(m.lid), tid: String(m.tid), league: m.league || '', add: m.apid ? { pid: String(m.apid), n: m.add } : null, drop: m.dpid ? { pid: String(m.dpid), n: m.drop } : null, x, names: m.names || null, st: 'reviewing', ts: env.now() };
      try { if (kind === 'accept' && !((x.give || []).length && (x.get || []).length)) throw oops('Sixth Man couldn\'t read both sides of this trade, so it can\'t check the result. Answer this one on Yahoo.');
        await put(cur); const prev = await unsettled(cur); if (prev === 'done') throw oops('Your last try did go through: Yahoo shows this move. Nothing more was sent.');
        const r = await env.ask(cmd(cur, 'review')); if (r.needDrop) return await put(Object.assign(cur, { st: 'needdrop', drops: r.needDrop, msg: r.said || '', ts: env.now() }));
        const full = r.used && r.used.used >= r.used.max && !r.claim; if (r.claim) cur.kind = 'claim'; if (r.unused) delete cur.x.dpids;
        return await put(Object.assign(cur, { st: r.bid ? 'claim' : full ? 'blocked' : 'review', label: r.label, note: r.note, date: r.date || dayOf(r.day, env.today()), used: r.used, plainOk: r.plainOk, drops: r.drops, warn: prev ? 'Your last try at this move ' + (prev === 'none' ? 'doesn’t show on Yahoo so far' : 'couldn’t be checked') + '. Look at Yahoo before you confirm it again.' : '', msg: full ? 'No adds left this week (' + r.used.used + ' of ' + r.used.max + ' used).' : '', ts: env.now() })); }
      catch (e) { return await put(Object.assign(cur, { st: 'failed', msg: e.message || String(e), ts: env.now() })); } finally { busy = false; } }
    // ---- proof (owner, 19 Dec: "Done" only when Sixth Man proves the exact move happened; anything less is "Check Yahoo") ----
    // Before sending, your roster for each day the move can show on and Yahoo's pending list are written down (m.before). Afterwards the same
    // pages are read again and must show exactly this move: these players in, these out, everyone else as they were.
    const claimOf = (m, p) => { const k = String(p.claim || '').split('_'); return k[0] === m.tid && k[1] === m.add.pid && (m.drop ? k[2] === m.drop.pid : !+k[2]); }; // no drop: Yahoo writes 0
    const daysOf = (m, t) => m.kind === 'il' || (m.date && m.kind === 'add') ? [m.date] : ['add', 'drop', 'accept'].includes(m.kind) ? [t, addDay(t, 1), addDay(t, 2)] : [t];
    const team = async (m, d) => { const y = await env.team(m.lid, m.tid, d).catch(() => null); return y && y.rows && y.rows.length && y.date === d && String(y.lid) === m.lid && String(y.tid) === m.tid ? y : null; };
    const deal = async (m, path, id) => { const doc = env.doc && await env.doc('/nba/' + m.lid + '/' + m.tid + '/' + path + encodeURIComponent(id)).catch(() => null); const r = doc && readDeal(doc, m.lid, m.tid, id); return r && !r.login ? r : null; };
    async function snap(m) { const out = { day: env.today(), rows: {}, pend: null }; for (const d of daysOf(m, out.day)) { const y = await team(m, d); if (!y) continue; out.rows[d] = y.rows.map(r => String(r.pid)); if (y.pend) out.pend = y.pend.map(p => p.claim ? { claim: p.claim } : { trid: p.trid, dir: p.dir }); } return out; }
    const moves = m => { const x = m.x || {}, id = a => (a || []).map(String); return m.kind === 'accept' ? { out: id(x.give).concat(id(x.dpids)), in: id(x.get) } : m.kind === 'add' || m.kind === 'drop' ? { out: m.drop ? [m.drop.pid] : [], in: m.add ? [m.add.pid] : [] } : { out: [], in: [] }; };
    // your players on a day against the same day before: 'done' = exactly this move, 'none' = nobody moved, else 'part'
    const exact = (was, now, mv) => { const s = a => sort([...new Set(a)]).join(','), n = now.map(r => String(r.pid)); if (!was || mv.out.some(p => !was.includes(p)) || mv.in.some(p => was.includes(p))) return null;
      return s(n) === s(was.filter(p => !mv.out.includes(p)).concat(mv.in)) ? 'done' : s(n) === s(was) ? 'none' : 'part'; };
    const known = p => p.claim || p.trid;
    // what Yahoo's pages say for this move now: 'done', 'wait' (accepted, held for the league), 'none', 'part', or null when it can't be told
    async function where(y, m, d) { const B = m.before; if (!B || !B.rows) return null; const was = B.rows[d], x = m.x || {}, P = y.pend;
      if (m.kind === 'add' || m.kind === 'drop') return exact(was, y.rows, moves(m));
      if (m.kind === 'il') { if (exact(was, y.rows, moves(m)) !== 'done') return was ? 'part' : null; const at = p => y.rows.find(r => String(r.pid) === String(p)); const ok = (x.on || []).map(p => isIL(at(p).slot)).concat((x.off || []).map(p => !isIL(at(p).slot))); return ok.every(Boolean) ? 'done' : ok.some(Boolean) ? 'part' : 'none'; }
      if (m.kind === 'accept') { const r = exact(was, y.rows, moves(m)); if (r === 'done' || r === 'part') return r; const t = P && P.find(p => p.trid === String(x.trid)); if (!t) return r === 'none' ? 'part' : null; if (t.dir) return 'none';
        // no longer an offer: accepted and waiting on your league only when Yahoo's own page for it says so, with the same players and no answer left to give
        const q = B.pend && B.pend.some(p => p.trid === t.trid && p.dir === 'in') && await deal(m, 'viewtrade?trid=', x.trid); return q && !q.open && q.who.join() === sort(x.give.concat(x.get)).join() && /league|review|approv|commissioner|vote|process/i.test(q.text + ' ' + (t.line || '')) ? 'wait' : null; }
      if (!P || !B.pend) return null; const still = B.pend.filter(p => known(p) !== x.claim && known(p) !== String(x.trid)).every(p => P.some(z => known(z) === known(p))), roster = exact(was, y.rows, moves(m)); const had = id => B.pend.some(p => known(p) === id), has = id => P.some(p => known(p) === id);
      if (m.kind === 'claim') { const hit = P.filter(p => claimOf(m, p)); return hit.length === 1 && !had(hit[0].claim) ? 'done' : hit.length ? null : 'none'; }
      // gone from the list proves nothing by itself: it must have been on it, the rest of the list still there, your roster untouched, and its own page closed
      if (m.kind === 'unclaim' || m.kind === 'reject' || m.kind === 'cancel') { const id = m.kind === 'unclaim' ? x.claim : String(x.trid); if (!had(id)) return null; if (has(id)) return 'none'; if (!still || roster !== 'done') return 'part';
        const q = await deal(m, m.kind === 'unclaim' ? 'viewwaiver?claim_id=' : 'viewtrade?trid=', id); return q && !q.open ? 'done' : null; }
      // an offer: exactly one new one from you, and its own page lists these players and this team
      if (m.kind === 'offer') { const fresh = P.filter(p => p.trid && !had(p.trid) && p.dir !== 'in'); if (!fresh.length) return 'none'; const want = sort(x.give.concat(x.get)).join(), dr = (x.dpids || []).map(String); const hits = [];
        for (const p of fresh) { const q = await deal(m, 'viewtrade?trid=', p.trid); if (q && q.open === 'out' && q.teams.includes(String(x.mid2)) && [want, sort(x.give.concat(x.get, dr)).join()].includes(q.who.join())) hits.push(p.trid); }
        if (hits.length === 1) { m.trid = hits[0]; return 'done'; } return null; }
      return null; }
    async function look(m) { let all = []; for (const d of m.before && m.before.rows ? Object.keys(m.before.rows).sort() : []) { const y = await team(m, d); const w = y ? await where(y, m, d) : null; if (w === 'done' || w === 'wait') return w; all.push(w); }
      return all.includes('part') ? 'part' : all.length && all.every(w => w === 'none') ? 'none' : null; }
    const keyOf = m => JSON.stringify([m.kind === 'claim' ? 'add' : m.kind, m.add && m.add.pid, m.drop && m.drop.pid, m.x && ['claim', 'on', 'off', 'mid2', 'give', 'get', 'trid'].map(k => m.x[k])]);
    const log = async m => { const k = 'ymoves:' + m.lid, L = ((await env.get(k))[k] || []).filter(e => !m.id || e.id !== m.id); await env.set({ [k]: L.concat([{ id: m.id, ts: m.ts, tid: m.tid, kind: m.kind, add: m.add, drop: m.drop, x: m.x, names: m.names, st: m.st, msg: m.msg, date: m.date, label: m.label, before: m.st === 'unclear' ? m.before : undefined }]).slice(-60) }); };
    // the same move tried in the last 2 days and never settled: looked up again before you can confirm another
    async function unsettled(cur) { const k = 'ymoves:' + cur.lid, e = ((await env.get(k))[k] || []).filter(x => x.st === 'unclear' && x.before && String(x.tid) === cur.tid && env.now() - x.ts < 2 * 864e5 && keyOf(x) === keyOf(cur)).pop(); if (!e) return null;
      const m = Object.assign({}, e, { lid: cur.lid }), w = await look(m).catch(() => null); if (w === 'done' || w === 'wait') { await log(Object.assign(m, { st: 'done', msg: DONE[w] || '' })); return 'done'; } return w || 'unknown'; }
    const yahoo0 = r => (r && r.said) || '';
    const DONE = { wait: 'Accepted. Yahoo is holding it for your league\'s review, then the players move.' };
    async function confirm(id) { const m = (await env.get('yMove')).yMove; if (busy || !m || m.id !== id || m.st !== 'review') return { refused: true }; busy = true; const fail = msg => put(Object.assign(m, { st: 'failed', msg, ts: env.now() }));
      try { if (env.now() - m.ts > 10 * 60e3) return await fail('This review is over 10 minutes old. Nothing was sent: look again.');
        // what Yahoo shows before the move: without it nothing could be proved afterwards, so nothing is sent
        m.before = await snap(m); const mv = moves(m), was = Object.values(m.before.rows); if (!was.length) return await fail('Your Yahoo roster couldn\'t be read. Nothing was sent.');
        if (!['add', 'drop', 'il'].includes(m.kind) && !m.before.pend) return await fail('Yahoo\'s list of pending moves couldn\'t be read. Nothing was sent.');
        if (m.kind === 'claim' && m.before.pend.some(p => claimOf(m, p))) return await fail('You already have this claim in. Nothing was sent.');
        const id = m.kind === 'unclaim' ? m.x.claim : ['accept', 'reject', 'cancel'].includes(m.kind) ? String(m.x.trid) : null; if (id && !m.before.pend.some(p => known(p) === id)) return await fail('Yahoo no longer lists this ' + (m.kind === 'unclaim' ? 'claim' : 'offer') + '. Nothing was sent.');
        if (was.every(w => mv.out.some(p => !w.includes(p)) || mv.in.some(p => w.includes(p)))) return await fail('Your Yahoo roster has changed since this was opened. Nothing was sent: look again.');
        // written down before anything is sent, so a restart in between never sends it again
        await put(Object.assign(m, { st: 'sending', ts: env.now() })); let r = null, err = null;
        try { r = await env.ask(cmd(m, 'send')); } catch (e) { err = e; }
        if (err && err.sent === false) return await fail(err.message + (/nothing was sent|wasn't accepted/i.test(err.message) ? '' : ' Nothing was sent.'));
        if (r && r.needDrop) return await put(Object.assign(m, { st: 'needdrop', drops: r.needDrop, msg: r.said || '', ts: env.now() }));
        let st = null; const no = r && r.bad && yahoo0(r); for (let i = 0; i < 4 && st !== 'done' && st !== 'wait'; i++) { if (i) await env.wait(2500); st = await look(m).catch(() => null); }
        // Yahoo said no, yet the offer or claim is gone: someone else ended it
        if (no && st === 'done' && ['reject', 'cancel', 'unclaim'].includes(m.kind)) st = 'part';
        const yahoo = (r && r.said) || '', what = ['add', 'drop', 'il', 'accept'].includes(m.kind) ? 'Your roster' : 'Yahoo\'s list of pending moves';
        Object.assign(m, st === 'done' || st === 'wait' ? { st: 'done', msg: DONE[st] || '' } : st === 'none' && r && r.bad && yahoo ? { st: 'refused', msg: 'Yahoo said: ' + yahoo } : { st: 'unclear', msg: (err ? err.message + ' ' : yahoo ? 'Yahoo said: ' + yahoo + ' ' : '') + (st === 'none' ? what + ' doesn\'t show the move yet.' : st === 'part' ? what + ' shows only part of the move.' : what + ' couldn\'t be read.') }, { ts: env.now() });
        await log(m);
        if (env.after) await env.after(m); await put(m); return m; } finally { busy = false; } }
    // Firefox was closed mid-way: a review is simply dropped, a move that may have gone out is looked up on Yahoo
    async function start() { const m = (await env.get('yMove')).yMove; if (!m || idle(m.st)) return; if (m.st === 'reviewing') return put(Object.assign(m, { st: 'failed', msg: 'Firefox closed before Yahoo answered. Nothing was sent.', ts: env.now() }));
      const st = await look(Object.assign({ kind: 'add' }, m)).catch(() => null); Object.assign(m, st === 'done' || st === 'wait' ? { st: 'done', msg: DONE[st] || '' } : { st: 'unclear', msg: 'Firefox closed while this was being sent.', ts: env.now() }); await log(m); return put(m); }
    return { review, confirm, start, busy: () => busy }; }

  // after a move: your roster as Yahoo now has it (bg.js syncs when it changes) and, for a trade, your offers. A failed read leaves them as they were
  const afterMove = (L, SYNC) => async m => { try { const k = 'yr:' + m.lid, f = await SYNC.yTeam(m.lid, m.tid, 'Yahoo roster after a move'); if (f) await L.set({ [k]: Object.assign({}, (await L.get(k))[k], f) });
      if (['offer', 'accept', 'reject', 'cancel'].includes(m.kind)) { const of = await SYNC.yOffers({ lid: m.lid, tid: m.tid }); if (!of.err) { const K = 'offlog:' + m.lid, g = await L.get([K, k]); await L.set({ ['yoffers:' + m.lid]: of, [K]: SYNC.offerLog(g[K], of, (g[k] || {}).rows, Date.now()) }); } } } catch (e) { console.error('roster after a move', e); } };

  if (typeof module !== 'undefined' && module.exports) { module.exports = { readForm, readDeal, dayOf, run, mover, said, afterMove }; return; }
  const ext = /^(moz|chrome)-extension:/.test(location.protocol);
  if (!ext) { // the Yahoo page: answers only the background, only for this tab
    if (location.hostname !== 'basketball.fantasysports.yahoo.com') return;
    const pf = (typeof content !== 'undefined' && content && content.fetch) ? content.fetch.bind(content) : fetch.bind(window);
    browser.runtime.onMessage.addListener(m => { if (!m || !m.ymove) return; if (m.ymove === 'ping') return Promise.resolve({ here: true });
      return run(m.c, { fetch: pf, parse: h => new DOMParser().parseFromString(h, 'text/html'), roster: d => globalThis.YPARSE(d), base: location.origin }).then(r => ({ r }), e => ({ err: e.plain ? e.message : 'Yahoo could not be reached (' + (e.message || e) + ').', sent: !!e.sent })); });
    return; }
  const L = browser.storage.local, wait = ms => new Promise(z => setTimeout(z, ms));
  // one background Yahoo tab of its own for each step, so the move runs in exactly one place
  async function ask(c) { const url = `https://basketball.fantasysports.yahoo.com/nba/${c.lid}/players`; let tab = null, win = null;
    for (let i = 0; i < 60; i++) { const w = (await L.get('yWeek')).yWeek; if (!w || w.done || Date.now() - w.id > 5 * 60e3) break; await wait(1000); } // a lineup being set finishes first
    const me = 'move:' + Math.random().toString(36).slice(2), send = c.step === 'send'; if (send && !await root.YTURN.take(L, me, 100e3, 60e3)) throw oops('A lineup is still being set on Yahoo. Nothing was sent: try again in a minute.');
    try { const w = root.DESKWIN ? await root.DESKWIN.other() : (await browser.windows.getAll({ windowTypes: ['normal'] }))[0]; if (w) tab = await browser.tabs.create({ url, active: false, windowId: w.id }); else { win = await browser.windows.create({ url, state: 'minimized' }); tab = win.tabs && win.tabs[0]; }
      let here = false; const t0 = Date.now(); while (tab && !here && Date.now() - t0 < 25e3) { await wait(400); here = await browser.tabs.sendMessage(tab.id, { ymove: 'ping' }).then(r => !!(r && r.here), () => false); }
      if (!here) throw oops('Couldn\'t open Yahoo. Check you\'re signed in to Yahoo in Firefox.');
      let a; try { a = await Promise.race([browser.tabs.sendMessage(tab.id, { ymove: 'run', c }), wait(60e3).then(() => null)]); } catch (e) { a = null; }
      if (!a) throw c.step === 'send' ? Object.assign(oops('The Yahoo page closed or stopped answering while sending.'), { sent: true }) : oops('Yahoo didn\'t answer.');
      if (a.err) throw oops(a.err, a.sent); return a.r; }
    finally { if (send) await root.YTURN.end(L, me); try { if (win) await browser.windows.remove(win.id); else if (tab) await browser.tabs.remove(tab.id); } catch (e) { /* closed already */ } } }
  root.YMOVE = mover({ get: k => L.get(k), set: o => L.set(o), ask, wait, now: () => Date.now(), today: () => root.SYNC.usToday(), team: (lid, tid, d) => root.SYNC.yTeam(lid, tid, 'Yahoo roster after a move', d),
    doc: async p => new DOMParser().parseFromString(await root.SYNC.req('https://basketball.fantasysports.yahoo.com' + p, null, 'Yahoo move check'), 'text/html'),
    after: m => afterMove(L, root.SYNC)(m) });
  root.YMOVE.start().catch(e => console.error('roster move', e));
})(typeof window !== 'undefined' ? window : globalThis);
