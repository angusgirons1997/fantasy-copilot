// Phone page server (tools/phone/server.js): only the add-on can write, sign-in keys are dropped, files outside firefox/ are refused,
// and pages get the shim. Runs against a throwaway copy location.
'use strict';
const assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-')); process.env.SIXTHMAN_CHECKS = path.join(process.env.LOCALAPPDATA, 'checks');
const { handle, STORE } = require('../phone/server.js');
const srv = http.createServer(handle).listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const req = (p, o) => new Promise((ok, no) => { const q = http.request(base + p, o || {}, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok({ code: r.statusCode, body: b })); }); q.on('error', no); q.end(o && o.body); });
  const body = JSON.stringify({ at: 'x', store: { activeLeague: 'A', bbmAuth: { pass: 'p' }, yapiToken: 't' } });
  try {
    assert.strictEqual((await req('/store', { method: 'POST', headers: { origin: 'https://evil.example' }, body })).code, 403, 'web pages cannot write');
    assert.strictEqual((await req('/store.json')).code, 404, 'no copy yet');
    assert.strictEqual((await req('/store', { method: 'POST', headers: { origin: 'moz-extension://abc' }, body })).code, 200, 'the add-on can write');
    // the daily checks (tools/checks.js, 16 Dec): due once a day from 7 am, an hour after a run that died; their result rides back on the copy
    const C = require('../checks.js'); const at = h => new Date(2026, 11, 16, h, 5).getTime(); assert.strictEqual(C.due(at(6), null), false); assert.strictEqual(C.due(at(7), null), true);
    assert.strictEqual(C.due(at(9), { started: at(7), finished: at(8) }), false, 'done today'); assert.strictEqual(C.due(at(7) + 1800e3, { started: at(7), finished: at(8) - 864e5 }), false, 'still running'); assert.strictEqual(C.due(at(9), { started: at(7), finished: at(8) - 864e5 }), true, 'died: tried again');
    fs.mkdirSync(process.env.SIXTHMAN_CHECKS, { recursive: true }); fs.writeFileSync(path.join(process.env.SIXTHMAN_CHECKS, 'latest.json'), JSON.stringify({ since: 1, started: 5, finished: 9, ok: false, checks: [{ name: 'The test suite', ok: false, out: 'private' }, { name: 'B', ok: true }] }));
    assert.deepStrictEqual(JSON.parse((await req('/store', { method: 'POST', headers: { origin: 'moz-extension://abc' }, body })).body).checks, { at: 9, since: 1, ok: false, failed: ['The test suite'] }, 'the add-on is told which check failed');
    const st = JSON.parse((await req('/store.json')).body).store;
    assert.deepStrictEqual(Object.keys(st), ['activeLeague'], 'sign-in keys dropped');
    const page = (await req('/season.html')).body; assert(/phone-shim\.js[\s\S]*data\.js/.test(page), 'shim before the add-on scripts');
    const home = (await req('/')).body; assert(/phone-shim\.js[\s\S]*home\.js/.test(home) && /Sixth Man/.test(home) && /#0E1A2B/.test(home), 'opens on the Sixth Man landing page, navy for Safari');
    assert.strictEqual((await req('/apple-touch-icon.png')).code, 200, 'the home-screen icon');
    assert.strictEqual((await req('/sounds/whistle.mp3')).code, 200, 'the landing whistle');
    assert.strictEqual((await req('/..%2Fmanifest.json')).code, 404, 'nothing outside firefox/');
    assert.strictEqual((await req('/%2E%2E/tools/phone/server.js')).code, 404, 'nothing outside firefox/');
    assert.strictEqual((await req('/theme.css')).code, 200);
    // Trade Monster asks from the phone: same site only, checked ids, the add-on alone collects and answers
    const ask = JSON.stringify({ lid: '1', league: 'A', them: 'B', give: ['5'], get: ['6', '7'], drop: '8' }), host = new URL(base).host;
    assert.strictEqual((await req('/ask', { method: 'POST', headers: { origin: 'https://evil.example' }, body: ask })).code, 403, 'other sites cannot queue');
    assert.strictEqual((await req('/ask', { method: 'POST', headers: { origin: base }, body: JSON.stringify({ lid: '1', league: 'A', them: 'B', give: ['x'], get: ['6'] }) })).code, 400, 'ids checked');
    assert.strictEqual((await req('/ask', { method: 'POST', headers: { origin: base }, body: ask })).code, 503, 'says at once when Firefox is not collecting');
    const first = await new Promise(ok => http.get(base + '/asks', { headers: { origin: 'moz-extension://abc' } }, r => { r.resume(); ok(r.headers); }));
    assert.strictEqual(first['access-control-allow-origin'], 'moz-extension://abc', 'the add-on may read the reply (it has no host permission here)');
    const { id } = JSON.parse((await req('/ask', { method: 'POST', headers: { origin: 'http://' + host }, body: ask })).body);
    assert.strictEqual((await req('/asks', { headers: { origin: base } })).code, 403, 'only the add-on collects');
    const got = JSON.parse((await req('/asks', { headers: { origin: 'moz-extension://abc' } })).body); assert.deepStrictEqual(got.map(a => [a.id, a.drop]), [[id, '8']]);
    assert.strictEqual(JSON.parse((await req('/asks', { headers: { origin: 'moz-extension://abc' } })).body).length, 0, 'handed out once');
    assert.strictEqual((await req('/answer', { method: 'POST', headers: { origin: base }, body: JSON.stringify({ id, answer: { you: 9 } }) })).code, 403, 'only the add-on answers');
    assert.strictEqual((await req('/answer', { method: 'POST', headers: { origin: 'moz-extension://abc' }, body: JSON.stringify({ id, answer: { you: 4, them: -1 } }) })).code, 200);
    assert.strictEqual(JSON.parse((await req('/ask?id=' + id)).body).answer.you, 4, 'the phone reads the answer');
    // Performance phase: the evidence copy is the add-on's alone (write and read), appended once per revision
    const rev = n => ({ type: 'lineup', lid: '1', key: 'd' + n, e: { recordId: 'r' + n, seq: n, payload: {} } });
    const evb = JSON.stringify({ revs: [rev(1), rev(2), { type: 'yauth', e: { recordId: 'z' } }] });
    assert.strictEqual((await req('/evidence', { method: 'POST', headers: { origin: base }, body: evb })).code, 403, 'the phone page cannot write evidence');
    assert.strictEqual((await req('/evidence.jsonl', { headers: { origin: base } })).code, 403, 'nor read it');
    assert.strictEqual((await req('/evidence.jsonl')).code, 403, 'no origin, no evidence');
    assert.strictEqual(JSON.parse((await req('/evidence', { method: 'POST', headers: { origin: 'moz-extension://abc' }, body: evb })).body).added, 2, 'sign-in types refused');
    assert.strictEqual(JSON.parse((await req('/evidence', { method: 'POST', headers: { origin: 'moz-extension://abc' }, body: evb })).body).added, 0, 'a revision is written once');
    assert.strictEqual((await req('/evidence.jsonl', { headers: { origin: 'moz-extension://abc' } })).body.trim().split('\n').length, 2, 'the add-on reads its copy back');
    console.log('phone page ok');
  } finally { srv.close(); fs.rmSync(process.env.LOCALAPPDATA, { recursive: true, force: true }); }
  void STORE;
});
