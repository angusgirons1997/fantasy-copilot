// "Test in Trade Monster" (owner, 17 Dec): the desktop's Offers tab leaves one deal in storage (tmopen) and opens Trade Monster; this fills it
// in on the real page, in the sync's own order (league, Rest of Season, the other team, the players, Analyze Trade), one step per page load.
// Only for a deal you clicked in the last 10 minutes, once. It never touches any other setting.
if (!globalThis.browser && globalThis.chrome) globalThis.browser = chrome;
(async function () {
  if (!/trademonster\.aspx/i.test(location.pathname)) return;
  const job = (await browser.storage.local.get('tmopen')).tmopen; if (!job) return;
  const clear = () => browser.storage.local.remove('tmopen');
  if (Date.now() - job.ts > 10 * 60e3) return clear();
  const menu = document.querySelector('select[name="pageTitleRowLeague"]'); if (!menu) return; // signed out: carries on once you're in
  const sq = s => String(s || '').replace(/\s+/g, ' ').trim(), team = s => sq(s).replace(/\s*\(\d+\)$/, ''), lgn = s => sq(s).replace(/\s*\((Yahoo|ESPN|Fantrax|Sleeper)!?\)$/i, '');
  const stop = async why => { await clear(); const b = document.createElement('div'); b.id = 'sixthman-note'; b.setAttribute('role', 'status'); b.textContent = 'Sixth Man couldn’t set up this trade: ' + why;
    b.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#080E18;color:#F5F1EA;border:1px solid #F26414;border-radius:10px;padding:12px 18px;font:600 14px sans-serif'; document.body.append(b); };
  const form = menu.form; if (!form) return stop('the page looks different.');
  // a step that didn't take is never repeated forever
  job.n = (job.n || 0) + 1; if (job.n > 5) return stop('the page didn’t keep the choices.'); await browser.storage.local.set({ tmopen: job });
  const post = target => { let h = form.querySelector('input[name="__EVENTTARGET"]'); if (!h) { h = document.createElement('input'); h.type = 'hidden'; h.name = '__EVENTTARGET'; form.append(h); } h.value = target; HTMLFormElement.prototype.submit.call(form); };
  const pick = (s, test) => { const o = [...s.options].find(test); if (o) s.value = o.value; return !!o; };

  const want = [...menu.options].find(o => lgn(o.textContent) === lgn(job.league)); if (!want) return stop('Basketball Monster has no league called “' + job.league + '”.');
  if (menu.value !== want.value) { menu.value = want.value; return post('pageTitleRowLeague'); }
  const ros = [...document.querySelectorAll('input[type=checkbox]')].find(el => { const l = el.labels && el.labels[0]; return /^\s*Rest of Season\s*$/i.test((l && l.textContent) || (el.nextSibling || {}).textContent || ''); });
  if (ros && !ros.checked) { ros.checked = true; return post(ros.name); }
  const dd2 = document.querySelector('select[name="DD2"]'); if (!dd2) return stop('the page looks different.');
  const cur = dd2.options[dd2.selectedIndex]; if (!cur || team(cur.textContent) !== team(job.them)) { if (!pick(dd2, o => team(o.textContent) === team(job.them))) return stop('it has no team called “' + job.them + '”.'); return post('DD2'); }
  for (const [side, ids] of [['DD1', job.give], ['DD2', job.get]]) for (const p of ids) { const s = document.querySelector('select[name="' + side + p.id + '"]');
    if (!s || !pick(s, o => o.value === 'Trade')) return stop(p.n + ' isn’t on the roster Basketball Monster has for ' + (side === 'DD1' ? 'you' : job.them) + '.'); }
  const go = form.querySelector('[name="AnalyzeChangesButton"]'); if (!go) return stop('the Analyze Trade button wasn’t found. The players are ticked.');
  await clear(); go.click();
})().catch(e => console.error('Sixth Man: Trade Monster', e));
