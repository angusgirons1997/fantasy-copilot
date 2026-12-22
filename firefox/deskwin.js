// The Sixth Man desktop window (owner, 22 Dec 2026): a normal Firefox window, so Windows can maximise it, snap it and show its snap layouts (a
// Firefox pop-up window has its maximise button switched off). Runs in the background (opening it) and in desk.html (its place and its links).
// Its place on screen is kept in `deskpos` on this computer: the first time it is the left half of the screen it opens on.
(function (root) {
  const B = root.browser, OK = 16; // Windows counts a window's invisible edge, so a snapped window reads up to 8 pixels past the screen (16 on a scaled one)
  // the rectangle moved and shrunk so all of it is on the screen, or null when it already is
  function fit(r, s) { if (r.left >= s.left - OK && r.top >= s.top - OK && r.left + r.width <= s.left + s.width + OK && r.top + r.height <= s.top + s.height + OK) return null;
    const width = Math.min(r.width, s.width), height = Math.min(r.height, s.height); const at = (v, a, room) => Math.round(Math.min(Math.max(v, a), a + room));
    return { left: at(r.left, s.left, s.width - width), top: at(r.top, s.top, s.height - height), width: Math.round(width), height: Math.round(height) }; }
  const half = s => ({ left: s.left, top: s.top, width: Math.round(s.width / 2), height: s.height });
  const good = p => !!p && [p.left, p.top, p.width, p.height].every(Number.isFinite) && p.width >= 300 && p.height >= 300;
  // how to open it: where it was left. Firefox counts a window's place in units of the screen it is on, so with screens scaled differently
  // (100% and 150%) `scale` turns them into real pixels and back. A maximised one opens smaller on the same screen first, then is maximised there
  const base = p => p.state === 'maximized' ? { left: p.left + 60, top: p.top + 60, width: Math.round(p.width * 0.7), height: Math.round(p.height * 0.7) } : { left: p.left, top: p.top, width: p.width, height: p.height };
  function opening(p, here) { if (!good(p)) return {}; const k = (p.scale || 1) / (here || 1), r = base(p); return { left: Math.round(r.left * k), top: Math.round(r.top * k), width: Math.round(r.width * k), height: Math.round(r.height * k) }; }
  // the window it is in now, or null (a restarted Firefox can bring it back by itself, so it's looked for, not remembered)
  async function find() { for (const v of (B.extension && B.extension.getViews ? B.extension.getViews({ type: 'tab' }) : [])) { try { if (!/\/desk\.html$/.test(v.location.pathname)) continue; const t = await v.browser.tabs.getCurrent(); if (t) return t; } catch (e) { /* closing */ } } return null; }
  let opening1 = null;
  const open = () => opening1 || (opening1 = (async () => { const t = await find();
    if (t) { await B.tabs.update(t.id, { active: true }); const w = await B.windows.get(t.windowId); await B.windows.update(t.windowId, w.state === 'minimized' ? { state: 'normal', focused: true } : { focused: true }); return; }
    const p = (await B.storage.local.get('deskpos')).deskpos; const url = B.runtime.getURL('desk.html'); try { await B.windows.create(Object.assign({ url }, opening(p, root.devicePixelRatio))); } catch (e) { await B.windows.create({ url }); } // the page itself settles the place
  })().finally(() => { opening1 = null; }));
  // a Firefox window for Yahoo pages: another one when there is one, else Sixth Man's own (null = no normal window at all)
  async function other() { const ws = (await B.windows.getAll({ windowTypes: ['normal'] })).filter(w => !w.incognito); const me = await find(); const no = ws.filter(w => !me || w.id !== me.windowId);
    return no.find(w => w.focused) || no.find(w => w.state !== 'minimized') || no[0] || ws[0] || null; }
  // a link out of Sixth Man: beside it, never on top of it
  async function out(url) { const me = await B.windows.getCurrent(), w = await other(); if (!w || w.id === me.id) return B.windows.create({ url }); await B.tabs.create({ url, windowId: w.id, active: true }); return B.windows.update(w.id, w.state === 'minimized' ? { state: 'normal', focused: true } : { focused: true }); }
  // an update restarts the add-on and closes its pages: the window comes back by itself when it was open a moment before
  const BEAT = 'deskOpenAt'; function wasOpen(now) { try { return now - Number(localStorage.getItem(BEAT) || 0) < 60e3; } catch (e) { return false; } }
  if (B && B.runtime && B.runtime.onInstalled && !(typeof document !== 'undefined' && document.body && document.body.classList.contains('desk'))) B.runtime.onInstalled.addListener(d => { if (d.reason === 'update' && wasOpen(Date.now())) open().catch(e => console.error('Sixth Man window', e)); });
  root.DESKWIN = { fit, half, opening, find, open, other, out };
  if (typeof document === 'undefined' || !document.body || !document.body.classList.contains('desk') || !B || !B.windows || !B.windows.getCurrent || !B.windows.update) return;
  // ---- in desk.html ----
  const screenNow = () => ({ left: screen.availLeft, top: screen.availTop, width: screen.availWidth, height: screen.availHeight });
  const scaleNow = async () => { let z = 1; try { z = await B.tabs.getZoom(); } catch (e) { /* 100% */ } return Math.round(root.devicePixelRatio / z * 1000) / 1000; };
  const near = (a, b) => ['left', 'top', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) <= 2), nap = ms => new Promise(r => setTimeout(r, ms));
  let last = '', busy = false;
  async function keep() { try { localStorage.setItem(BEAT, String(Date.now())); } catch (e) { /* private window */ } if (busy) return; const w = await B.windows.getCurrent(); if (w.type !== 'normal' || (w.state !== 'normal' && w.state !== 'maximized')) return; // minimised or full screen: the place before it stands
    const p = { left: w.left, top: w.top, width: w.width, height: w.height, state: w.state, scale: await scaleNow() }, j = JSON.stringify(p); if (j !== last) { last = j; await B.storage.local.set({ deskpos: p }); } }
  // once, as the page opens: the place it was left (over to the right screen first, then its size there), all of it on the screen
  async function settle() { const p = (await B.storage.local.get('deskpos')).deskpos; let w = await B.windows.getCurrent(); if (w.type !== 'normal' || w.state !== 'normal') return;
    if (!good(p)) { await B.windows.update(w.id, half(screenNow())); return; }
    const to = base(p); if ((p.scale || 1) !== await scaleNow() || !near(w, to)) { const o = opening(p, await scaleNow()); await B.windows.update(w.id, { left: o.left, top: o.top }); await nap(250); w = await B.windows.update(w.id, to); await nap(100); w = await B.windows.getCurrent(); }
    const r = fit(w, screenNow()); if (r) await B.windows.update(w.id, r); if (p.state === 'maximized') await B.windows.update(w.id, { state: 'maximized' }); }
  (async () => { busy = true; try { await settle(); } catch (e) { console.error('window place', e); } finally { busy = false; }
    setInterval(() => keep().catch(() => {}), 3000); })(); // moving a window tells the page nothing, so its place is looked at
  root.addEventListener('click', e => { if (e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return; const a = e.target.closest && e.target.closest('a[target="_blank"][href^="http"]'); if (!a) return;
    e.preventDefault(); out(a.href).catch(() => root.open(a.href, '_blank')); });
})(typeof window !== 'undefined' ? window : globalThis);
