// The add-on's panel on a phone: stands in for Firefox's browser.* API (as tools/test/render.js does). Storage is the PC's last copy;
// a sync request re-reads the PC's newest copy (the panel asks every 5 minutes and on "Sync"), and so does coming back to the page
// after a minute away (iOS keeps a home-screen page alive for days, so its copy went stale). Your own settings changed on the phone
// (sset:, the trade block and punts among them, and the league you're on) are kept on the phone and laid over every copy.
// Nothing is sent anywhere but this page's own server: requests to other sites fail straight away.
(() => {
  let S = null, at = 0; const clone = x => JSON.parse(JSON.stringify(x));
  const MINE = k => /^sset:/.test(k) || k === 'activeLeague', EDITS = 'sixthman-phone-edits';
  const edits = () => { try { return JSON.parse(localStorage.getItem(EDITS) || '{}'); } catch (e) { return {}; } };
  const keep = o => { try { const e = edits(); Object.entries(o).forEach(([k, v]) => { if (MINE(k)) e[k] = v; }); localStorage.setItem(EDITS, JSON.stringify(e)); } catch (e) {} };
  const load = () => S || (S = fetch('store.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('No copy from the PC yet'); return r.json(); })
    .then(j => { at = Date.now(); const st = j.store; Object.entries(edits()).forEach(([k, v]) => { if (v === null) delete st[k]; else st[k] = v; }); return st; })
    .catch(e => { S = null; document.getElementById('out').innerHTML = '<div class="card">' + e.message + '</div>'; return {}; }));
  const pick = (st, k) => k == null ? st : Object.fromEntries((Array.isArray(k) ? k : typeof k === 'string' ? [k] : Object.keys(k)).filter(x => x in st).map(x => [x, st[x]]));
  const nop = { addListener() {}, removeListener() {} };
  window.browser = {
    storage: { local: { get: async k => clone(pick(await load(), k)), set: async o => { keep(clone(o)); Object.assign(await load(), clone(o)); },
      remove: async k => { const s = await load(); [].concat(k).forEach(x => delete s[x]); keep(Object.fromEntries([].concat(k).map(x => [x, null]))); } }, onChanged: nop },
    runtime: { getManifest: () => ({ version: window.PHONE_V || '' }), sendMessage: async m => { if (m && /^sync/.test(m.cmd)) S = null; return { ok: true }; }, getURL: p => p, onMessage: nop },
    tabs: { create: async o => { if (o && o.url) window.open(o.url, '_blank'); return {}; }, query: async () => [], update: async () => ({}), remove: async () => {} },
    notifications: { create: async () => '' }, windows: { create: async () => ({}) }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && at && Date.now() - at > 60e3) { S = null; window.dispatchEvent(new Event('phone-refresh')); } });
  const f0 = window.fetch.bind(window);
  window.fetch = (u, o) => new URL(u instanceof Request ? u.url : u, location.href).origin === location.origin ? f0(u, o) : Promise.reject(new Error('phone copy: no network'));
})();
