// Desktop: light or dark before the page draws. Follows Firefox's setting unless you pick one in Settings → Display (kept here).
// deskTheme2: a choice left behind by the old moon/sun button (deskTheme) no longer counts (owner, 2 Jan).
(function () { const get = () => { try { return localStorage.getItem('deskTheme2'); } catch (e) { return null; } };
  const pick = () => get() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const apply = () => document.documentElement.classList.toggle('dark', pick() === 'dark');
  const set = t => { try { t === 'auto' ? localStorage.removeItem('deskTheme2') : localStorage.setItem('deskTheme2', t); } catch (e) {} apply(); };
  apply(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); window.DESKTHEME = { pick, apply, set, mode: () => get() || 'auto' }; })();
