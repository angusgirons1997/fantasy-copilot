// The exact card and the discovery views agree (GPT/Codex review 3, 1 Dec): for a one-for-one with no drop, the deal builder's exact
// card, the Trade block and the Finder lead with the same two Trade Monster scores, source and retrieval time; your own Analyze Trade ask
// is shown beside it when it doesn't lead, with the reason; an open view redraws without asking Basketball Monster; "Not confirmed" can
// be asked again at once, one click = one ask. Basketball Monster is simulated (no network). Made-up league.
// Run: node tools/test/t_trade_agree.js
'use strict';
const assert = require('assert');
const { render } = require('./render.js'); const { fakeLeague } = require('./fixtures/fake_league.js');
const IN = { roster: 'R1', teams: 'T1', rules: 'S1' };
const norm = s => s.replace(/(\d+ (min|h)) (old|ago)/g, '$1').replace(/\s+/g, ' ');
// opts: listAt (Find Trades' read time vs now), answer(n) = what Basketball Monster answers the n-th ask
async function run(o) { const { at, store } = fakeLeague(); const lg = store.activeLeague, tm = store['bbmtm:1']; const now = Date.parse(at);
  const g = Object.keys(tm.by)[0]; const t = tm.by[g][0].id; tm.by[g][0].t1 = 6.1; tm.by[g][0].t2 = 1; // their player t: +6 · +1 on Find Trades
  tm.inputsBy = { [g]: IN }; tm.read = { [g]: now + (o.listAt || -3600e3) };
  store['sset:' + lg] = Object.assign({}, store['sset:' + lg], { block: [g] });
  store['bbmstand:1'].teams.forEach((x, i) => { x.tot = { b: 100 - i }; if (!x.me) x.vcat = { b: 1 }; });
  const out = { calls: 0 }; const name = id => { const L = store['lgscan:1'].teams; for (const T of L) for (const [n, y] of Object.entries(T.yids)) if (y === id) return n; return id; };
  await render(store, { now: at, during: async (w, c) => {
    // Basketball Monster stand-in: counts asks, saves a confirmed answer the way sync.js does (tmx:), never an unconfirmed one
    w.SYNC.bbmAnalyze = async (y0, them, give, get, drop) => { out.calls++; const a = Object.assign({ ts: w.Date.now() }, o.answer(out.calls));
      if (a.checked) { const k = 'tmx:1', all = (await w.browser.storage.local.get(k))[k] || {}; all[give[0] + '>' + get[0]] = a; await c.fire({ [k]: all }); } return a; };
    const cur = w.SYNC.nativeInputs; w.SYNC.nativeInputs = (...a) => Object.assign({}, cur(...a), IN); // today's evidence = the list's
    await c.click('#bnav [data-tab="trades"]'); await c.click('#out [data-stab="block"]');
    const key = [...w.document.querySelectorAll('#out [data-xp]')].find(b => b.dataset.xp.endsWith('|' + t)); assert.ok(key, 'the swap has "Expand this deal"'); key.click(); await c.settle(400);
    w.document.querySelector('#out [data-xpask]').click(); await c.settle(900);
    const card = () => norm((w.document.querySelector('#out .xpr') || {}).textContent || '');
    const row = () => { const r = [...w.document.querySelectorAll('#out .tmd')].find(x => x.textContent.startsWith(name(t))); return norm(r ? r.textContent : ''); };
    out.card = card(); out.row = row(); out.callsAfterAsk = out.calls;
    await c.fire({ 'bbmtm:1': Object.assign({}, store['bbmtm:1']) }); out.callsAfterRedraw = out.calls; out.card2 = card(); // a sync redraw: no ask
    const retry = w.document.querySelector('#out [data-native-refresh]'); out.retry = !!retry;
    if (o.clickRetry && retry) { retry.click(); await c.settle(900); out.callsAfterRetry = out.calls; out.card3 = card(); }
    await c.click('#out [data-stab="finder"]'); out.finder = norm(c.text()); } });
  return out; }
const lead = s => { const m = s.match(/You ([+−]\d+) · them ([+−]?\d+)/); return m ? m[1] + '/' + m[2] : null; };
const src = s => (s.match(/Trade Monster(?:'s)? (Find Trades|Analyze Trade), retrieved ([\w ]+?)(?:[:.(]|$)/) || [])[1] || null;
const age = s => (s.match(/Trade Monster(?:'s)? (?:Find Trades|Analyze Trade), retrieved (just now|\d+ (?:min|h))/) || [])[1] || null;
(async () => {
  const ok = { checked: true, team: 'Team C', inputs: IN, you: 17, them: 4 };
  // 1. a newer comparable answer leads everywhere
  { const r = await run({ answer: () => ok });
    assert.strictEqual(lead(r.card), '+17/+4'); assert.strictEqual(lead(r.row), '+17/+4'); assert.match(r.finder, /you \+17 · them \+4 of 99 \(Analyze Trade, just now\)/);
    assert.strictEqual(src(r.card), 'Analyze Trade'); assert.strictEqual(src(r.row), 'Analyze Trade'); assert.strictEqual(age(r.card), age(r.row));
    assert.strictEqual(r.callsAfterAsk, 1); assert.strictEqual(r.callsAfterRedraw, 1, 'an open view redraws without asking');
    console.log('✓ a newer comparable Analyze Trade answer leads on the exact card, the Trade block and the Finder; a redraw asks nothing'); }
  // 2. Find Trades read more recently on the same evidence leads everywhere; your ask is shown beside it on the card, with the reason
  { const r = await run({ listAt: 3600e3, answer: () => ok });
    assert.strictEqual(lead(r.card), '+6/+1'); assert.strictEqual(lead(r.row), '+6/+1'); assert.match(r.finder, /you \+6 · them \+1 of 99 \(Find Trades/);
    assert.strictEqual(src(r.card), 'Find Trades'); assert.strictEqual(src(r.row), 'Find Trades'); assert.strictEqual(age(r.card), age(r.row));
    assert.match(r.card, /Your Analyze Trade ask \(retrieved just now\): you \+17 · them \+4 of 99\. Not leading: older than Find Trades on the same rosters and settings/);
    console.log('✓ a newer comparable Find Trades reading leads everywhere, with your own ask shown beside it on the exact card'); }
  // 3. your ask scored against a different team than Find Trades recorded, though today's rosters match: Find Trades leads
  { const r = await run({ answer: () => Object.assign({}, ok, { team: 'Team E' }) });
    assert.strictEqual(lead(r.card), '+6/+1'); assert.strictEqual(lead(r.row), '+6/+1'); assert.strictEqual(src(r.card), 'Find Trades'); assert.strictEqual(age(r.card), age(r.row));
    assert.match(r.card, /Not leading: scored against a different team/); assert.match(r.row, /not used: scored against a different team/);
    console.log("✓ a recorded opponent that differs keeps Find Trades leading on every view, whatever today's rosters say"); }
  // 4. no recorded opponent on your ask: Find Trades leads, the reason is named
  { const r = await run({ answer: () => Object.assign({}, ok, { team: undefined }) });
    assert.strictEqual(lead(r.card), '+6/+1'); assert.strictEqual(lead(r.row), '+6/+1');
    assert.match(r.card, /Not leading: the opponent it was scored against wasn't recorded/);
    console.log('✓ a missing recorded opponent keeps Find Trades leading, with the reason'); }
  // 5. "Not confirmed": Find Trades still leads, the retry is there at once, one click = one ask, and the unconfirmed answer is never saved
  { const r = await run({ clickRetry: true, answer: n => n === 1 ? { unverified: '1 of the players you asked about' } : ok });
    assert.strictEqual(lead(r.card), '+6/+1', 'Find Trades leads while your ask is unconfirmed'); assert.match(r.card, /Not confirmed/); assert.doesNotMatch(r.card, /\+17/);
    assert.ok(r.retry, 'the retry button is there straight away'); assert.strictEqual(r.callsAfterAsk, 1); assert.strictEqual(r.callsAfterRedraw, 1, 'no ask on redraw');
    assert.strictEqual(r.callsAfterRetry, 2, 'one click, one ask'); assert.strictEqual(lead(r.card3), '+17/+4', 'the confirmed retry leads');
    console.log('✓ "Not confirmed" shows no numbers, can be asked again at once, and one click sends one ask'); }
})().catch(e => { console.error(e); process.exit(1); });
