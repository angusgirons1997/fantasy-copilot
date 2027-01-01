// The iPhone widget's scores to a secret gist (tools/phone/gist.js), against a pretend GitHub, and the feed it sends (tools/phone/widget.js).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { make } = require('../phone/gist.js');
const { feed } = require('../phone/widget.js');

const copy = (me, opp) => ({ at: '2026-12-18T07:00:00Z', store: {
  leagueList: [{ lid: '1', tid: '3', league: 'Test vs League' }],
  'ylive:1': { ts: 1, week: 8, start: '2026-12-14', end: '2026-12-20', status: 'live',
    me: { tid: '3', name: 'Mine', score: me, st: { p: 100, to: 10, 'fg%': 0.5 }, games: { remaining: 4 } },
    opp: { tid: '7', name: 'Theirs', score: opp, st: { p: 90, to: 12, 'fg%': 0.5 }, games: { remaining: 5 } } },
  'mmw:Test vs League:2026-12-14': { opp: 'Theirs', cats: ['p', 'to', 'fg%'], bbmWin: { p: 0.6, to: 0.7, 'fg%': 0.5 } } } });

// the feed: won, lost, tied per category (fewer turnovers wins), Matchup Monster's sum, the Yahoo link
const f = feed(copy(2, 0)).leagues[0];
assert.deepStrictEqual(f.cats.map(c => c.lead), [1, 1, 0]);
assert.strictEqual(f.ties, 1); assert.strictEqual(f.exp, 1.8);
assert.ok(f.url.includes('/nba/1/matchup?week=8&mid1=3&mid2=7'));
assert.strictEqual(feed({ store: { leagueList: [{ lid: '2', league: 'X' }] } }).leagues[0].none, true);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gist-')), calls = [];
  let fail = 0;
  const net = async (url, o) => { calls.push({ url, ...o, body: JSON.parse(o.body) });
    if (fail) return { ok: false, status: fail, json: async () => ({ message: 'Bad credentials' }) };
    return { ok: true, status: o.method === 'POST' ? 201 : 200, json: async () => ({ id: 'abc123', owner: { login: 'someone' } }) }; };
  const G = make(dir, net);
  // no key: nothing is sent
  assert.deepStrictEqual(await G.push(copy(1, 0)), { skipped: 'no key' }); assert.strictEqual(calls.length, 0);
  G.setKey('github_pat_test');
  // first scores make one secret gist
  let r = await G.push(copy(1, 0));
  assert.strictEqual(calls.length, 1); assert.strictEqual(calls[0].method, 'POST'); assert.strictEqual(calls[0].body.public, false);
  assert.strictEqual(calls[0].headers.authorization, 'Bearer github_pat_test');
  assert.strictEqual(r.url, 'https://gist.githubusercontent.com/someone/abc123/raw/scores.json');
  assert.strictEqual(JSON.parse(calls[0].body.files['scores.json'].content).leagues[0].me.score, 1);
  // the same scores are not sent again; new scores go to the same gist
  assert.deepStrictEqual(await G.push(copy(1, 0)), { skipped: 'same' });
  await G.push(copy(2, 0));
  assert.strictEqual(calls.length, 2); assert.strictEqual(calls[1].method, 'PATCH'); assert.ok(calls[1].url.endsWith('/gists/abc123'));
  // two copies at once: one request
  await Promise.all([G.push(copy(3, 0)), G.push(copy(3, 1))]); assert.strictEqual(calls.length, 3);
  // GitHub refuses: the status says so, the key is kept
  fail = 401; await G.push(copy(4, 0)); let st = G.status();
  assert.ok(st.on && /401: Bad credentials/.test(st.err));
  fail = 0; await G.push(copy(4, 0)); assert.strictEqual(G.status().err, null);
  // a new key keeps the address; stopping keeps it too and sends nothing
  G.setKey('github_pat_other'); assert.strictEqual(G.status().url, r.url);
  G.setKey(null); st = G.status(); assert.ok(!st.on); assert.strictEqual(st.url, r.url);
  const n = calls.length; assert.deepStrictEqual(await G.push(copy(9, 0)), { skipped: 'no key' }); assert.strictEqual(calls.length, n);
  // the key is never in what the status gives
  assert.ok(!JSON.stringify(G.status()).includes('github_pat'));
  console.log('t_gist: all passed');
})().catch(e => { console.error(e); process.exit(1); });

// the PC's GitHub CLI sign-in in place of a key: same gist rules, the key path untouched
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gist-')), calls = [];
  const gh = async (url, o) => { calls.push({ url, ...o }); assert.ok(!o.headers, 'no key header through the CLI');
    return { ok: true, status: 200, json: async () => ({ id: 'g1', owner: { login: 'me' } }) }; };
  const G = make(dir, () => { throw new Error('fetch must not be used'); }, gh);
  G.setGh(true); assert.strictEqual(G.status().how, 'cli');
  const r = await G.push(copy(1, 0)); assert.strictEqual(r.url, 'https://gist.githubusercontent.com/me/g1/raw/scores.json');
  await G.push(copy(2, 0)); assert.deepStrictEqual(calls.map(c => c.method), ['POST', 'PATCH']);
  G.setGh(false); assert.ok(!G.status().on); assert.strictEqual(G.status().url, r.url);
  console.log('t_gist: GitHub CLI passed');
})().catch(e => { console.error(e); process.exit(1); });
