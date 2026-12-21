// Firefox background: the one place syncs run (the panel asks it), so two syncs never collide on Basketball Monster.
// Checks every 5 minutes whether anything is due, catches up after sleep or a restart, retries failures with growing gaps,
// and picks up straight away when you sign back in to Yahoo or Basketball Monster.
(function () {
  const L = browser.storage.local;
  // ---- updates: new versions are signed and listed on GitHub. Firefox installs them by itself (it checks about once a day, or
  // hourly with extensions.update.interval set to 3600). This also checks the list every hour, asks Firefox to look straight away
  // where it can, and tells the panel when a newer version exists so it can be installed in one tap. No listener on
  // onUpdateAvailable, so Firefox applies a downloaded update immediately. ----
  const UPD = 'https://raw.githubusercontent.com/angusgirons1997/fantasy-copilot/main/updates.json';
  const vnum = v => String(v || '0').split('.').map(Number).reduce((a, x) => a * 1000 + (x || 0), 0);
  async function checkUpdate() { try {
      if (browser.runtime.requestUpdateCheck) { try { await browser.runtime.requestUpdateCheck(); } catch (e) {} }
      const r = await fetch(UPD + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const j = await r.json();
      const id = (browser.runtime.getManifest().browser_specific_settings || {}).gecko; const list = ((j.addons || {})[id && id.id] || {}).updates || [];
      const top = list.slice().sort((a, b) => vnum(b.version) - vnum(a.version))[0]; const cur = browser.runtime.getManifest().version;
      await L.set({ updAvail: top && vnum(top.version) > vnum(cur) ? { version: top.version, link: top.update_link, ts: Date.now() } : null });
    } catch (e) {} }
  setTimeout(checkUpdate, 20e3); setInterval(checkUpdate, 60 * 60e3);
  // ---- the desktop dashboard (owner, 8 Dec): the toolbar button opens desk.html in its own window, the left half of the screen
  // (Yahoo goes in the other half); pressed again, it brings that window to the front instead of opening a second one ----
  let deskWin = null;
  if (browser.browserAction) browser.browserAction.onClicked.addListener(async () => {
    if (deskWin != null) { try { await browser.windows.update(deskWin, { focused: true }); return; } catch (e) { deskWin = null; } }
    const W = (window.screen && screen.availWidth) || 1920, H = (window.screen && screen.availHeight) || 1080;
    const w = await browser.windows.create({ url: browser.runtime.getURL('desk.html'), type: 'popup', left: 0, top: 0, width: Math.round(W / 2), height: H });
    deskWin = w.id; });
  if (browser.windows && browser.windows.onRemoved) browser.windows.onRemoved.addListener(id => { if (id === deskWin) deskWin = null; });
  let lastStep = 0;
  // progress: a step name while the quick part runs; { deep, msg, left } while the slow lists run after it (21 Dec); null when done
  const step = m => { if (m === null) { lastStep = 0; L.set({ syncProgress: null }); return; } const o = typeof m === 'object' ? m : { msg: m };
    if (Date.now() - lastStep > 1000) { lastStep = Date.now(); L.set({ syncProgress: Object.assign({ ts: Date.now() }, o) }); } };
  const run = (force, opt) => window.SYNC.auto(!!force, step, Object.assign({ by: 'background', lightMin: 15 }, opt || {}))
    .catch(e => console.error('co-pilot sync', e)).finally(() => { if (!window.SYNC.deepBusy()) L.set({ syncProgress: null }); autoLu(); });
  // automatic lineups (autolu.js): every 5 minutes and after each sync. A player newly tagged out or cleared: Basketball Monster's lineup is
  // read again at once, and the lineup looked at again after it
  const autoLu = () => window.AUTOLU.check().then(r => { if (r && r.tagged) run(false, { now: true }); }).catch(e => console.error('automatic lineups', e));
  // cheap check (two small keys) before doing anything
  async function watch() { const o = await L.get(['nextDue', 'syncLock']); if (o.syncLock && Date.now() - o.syncLock.ts < 4 * 60e3) return; if (!o.nextDue || Date.now() >= o.nextDue) run(false); }
  browser.alarms.create('copilot-sync', { periodInMinutes: 5, delayInMinutes: 1 });
  browser.alarms.create('copilot-news', { periodInMinutes: 15, delayInMinutes: 2 });
  window.NOTIFY = async (id, title, message) => !await window.SYNC.notifyOk(id) ? null : browser.notifications.create(id, { type: 'basic', iconUrl: 'icons/icon-128.png', title, message });
  const SIGNIN = { 'auth-bbm': 'https://basketballmonster.com/Login.aspx', 'auth-yahoo': 'https://login.yahoo.com/?done=' + encodeURIComponent('https://basketball.fantasysports.yahoo.com/nba') };
  browser.notifications.onClicked.addListener(id => { if (SIGNIN[id]) browser.tabs.create({ url: SIGNIN[id] }); });
  // phone page (tools/phone/server.js on this PC): a copy without sign-in data every 5 minutes; nothing listening, nothing happens
  const toPhone = () => L.get(null).then(a => fetch('http://127.0.0.1:8770/store', { method: 'POST', body: JSON.stringify({ at: new Date().toISOString(),
    store: Object.fromEntries(Object.entries(a).filter(([k]) => !/auth|pass|token|secret|cookie|cred|^yapi/i.test(k))) }) })).then(r => r.json()).then(j => j && j.checks ? L.set({ pcchecks: j.checks }) : null).catch(() => {});
  // the PC's own daily checks (tools/checks.js, 16 Dec): one notification a day when one failed or none finished for a day and a half.
  // The first hour after Firefox opens is left alone, so a PC that was off can catch up first.
  const warnChecks = () => L.get(['pcchecks', 'pcchecksSaid']).then(st => { const c = st.pcchecks; if (!c || performance.now() < 3600e3) return; const day = new Date().toDateString(); if (st.pcchecksSaid === day) return;
    const late = Date.now() - (c.at || c.since || 0) > 36 * 3600e3; if (c.ok && !late) return; L.set({ pcchecksSaid: day });
    window.NOTIFY('pc-checks', late ? 'Sixth Man: the daily checks haven\'t run' : 'Sixth Man: a daily check failed', late ? 'No check has finished on this PC since ' + (c.at ? new Date(c.at).toLocaleDateString() : 'they were set up') + '. Restart the PC, or ask Claude to look.' : (c.failed || []).join(', ') + '. Ask Claude to look at the daily check.'); }).catch(() => {});
  // Trade Monster asks queued on the phone page: collected every 5 seconds from this PC's phone server, answered one at a time
  // (Analyze Trade on Basketball Monster, the same call the panel makes), the answer posted back. Nothing queued, nothing loaded.
  let asking = false;
  setInterval(async () => { if (asking || !window.SYNC || !window.SYNC.bbmAnalyze) return; asking = true;
    try { const list = await fetch('http://127.0.0.1:8770/asks').then(r => r.ok ? r.json() : []);
      for (const a of list) { let answer; try { answer = await window.SYNC.bbmAnalyze({ lid: a.lid, league: a.league }, a.them, a.give, a.get, a.drop, window.SYNC.RANGES.includes(a.pkey) ? a.pkey : null); } catch (e) { answer = { err: e.message || String(e) }; }
        await fetch('http://127.0.0.1:8770/answer', { method: 'POST', body: JSON.stringify({ id: a.id, answer }) }); }
    } catch (e) { /* no phone server running */ } finally { asking = false; } }, 5000);
  browser.alarms.onAlarm.addListener(a => { if (a.name === 'copilot-sync') { autoLu(); watch(); toPhone(); warnChecks(); remindOwnPick(); if (window.EVID) window.EVID.mirror().catch(() => {}); } if (a.name === 'copilot-news') autoLu().then(() => window.SYNC.newsCheck()).catch(e => console.error('co-pilot news', e)); });
  // Performance phase (owner, 9 Dec): once a week, Monday from 9 am New York time, a reminder to note your own pick before opening
  // Pickups (Season → Performance). One notification a week; nothing else happens.
  function remindOwnPick() { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    if (p.weekday !== 'Mon' || +p.hour < 9 || !window.NOTIFY) return; const d = p.year + '-' + p.month + '-' + p.day;
    browser.storage.local.get('perfRemind').then(st => { if (st.perfRemind === d) return; browser.storage.local.set({ perfRemind: d }); window.NOTIFY('perf-own-pick', 'Sixth Man: your own pick this week', 'Open Sixth Man on this computer: it asks for your pick before it shows its own.'); }).catch(() => {}); }
  browser.runtime.onStartup.addListener(() => setTimeout(() => run(false, { now: true }), 20e3));
  // if the add-on's storage was emptied, put back your leagues and settings from the safety copy and sync straight away
  if (window.KEEP) window.KEEP.restore().then(r => { if (r) setTimeout(() => run(false, { now: true }), 3000); else window.KEEP.backup(); });
  // you just opened a signed-in Yahoo or BBM page while a sign-in was needed: carry on now
  browser.storage.onChanged.addListener((ch, area) => { if (area !== 'local') return; if (ch.ymine && Object.keys(ch.ymine.newValue || {}).some(k => !(ch.ymine.oldValue || {})[k])) { run(false, { now: true }); return; } if (!(ch.ypage || ch.bbmSeen)) return;
    L.get('health').then(o => { const a = (o.health || {}).auth || {}; if ((ch.ypage && a.yahoo) || (ch.bbmSeen && a.bbm)) run(false, { now: true }); }); });
  // your Yahoo roster changed outside a sync (a trade, an add): sync at once, so swaps and free agents are asked again on the new one (10 Dec)
  browser.storage.onChanged.addListener((ch, area) => { if (area !== 'local' || !window.SYNC) return; const sg = v => v && v.rows ? window.SYNC.rosterSig(v.rows) : null;
    const ks = Object.keys(ch).filter(k => k.startsWith('yr:') && sg(ch[k].oldValue) && sg(ch[k].newValue) && sg(ch[k].oldValue) !== sg(ch[k].newValue)); if (!ks.length) return;
    L.get(['syncLock', 'bbmLeagues']).then(o => { if (!ks.some(k => window.SYNC.onBbm(ch[k].newValue.league, (o.bbmLeagues || {}).names))) return; /* a league Basketball Monster doesn't have (21 Dec) */ if (!(o.syncLock && Date.now() - o.syncLock.ts < 4 * 60e3)) run(false, { now: true }); }); });
  browser.runtime.onMessage.addListener(m => {
    if (!m) return;
    if (m.cmd === 'syncNow') return run(true).then(() => ({ ok: true }));
    if (m.cmd === 'syncDue') return run(false, { lightMin: 15, by: 'panel', now: !!m.now }).then(() => ({ ok: true }));
    if (m.cmd === 'update') return browser.runtime.requestUpdateCheck().then(r => r && r.status, () => null);
    // a roster move: Yahoo's review of it, then your Confirm on that review (ymove.js)
    if (m.cmd === 'moveReview') return window.YMOVE.review(m.move);
    if (m.cmd === 'moveConfirm') return window.YMOVE.confirm(m.id);
    if (m.cmd === 'bbmLogin') return window.SYNC.bbmLogin().then(r => r);
  });
})();
