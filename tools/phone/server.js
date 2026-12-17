// Phone page: serves the add-on's own panel, read-only, from the PC's last synced copy, so a phone can open it through Tailscale.
// The add-on (bg.js) posts its storage here every 5 minutes, without sign-in data. Listens on this PC only (127.0.0.1); the phone
// reaches it through `tailscale serve --bg 8770`, which only your own Tailscale devices can open. The copy is kept outside the repo.
// node tools/phone/server.js   (started at login by the Startup folder entry; see CLAUDE.md "Phone page")
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const CHECKS = require('../checks.js');
const PORT = 8770, FF = path.join(__dirname, '..', '..', 'firefox'), SHIM = path.join(__dirname, 'shim.js');
const DIR = path.join(process.env.LOCALAPPDATA || require('os').homedir(), 'fantasy-copilot'), STORE = path.join(DIR, 'phone-store.json');
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', mp3: 'audio/mpeg' };
const SECRET = /auth|pass|token|secret|cookie|cred|^yapi/i; // same rule as the panel's test-data download
// the evidence archive's PC copy (Performance phase): private, outside the repo, read only by the add-on and the offline report
const EVF = path.join(DIR, 'evidence', 'evidence.jsonl'); let EVSEEN = null;
const evIds = () => { if (EVSEEN) return EVSEEN; EVSEEN = new Set(); try { fs.readFileSync(EVF, 'utf8').split('\n').forEach(l => { if (!l) return; try { EVSEEN.add(JSON.parse(l).e.recordId); } catch (e) {} }); } catch (e) {} return EVSEEN; };

// Trade Monster asks from the phone (owner, 30 Nov): the phone queues one exact deal here, the add-on in Firefox on this PC picks it up
// (it alone can open Basketball Monster), asks Analyze Trade and posts the answer back. Kept in memory, an hour at most.
// polled: when Firefox last collected asks (it does every 5 s while open, from 8.9.0)
const ASKS = new Map(); let polled = 0; const ID = /^\d{1,9}$/;
// same site only (the phone page itself, directly or through tailscale serve), so no other web page can queue an ask
const sameSite = q => { const o = q.headers.origin; if (!o) return false; try { const h = new URL(o).host; return [q.headers.host, q.headers['x-forwarded-host']].includes(h); } catch (e) { return false; } };
const fromAddon = q => /^moz-extension:\/\//.test(q.headers.origin || '');
function readJson(q, done) { const parts = []; let n = 0; q.on('data', c => { n += c.length; if (n < 2e7) parts.push(c); }); q.on('end', () => { try { done(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { done(null); } }); }
function validAsk(j) { return !!j && typeof j.lid === 'string' && j.lid.length < 20 && typeof j.league === 'string' && j.league.length < 120 && typeof j.them === 'string' && j.them.length < 120 &&
  [j.give, j.get].every(a => Array.isArray(a) && a.length >= 1 && a.length <= 3 && a.every(x => ID.test(x))) && (j.drop == null || ID.test(j.drop)) && (j.pkey == null || ['7', '14', '21', 'po'].includes(j.pkey)); }
function handle(q, r) {
  // the add-on has no host permission for this server, so Firefox lets it read a reply only when the reply allows its origin
  const send = (code, body, type) => { r.writeHead(code, Object.assign({ 'content-type': type || 'text/plain', 'cache-control': 'no-store' }, fromAddon(q) ? { 'access-control-allow-origin': q.headers.origin } : {})); r.end(body); };
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && url === '/store') {
    // only the add-on may write: web pages always send an http(s) Origin on a POST, the add-on's background sends moz-extension://
    if (!/^moz-extension:\/\//.test(q.headers.origin || '')) return send(403, 'no');
    const parts = []; q.on('data', c => parts.push(c)); q.on('end', () => {
      try { const j = JSON.parse(Buffer.concat(parts).toString('utf8')); if (!j || typeof j.store !== 'object') throw new Error('no store');
        Object.keys(j.store).forEach(k => { if (SECRET.test(k)) delete j.store[k]; });
        fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STORE + '.tmp', JSON.stringify(j)); fs.renameSync(STORE + '.tmp', STORE); send(200, JSON.stringify({ ok: true, checks: CHECKS.summary(CHECKS.status()) }), TYPE.json); // the add-on warns when a check failed or never ran
      } catch (e) { send(400, 'bad copy'); } });
    return;
  }
  // Performance phase: the evidence archive's private copy on this PC (add-on only, both ways), one revision per line, appended and
  // never rewritten; a revision already in the file is skipped. Never served to the phone or any web page.
  if (url === '/evidence' || url === '/evidence.jsonl') {
    if (!fromAddon(q)) return send(403, 'no');
    if (q.method === 'GET' && url === '/evidence.jsonl') return fs.readFile(EVF, (e, d) => e ? send(404, 'No evidence copy yet') : send(200, d, 'application/x-ndjson'));
    if (q.method !== 'POST' || url !== '/evidence') return send(405, 'no');
    return readJson(q, j => { if (!j || !Array.isArray(j.revs)) return send(400, 'bad evidence');
      try { const have = evIds(); const lines = [];
        j.revs.forEach(x => { if (!x || typeof x.type !== 'string' || SECRET.test(x.type) || !x.e || typeof x.e.recordId !== 'string' || have.has(x.e.recordId)) return; have.add(x.e.recordId); lines.push(JSON.stringify(x)); });
        fs.mkdirSync(path.dirname(EVF), { recursive: true }); if (lines.length) fs.appendFileSync(EVF, lines.join('\n') + '\n'); send(200, JSON.stringify({ ok: true, added: lines.length }), TYPE.json);
      } catch (e) { send(500, 'could not write the evidence copy'); } });
  }
  const now = Date.now(); for (const [k, v] of ASKS) if (now - v.ts > 3600e3) ASKS.delete(k);
  if (q.method === 'POST' && url === '/ask') {
    if (!sameSite(q)) return send(403, 'no');
    return readJson(q, j => { if (!validAsk(j)) return send(400, 'bad ask'); if (now - polled > 30e3) return send(503, 'Firefox on the PC is not collecting asks'); if ([...ASKS.values()].filter(v => !v.answer).length >= 10) return send(429, 'busy');
      const id = now.toString(36) + Math.random().toString(36).slice(2, 8);
      ASKS.set(id, { ts: now, ask: { lid: j.lid, league: j.league, them: j.them, give: j.give, get: j.get, drop: j.drop || null, pkey: j.pkey || null }, answer: null });
      send(200, JSON.stringify({ id }), TYPE.json); });
  }
  if (q.method === 'POST' && url === '/answer') { // the add-on only
    if (!fromAddon(q)) return send(403, 'no');
    return readJson(q, j => { const a = j && ASKS.get(j.id); if (!a || !j.answer || typeof j.answer !== 'object') return send(400, 'bad answer'); a.answer = j.answer; send(200, 'ok'); });
  }
  if (q.method !== 'GET') return send(405, 'no');
  // the add-on collects new asks (each handed out once; a Firefox restart mid-ask leaves it unanswered, and the phone says so after 2 minutes)
  if (url === '/asks') { if (!fromAddon(q)) return send(403, 'no'); polled = now; const out = [...ASKS].filter(([, v]) => !v.answer && !v.taken).map(([id, v]) => { v.taken = now; return { id, ...v.ask }; }); return send(200, JSON.stringify(out), TYPE.json); }
  if (url === '/ask') { const a = ASKS.get(new URLSearchParams(q.url.split('?')[1] || '').get('id')); return a ? send(200, JSON.stringify({ answer: a.answer, taken: !!a.taken }), TYPE.json) : send(404, 'unknown ask'); }
  if (url === '/store.json') return fs.readFile(STORE, (e, d) => e ? send(404, 'No copy yet: open Firefox on the PC with the co-pilot installed') : send(200, d, TYPE.json));
  if (url === '/phone-shim.js') return fs.readFile(SHIM, (e, d) => e ? send(500, 'shim missing') : send(200, d, TYPE.js));
  // the home-screen icons live beside this file; the phone opens on the Sixth Man landing page, as Firefox does
  if (url === '/apple-touch-icon.png' || url === '/icon-512.png') return fs.readFile(path.join(__dirname, url.slice(1)), (e, d) => e ? send(404, 'not found') : send(200, d, TYPE.png));
  const f = path.join(FF, url === '/' ? 'home.html' : url);
  if (!f.startsWith(FF + path.sep)) return send(404, 'not found');
  const ext = f.split('.').pop();
  fs.readFile(f, (e, d) => {
    if (e || !TYPE[ext]) return send(404, 'not found');
    if (ext !== 'html') return send(200, d, TYPE[ext]);
    const v = (() => { try { return JSON.parse(fs.readFileSync(path.join(FF, 'manifest.json'), 'utf8')).version; } catch (x) { return ''; } })();
    // the shim goes in before the add-on's first script; the icon is for "Add to Home Screen"
    send(200, String(d).replace('<script', `<script>window.PHONE_V=${JSON.stringify(v)}</script><script src="phone-shim.js"></script><script`)
      .replace('</head>', '<link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png"><meta name="theme-color" content="#0E1A2B"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Sixth Man"></head>'), TYPE.html);
  });
}

// Firefox has to stay open for the add-on to sync. If it isn't running on two checks in a row (2.5 minutes apart, so a Firefox
// restart for an update isn't caught), open it minimised. To pause this, create an empty file named "no-firefox" in DIR.
function keepFirefox() {
  const { execFile, spawn } = require('child_process'); const FX = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe'; let missed = 0;
  setInterval(() => execFile('tasklist', ['/FI', 'IMAGENAME eq firefox.exe', '/NH'], (e, out) => {
    if (e || fs.existsSync(path.join(DIR, 'no-firefox')) || !fs.existsSync(FX)) return;
    missed = /firefox\.exe/i.test(out) ? 0 : missed + 1;
    if (missed >= 2) { missed = 0; spawn('powershell', ['-NoProfile', '-Command', `Start-Process -FilePath '${FX}' -WindowStyle Minimized`], { stdio: 'ignore', windowsHide: true }).unref(); } // not detached: that stops Start-Process opening anything
  }), 150e3);
}

// the daily checks (tools/checks.js), from 7 am whenever the PC is on; in a separate process so the phone page never waits
function dailyChecks() { const { spawn } = require('child_process'); let busy = false; const go = () => { if (busy || !CHECKS.due(Date.now(), CHECKS.status())) return; busy = true;
    const p = spawn(process.execPath, [path.join(__dirname, '..', 'checks.js')], { stdio: 'ignore', windowsHide: true }); p.on('error', () => { busy = false; }); p.on('exit', () => { busy = false; }); }; setTimeout(go, 5 * 60e3); setInterval(go, 10 * 60e3); }

if (require.main === module) { http.createServer(handle).listen(PORT, '127.0.0.1', () => console.log('phone page on http://127.0.0.1:' + PORT)); dailyChecks(); if (process.platform === 'win32') keepFirefox(); }
module.exports = { handle, PORT, STORE };
