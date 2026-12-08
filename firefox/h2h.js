// Live matchup totals (owner, 8 Dec, review F14): Yahoo's totals so far for both teams, per category, as given. No odds, spreads or
// projections of our own: the chances on the live card are Basketball Monster's Matchup Monster. Only context.js liveData reads it.
(function (root) {
  const LBL = { p: 'points', 3: '3-pointers', r: 'rebounds', a: 'assists', s: 'steals', b: 'blocks', to: 'turnovers', '2d': 'double-doubles', fg: 'field goals made', ft: 'free throws made', 'fg%': 'field goal %', 'ft%': 'free throw %' }; // full names: the panel shows no abbreviations
  const RATIO = { 'fg%': ['fg', 'fga'], 'ft%': ['ft', 'fta'] };
  // actual: { me: {p,3,...,fg,fga,ft,fta}, opp: {...} } from Yahoo's scoreboard
  function live(ctx, myIds, oppIds, actual) {
    const am = actual.me || {}, ao = actual.opp || {};
    const now = (x, c) => RATIO[c] ? (x[RATIO[c][1]] ? x[RATIO[c][0]] / x[RATIO[c][1]] : null) : (x[c] || 0);
    return { cats: ctx.cats.map(c => ({ c, label: LBL[c], unit: RATIO[c] ? 'pct' : '', nowMe: now(am, c), nowOpp: now(ao, c) })) };
  }
  root.H2H = { live, LBL };
  if (typeof module !== 'undefined') module.exports = root.H2H;
})(typeof window !== 'undefined' ? window : globalThis);
