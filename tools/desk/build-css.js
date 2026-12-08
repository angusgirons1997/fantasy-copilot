/* eslint-env node */
// Builds firefox/desk-tw.css: the CSS for every Tailwind class the desktop dashboard uses, made by Tailwind itself (the same
// CDN build and settings as the owner's Stitch export, tools/desk/tw-config.js), so the add-on never loads anything from the web.
// Run after changing classes in firefox/desk.js or desk.html:  node tools/desk/build-css.js
// Needs Microsoft Edge and an internet connection (for Tailwind's CDN build, on this PC only).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), FF = path.join(ROOT, 'firefox');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const PORT = 9341, sleep = ms => new Promise(z => setTimeout(z, ms));
// every word in the desktop's markup and scripts that could be a class; words that aren't classes make no CSS
const src = ['desk.js', 'desk.html'].map(f => fs.readFileSync(path.join(FF, f), 'utf8')).join('\n');
const toks = new Set(); for (const m of src.matchAll(/class(?:Name)?=\\?["'`]([^"'`]*)["'`]/g)) m[1].split(/\s+/).forEach(t => { t = t.split('${')[0].split('}').pop(); if (t) toks.add(t); }); // a class glued to ${…} still counts
for (const m of src.matchAll(/['"`]([^'"`\n]{2,600})['"`]/g)) m[1].split(/\s+/).forEach(t => { if (/^[!-]?[a-z][\w:\-\[\]\/.%#(),'&>~+=]*$/i.test(t) && /[-:\[]/.test(t)) toks.add(t); });
const cfg = fs.readFileSync(path.join(__dirname, 'tw-config.js'), 'utf8');
const page = `<!DOCTYPE html><html class="dark"><head><script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script><script>${cfg}</script></head>
<body><div class="${[...toks].join(' ').replace(/"/g, '&quot;')}"></div></body></html>`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-css-')); const file = path.join(tmp, 'p.html'); fs.writeFileSync(file, page);
(async () => {
  const ed = spawn(EDGE, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + path.join(tmp, 'prof'), 'about:blank'], { stdio: 'ignore' });
  let ver; for (let i = 0; i < 40 && !ver; i++) { await sleep(250); ver = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r => r.json()).catch(() => null); }
  const t = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(z => ws.onopen = z);
  let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { wait[d.id](d); delete wait[d.id]; } };
  const cmd = (method, params) => new Promise(z => { const i = ++id; wait[i] = z; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  await cmd('Page.enable'); await cmd('Page.navigate', { url: 'file:///' + file.replace(/\\/g, '/') }); await sleep(4000);
  const r = await cmd('Runtime.evaluate', { expression: "[...document.querySelectorAll('style')].map(s => s.textContent).join('\\n')", returnByValue: true });
  ws.close(); ed.kill(); const css = r.result.result.value || '';
  if (css.length < 5000) throw new Error('Tailwind made almost no CSS (' + css.length + ' bytes): no internet?');
  fs.writeFileSync(path.join(FF, 'desk-tw.css'), '/* Made by tools/desk/build-css.js from the Stitch Tailwind settings: do not edit by hand. */\n' + css);
  console.log('desk-tw.css:', css.length, 'bytes from', toks.size, 'words');
})().catch(e => { console.error(e); process.exit(1); });
