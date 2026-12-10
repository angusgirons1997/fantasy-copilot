// Desktop: light or dark before the page draws. Follows Firefox's setting until you pick one with the moon/sun button (kept here).
(function () { const get = () => { try { return localStorage.getItem('deskTheme'); } catch (e) { return null; } };
  const pick = () => get() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const apply = () => document.documentElement.classList.toggle('dark', pick() === 'dark');
  const set = t => { try { t === 'auto' ? localStorage.removeItem('deskTheme') : localStorage.setItem('deskTheme', t); } catch (e) {} apply(); };
  apply(); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); window.DESKTHEME = { pick, apply, set, mode: () => get() || 'auto' }; })();
