// The iPhone widget's feed (owner, 18 Dec 2026): this week's matchup in every league, small enough for a widget to fetch.
// GET /widget on the phone server. Yahoo's live score and totals (`ylive:`) as they are, each category marked won, lost or
// tied on those totals, and Matchup Monster's expected categories for the week (the sum of its chances, `mmw:`). No model of ours.
'use strict';
const LABEL = { p: 'PTS', 3: '3PM', r: 'REB', a: 'AST', s: 'STL', b: 'BLK', 'fg%': 'FG%', 'ft%': 'FT%', to: 'TO', fg: 'FGM', ft: 'FTM', '2d': 'DD' };
const LOWER = new Set(['to']); // fewer turnovers wins

function feed(copy) {
  const S = (copy && copy.store) || {};
  const leagues = (S.leagueList || []).map(L => {
    const y = S['ylive:' + L.lid]; if (!y || !y.me || !y.opp) return { name: L.league, lid: L.lid, none: true };
    const m = S['mmw:' + L.league + ':' + y.start] || null;
    const keys = (m && m.cats) || Object.keys(LABEL).filter(k => y.me.st && k in y.me.st && k in (y.opp.st || {}));
    const cats = keys.map(k => { const a = y.me.st && y.me.st[k], b = y.opp.st && y.opp.st[k];
      const lead = a == null || b == null ? null : a === b ? 0 : (a > b) !== LOWER.has(k) ? 1 : -1;
      return { k, c: LABEL[k] || k, me: a == null ? null : a, opp: b == null ? null : b, lead }; });
    const exp = m && m.bbmWin && m.opp === y.opp.name ? Math.round(keys.reduce((s, k) => s + (+m.bbmWin[k] || 0), 0) * 10) / 10 : null;
    const ties = Math.max(0, keys.length - (+y.me.score || 0) - (+y.opp.score || 0));
    return { name: L.league, lid: L.lid, week: y.week, start: y.start, end: y.end, status: y.status, at: y.ts || null, n: keys.length,
      me: { name: y.me.name, score: +y.me.score || 0, left: y.me.games ? y.me.games.remaining : null },
      opp: { name: y.opp.name, score: +y.opp.score || 0, left: y.opp.games ? y.opp.games.remaining : null },
      ties, exp, cats,
      url: 'https://basketball.fantasysports.yahoo.com/nba/' + L.lid + '/matchup?week=' + y.week + '&mid1=' + y.me.tid + '&mid2=' + y.opp.tid };
  });
  return { at: (copy && copy.at) || null, leagues };
}
module.exports = { feed, LABEL };
