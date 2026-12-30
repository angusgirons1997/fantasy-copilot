// Sixth Man Performance dashboard (Performance phase, owner 9 Dec): every league's full weekly report on one page, from the same report
// copy Season → Performance reads (perfui.js). Opens in Firefox on the PC and on the phone server (/perf.html). Display only.
(function () {
  const $ = id => document.getElementById(id); let lid = null, rep = null;
  const draw = () => { if (!rep) { $('out').innerHTML = window.PERFUI.html(null, null, { full: true, page: true }); return; }
    lid = lid || (rep.leagues[0] || {}).lid; $('lgs').innerHTML = rep.leagues.map(L => `<button type="button" class="x-sg" data-l="${L.lid}" aria-pressed="${String(L.lid) === String(lid)}">${String(L.name).replace(/[&<>"]/g, '')}</button>`).join('');
    $('out').innerHTML = window.PERFUI.html(rep, lid, { full: true, page: true });
    document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { lid = b.dataset.l; draw(); }); };
  $('dl').onclick = () => { if (!rep) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' }));
    a.download = 'sixthman-performance-' + rep.asOf + '-v' + (rep.version || 1) + '.json'; document.body.appendChild(a); a.click(); a.remove(); };
  browser.storage.local.get('perfrep').then(st => { rep = st.perfrep || null; draw(); });
  browser.storage.onChanged && browser.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.perfrep) { rep = ch.perfrep.newValue; draw(); } });
})();
