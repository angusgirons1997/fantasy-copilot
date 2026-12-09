/* eslint-env node */
// Performance phase (owner, 9 Dec): turns one weekly report (tools/perf/report.js JSON) into the tables the shared review dashboard
// (a private Claude artifact) draws: summary, periods, windows, decisions, metrics, diagnostics. Same numbers as the report; nothing
// recomputed. Output goes to a folder outside the repo.
// Run: node tools/perf/review-export.js <weekly-....json> --out <folder>
const fs = require('fs'); const path = require('path');
function tables(r) { const T = { summary: [], periods: [], windows: [], decisions: [], metrics: [], diagnostics: [] };
  const num = x => x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000;
  r.leagues.forEach(L => { const lg = L.name || L.lid; const p = L.periods.find(x => x.week === L.latest); const W = L.windows; const last = (L.cumulative || [])[L.cumulative.length - 1];
    T.summary.push({ league: lg, asOf: r.asOf, reportVersion: r.version || 1, method: r.methodologyVersion, appVersion: r.appVersion || null, latestWeek: L.latest, latestStart: p ? p.start : null, latestEnd: p ? p.end : null,
      yahooResult: p && p.yahoo ? p.yahoo.w + '-' + p.yahoo.l + '-' + p.yahoo.t : null, latestVsHold: W.latest ? num(W.latest.P02.total) : null, latestScored: W.latest ? W.latest.P01.n : 0, latestNotComplete: W.latest ? W.latest.P01.partialOrPending : 0,
      seasonCumulative: last ? num(last.cumulative) : null, seasonPerPickup: W.season ? num(W.season.P03.mean) : null, seasonScored: W.season ? W.season.P03.n : 0, executedPickups: L.decisions.length,
      interpretation: L.interpretation, uncertainty: L.uncertainty.status === 'interval' ? num(L.uncertainty.low) + ' to ' + num(L.uncertainty.high) : L.uncertainty.reason });
    const cum = {}; (L.cumulative || []).forEach(c => { cum[c.week] = c; });
    L.periods.forEach(x => T.periods.push({ league: lg, week: x.week, start: x.start, end: x.end, status: x.status, reconciliation: x.reconciliation, yahooW: x.yahoo ? x.yahoo.w : null, yahooL: x.yahoo ? x.yahoo.l : null, yahooT: x.yahoo ? x.yahoo.t : null,
      matchupEffect: cum[x.week] ? num(cum[x.week].matchupEffect) : null, cumulative: cum[x.week] ? num(cum[x.week].cumulative) : null }));
    [['latest', 'Latest'], ['previous', 'Previous'], ['rolling4', 'Last 4'], ['prior4', 'The 4 before'], ['rolling8', 'Last 8'], ['season', 'Season']].forEach(([k, t]) => { const w = W[k]; if (!w) return;
      T.windows.push({ league: lg, window: t, periods: w.nPeriods, total: num(w.P02.total), perMatchup: num(w.P02.perMatchup), perPickup: num(w.P03.mean), pickupsScored: w.P03.n, better: w.D04.positive, same: w.D04.zero, worse: w.D04.negative, notComplete: w.P01.partialOrPending }); });
    L.decisions.forEach(d => { const base = { league: lg, id: d.id, added: d.add, dropped: d.drop || 'open spot', effective: d.effective || null, status: d.status, reason: d.reason || null, intent: d.intent || 'unknown', version: d.version || null, nativeWinPct: num(d.nativePp) };
      if (!d.weeks.length) T.decisions.push(Object.assign({ week: null, delta: null, flips: null }, base));
      d.weeks.forEach(x => T.decisions.push(Object.assign({}, base, { id: d.id + '|' + x.week, week: x.week, status: x.status, delta: num(x.delta), flips: (x.flips || []).join(', ') || null }))); });
    const M = L.metrics; const m = (area, metric, value) => T.metrics.push({ league: lg, area, metric, value: value == null ? null : String(value) });
    m('Pickups', 'Executed (confirmed on Yahoo)', M.D02.executed); m('Pickups', 'Through a Sixth Man link', M.D02.viaLink); m('Pickups', 'Shown by Sixth Man before', M.D02.displayedBefore);
    m('Pickups', 'Scored / partial / pending / unscoreable', [M.E02.complete, M.E02.partial, M.E02.pending, M.E02.unscoreable].join(' / '));
    Object.entries(M.Cbench.summary || {}).forEach(([b, s]) => m('Simple choices', b === 'bbmTop' ? "Basketball Monster's top free agent" : "Yahoo's most added", num(s.mean) + ' a pair (n ' + s.n + ')'));
    m('Your own choice', 'Audits recorded', M.C01.situations || 0); Object.entries(M.C01.summary || {}).forEach(([b, s]) => m('Your own choice', b, num(s.mean) + ' (n ' + s.n + ')'));
    if (M.C06 && M.C06.n) m('Your own choice', 'Time saved, median minutes', num(M.C06.medianSec / 60));
    m('Streaming', 'Labelled stream chains', M.S.chains.length); m('Streaming', 'Moves with unknown intent', M.S.unknownIntent);
    m('Forecasts', 'Brier score (coin flip 0.25)', M.F01.brier == null ? 'not scored' + (M.F01.reason ? ': ' + M.F01.reason : '') : num(M.F01.brier)); m('Forecasts', 'Forecasts scored', M.F01.n || 0);
    m('Lineups', 'Set lineup days confirmed by Yahoo', (M.L01.verifiedDays || 0) + ' of ' + (M.L01.attemptedDays || 0));
    const TL = M.T01.ledger || M.T01; m('Trades', 'Executed', TL.executed); m('Trades', 'Offers open: sent / received', TL.proposedOpen + ' / ' + TL.receivedOpen);
    m('Search', 'Extra free agents beat the lists', M.C03.n ? M.C03.withGain + ' of ' + M.C03.n : 'no snapshot yet'); m('Search', 'Deeper search gap', M.C02.status === 'unavailable' ? 'not audited' : num(M.C02.meanGapPp));
    L.diagnostics.forEach(d => T.diagnostics.push({ league: lg, pattern: d.pattern, investigate: d.investigate, evidence: d.evidence.join(', ') })); });
  return T; }
if (require.main === module) { const a = process.argv.slice(2); const file = a[0]; const out = a[a.indexOf('--out') + 1];
  if (!file || a.indexOf('--out') < 0) { console.error('usage: node tools/perf/review-export.js <weekly report json> --out <folder>'); process.exit(2); }
  const repo = path.resolve(__dirname, '..', '..'); if (path.resolve(out).startsWith(repo + path.sep)) { console.error('refusing to write inside the repo'); process.exit(2); }
  const T = tables(JSON.parse(fs.readFileSync(file, 'utf8'))); fs.mkdirSync(out, { recursive: true });
  Object.entries(T).forEach(([k, rows]) => fs.writeFileSync(path.join(out, k + '.json'), JSON.stringify(rows)));
  console.log('Wrote ' + Object.entries(T).map(([k, r]) => k + ' ' + r.length).join(', ') + ' to ' + out); }
module.exports = { tables };
