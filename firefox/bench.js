// Sixth Man Performance phase, Stage 7: is Sixth Man better than the simple ways of choosing, and how much does its search cover?
// (C01-C06). Measurement only: reads the evidence archive, never feeds advice (tools/test/t_perf_isolation.js). Every comparison is a
// matched pair on the same roster, dates and outcomes; a missing comparator is "unavailable", never a zero or a win.
(function (root) {
const R = root.REPLAY || require('./replay.js');
const nyDate = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const STALE_H = 24; // a native list read more than a day before it was shown counts as stale (declared before any data was read)
const latest = d => d.revs[d.revs.length - 1];
const median = v => { const s = v.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = v => v.length ? v.reduce((a, x) => a + x, 0) / v.length : null;
// a snapshot's player id to what the replay matches on: name, NBA team and Yahoo id
const who = (s, id) => { const p = (s.players || {})[id] || []; return id == null ? null : { pid: p[2] || null, name: p[0] || null, team: p[1] || null }; };
// one snapshot per league, day and headline suggestion: the earliest of the day (rule fixed in advance, never the most flattering)
function snapshots(docs, lid) { const out = [], seen = new Set();
  docs.filter(d => d.type === 'candidates' && d.lid === lid).flatMap(d => d.revs.map(e => ({ key: d.key, at: e.observedAt, s: e.payload }))).filter(x => x.at != null).sort((a, b) => a.at - b.at)
    .forEach(x => { const head = (x.s.displayed || [])[0]; const k = nyDate(x.at) + '|' + (head ? head.join('>') : 'none'); if (seen.has(k)) return; seen.add(k); out.push(Object.assign(x, { head, day: nyDate(x.at) })); });
  return out; }
const weeksOf = r => (r.weeks || []).filter(w => w.status === 'complete');

// ---- C-benchmarks (estimand B on both sides): Sixth Man's headline suggestion vs Basketball Monster's top free agent and Yahoo's most
// added, from the same snapshot, the same start date (the day after it was shown) and the same horizon ----
function simpleBenchmarks(docs, lid, opt) { opt = opt || {}; const tl = R.timeline(docs, lid, opt); const rows = [];
  snapshots(docs, lid).forEach(x => { if (!x.head) return; const from = R.addDay(x.day, 1); const hz = (x.s.horizon && x.s.horizon.used) || 'ros';
    const mine = { add: who(x.s, x.head[0]), drop: who(x.s, x.head[1]), from, horizon: hz };
    ['bbmTop', 'yahooHot'].forEach(b => { const B = (x.s.benchmarks || {})[b]; const base = { snapshot: x.key, shownDay: x.day, benchmark: b, horizon: hz };
      if (!B) { rows.push(Object.assign(base, { status: 'unavailable', reason: 'benchmark-not-observed' })); return; }
      const sameAdd = B.add === x.head[0]; const drop = x.head[1] ? x.head[1] : null; // the same drop as Sixth Man's suggestion, always: a same-drop comparison
      const S = R.evaluateSuggestion(tl, mine, opt), Bm = R.evaluateSuggestion(tl, { add: who(x.s, B.add), drop: who(x.s, drop), from, horizon: hz, benchmark: b }, opt);
      const ws = weeksOf(S), wb = weeksOf(Bm); const pairs = ws.map(w => { const v = wb.find(q => q.week === w.week); return v ? { week: w.week, sixthman: w.suggestion.points, comparator: v.suggestion.points, diff: w.suggestion.points - v.suggestion.points } : null; }).filter(Boolean);
      rows.push(Object.assign(base, { dropPolicy: 'same-drop-as-sixthman', sameAdd, benchmarkAdd: B.add, rule: B.rule, nativeDSameDrop: B.sameDropD, nativeDSixthman: (x.s.evaluated || []).find(e => e[0] === drop && e[1] === x.head[0]) ? (x.s.evaluated.find(e => e[0] === drop && e[1] === x.head[0]) || [])[2] : null,
        status: pairs.length ? 'paired' : (S.status === 'pending' || Bm.status === 'pending') ? 'pending' : 'unscoreable', reason: pairs.length ? null : [S.reason, Bm.reason].filter(Boolean).join(', ') || 'no-complete-week-for-both', pairs })); }); });
  return { rows, summary: summarise(rows.filter(r => r.status === 'paired').flatMap(r => r.pairs.map(p => Object.assign({ benchmark: r.benchmark }, p)))) }; }
function summarise(pairs) { const by = {}; pairs.forEach(p => { (by[p.benchmark] = by[p.benchmark] || []).push(p.diff); });
  return Object.fromEntries(Object.entries(by).map(([b, v]) => [b, { n: v.length, blocks: new Set(pairs.filter(p => p.benchmark === b).map(p => p.week)).size, mean: mean(v), median: median(v), positive: v.filter(x => x > 0).length, zero: v.filter(x => x === 0).length, negative: v.filter(x => x < 0).length }])); }

// ---- C01/C06: the owner's own audits. For one situation: the unaided choice (or a manual Basketball Monster search) recorded BEFORE the
// reveal, then the choice after seeing Sixth Man. Recorded with journal.ownerEvent kinds unaided / manualbbm / reveal / assisted. ----
function auditPairs(docs, lid, opt) { opt = opt || {}; const tl = R.timeline(docs, lid, opt); const ev = docs.filter(d => d.type === 'event' && d.lid === lid && /^owner\|/.test(d.key)).map(d => Object.assign({ at: latest(d).observedAt }, latest(d).payload));
  const sit = {}; ev.filter(e => /^owner-(unaided|manualbbm|reveal|assisted)$/.test(e.kind)).forEach(e => { const s = sit[e.decisionId] = sit[e.decisionId] || {}; s[e.kind.slice(6)] = e; });
  const rows = Object.entries(sit).map(([id, s]) => { const pre = s.unaided || s.manualbbm; const base = { situation: id, comparator: s.unaided ? 'owner-unaided' : s.manualbbm ? 'manual-bbm' : null };
    if (!pre) return Object.assign(base, { status: 'unavailable', reason: 'no-unaided-record' });
    if (!s.reveal) return Object.assign(base, { status: 'unscoreable', reason: 'reveal-time-unrecorded' });
    if (!(pre.at < s.reveal.at)) return Object.assign(base, { status: 'excluded', reason: 'recorded-after-reveal' });
    if (!s.assisted) return Object.assign(base, { status: 'pending', reason: 'assisted-choice-unrecorded' });
    const time = pre.elapsedSec != null && s.assisted.elapsedSec != null ? pre.elapsedSec - s.assisted.elapsedSec : null; // C06: seconds saved
    const from = s.assisted.from || pre.from || R.addDay(nyDate(s.reveal.at), 1); const hz = s.assisted.horizon || pre.horizon || 'ros';
    const mv = a => a && a.add ? a : null; const A = mv(s.assisted.action), U = mv(pre.action); let res;
    if (A && U) { const a = R.evaluateSuggestion(tl, Object.assign({ from, horizon: hz }, A), opt), u = R.evaluateSuggestion(tl, Object.assign({ from, horizon: hz }, U), opt);
      res = weeksOf(a).map(w => { const v = weeksOf(u).find(q => q.week === w.week); return v ? { week: w.week, diff: w.suggestion.points - v.suggestion.points } : null; }).filter(Boolean); }
    else if (A && !U) { const a = R.evaluatePickup(tl, Object.assign({ effectiveDate: from, horizon: hz }, A), opt); res = weeksOf(a).map(w => ({ week: w.week, diff: w.delta })); } // unaided = hold
    else if (!A && U) { const u = R.evaluateSuggestion(tl, Object.assign({ from, horizon: hz }, U), opt); res = weeksOf(u).map(w => ({ week: w.week, diff: -w.delta })); } // assisted = no move
    else res = [];
    const same = !A && !U || A && U && A.add && U.add && A.add.name === U.add.name && (A.drop || {}).name === (U.drop || {}).name;
    return Object.assign(base, { status: same ? 'paired-same-choice' : res.length ? 'paired' : 'pending', pairs: same ? [] : res, sameChoice: same, timeSavedSec: time, procedure: pre.procedure || null, pages: pre.pages != null ? pre.pages : null }); });
  const paired = rows.filter(r => r.status === 'paired').flatMap(r => r.pairs.map(p => Object.assign({ benchmark: r.comparator }, p)));
  const t = rows.map(r => r.timeSavedSec).filter(x => x != null);
  return { rows, summary: summarise(paired), sameChoice: rows.filter(r => r.sameChoice).length, timeSaved: { n: t.length, medianSec: median(t), note: 'owner\'s active time only; sync time is separate' } }; }

// ---- C02-C05: search evidence from the candidate snapshots ----
function searchEvidence(docs, lid) { const S = snapshots(docs, lid); const exp = [], fid = { audited: 0, illegal: 0, mismatched: 0, stale: 0, ownerFiltered: 0, cases: [] };
  S.forEach(x => { const s = x.s; const pool = s.pool || [], prot = new Set((s.protect || []).map(String)), roster = new Set((s.roster || []).map(String));
    const legal = e => (!pool.length || pool.includes(e[1])) && roster.has(e[0]) && !prot.has(e[0]);
    const ok = (s.evaluated || []).filter(e => legal(e) && (e[3] !== 'add' || e[4] === true)); // extra rows only when Basketball Monster confirmed the exact swap
    const base = ok.filter(e => e[3] !== 'add'), all = ok; const best = v => v.length ? Math.max(...v.map(e => e[2])) : null;
    if (base.length) exp.push({ snapshot: x.key, day: x.day, horizon: (s.horizon || {}).used || 'ros', base: best(base) * 100, combined: best(all) * 100, gain: (best(all) - best(base)) * 100,
      fromExpanded: best(all) > best(base), unconfirmedLeftOut: (s.evaluated || []).filter(e => e[3] === 'add' && e[4] !== true).length });
    (s.displayed || []).forEach(([add, drop]) => { fid.audited++; const why = [];
      if (pool.length && !pool.includes(add)) why.push('illegal:add-not-a-free-agent'); if (drop && !roster.has(drop)) why.push('mismatched:drop-not-on-roster');
      if (drop && prot.has(drop)) { fid.ownerFiltered++; why.push('owner-filter:drop-protected'); }
      const rt = (s.horizon || {}).readTs; if (rt && x.at - rt > STALE_H * 3600e3) why.push('stale:native-list-older-than-' + STALE_H + 'h');
      if (why.some(w => /^illegal/.test(w))) fid.illegal++; if (why.some(w => /^mismatched/.test(w))) fid.mismatched++; if (why.some(w => /^stale/.test(w))) fid.stale++;
      if (why.length) fid.cases.push({ snapshot: x.key, add, drop, why }); }); });
  // C04: first seen available (in the Pickups pool of a snapshot, or on a Find Free Agents list) to first shown; bounded by the reads
  const avail = []; S.forEach(x => (x.s.pool || []).forEach(id => avail.push({ id: String(id), at: x.at })));
  docs.filter(d => d.type === 'fapool' && d.lid === lid).forEach(d => d.revs.forEach(e => { if (e.observedAt != null) (e.payload.adds || []).forEach(id => avail.push({ id: String(id), at: e.observedAt })); }));
  const reads = [...new Set(S.map(x => x.at).concat(docs.filter(d => d.type === 'fapool' && d.lid === lid).flatMap(d => d.revs.map(e => e.observedAt)).filter(x => x != null)))].sort((a, b) => a - b);
  const lat = []; const shown = {}; S.forEach(x => (x.s.displayed || []).forEach(([add]) => { if (shown[add] == null) shown[add] = x.at; }));
  Object.entries(shown).forEach(([id, at]) => { const first = Math.min(...avail.filter(a => a.id === id).map(a => a.at)); if (!isFinite(first)) return;
    const prior = reads.filter(t => t < first).pop(); lat.push({ id, firstSeen: first, shown: at, lowerH: (at - first) / 3600e3, upperH: prior != null ? (at - prior) / 3600e3 : null, leftCensored: prior == null }); });
  const gains = exp.map(e => e.gain);
  return { snapshots: S.length,
    expanded: { n: exp.length, withGain: exp.filter(e => e.fromExpanded).length, meanGainPp: mean(gains), medianGainPp: median(gains), rows: exp, note: 'best tested pair with the extra free agents vs Find Free Agents\' lists alone, same snapshot; requests per sweep are not archived' },
    fidelity: Object.assign(fid, { note: 'owner filters counted apart; stale = native list read more than ' + STALE_H + ' h before it was shown' }),
    latency: { n: lat.length, medianLowerH: median(lat.map(l => l.lowerH)), rows: lat, note: 'between the reads that bracket it, not the real moment he became available' },
    coverage: 'Find Free Agents lists its top 20 per drop plus up to 40 extra free agents: never the whole pool, never called exhaustive' }; }
// C02: an owner-approved deeper search (journal.ownerEvent 'searchaudit' with snapshot hash, best tested points, pages, minutes)
function searchGap(docs, lid) { const ev = docs.filter(d => d.type === 'event' && d.lid === lid && /^owner\|searchaudit\|/.test(d.key)).map(d => latest(d).payload);
  if (!ev.length) return { status: 'unavailable', reason: 'no owner-approved deeper search recorded' };
  const snaps = Object.fromEntries(docs.filter(d => d.type === 'candidates' && d.lid === lid).map(d => [d.key, latest(d).payload]));
  const rows = ev.map(a => { const s = snaps[a.snapshot]; if (!s) return { snapshot: a.snapshot, status: 'unmatched' };
    const app = Math.max(...(s.evaluated || []).filter(e => e[3] !== 'add' || e[4] === true).map(e => e[2])) * 100;
    return { snapshot: a.snapshot, status: 'matched', appBestPp: app, auditBestPp: a.bestPp, gapPp: a.bestPp - app, pages: a.pages != null ? a.pages : null, minutes: a.minutes != null ? a.minutes : null, coverage: a.coverage || null }; });
  const m = rows.filter(r => r.status === 'matched'); return { status: m.length ? 'available' : 'unavailable', n: m.length, meanGapPp: mean(m.map(r => r.gapPp)), rows }; }

const B = { simpleBenchmarks, auditPairs, searchEvidence, searchGap, snapshots, STALE_H };
if (typeof module !== 'undefined' && module.exports) module.exports = B;
root.BENCH = B;
})(typeof window !== 'undefined' ? window : globalThis);
