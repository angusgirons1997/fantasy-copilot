// Team strategy data helpers: Basketball Monster's numbers only, no verdicts.
//  · catWin: your projected share of teams beaten in each category (Analysis Monster), shown as given
//  · analyst tags: read for display only. They judge general fantasy value, not your build, so they never drive anything.
(function (root) {
  // full category names: the panel never shows abbreviations
  const NAME = { p: 'points', 3: '3-pointers', r: 'rebounds', a: 'assists', s: 'steals', b: 'blocks', 'fg%': 'field goal %', 'ft%': 'free throw %', to: 'turnovers', '2d': 'double-doubles', fg: 'field goals made', ft: 'free throws made' };
  const name = c => NAME[c] || c; const Name = c => { const n = name(c); return n.charAt(0).toUpperCase() + n.slice(1); };
  // NBA team codes in words (Yahoo and Basketball Monster both use codes)
  const TEAMN = { ATL: 'Atlanta', BOS: 'Boston', BKN: 'Brooklyn', BRK: 'Brooklyn', CHA: 'Charlotte', CHO: 'Charlotte', CHI: 'Chicago', CLE: 'Cleveland', DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GS: 'Golden State', GSW: 'Golden State', HOU: 'Houston', IND: 'Indiana', LAC: 'LA Clippers', LAL: 'LA Lakers', MEM: 'Memphis', MIA: 'Miami', MIL: 'Milwaukee', MIN: 'Minnesota', NO: 'New Orleans', NOP: 'New Orleans', NY: 'New York', NYK: 'New York', OKC: 'Oklahoma City', ORL: 'Orlando', PHI: 'Philadelphia', PHO: 'Phoenix', PHX: 'Phoenix', POR: 'Portland', SAC: 'Sacramento', SA: 'San Antonio', SAS: 'San Antonio', TOR: 'Toronto', UTA: 'Utah', UTAH: 'Utah', WAS: 'Washington', WSH: 'Washington' };

  // your projected share of teams beaten in each category (BBM's "You vs Team" colours: win 1, tie ½, loss 0)
  function catWin(bs, cats) { if (!bs || !bs.teams) return null; const opp = bs.teams.filter(t => !t.me && t.vcat && Object.keys(t.vcat).length); if (opp.length < 3) return null;
    // on the projected totals, as its own Win% is (its colours call close ones even, so they undercount: 10 Dec); the colours only without totals
    const me = bs.teams.find(t => t.me), n = t => t && t.tot && t.tot[c0] != null ? +t.tot[c0] : null; let c0 = null;
    const out = {}; cats.forEach(c => { c0 = c; const a = n(me); const v = opp.map(t => { const b = n(t); return a != null && b != null ? (c === 'to' ? b - a : a - b) : t.vcat[c]; }).filter(x => x != null); if (v.length) out[c] = v.reduce((a, x) => a + (x > 0 ? 1 : x === 0 ? 0.5 : 0), 0) / v.length; }); return out; }

  // the latest analyst tag on a player, word for word (e.g. "Droppable 12 teams"), ignoring ones over a month old. Display only.
  function tagOf(p, maxH) { maxH = maxH || 30 * 24; const n = ((p && p.notes) || []).filter(x => x && x.tag && (x.age == null || x.age <= maxH)).sort((a, b) => (a.age || 0) - (b.age || 0))[0];
    return n ? { tag: n.tag + (n.tagNote ? ' ' + n.tagNote : ''), by: n.by, text: n.text || '', age: n.age } : null; }

  // names on other rosters that BBM's list doesn't carry (usually long injuries): shown, never silently skipped
  function missing(names, find) { return (names || []).filter(n => !find(n)); }

  root.STRAT = { NAME, name, Name, TEAMN, catWin, tagOf, missing };
  if (typeof module !== 'undefined') module.exports = root.STRAT;
})(typeof window !== 'undefined' ? window : globalThis);
