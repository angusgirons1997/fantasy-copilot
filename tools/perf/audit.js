// Evidence audit (Performance phase P01): what evidence exists, per league, against what was expected. Counts, dates and reasons only:
// no player names, no league names, nothing private is printed, so the output can go in a handoff.
//   node tools/perf/audit.js <store export | phone-store.json | evidence export (.json) | evidence.jsonl> [--season-start 2026-10-20] [--json out.json]
// Reads a file only; no network.
'use strict';
const fs = require('fs'), path = require('path');
const EVID = require('../../firefox/evidence.js');
const args = process.argv.slice(2); const file = args.find(a => !a.startsWith('--')); const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!file) { console.error('usage: node tools/perf/audit.js <file> [--season-start YYYY-MM-DD] [--json out.json]'); process.exit(2); }

async function load(f) { const txt = fs.readFileSync(f, 'utf8'); const A = EVID.Archive(EVID.memAdapter(), { appVersion: 'audit' });
  if (/\.jsonl$/i.test(f)) { await A.importAll(EVID.fromLines(txt)); return { A, store: null }; }
  const j = JSON.parse(txt); if (j.format === 'sixthman-evidence') { await A.importAll(j); return { A, store: null }; }
  const store = j.store || j; await A.ingest(store); return { A, store }; }

(async () => {
  const { A, store } = await load(path.resolve(file)); const docs = await A.all();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const sched = store && store.nbasched; const first = sched && sched.by ? Object.values(sched.by).flat().sort()[0] : null;
  const currentWeek = {}; docs.filter(d => d.type === 'roster').forEach(d => { const w = A.latest(d).payload.week; if (w) currentWeek[d.lid] = Math.max(currentWeek[d.lid] || 0, w); });
  const cov = EVID.coverage(docs, { today, seasonStart: opt('--season-start') || first, currentWeek });
  // anonymise league ids for printing
  const alias = {}; Object.keys(cov.leagues).forEach((lid, i) => { alias[lid] = 'League ' + String.fromCharCode(65 + i); });
  const out = { asOf: today, seasonStart: cov.seasonStart, archive: cov.global.archive, dailyStats: { expected: cov.global.daystats.expected, observed: cov.global.daystats.observed, firstObserved: cov.global.daystats.firstObserved }, leagues: {} };
  const reasons = L => L.reduce((o, m) => { o[m.reason] = (o[m.reason] || 0) + 1; return o; }, {});
  Object.entries(cov.leagues).forEach(([lid, L]) => { out.leagues[alias[lid]] = {
    finalLineups: { expected: L.finalLineups.expected, observed: L.finalLineups.observed, firstObserved: L.finalLineups.firstObserved, missingByReason: reasons(L.finalLineups.missing) },
    matchups: { expected: L.matchups.expected, observed: L.matchups.observed, weeks: L.matchups.weeks, missing: L.matchups.missing, lateCorrections: L.matchups.lateCorrections },
    forecasts: { weeks: L.forecasts.observedWeeks, snapshots: L.forecasts.snapshots },
    transactions: L.transactions.observed, trades: L.trades.observed, offers: L.offers.observed, rosterSnapshots: L.rosters.observed, legacyAdvice: L.legacyAdvice.observed,
    candidateSnapshots: L.candidateSnapshots.observed, decisionEvents: L.decisionEvents.observed }; });
  out.dailyStats.missingByReason = reasons(cov.global.daystats.missing);
  out.bytes = await A.adapter.bytes();
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})().catch(e => { console.error(e.message); process.exit(1); });
