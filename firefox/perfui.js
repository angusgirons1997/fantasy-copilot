// Sixth Man Performance phase, Stage 8: the Performance view (Season → Performance, phone and desktop). Display only: it shows the
// weekly report (perfreport.js) and nothing in the advice reads it (tools/test/t_perf_isolation.js). On the PC it rebuilds the report
// from the evidence archive when a panel opens, at most every 6 hours, and keeps a compact copy (`perfrep`, the only key it writes)
// so the phone page shows the same numbers. No request of any kind. It also asks, once a week on the desktop, for the owner's own pick (16 Dec).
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
    leagues: r.leagues.map(L => ({ lid: L.lid, name: L.name, cats: L.cats.length, latest: L.latest, interpretation: L.interpretation, uncertainty: L.uncertainty, rollingCompare: L.rollingCompare, cumulative: L.cumulative, log: L.log || [], weekly: L.weekly || [],
      periods: L.periods.map(p => ({ week: p.week, start: p.start, end: p.end, status: p.status, yahoo: p.yahoo, reconciliation: p.reconciliation })),
      windows: { latest: w(L.windows.latest), previous: w(L.windows.previous), rolling4: w(L.windows.rolling4), prior4: w(L.windows.prior4), rolling8: w(L.windows.rolling8), season: w(L.windows.season) },
      versionCohorts: L.versionCohorts, diagnostics: L.diagnostics.map(d => ({ pattern: d.pattern, investigate: d.investigate, evidence: d.evidence.slice(0, 5) })),
      metrics: { E02: L.metrics.E02, D02: L.metrics.D02, S: L.metrics.S, F01: L.metrics.F01, F03: { n: L.metrics.F03.n, medianAbs: L.metrics.F03.medianAbs }, L01: L.metrics.L01, T01: L.metrics.T01.ledger,
        C01: L.metrics.C01, Cbench: L.metrics.Cbench, C02: L.metrics.C02, C03: L.metrics.C03, C04: { n: L.metrics.C04.n, medianLowerH: L.metrics.C04.medianLowerH }, C05: L.metrics.C05, C06: L.metrics.C06 },
      decisions: L.decisions.map(d => ({ id: d.id, intent: d.intent || 'unknown', add: d.add, drop: d.drop, effective: d.effective, status: d.status, reason: d.reason, version: d.version, nativePp: d.nativePp, weeks: d.weeks.map(x => ({ week: x.week, status: x.status, delta: x.delta, flips: x.flips })) })) })) }; }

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
function html(rep, lid, opt) { opt = opt || {}; return recorder(opt.st, lid, rep, opt) + report(rep, lid, opt); }
function report(rep, lid, opt) { const full = !!opt.full;
  if (!rep) return full ? sec('Performance', 'No report yet. It is built on the PC from the evidence archive when Sixth Man opens there, at most every 6 hours, and needs at least one finished matchup with every day\'s final lineup and results.') : `<div class="card"><b>Performance</b><div class="sub">No report yet. It is built on the PC from the evidence archive when Sixth Man opens there, at most every 6 hours, and needs at least one finished matchup with every day's final lineup and results.</div></div>`;
  const L = rep.leagues.find(x => String(x.lid) === String(lid)) || rep.leagues[0];
  const asOf = `As of ${esc(rep.asOf)} · report version ${esc(rep.version || 1)}${rep.revisedFrom ? ` (revised: ${esc(rep.revisionReason)})` : ''} · method ${esc(rep.methodologyVersion)} · app ${esc(rep.appVersion || '')}`; const head = `<div class="sub">${asOf}</div>`;
  if (!L) return full ? sec('Performance', asOf + '. ' + esc(rep.empty || 'No league in the report.')) : `<div class="card"><b>Performance</b>${head}<div class="sub">${esc(rep.empty || 'No league in the report.')}</div></div>`;
  const p = L.periods.find(x => x.week === L.latest); const W = L.windows; const lw = W.latest;
  const yres = p && p.yahoo ? `${p.yahoo.w}-${p.yahoo.l}-${p.yahoo.t}` : 'unavailable';
  const vsHold = !p ? (rep.empty || 'No completed matchup yet.') : lw.P02.total == null ? `Not scored yet: ${pl(lw.P01.partialOrPending, 'pickup')} waiting for complete evidence (${L.periods.filter(x => x.status === 'complete' && x.reconciliation !== 'exact').map(x => 'week ' + x.week + ' ' + x.reconciliation).join(', ') || 'see below'}).`
    : `${sg(lw.P02.total)} category points against keeping the players you dropped (${pl(lw.P01.n, 'pickup')} scored${lw.P01.partialOrPending ? ', ' + lw.P01.partialOrPending + ' not complete' : ''}). An estimate from your final lineups and actual results.`;
  const issue = L.diagnostics[0]; const last = L.cumulative[L.cumulative.length - 1];
  const title = `${esc(L.name)}: week ${p ? p.week + ' (' + esc(p.start) + ' to ' + esc(p.end) + ')' : '–'}`; const seasonT = `${last && last.cumulative != null ? sg(last.cumulative) + ' category points in all, ' + sg(W.season.P03.mean) + ' per pickup (n ' + W.season.P03.n + ')' : 'nothing scored yet'} · ${esc(L.interpretation)}`;
  if (!full) return `<div class="card"><b>${title}</b>${head}
    <div class="sub">Yahoo result: ${yres} (context, not credited to Sixth Man)</div>
    <div class="sub"><b>Your pickups vs holding:</b> ${esc(vsHold)}</div>
    <div class="sub"><b>Season:</b> ${seasonT}</div>
    ${issue ? `<div class="sub"><b>To look at:</b> ${esc(issue.pattern)}: ${esc(issue.evidence.slice(0, 3).join(', '))}</div>` : ''}
    <div class="sub"><a href="perf.html" target="_blank" rel="noopener">Open the full dashboard</a> · every panel, both leagues</div></div>`;
  // ---- the desktop and the full page (owner's design, 31 Dec): x- classes from design.css, the same facts and words ----
  const tile = (k, v) => `<div class="x-tile"><div class="x-sb">${k}<span class="x-sr">: </span></div><div>${v}</div></div>`; const dash = 'perf.html';
  const summary = `<section class="x-card x-p20 x-col" style="gap:14px"><header class="x-split"><div class="x-min"><h2 class="x-h2">${title}</h2><div class="x-sb">${asOf}</div></div>${opt.page ? '' : `<a class="x-bt x-quiet x-s" href="${dash}" target="_blank" rel="noopener">Open the full dashboard</a>`}</header>
    <div class="x-pft">${tile('Yahoo result', `<b>${yres}</b> (context, not credited to Sixth Man)`)}${tile('Your pickups vs holding', esc(vsHold))}${tile('Season', seasonT)}${tile('To look at', issue ? `${esc(issue.pattern)}: ${esc(issue.evidence.slice(0, 3).join(', '))}` : 'Nothing flagged.')}</div>${opt.page ? `<a class="x-link" href="${dash}">Open the full dashboard</a>` : ''}</section>`;
  const row = (k, v) => `<li><span class="x-c2">${k}</span><span class="x-b">${v}</span></li>`; const tbl = rows => `<ul class="x-facts">${rows.join('')}</ul>`;
  const un = x => x == null ? '<span class="x-cq x-nw">unavailable</span>' : sg(x);
  const winRow = (W0) => W0 ? `<tr><th scope="row">${esc(W0.label || '')}</th><td>${W0.nPeriods}</td><td>${un(W0.P02.total)}</td><td>${un(W0.P02.perMatchup)}</td><td>${W0.P03.mean == null ? `<span class="x-cq x-nw">unavailable (n ${W0.P03.n})</span>` : `${sg(W0.P03.mean)} (n ${W0.P03.n})`}</td><td>${W0.D04.positive}/${W0.D04.zero}/${W0.D04.negative}</td><td>${W0.P01.partialOrPending}</td></tr>` : '';
  const wins = [['Latest', W.latest], ['Previous', W.previous], ['Last 4', W.rolling4], ['The 4 before', W.prior4], ['Last 8', W.rolling8], ['Season', W.season]].map(([t, x]) => winRow(x && Object.assign({}, x, { label: t }))).join('');
  const trend = L.cumulative.map(c => { const v = c.matchupEffect; const h = v == null ? 40 : Math.max(2, Math.min(40, Math.abs(v) * 12)); const say = `Week ${c.week}: ${v == null ? 'no scored pickups' : sg(v)}`;
    return `<li title="${say}"><span class="x-sr">${say}</span><div aria-hidden="true"><div class="${v == null ? 'none' : v < 0 ? 'dn' : 'up'}" style="height:${h}px"></div></div>${v == null ? '' : `<span class="x-sb" aria-hidden="true">${sg(v)}</span>`}<span class="x-b" aria-hidden="true">${c.week}</span></li>`; }).join('');
  const M = L.metrics; const u = L.uncertainty;
  const panels = [
    ['Pickups', tbl([row('Executed (confirmed on Yahoo)', M.D02.executed), row('Through a Sixth Man link', M.D02.viaLink), row('Shown by Sixth Man before', M.D02.displayedBefore), row('Scored / partial / pending / unscoreable', `${M.E02.complete} / ${M.E02.partial} / ${M.E02.pending} / ${M.E02.unscoreable}`)])],
    ['Against simple choices (same drop)', Object.keys(M.Cbench.summary || {}).length ? tbl(Object.entries(M.Cbench.summary).map(([b, s]) => row(b === 'bbmTop' ? "Basketball Monster's top free agent" : "Yahoo's most added", `${sg(s.mean)} a pair (n ${s.n}, ${s.positive} better, ${s.negative} worse)`))) : none('No complete pair yet.')],
    ['Against your own choice', M.C01.situations ? tbl([row('Audits recorded', M.C01.situations), row('Same choice', M.C01.sameChoice)].concat(Object.entries(M.C01.summary || {}).map(([b, s]) => row(b, `${sg(s.mean)} (n ${s.n})`))).concat(M.C06.n ? [row('Time saved (median)', Math.round(M.C06.medianSec / 60 * 10) / 10 + ' min')] : [])) : none('No pick of yours recorded yet. Sixth Man asks once a week, before it shows its own pick.')],
    ['Streaming', M.S.chains.length ? tbl(M.S.chains.map(c => row('Week ' + c.week, `${c.acquisitions} adds · starts ${c.activeStartsAdded} vs ${c.heldStarts} held · ${sg(c.categoryEffect)} categories`))) : none(`No moves labelled as streams (${pl(M.S.unknownIntent, 'move')} with unknown intent).`)],
    ["Basketball Monster's forecasts", M.F01.brier != null ? tbl([row('Brier score (lower is better)', n2(M.F01.brier) + ' vs 0.25 for a coin flip'), row('Forecasts / matchups', M.F01.n + ' / ' + M.F01.blocks), row('Ties set apart', M.F01.ties)]) : none(`Not scored yet${M.F01.reason ? ': ' + esc(M.F01.reason) : ''}.`)],
    ['Lineups and trades', tbl([row('Set lineups: days confirmed by Yahoo', `${M.L01.verifiedDays} of ${M.L01.attemptedDays}${M.L01.unverifiedDays ? ' (' + M.L01.unverifiedDays + ' unverified)' : ''}`), row('Trades executed', M.T01.executed), row('Offers open: sent / received', `${M.T01.proposedOpen} / ${M.T01.receivedOpen}`)])],
    ['Search', tbl([row('Extra free agents beat the lists', M.C03.n ? `${M.C03.withGain} of ${M.C03.n} snapshots, ${sg(M.C03.meanGainPp)} Win% on average` : 'no snapshot yet'), row('Shown options that were illegal / stale', M.C05.audited ? `${M.C05.illegal} / ${M.C05.stale} of ${M.C05.audited}` : '–'), row('Deeper search gap', M.C02.status === 'unavailable' ? 'not audited' : sg(M.C02.meanGapPp) + ' Win%')])]];
  const looks = L.diagnostics.map(d => [esc(d.pattern), `check ${esc(d.investigate)}. ${esc(d.evidence.join(', '))}`]).concat(L.diagnostics.length ? [] : [['Nothing flagged', '']], [['Report versions', (rep.history || []).slice(-5).map(h => 'v' + h.version + ' ' + esc(h.asOf) + ' (' + esc(h.reason) + ')').join('; ') || 'v1']],
    rep.register.map(e => [`${esc(e.id)} · ${esc(e.version)} · ${e.measurementOnly ? 'measurement only' : 'behaviour change'}`, `${esc(e.hypothesis)} → ${esc(e.decision)}`]));
  return summary + decisionList(L) + `<section class="x-card x-clip"><header class="x-chd"><h2 class="x-h2">Week by week</h2><p class="x-sb">Category points against holding, per matchup (dashed: no scored pickups, never a zero).</p>${trend ? `<ul class="x-trend">${trend}</ul>` : '<p class="x-sb">No completed matchup.</p>'}</header>
    <table class="x-t x-hv x-plog x-pwk"><thead><tr>${[['Period', 14], ['Matchups', 11], ['Total', 13], ['Per matchup', 13], ['Per pickup', 18], ['Better/same/worse', 18], ['Not complete', 13]].map(([h, w]) => `<th scope="col" style="width:${w}%">${h}</th>`).join('')}</tr></thead><tbody>${wins}</tbody></table>
    <p class="x-sb x-tnote">${esc(L.rollingCompare.note)}. ${u.status === 'interval' ? 'Range ' + sg(u.low) + ' to ' + sg(u.high) + ' (' + esc(u.method) + ')' : esc(u.reason)}.</p></section>`
    + `<div class="x-pfc">${panels.map(([t, b]) => `<section class="x-card x-fact"><h2 class="x-h2">${t}</h2>${b}</section>`).join('')}</div>`
    + `<section class="x-card x-look"><h2 class="x-h2">To look at</h2><ul>${looks.map(([a, b]) => `<li><h3>${a}</h3>${b ? `<p class="x-sb">${b}</p>` : ''}</li>`).join('')}</ul></section>`; }
const none = t => `<p class="x-sb">${t}</p>`; const sec = (t, b) => `<section class="x-card x-p20"><h2 class="x-h2">${t}</h2><p class="x-sb">${b}</p></section>`;

// ---- the decision list (16 Dec): what Sixth Man had, what you did, and whether it's scored yet. From the report's log and weekly rows. ----
const day = d => d ? new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00Z')) : '';
const pp = x => x == null ? '' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
const STATE = { scored: 'Scored', waiting: 'Waiting', blocked: 'Blocked', unscored: 'Not scored' };
const swap = m => m ? esc(m.add) + (m.drop ? ' for ' + esc(m.drop) : '') : '';
const cats = v => v === 0 ? 'no difference' : sg(v) + (Math.abs(v) === 1 ? ' category' : ' categories');
function sugText(x) { const g = x.suggested || {}; const yours = x.yoursPp != null && g.state !== 'same' ? ' · yours rated ' + pp(x.yoursPp) : '';
  const t = g.state === 'same' ? 'The same move, ' + pp(g.pp) : g.state === 'same-add' ? 'The same player, for ' + esc(g.drop) + ', ' + pp(g.pp) : g.state === 'other' ? swap(g) + ', ' + pp(g.pp) : g.state === 'under' ? 'No swap over your bar' + (g.pp != null ? ' (best ' + pp(g.pp) + ')' : '') : 'Not recorded';
  return (x.kind === 'pickup' ? t + yours : '–') + (x.shown === 'pre-action' ? '<div class="x-sb">You had seen him in Sixth Man first</div>' : ''); }
function didText(x) { return x.kind === 'trade' ? 'Traded ' + esc(x.drop.join(', ')) + ' for ' + esc(x.add.join(', ')) : x.kind === 'drop' ? 'Dropped ' + esc(x.drop.join(', ')) : 'Added ' + esc(x.add.join(', ')) + (x.drop.length ? ', dropped ' + esc(x.drop.join(', ')) : ', nobody dropped'); }
const stl = (k, t) => '<span class="x-pl ' + (k === 'scored' ? 'x-g' : k === 'waiting' ? 'x-w' : k === 'blocked' ? 'x-r' : 'x-n') + '">' + esc(t) + '</span> '; const subl = t => '<div class="x-sb">' + t + '</div>';
function resText(x) { return stl(x.state, STATE[x.state] || x.state) + (x.result != null ? cats(x.result) + (x.drop.length ? ' against keeping ' + esc(x.drop.join(', ')) : ' against leaving the spot empty') : '') + (x.note ? subl(esc(x.note.charAt(0).toUpperCase() + x.note.slice(1))) : ''); }
function weekText(w) { if (w.status === 'waiting') return stl('waiting', 'Waiting') + subl(w.until ? 'The matchup ends ' + day(w.until) : 'The matchup isn\'t finished');
  if (w.status === 'blocked') return stl('blocked', 'Blocked') + subl(esc(w.note || w.reason || ''));
  if (!w.pick && !w.did.length && !(w.own && !w.own.none)) return stl('scored', 'Same choice') + subl('No swap cleared your bar and you made none');
  return stl('scored', 'Scored') + 'Sixth Man\'s pick against what you did: ' + cats(w.vsDid) + (w.vsOwn != null ? subl('Against your own pick: ' + cats(w.vsOwn)) : ''); }
function decisionList(L) { const log = L.log || [], wk = (L.weekly || []).slice().reverse(); const n = s => log.filter(x => x.state === s).length;
  const tb = (cols, rows) => '<table class="x-t x-hv x-plog"><thead><tr>' + cols.map(([h, w]) => '<th scope="col" style="width:' + w + '%">' + h + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table>'; const cq = t => '<span class="x-cq">' + t + '</span>';
  const card = (t, sub, body) => '<section class="x-card x-clip"><header class="x-chd"><h2 class="x-h2">' + t + '</h2>' + (sub ? '<p class="x-sb">' + sub + '</p>' : '') + '</header>' + body + '</section>';
  return card('Your moves', log.length ? n('scored') + ' scored, ' + n('waiting') + ' waiting for games, ' + n('blocked') + ' blocked. Results are categories won or lost in the matchup because of the move.' : 'No move on record yet.',
    log.length ? tb([['Date', 9], ['What you did', 27], ['Sixth Man’s best swap before it', 28], ['Result', 36]], log.map(x => '<tr><td class="x-cq x-nw">' + day(x.date) + '</td><th scope="row">' + didText(x) + '</th><td>' + sugText(x) + '</td><td>' + resText(x) + '</td></tr>').join('')) : '')
    + card('Each week: Sixth Man, your own pick, what you did', wk.length ? '' : 'Starts with the first full week on record.',
    wk.length ? tb([['Week of', 9], ['Sixth Man’s pick', 23], ['Your own pick', 15], ['What you did', 25], ['Result', 28]], wk.map(w => '<tr><td class="x-cq x-nw">' + day(w.monday) + '</td><th scope="row">' + (w.pick ? swap(w.pick) + ', ' + pp(w.pick.pp) : w.bestPp != null ? 'No swap over your bar (best ' + pp(w.bestPp) + ')' : 'Not recorded') + '</th><td>' + (w.own ? (w.own.none ? 'No move' : swap(w.own)) + (w.ownUsable ? '' : subl('Entered after seeing Sixth Man\'s, so not compared')) : cq('Not entered')) + '</td><td>' + (w.did.length ? w.did.map(d => '<div class="x-did">Added ' + swap(d) + '</div>').join('') : 'No pickup after it') + '</td><td>' + weekText(w) + '</td></tr>').join('')) : ''); }

// the only key this view writes is its own report copy (KEY)
const getS = k => root.browser.storage.local.get(k), putS = o => root.browser.storage.local.set(o);
// ---- your input (Stage 8, owner 9 Dec): the weekly own pick before seeing Sixth Man's, and why you made each move. Written to the
// evidence archive as owner events (journal.js ownerEvent); only on the PC, where the archive is. Nothing here changes any advice. ----
const nyDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
const addD = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = t => { const d = nyDay(t); const w = new Date(d + 'T12:00:00Z').getUTCDay(); return addD(d, -((w + 6) % 7)); };
const canRecord = () => !!(root.JOURNAL && root.EVID && root.EVID.local && root.EVID.local());
const MEM = {}; const LS = () => { try { const l = root.localStorage; l.getItem('x'); return l; } catch (e) { return { getItem: k => MEM[k] || null, setItem: (k, v) => { MEM[k] = v; } }; } }; // no localStorage: this session only
const auditState = lid => { const l = LS(); let a = null; try { a = l && JSON.parse(l.getItem('perfAudit:' + lid) || 'null'); } catch (e) { a = null; } return a && a.week === monday(Date.now()) ? a : { week: monday(Date.now()), sid: 'audit-' + lid + '-' + monday(Date.now()) }; };
const saveAudit = (lid, a) => { const l = LS(); if (l) l.setItem('perfAudit:' + lid, JSON.stringify(a)); };
const INTENTS = [['stream', 'Stream (a few games)'], ['hold', 'Keep long term'], ['injury', 'Injury cover'], ['other', 'Other']];
function names(st, lid) { st = st || {}; const y = Object.keys(st).filter(k => k.startsWith('yr:') && st[k] && String(st[k].lid) === String(lid)).map(k => st[k]).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
  const mine = y ? (y.rows || []).map(r => r.name).filter(Boolean) : []; const ros = ((st['bx:' + lid] || {}).views || {}).ros || {};
  const key = (root.NAMES && root.NAMES.key) || (n => n.toLowerCase()); const taken = new Set(((st['lgscan:' + lid] || {}).teams || []).flatMap(t => t.players || []).concat(mine).map(key));
  const all = Object.values(ros).map(p => p.n).filter(n => n && !taken.has(key(n))).slice(0, 600); return { mine, all }; }
function recorder(st, lid, rep, opt) { const full = !!(opt || {}).full; const line = (t, b) => '<div class="x-pfl"><i></i><span>' + t + '</span>' + (b || '') + '</div>';
  if (!canRecord()) { const t = 'Your own pick and the reasons for your moves are recorded on the PC (Settings → Performance).'; return !rep ? '' : full ? line(t) : '<div class="card"><div class="sub">' + t + '</div></div>'; }
  const a = auditState(lid); const off = LS().getItem('perfAskOff') === '1'; const cl = full ? 'x-bt x-quiet x-s' : 'lnk';
  const say = (a.saved ? 'This week\'s own pick is saved: ' + (a.pick ? esc(a.pick) : 'no move') + '. The result shows below once the matchup is over.' : a.skipped ? 'Skipped this week.' : 'This week\'s own pick isn\'t entered.') + (off ? ' The weekly question is off.' : a.saved || a.skipped ? ' Sixth Man asks again on Monday.' : '');
  const btns = (a.saved ? '' : '<button type="button" class="' + cl + '" data-pf="ask">Enter my own pick</button> ') + (off ? '<button type="button" class="' + cl + '" data-pf="on">Ask me every week</button>' : '');
  const L = rep && rep.leagues.find(x => String(x.lid) === String(lid)); const un = L ? L.decisions.filter(d => (d.intent || 'unknown') === 'unknown').slice(0, 6) : [];
  const ib = (d, join) => INTENTS.map(([k, t]) => '<button type="button" class="' + cl + '" data-pf="intent" data-lid="' + esc(lid) + '" data-dec="' + esc(d.id) + '" data-v="' + k + '">' + t + '</button>').join(join);
  if (full) return line(say, btns) + (un.length ? '<section class="x-card x-sch"><h2 class="x-h2">Why did you make these moves?</h2><p class="x-sb">Streams are measured as streams.</p><ul>' + un.map(d => '<li><span><span class="x-b">' + esc(d.add) + (d.drop ? ' for ' + esc(d.drop) : '') + '</span> <span class="x-sb x-nw">' + esc(d.effective || '') + '</span></span><span class="x-pills">' + ib(d, '') + '</span></li>').join('') + '</ul></section>' : '');
  const why = un.length ? '<div class="sub" style="margin-top:8px"><b>Why did you make these moves?</b> (streams are measured as streams)</div>' + un.map(d => '<div class="sub">' + esc(d.add) + (d.drop ? ' for ' + esc(d.drop) : '') + ' · ' + esc(d.effective || '') + '<br>' + ib(d, ' · ') + '</div>').join('') : '';
  return '<div class="card"><b>Your input</b><div class="sub">' + say + '</div>' + btns + why + '</div>'; }

// ---- the weekly question (16 Dec): one screen a week, over the desktop page before Sixth Man's own picks can be read, for every league
// at once. Saving notes the pick and, straight after, that the page was opened (the reveal). What you did comes from Yahoo. ----
const askLeagues = st => Object.keys(st).filter(k => /^yr:/.test(k) && st[k] && st[k].lid && (st[k].rows || []).length).map(k => ({ lid: String(st[k].lid), name: st[k].league || ((st['lgscan:' + st[k].lid] || {}).league) || 'League ' + st[k].lid })).filter((l, i, A) => A.findIndex(x => x.lid === l.lid) === i);
const openLeague = l => { const a = auditState(l.lid); return !a.saved && !a.skipped; };
let ASK = null;
function askHtml(ls, st) { const opt = xs => xs.map(n => '<option value="' + esc(n) + '">').join('');
  return '<div class="x-page x-dlg x-ask" role="dialog" aria-modal="true" aria-labelledby="pfT"><div><h2 id="pfT" class="x-h1">Your own pick this week</h2><p class="x-cq">Before you see Sixth Man’s: what would you do? Leave a league blank for no move.</p></div>'
    + ls.map((l, i) => { const N = names(st, l.lid); return '<fieldset><legend class="x-h2">' + esc(l.name) + '</legend><datalist id="pfL' + i + '">' + opt(N.all) + '</datalist><div class="x-duo" style="gap:12px"><label><span>Add</span><input class="x-field" id="pfA' + i + '" list="pfL' + i + '" autocomplete="off" placeholder="Nobody"></label><label><span>Drop</span><select class="x-field" id="pfD' + i + '"><option value="">Nobody</option>' + N.mine.map(n => '<option>' + esc(n) + '</option>').join('') + '</select></label></div></fieldset>'; }).join('')
    + '<label class="x-row x-chl"><input type="checkbox" id="pfB">I looked at Basketball Monster’s site first</label><div id="pfE" role="alert" class="x-err"></div>'
    + '<div class="x-col" style="gap:8px"><button type="button" class="x-bt x-main x-big" data-pf="save">Save and open Sixth Man</button><div class="x-duo"><button type="button" class="x-bt x-quiet" data-pf="skip">Skip this week</button><button type="button" class="x-bt x-quiet" data-pf="off">Stop asking</button></div></div></div>'; }
function cover() { const d = root.document; let o = d.getElementById('pfask'); if (!o) { o = d.createElement('div'); o.id = 'pfask'; o.className = 'x-cover'; d.body.appendChild(o); } return o; }
function uncover() { const o = root.document.getElementById('pfask'); if (o) o.remove(); ASK = null; }
async function ask(force) { const d = root.document; const st = await getS(null); let ls = askLeagues(st).filter(l => force ? !auditState(l.lid).saved : openLeague(l));
  // seen: this week's suggestions were already on screen before the first time it asked, so the answer isn't blind. It isn't asked then;
  // entered anyway (the button), it is kept but never measured as your own.
  { const docs = await root.EVID.local().all(); const seen = l => { const a = auditState(l.lid); const till = a.asked || (root.performance && root.performance.timeOrigin) || Date.now(); return docs.some(x => x.type === 'event' && x.lid === l.lid && /^displayed\|/.test(x.key) && x.revs.some(r => r.observedAt < till - 1000 && monday(r.observedAt) === a.week)); }; ls.forEach(l => { l.seen = seen(l); }); if (!force) ls = ls.filter(l => !l.seen); }
  if (!ls.length) { uncover(); return false; } const t = Date.now(); ls.forEach(l => { const a = auditState(l.lid); if (!a.asked) { a.asked = t; saveAudit(l.lid, a); } });
  ASK = { ls, at: t, all: ls.map(l => names(st, l.lid)) }; const o = cover(); o.innerHTML = askHtml(ls, st); const f = d.getElementById('pfA0'); if (f) f.focus(); return true; }
async function record(btn) { const J = root.JOURNAL; const doc = root.document; const k = btn.dataset.pf; const val = id => { const e = doc.getElementById(id); return e ? String(e.value || '').trim() : ''; };
  if (k === 'ask') { await ask(true); return; } if (k === 'on') { LS().setItem('perfAskOff', ''); }
  if (k === 'intent') await J.ownerEvent(btn.dataset.lid, 'intent', { decisionId: btn.dataset.dec, value: btn.dataset.v });
  if (k === 'skip' || k === 'off') { if (k === 'off') LS().setItem('perfAskOff', '1'); (ASK ? ASK.ls : []).forEach(l => { const a = auditState(l.lid); a.skipped = Date.now(); saveAudit(l.lid, a); }); uncover(); }
  if (k === 'save') { const A = ASK; if (!A) return; const picks = A.ls.map((l, i) => { const add = val('pfA' + i), drop = val('pfD' + i); return { l, add: add ? A.all[i].all.find(n => n.toLowerCase() === add.toLowerCase()) || null : '', typed: add, drop }; });
    const bad = picks.find(p => p.typed && !p.add) || picks.find(p => !p.typed && p.drop); if (bad) { doc.getElementById('pfE').textContent = bad.typed ? 'Choose ' + bad.typed + ' from the list in ' + bad.l.name + ' (only free agents are on it).' : 'You picked a player to drop in ' + bad.l.name + ' but nobody to add.'; btn.disabled = false; return; }
    const bbm = !!(doc.getElementById('pfB') || {}).checked, t = Date.now(); for (const p of picks) { const a = auditState(p.l.lid); await J.ownerEvent(p.l.lid, bbm ? 'manualbbm' : 'unaided', { decisionId: a.sid, action: p.add ? { add: { name: p.add }, drop: p.drop ? { name: p.drop } : null } : null, blind: !p.l.seen && !a.skipped, elapsedSec: Math.round((t - A.at) / 1000), leagues: A.ls.length, from: addD(nyDay(t), 1), horizon: 'ros' });
      a.saved = t; a.pick = p.add ? p.add + (p.drop ? ' for ' + p.drop : '') : null; saveAudit(p.l.lid, a); }
    await new Promise(r => setTimeout(r, 20)); for (const p of picks) await J.ownerEvent(p.l.lid, 'reveal', { decisionId: auditState(p.l.lid).sid }); uncover(); }
  if (k === 'save' || k === 'intent') await refresh(getS, putS, { force: true, register: root.PERF_REGISTER || [] }).catch(() => {});
  if (root.SIXTH && root.SIXTH.render) root.SIXTH.render(); }
if (root.document && root.document.addEventListener) { root.document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('[data-pf]'); if (!b || !canRecord()) return; e.preventDefault();
  b.disabled = true; record(b).catch(err => { const m = root.document.getElementById('pfE'); if (m) m.textContent = 'Not saved: ' + err.message; else if (root.SIXTH && root.SIXTH.toast) root.SIXTH.toast('Not saved: ' + err.message, 'bad'); b.disabled = false; }); });
  // the keyboard stays inside the question
  root.document.addEventListener('keydown', e => { const o = root.document.getElementById('pfask'); if (!o || !ASK || e.key !== 'Tab') return; const f = [...o.querySelectorAll('input,select,button')]; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && root.document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && root.document.activeElement === z) { e.preventDefault(); a.focus(); } }, true); }
// the desktop page opens covered when a league still has no answer this week, so the picks can't be read first; never longer than 4 s
// without the question showing, and never again this week once answered or skipped
function autoAsk() { const d = root.document; if (!d || !d.body || !d.body.classList.contains('desk') || !canRecord() || LS().getItem('perfAskOff') === '1' || LS().getItem('perfAskWeek') === monday(Date.now())) return;
  cover(); const t = setTimeout(() => { if (!ASK) uncover(); }, 4000);
  ask(false).then(on => { clearTimeout(t); if (!on) LS().setItem('perfAskWeek', monday(Date.now())); }).catch(() => uncover()); }

// on the PC: rebuild once the page has settled (no effect on the phone page, which has no archive)
if (root.browser && root.location && /^moz-extension:/.test(root.location.protocol)) autoAsk();
if (root.browser && root.location && /^moz-extension:/.test(root.location.protocol)) setTimeout(() => { try {
  loadRegister().then(reg => refresh(getS, putS, { register: reg })).catch(() => {}); } catch (e) { /* the view still shows the last copy */ } }, 5000);
function loadRegister() { return Promise.resolve(root.PERF_REGISTER || []); }

const U = { autoAsk, ask, html, refresh, slim, KEY, monday, auditState };
if (typeof module !== 'undefined' && module.exports) module.exports = U;
root.PERFUI = U;
})(typeof window !== 'undefined' ? window : globalThis);
