'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { render } = require('./render');

function count(html, kind) {
  return html.split(`data-native-row="${kind}"`).length - 1;
}

async function checkLeague(input, league, lid) {
  const store = { ...(input.store || input), activeLeague: league };
  const trade = store['bbmtm:' + lid];
  const pickup = store['bbmfa:' + lid];
  const packages = store['bbmtm2:' + lid];
  const total = cache => Object.values((cache || {}).by || {}).reduce((n, rows) => n + rows.length, 0);

  // All native rows must survive without projections, matchup, standings or strategy inputs.
  for (const key of Object.keys(store)) {
    if (/^(bbmstand|strat|mm|mmw|bx):/.test(key)) delete store[key];
  }
  const roster = Object.values(store).find(v => v && v.league === league && v.rows && v.rows[0]?.slot);
  assert.ok(roster && roster.rows.length >= 2, league + ' has roster data');
  const now = Date.parse(input.at);
  const missing = '999999';
  const give = trade && Object.keys(trade.by)[0];
  if (give) {
    const prior = now - 7200e3;
    store['bbmtm:' + lid] = { ...trade, batchRead: { [give]: prior }, inputsBy: { [give]: { roster: 'older roster' } },
      coverage: { expected: 3, fresh: 1, retained: 1, pending: [give, missing] } };
  }
  store['briefSeen:' + lid] = { at: now - 3600e3, roster: { at: roster.ts - 1000, names: roster.rows.slice(1).map(p => p.name) } };
  store.bbmnews = { items: [{ name: roster.rows[0].name, text: 'Published test update', ts: now - 1000, publishedAt: now - 1000 },
    { name: roster.rows[0].name, text: 'Old test update', ts: now - 7200e3 }] };

  const result = await render(store, { now: input.at });
  assert.deepEqual(result.errors, []);
  assert.ok(Object.values(result.pages).every(p => !p.broken));
  const trades = result.pages.trades, pickups = result.pages.players, week = result.pages.week;
  assert.equal(count(trades.html, 'trade'), total(trade));
  assert.equal(count(trades.html, 'package'), (packages && packages.deals || []).length);
  assert.equal(count(pickups.html, 'pickup'), total(pickup));
  if (give) {
    assert.match(trades.text, /Earlier rows shown/);
    assert.match(trades.text, /No saved result for Player #999999/);
    assert.match(trades.text, /Individual retrieval time unavailable/);
    assert.match(trades.text, /Inputs have changed: your roster/);
    assert.match(trades.text, /Basketball Monster update time unavailable/);
  } else {
    assert.match(trades.text, /No saved lists available/);
    assert.match(trades.text, /No saved package batch available/);
  }
  assert.match(week.text, /appeared on your Yahoo roster/);
  assert.match(week.text, /Published test update/);
  assert.doesNotMatch(week.text, /Old test update/);
  console.log(`${league}: ${total(trade)} trades, ${count(trades.html, 'package')} packages, ${total(pickup)} pickups; no unrelated inputs needed`);
}

(async () => {
  const exports = process.argv.slice(2);
  if (!exports.length) throw new Error('Usage: node tools/test/t_native_results.js <export.json> [<export.json>]');
  for (const file of exports) {
    const input = JSON.parse(fs.readFileSync(file, 'utf8'));
    const store = input.store || input;
    const leagues = new Map(Object.entries(store).filter(([key]) => key.startsWith('yr:')).map(([, r]) => [r.league, r.lid]));
    assert.ok(leagues.size);
    await Promise.all([...leagues].map(([league, lid]) => checkLeague(input, league, lid)));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
