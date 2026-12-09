// Sixth Man Performance phase, Stage 5: how Basketball Monster's own Matchup Monster forecasts did (F01-F03). Measurement only: it
// reads the evidence archive, never a live store key, and nothing in the advice reads it (tools/test/t_perf_isolation.js).
// No forecast of our own and no adjustment: the native probability is scored exactly as Matchup Monster gave it.
(function (root) {
const R = root.REPLAY || require('./replay.js');
const BASELINE = 0.25; // a fixed 50% binary forecast
const TIES = 'excluded: Basketball Monster\'s tie convention is not verified (pure win chance or ties counted as half), so a tied category is neither a win nor a loss';
const BINS = 10;

// midnight in New York on an NBA date, as a UTC time: the official start of a Yahoo matchup day
function nyMidnight(date) { const [y, m, d] = date.split('-').map(Number); const guess = Date.UTC(y, m - 1, d, 5);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess));
  const g = t => +parts.find(p => p.type === t).value; const shown = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
  return guess - (shown - Date.UTC(y, m - 1, d)); }
const validP = p => typeof p === 'number' && isFinite(p) && p >= 0 && p <= 1;

// one matchup's forecast against Yahoo's result. Returns the cohort snapshots chosen by time alone, never by outcome.
function forWeek(tl, doc) { const revs = doc.revs.slice().sort((a, b) => (a.observedAt || 0) - (b.observedAt || 0)); const p0 = revs[revs.length - 1].payload;
  const wk = Object.keys(tl.weekDates).find(w => tl.weekDates[w].start === p0.start && tl.weekDates[w].end === p0.end);
  const base = { key: doc.key, start: p0.start, end: p0.end, week: wk ? +wk : null };
  if (!wk) return Object.assign(base, { status: 'excluded', reason: 'matchup-dates-unmatched' });
  const m = tl.matchups[wk]; if (!m || !m.complete) return Object.assign(base, { status: 'pending', reason: !m ? 'no-official-result-yet' : 'matchup-not-finished' });
  const t1 = p0.yahoo && p0.yahoo.t1, t2 = p0.yahoo && p0.yahoo.t2; // Yahoo's ids, never Basketball Monster's
  const A = t1 && m.teams[t1], B = t2 && m.teams[t2];
  if (!A || !B) return Object.assign(base, { status: 'excluded', reason: 'teams-unidentified' });
  if (A.opp != null && String(A.opp) !== t2) return Object.assign(base, { status: 'excluded', reason: 'opponent-mismatch' });
  const cutoff = nyMidnight(p0.start); const days = R.days(p0.start, p0.end);
  const snaps = []; const pre = revs.filter(e => e.observedAt != null && e.observedAt < cutoff).pop();
  if (pre) snaps.push({ cohort: 'pre-matchup', rev: pre });
  days.forEach((d, i) => { const a = nyMidnight(d), b = nyMidnight(R.addDay(d, 1)); const e = revs.find(x => x.observedAt != null && x.observedAt >= a && x.observedAt < b); if (e) snaps.push({ cohort: 'in-progress-day-' + (i + 1), rev: e }); });
  const undated = revs.filter(e => e.observedAt == null).length;
  const cats = tl.cats; const obs = [], skipped = [];
  snaps.forEach(s => { const W = s.rev.payload.bbmWin || {};
    const bad = Object.keys(W).filter(c => !validP(W[c])); if (bad.length) { skipped.push({ cohort: s.cohort, reason: 'probability-scale-invalid', cats: bad }); return; }
    Object.keys(W).forEach(c => { if (!cats.includes(c)) { skipped.push({ cohort: s.cohort, reason: 'category-not-in-league-scoring', cats: [c] }); return; }
      const sc = R.score(A.st, B.st, [c]); const r = sc.per[c];
      if (!r) { skipped.push({ cohort: s.cohort, reason: 'outcome-unscoreable', cats: [c] }); return; }
      obs.push({ cohort: s.cohort, week: +wk, cat: c, p: W[c], result: r.res, y: r.res === 'W' ? 1 : r.res === 'L' ? 0 : null, observedAt: s.rev.observedAt, hash: s.rev.hash || null }); }); });
  return Object.assign(base, { status: 'scored', cutoff, snapshots: snaps.map(s => ({ cohort: s.cohort, observedAt: s.rev.observedAt })), undatedRevisions: undated,
    noPreMatchupSnapshot: !pre, obs, skipped }); }

function brier(obs) { const bin = obs.filter(o => o.y != null); const ties = obs.filter(o => o.result === 'T').length;
  const blocks = new Set(obs.map(o => o.week)).size;
  if (!bin.length) return { n: 0, ties, blocks, brier: null, baseline: BASELINE, tieHandling: TIES };
  const b = bin.reduce((a, o) => a + (o.p - o.y) * (o.p - o.y), 0) / bin.length;
  const bins = Array.from({ length: BINS }, (_, i) => ({ from: i / BINS, to: (i + 1) / BINS, n: 0, meanP: null, observed: null, ties: 0 }));
  const idx = p => Math.min(BINS - 1, Math.floor(p * BINS)); const acc = bins.map(() => ({ p: 0, y: 0 }));
  bin.forEach(o => { const i = idx(o.p); bins[i].n++; acc[i].p += o.p; acc[i].y += o.y; }); obs.filter(o => o.result === 'T').forEach(o => { bins[idx(o.p)].ties++; });
  bins.forEach((x, i) => { if (x.n) { x.meanP = acc[i].p / x.n; x.observed = acc[i].y / x.n; } });
  return { n: bin.length, ties, blocks, brier: b, baseline: BASELINE, better: b < BASELINE, bins, tieHandling: TIES,
    expectedVsObservedPoints: 'unavailable: needs Basketball Monster\'s tie convention' }; }

// F03: change between repeated readings of the same native scenario. Only compatible pairs: the same matchup dates and teams, the
// same rosters on both sides, the same categories, the same planned-lineup state and the same recorded settings, both before the
// matchup started (a game played changes the question). A change is the provider updating, not an error.
function scenario(p) { return JSON.stringify({ start: p.start, end: p.end, t1: p.t1 && (p.t1.id != null ? p.t1.id : p.t1), t2: p.t2 && (p.t2.id != null ? p.t2.id : p.t2) }); }
function incompatible(a, b) { const x = a.payload, y = b.payload;
  if (scenario(x) !== scenario(y)) return 'different-matchup';
  if (JSON.stringify(x.sides || null) !== JSON.stringify(y.sides || null)) return 'roster-changed';
  if (JSON.stringify((x.cats || []).slice().sort()) !== JSON.stringify((y.cats || []).slice().sort())) return 'categories-differ';
  if (!!x.planned !== !!y.planned) return 'planned-lineup-state-differs';
  if (JSON.stringify(x.settings || null) !== JSON.stringify(y.settings || null)) return 'settings-differ';
  if (!x.sides || !y.sides) return 'roster-unrecorded';
  return null; }
function stability(docs) { const pairs = [], excluded = {};
  docs.forEach(d => { const revs = d.revs.filter(e => e.observedAt != null).sort((a, b) => a.observedAt - b.observedAt); if (revs.length < 2) return;
    const cutoff = revs[0].payload.start ? nyMidnight(revs[0].payload.start) : null;
    for (let i = 1; i < revs.length; i++) { const a = revs[i - 1], b = revs[i];
      const why = cutoff == null ? 'no-start-date' : b.observedAt >= cutoff ? 'in-progress' : incompatible(a, b);
      if (why) { excluded[why] = (excluded[why] || 0) + 1; continue; }
      const W1 = a.payload.bbmWin || {}, W2 = b.payload.bbmWin || {};
      Object.keys(W2).filter(c => validP(W1[c]) && validP(W2[c])).forEach(c => pairs.push({ key: d.key, cat: c, from: W1[c], to: W2[c], change: W2[c] - W1[c], hours: (b.observedAt - a.observedAt) / 3600e3,
        settingsRecorded: !!(a.payload.settings && b.payload.settings) })); } });
  const abs = pairs.map(p => Math.abs(p.change)).sort((a, b) => a - b); const med = v => v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null;
  return { n: pairs.length, meanAbs: abs.length ? abs.reduce((a, x) => a + x, 0) / abs.length : null, medianAbs: med(abs), meanSigned: pairs.length ? pairs.reduce((a, p) => a + p.change, 0) / pairs.length : null,
    medianHours: med(pairs.map(p => p.hours).sort((a, b) => a - b)), excluded, settingsUnrecorded: pairs.filter(p => !p.settingsRecorded).length, pairs,
    note: 'a change between readings of the same scenario is the provider updating, not a forecast error' }; }

function evaluate(docs, lid, opt) { const tl = R.timeline(docs, lid, opt); const fc = docs.filter(d => d.type === 'mmforecast' && d.lid === lid);
  const weeks = fc.map(d => forWeek(tl, d)); const obs = weeks.flatMap(w => w.obs || []);
  const cohorts = {}; [...new Set(obs.map(o => o.cohort))].forEach(c => { cohorts[c] = brier(obs.filter(o => o.cohort === c)); });
  return { lid, cats: tl.cats, cohorts, weeks: weeks.map(w => Object.assign({}, w, { obs: undefined, observations: (w.obs || []).length })), observations: obs,
    pending: weeks.filter(w => w.status === 'pending').map(w => w.key), excluded: weeks.filter(w => w.status === 'excluded').map(w => ({ key: w.key, reason: w.reason })),
    stability: stability(fc), limits: ['Matchup Monster\'s probability is scored as given; Sixth Man makes no forecast of its own', 'calibration says nothing about whether Sixth Man\'s advice helps'] }; }

const F = { evaluate, brier, stability, forWeek, nyMidnight, BASELINE, TIES };
if (typeof module !== 'undefined' && module.exports) module.exports = F;
root.FORECAST = F;
})(typeof window !== 'undefined' ? window : globalThis);
