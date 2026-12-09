// A made-up league for the Performance phase tests (no owner data). Builds archive documents directly, the shape the evidence
// archive stores: { type, lid, key, revs: [{ payload, completeness, observedAt }] }.
// Lines are [g, p, 3, r, a, s, b, fg, fga, ft, fta, to].
const doc = (type, lid, key, payload, o) => ({ type, lid: lid || null, key: String(key), revs: [Object.assign({ payload, completeness: 'complete', observedAt: 1, recordId: type + key }, o || {})] });
const LID = '100';
const row = (pid, name, slot, o) => Object.assign({ pid, name, slot, elig: ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'Util', 'BN'], team: 'T' + pid, inj: '', locked: true, hasGame: true, game: 'final' }, o || {});
// line helpers
const L = (p, r, fg, fga, to, extra) => Object.assign([1, p, 0, r, 0, 0, 0, fg, fga, 0, 0, to], extra || {});
function build(o) { o = o || {}; const docs = [];
  docs.push(doc('rules', LID, 'settings', { scoring: 'cats', cats: o.cats || 'Field Goal Percentage (FG%), Points Scored (PTS), Total Rebounds (REB), Turnovers (TO)' }));
  (o.rosters || []).forEach(r => docs.push(doc('roster', LID, r.date, Object.assign({ tid: '1', rows: [] }, r))));
  Object.entries(o.lineups || {}).forEach(([d, rows]) => docs.push(doc('lineup', LID, d, { date: d, final: o.notFinal && o.notFinal.includes(d) ? false : true, rows, empty: [] })));
  Object.entries(o.stats || {}).forEach(([d, by]) => docs.push(doc('daystats', null, d, { date: d, by })));
  Object.entries(o.matchups || {}).forEach(([w, teams]) => docs.push(doc('matchup', LID, w, { week: +w, teams }, { completeness: o.unfinished && o.unfinished.includes(+w) ? 'partial' : 'complete' })));
  docs.push(doc('nbaschedule', null, '2026-27', { season: '2026-27', by: o.sched || {} }));
  (o.extra || []).forEach(d => docs.push(d));
  return docs; }
module.exports = { doc, row, L, build, LID };
