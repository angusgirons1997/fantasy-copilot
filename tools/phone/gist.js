// The iPhone widget's scores without Tailscale (owner, 18 Dec 2026): each time Firefox sends its copy here (every 5 minutes), the
// matchup feed (widget.js) goes to one secret GitHub gist, only when the scores changed. The widget reads the gist's raw file.
// The owner's GitHub key (a fine-grained token with Gists read and write, nothing else) is entered on http://127.0.0.1:8770/widget-setup
// and kept only in gist.json beside the phone copy, outside the repo. It is sent only to api.github.com. Or, with no key, the PC's own
// GitHub CLI sign-in (`gh api`, set up by the owner; Sixth Man never sees that token): "Use this PC's GitHub sign-in" on the same page.
'use strict';
const fs = require('fs'), path = require('path');
const { feed } = require('./widget.js');
const API = 'https://api.github.com';
// the same request through the GitHub CLI: `gh api` adds the PC's sign-in itself
const ghNet = (url, o) => new Promise(res => {
  const fail = message => res({ ok: false, status: 0, json: async () => ({ message }) });
  let p; try { p = require('child_process').spawn('gh', ['api', '-X', o.method, url.replace(API, ''), '--input', '-'], { windowsHide: true }); } catch (e) { return fail('GitHub CLI not found'); }
  let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('error', () => fail('GitHub CLI not found'));
  p.on('close', code => { let j; try { j = JSON.parse(out); } catch (e) { j = { message: out.trim().slice(0, 200) }; }
    res({ ok: code === 0, status: code === 0 ? 200 : /HTTP 404/.test(out) ? 404 : /HTTP (\d{3})/.test(out) ? +RegExp.$1 : 1, json: async () => j }); });
  p.stdin.end(o.body);
});

function make(dir, net = fetch, gh = ghNet) {
  const CFG = path.join(dir, 'gist.json');
  const read = () => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { return {}; } };
  const save = c => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(CFG + '.tmp', JSON.stringify(c)); fs.renameSync(CFG + '.tmp', CFG); };
  let busy = null;
  // what changes for the widget: the scores and totals, not the time of the copy
  const sig = f => JSON.stringify(f.leagues);
  async function push(copy, force) {
    const c = read(); if (!(c.token || c.gh) || !copy) return { skipped: 'no key' };
    const send = c.token ? net : gh;
    const f = feed(copy), s = sig(f);
    if (!force && c.id && c.sig === s) return { skipped: 'same' };
    const body = JSON.stringify(f);
    const head = c.token && { authorization: 'Bearer ' + c.token, accept: 'application/vnd.github+json', 'user-agent': 'sixth-man', 'content-type': 'application/json' };
    const files = { 'scores.json': { content: body } };
    try {
      const r = c.id ? await send(API + '/gists/' + c.id, { method: 'PATCH', headers: head, body: JSON.stringify({ files }) })
        : await send(API + '/gists', { method: 'POST', headers: head, body: JSON.stringify({ description: 'Sixth Man matchup tally', public: false, files }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404 && c.id) { const n = read(); delete n.id; delete n.user; delete n.url; save(n); }
      if (!r.ok) throw new Error('GitHub said ' + r.status + (j.message ? ': ' + j.message : ''));
      const n = read(); // the key can change while we wait
      if (n.token !== c.token || n.gh !== c.gh) return { skipped: 'key changed' };
      if (!n.id) { n.id = j.id; n.user = j.owner && j.owner.login; }
      n.url = 'https://gist.githubusercontent.com/' + n.user + '/' + n.id + '/raw/scores.json';
      Object.assign(n, { sig: s, at: new Date().toISOString(), err: null }); save(n); return { ok: true, url: n.url };
    } catch (e) { const n = read(); if (n.token === c.token && n.gh === c.gh) { n.err = String(e.message || e).slice(0, 200); n.errAt = new Date().toISOString(); save(n); } return { err: n.err }; }
  }
  // one push at a time; a copy that comes in meanwhile waits for the next one
  const run = (copy, force) => busy || (busy = push(copy, force).finally(() => { busy = null; }));
  // a new key keeps the same gist (the widget's address stays); no key = stop sending, the gist stays as it was
  const setKey = token => { const c = read(); if (token === c.token) return; save({ token: token || undefined, id: c.id, user: c.user, url: c.url }); };
  const setGh = on => { const c = read(); save({ gh: on || undefined, id: c.id, user: c.user, url: c.url }); };
  const status = () => { const c = read(); return { on: !!(c.token || c.gh), how: c.token ? 'key' : c.gh ? 'cli' : null, url: c.url || null, at: c.at || null, err: c.err || null, errAt: c.errAt || null }; };
  return { push: run, setKey, setGh, status };
}
module.exports = { make };
