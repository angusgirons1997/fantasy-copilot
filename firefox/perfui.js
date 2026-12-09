// Sixth Man Performance phase, Stage 8: the Performance view (Season → Performance, phone and desktop). Display only: it shows the
// weekly report (perfreport.js) and nothing in the advice reads it (tools/test/t_perf_isolation.js). On the PC it rebuilds the report
// from the evidence archive when a panel opens, at most every 6 hours, and keeps a compact copy (`perfrep`, the only key it writes)
// so the phone page shows the same numbers. No request of any kind.
(function (root) {
const KEY = 'perfrep', EVERY = 6 * 3600e3;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const sg = x => x == null ? 'unavailable' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(n2(x));
const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

// the compact copy: what both views show, the fingerprint and the version history (full reports are written by tools/perf/report.js)
function slim(r) { const w = W => W && { periods: W.periods, nPeriods: W.nPeriods, P01: { n: W.P01.n, partialOrPending: W.P01.partialOrPending }, P02: { total: W.P02.total, perMatchup: W.P02.perMatchup, matchups: W.P02.matchups, matchupsWithoutMoves: W.P02.matchupsWithoutMoves }, P03: W.P03, D04: W.D04 };
  return { methodologyVersion: r.methodologyVersion, asOf: r.asOf, appVersion: r.appVersion, fingerprint: r.fingerprint, empty: r.empty, pooled: r.pooled,
    register: (r.impactRegister || []).map(e => ({ id: e.id, version: e.version, measurementOnly: !!e.measurementOnly, hypothesis: e.hypothesis, decision: e.decision })),
    leagues: r.leagues.map(L => ({ lid: L.lid, name: L.name, cats: L.cats.length, latest: L.latest, interpretation: L.interpretation, uncertainty: L.uncertainty, rollingCompare: L.rollingCompare, cumulative: L.cumulative,
      periods: L.periods.map(p => ({ week: p.week, start: p.start, end: p.end, status: p.status, yahoo: p.yahoo, reconciliation: p.reconciliation })),
      windows: { latest: w(L.windows.latest), previous: w(L.windows.previous), rolling4: w(L.windows.rolling4), prior4: w(L.windows.prior4), rolling8: w(L.windows.rolling8), season: w(L.windows.season) },
      versionCohorts: L.versionCohorts, diagnostics: L.diagnostics.map(d => ({ pattern: d.pattern, investigate: d.investigate, evidence: d.evidence.slice(0, 5) })),
      metrics: { E02: L.metrics.E02, D02: L.metrics.D02, S: L.metrics.S, F01: L.metrics.F01, F03: { n: L.metrics.F03.n, medianAbs: L.metrics.F03.medianAbs }, L01: L.metrics.L01, T01: L.metrics.T01.ledger,
        C01: L.metrics.C01, Cbench: L.metrics.Cbench, C02: L.metrics.C02, C03: L.metrics.C03, C04: { n: L.metrics.C04.n, medianLowerH: L.metrics.C04.medianLowerH }, C05: L.metrics.C05, C06: L.metrics.C06 },
      decisions: L.decisions.map(d => ({ id: d.id, add: d.add, drop: d.drop, effective: d.effective, status: d.status, reason: d.reason, version: d.version, nativePp: d.nativePp, weeks: d.weeks.map(x => ({ week: x.week, status: x.status, delta: x.delta, flips: x.flips })) })) })) }; }

// rebuild on the PC from the archive (never on the phone page: it has no archive and shows the PC's copy)
async function refresh(get, set, opt) { opt = opt || {}; const EV = root.EVID, P = root.PERFREPORT; const AR = EV && EV.local && EV.local(); if (!AR || !P) return null;
  const st = await get(null); const prev = st[KEY] || null; if (prev && !opt.force && Date.now() - (prev.builtAt || 0) < EVERY) return prev;
  const docs = await AR.all(); const lids = [...new Set(docs.filter(d => d.type === 'matchup').map(d => d.lid))].sort();
  const leagues = lids.map((lid, i) => ({ lid, name: (st['lgscan:' + lid] && st['lgscan:' + lid].league) || 'League ' + String.fromCharCode(65 + i) }));
  const asOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const r = P.build(docs, { asOf, leagues, appVersion: root.browser && root.browser.runtime.getManifest().version, register: opt.register || [] });
  const s = slim(r); const v = P.revise(prev, s);
  const out = v ? Object.assign(v, { builtAt: Date.now(), history: ((prev && prev.history) || []).concat([{ version: v.version, asOf, reason: v.revisionReason || (v.version === 1 ? 'first report' : 'evidence added') }]).slice(-30) })
    : Object.assign({}, prev, { builtAt: Date.now() });
  await set({ [KEY]: out }); return out; }

// ---- the view. full = desktop (every panel); otherwise the phone's short summary ----
function html(rep, lid, opt) { opt = opt || {}; const full = !!opt.full;
  if (!rep) return `<div class="card"><b>Performance</b><div class="sub">No report yet. It is built on the PC from the evidence archive when Sixth Man opens there, at most every 6 hours, and needs at least one finished matchup with every day's final lineup and results.</div></div>`;
  const L = rep.leagues.find(x => String(x.lid) === String(lid)) || rep.leagues[0];
  const head = `<div class="sub">As of ${esc(rep.asOf)} · report version ${esc(rep.version || 1)}${rep.revisedFrom ? ` (revised: ${esc(rep.revisionReason)})` : ''} · method ${esc(rep.methodologyVersion)} · app ${esc(rep.appVersion || '')}</div>`;
  if (!L) return `<div class="card"><b>Performance</b>${head}<div class="sub">${esc(rep.empty || 'No league in the report.')}</div></div>`;
  const p = L.periods.find(x => x.week === L.latest); const W = L.windows; const lw = W.latest;
  const yres = p && p.yahoo ? `${p.yahoo.w}-${p.yahoo.l}-${p.yahoo.t}` : 'unavailable';
  const vsHold = !p ? (rep.empty || 'No completed matchup yet.') : lw.P02.total == null ? `Not scored yet: ${pl(lw.P01.partialOrPending, 'pickup')} waiting for complete evidence (${L.periods.filter(x => x.status === 'complete' && x.reconciliation !== 'exact').map(x => 'week ' + x.week + ' ' + x.reconciliation).join(', ') || 'see below'}).`
    : `${sg(lw.P02.total)} category points against keeping the players you dropped (${pl(lw.P01.n, 'pickup')} scored${lw.P01.partialOrPending ? ', ' + lw.P01.partialOrPending + ' not complete' : ''}). An estimate from your final lineups and actual results.`;
  const issue = L.diagnostics[0]; const last = L.cumulative[L.cumulative.length - 1];
  const summary = `<div class="card"><b>${esc(L.name)}: week ${p ? p.week + ' (' + esc(p.start) + ' to ' + esc(p.end) + ')' : '–'}</b>${head}
    <div class="sub">Yahoo result: ${yres} (context, not credited to Sixth Man)</div>
    <div class="sub"><b>Your pickups vs holding:</b> ${esc(vsHold)}</div>
    <div class="sub"><b>Season:</b> ${last && last.cumulative != null ? sg(last.cumulative) + ' category points in all, ' + sg(W.season.P03.mean) + ' per pickup (n ' + W.season.P03.n + ')' : 'nothing scored yet'} · ${esc(L.interpretation)}</div>
    ${issue ? `<div class="sub"><b>To look at:</b> ${esc(issue.pattern)}: ${esc(issue.evidence.slice(0, 3).join(', '))}</div>` : ''}
    ${full ? '' : '<div class="sub">Details on the PC: Season → Performance.</div>'}</div>`;
  if (!full) return summary;
  const row = (k, v) => `<tr><td>${k}</td><td style="text-align:right">${v}</td></tr>`; const tbl = rows => `<table class="ptbl" style="width:100%;border-collapse:collapse">${rows.join('')}</table>`;
  const winRow = (W0) => W0 ? `<tr><td>${esc(W0.label || '')}</td><td style="text-align:right">${W0.nPeriods}</td><td style="text-align:right">${sg(W0.P02.total)}</td><td style="text-align:right">${sg(W0.P02.perMatchup)}</td><td style="text-align:right">${sg(W0.P03.mean)} (n ${W0.P03.n})</td><td style="text-align:right">${W0.D04.positive}/${W0.D04.zero}/${W0.D04.negative}</td><td style="text-align:right">${W0.P01.partialOrPending}</td></tr>` : '';
  const wins = [['Latest', W.latest], ['Previous', W.previous], ['Last 4', W.rolling4], ['The 4 before', W.prior4], ['Last 8', W.rolling8], ['Season', W.season]].map(([t, x]) => winRow(x && Object.assign({}, x, { label: t }))).join('');
  const trend = L.cumulative.map(c => { const v = c.matchupEffect; const h = v == null ? 0 : Math.min(40, Math.abs(v) * 12);
    return `<div title="week ${c.week}: ${v == null ? 'no scored pickups' : sg(v)}" style="display:inline-flex;flex-direction:column;align-items:center;width:28px;margin:0 2px"><div style="height:42px;display:flex;align-items:${v != null && v < 0 ? 'flex-start' : 'flex-end'}"><div style="width:14px;height:${h}px;background:${v == null ? 'transparent' : 'currentColor'};opacity:.55;${v == null ? 'border:1px dashed currentColor;height:6px' : ''}"></div></div><span class="sub">${c.week}</span></div>`; }).join('');
  const M = L.metrics; const u = L.uncertainty;
  const panels = [
    ['Pickups', tbl([row('Executed (confirmed on Yahoo)', M.D02.executed), row('Through a Sixth Man link', M.D02.viaLink), row('Shown by Sixth Man before', M.D02.displayedBefore), row('Scored / partial / pending / unscoreable', `${M.E02.complete} / ${M.E02.partial} / ${M.E02.pending} / ${M.E02.unscoreable}`)])],
    ['Against simple choices (same drop)', Object.keys(M.Cbench.summary || {}).length ? tbl(Object.entries(M.Cbench.summary).map(([b, s]) => row(b === 'bbmTop' ? "Basketball Monster's top free agent" : "Yahoo's most added", `${sg(s.mean)} a pair (n ${s.n}, ${s.positive} better, ${s.negative} worse)`))) : '<div class="sub">No complete pair yet.</div>'],
    ['Against your own choice', M.C01.situations ? tbl([row('Audits recorded', M.C01.situations), row('Same choice', M.C01.sameChoice)].concat(Object.entries(M.C01.summary || {}).map(([b, s]) => row(b, `${sg(s.mean)} (n ${s.n})`))).concat(M.C06.n ? [row('Time saved (median)', Math.round(M.C06.medianSec / 60 * 10) / 10 + ' min')] : [])) : '<div class="sub">No audit recorded. Optional: before opening Sixth Man, note what you would do and how long it took.</div>'],
    ['Streaming', M.S.chains.length ? tbl(M.S.chains.map(c => row('Week ' + c.week, `${c.acquisitions} adds · starts ${c.activeStartsAdded} vs ${c.heldStarts} held · ${sg(c.categoryEffect)} categories`))) : `<div class="sub">No moves labelled as streams (${pl(M.S.unknownIntent, 'move')} with unknown intent).</div>`],
    ["Basketball Monster's forecasts", M.F01.brier != null ? tbl([row('Brier score (lower is better)', n2(M.F01.brier) + ' vs 0.25 for a coin flip'), row('Forecasts / matchups', M.F01.n + ' / ' + M.F01.blocks), row('Ties set apart', M.F01.ties)]) : `<div class="sub">Not scored yet${M.F01.reason ? ': ' + esc(M.F01.reason) : ''}.</div>`],
    ['Lineups and trades', tbl([row('Set lineups: days confirmed by Yahoo', `${M.L01.verifiedDays} of ${M.L01.attemptedDays}${M.L01.unverifiedDays ? ' (' + M.L01.unverifiedDays + ' unverified)' : ''}`), row('Trades executed', M.T01.executed), row('Offers open: sent / received', `${M.T01.proposedOpen} / ${M.T01.receivedOpen}`)])],
    ['Search', tbl([row('Extra free agents beat the lists', M.C03.n ? `${M.C03.withGain} of ${M.C03.n} snapshots, ${sg(M.C03.meanGainPp)} Win% on average` : 'no snapshot yet'), row('Shown options that were illegal / stale', M.C05.audited ? `${M.C05.illegal} / ${M.C05.stale} of ${M.C05.audited}` : '–'), row('Deeper search gap', M.C02.status === 'unavailable' ? 'not audited' : sg(M.C02.meanGapPp) + ' Win%')])]];
  const decs = L.decisions.length ? `<table class="ptbl" style="width:100%;border-collapse:collapse"><tr><th style="text-align:left">Added</th><th style="text-align:left">Dropped</th><th>From</th><th>Result</th></tr>${L.decisions.map(d => `<tr><td>${esc(d.add)}</td><td>${esc(d.drop || 'open spot')}</td><td>${esc(d.effective || '?')}</td><td>${d.weeks.length ? d.weeks.map(x => 'week ' + x.week + ': ' + (x.delta == null ? x.status : sg(x.delta) + (x.flips.length ? ' (' + x.flips.join(', ') + ')' : ''))).join('; ') : esc(d.status + (d.reason ? ': ' + d.reason : ''))}</td></tr>`).join('')}</table>` : '<div class="sub">No executed pickup on record yet.</div>';
  return summary + `<div class="card"><b>Week by week</b><div class="sub">Category points against holding, per matchup (dashed: no scored pickups, never a zero).</div><div style="margin:6px 0">${trend || '<span class="sub">No completed matchup.</span>'}</div>
    <table class="ptbl" style="width:100%;border-collapse:collapse"><tr><th style="text-align:left">Period</th><th>Matchups</th><th>Total</th><th>Per matchup</th><th>Per pickup</th><th>Better/same/worse</th><th>Not complete</th></tr>${wins}</table>
    <div class="sub">${esc(L.rollingCompare.note)}. ${u.status === 'interval' ? 'Range ' + sg(u.low) + ' to ' + sg(u.high) + ' (' + esc(u.method) + ')' : esc(u.reason)}.</div></div>`
    + panels.map(([t, b]) => `<div class="card"><b>${t}</b>${b}</div>`).join('')
    + `<div class="card"><b>Pickups on record</b>${decs}</div>`
    + `<div class="card"><b>To look at</b>${L.diagnostics.length ? L.diagnostics.map(d => `<div class="sub"><b>${esc(d.pattern)}</b>: check ${esc(d.investigate)}. ${esc(d.evidence.join(', '))}</div>`).join('') : '<div class="sub">Nothing flagged.</div>'}
      <div class="sub">Report versions: ${(rep.history || []).slice(-5).map(h => 'v' + h.version + ' ' + esc(h.asOf) + ' (' + esc(h.reason) + ')').join('; ') || 'v1'}</div>
      ${rep.register.map(e => `<div class="sub">${esc(e.id)} · ${esc(e.version)} · ${e.measurementOnly ? 'measurement only' : 'behaviour change'}: ${esc(e.hypothesis)} → ${esc(e.decision)}</div>`).join('')}</div>`; }

// on the PC: rebuild once the page has settled (no effect on the phone page, which has no archive)
if (root.browser && root.location && /^moz-extension:/.test(root.location.protocol)) setTimeout(() => { try {
  loadRegister().then(reg => refresh(k => root.browser.storage.local.get(k), o => root.browser.storage.local.set(o), { register: reg })).catch(() => {}); } catch (e) { /* the view still shows the last copy */ } }, 5000);
function loadRegister() { return Promise.resolve(root.PERF_REGISTER || []); }

const U = { html, refresh, slim, KEY };
if (typeof module !== 'undefined' && module.exports) module.exports = U;
root.PERFUI = U;
})(typeof window !== 'undefined' ? window : globalThis);
