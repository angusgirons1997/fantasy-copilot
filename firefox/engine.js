// Season engine: matches Yahoo and Basketball Monster rosters and places Basketball Monster's own daily lineup in legal Yahoo spots. Pure functions (no DOM).
(function (root) {
  const LBL = { p: 'points', 3: '3-pointers', r: 'rebounds', a: 'assists', s: 'steals', b: 'blocks', to: 'turnovers', '2d': 'double-doubles', fg: 'field goals made', ft: 'free throws made', 'fg%': 'field goal %', 'ft%': 'free throw %' } // full names: the panel shows no abbreviations;
  const NM = root.NAMES || require('./names.js'); const key = NM.key; // one name rule for every page (names.js)
  const last = n => key(n).split(' ').pop(); // surname only: kept for the cautious "is he really gone?" check below
  // match Yahoo roster entries to BBM rows: saved id link, else the one rule in names.js
  function matchPlayers(yrows, bbm, idmap) {
    const pairs = [], unmatched = [], used = new Set();
    yrows.forEach(y => {
      const nm = typeof y === 'string' ? y : y.name, team = typeof y === 'string' ? '' : y.team, pid = typeof y === 'string' ? null : y.pid;
      let hit = null;
      if (pid && idmap && idmap[pid]) hit = bbm.find(b => b.bbm === idmap[pid] && !used.has(b));
      if (!hit) hit = NM.pick(bbm.filter(b => !used.has(b)), nm, team);
      if (hit) { used.add(hit); pairs.push({ y: nm, pid, b: hit }); } else unmatched.push(nm);
    });
    return { pairs, unmatched };
  }

  // the newest analyst note as written: shown, never scored (the keyword scoring was retired 29 Nov)
  function noteView(pl) { const N = (pl.notes || []).filter(x => x && x.text); if (!N.length) return null; const f = N.slice().sort((a, b) => (a.age || 1e9) - (b.age || 1e9))[0]; return { text: f.text, by: f.by, age: f.age }; }
  const DEFSLOTS = { 9: ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'Util', 'Util', 'Util'], 11: ['PG', 'SG', 'G', 'G', 'SF', 'PF', 'F', 'C', 'Util', 'Util'] };
  function eligFromPos(pos) { const e = new Set(['Util']); (pos || []).forEach(p => { e.add(p); if (p === 'PG' || p === 'SG') e.add('G'); if (p === 'SF' || p === 'PF') e.add('F'); }); return e; }

  // ---------- slots / matching ----------
  function canFit(players, slots, eligOf) { // bipartite matching
    const match = new Array(slots.length).fill(-1);
    function tryP(i, seen) { for (let j = 0; j < slots.length; j++) { if (seen[j] || !eligOf(players[i]).has(slots[j])) continue; seen[j] = true; if (match[j] < 0 || tryP(match[j], seen)) { match[j] = i; return true; } } return false; }
    for (let i = 0; i < players.length; i++) if (!tryP(i, new Array(slots.length).fill(false))) return null;
    const asg = {}; match.forEach((i, j) => { if (i >= 0) asg[players[i].name] = slots[j]; }); return asg;
  }

  // ---------- context ----------
  function build(model, opts) {
    opts = opts || {};
    const cats = model.cats.filter(c => LBL[c]);
    const need = Math.floor(cats.length / 2) + 1;
    const nd = model.days.length;
    const slots = opts.slots || DEFSLOTS[cats.length] || DEFSLOTS[9];
    const yel = {}; (opts.yahooRows || []).forEach(r => yel[key(r.name)] = new Set(r.elig.filter(x => x !== 'BN' && x !== 'IL' && x !== 'IL+')));
    const eligOf = pl => pl._el || (pl._el = yel[key(pl.name)] || eligFromPos(pl.pos));
    const today = opts.today || null; // 'YYYY-MM-DD' US date
    const open = model.days.map((d, i) => !(today && d.date && d.date < today));
    const meSide = opts.swap ? 1 : 0;
    const P = model.players.map((p, i) => Object.assign({}, p, { idx: i }));
    // Yahoo is the word on the injured list: a player of yours in an IL spot whom Yahoo still lists as out stays there and is never
    // planned as a starter (BBM can show him as only questionable). He's planned back once Yahoo clears him.
    const yIL = new Set((opts.yahooRows || []).filter(r => /^IL/.test(r.slot || '') && /^(O|OUT|INJ|IL|NA|SUSP)$/i.test(String(r.inj || '').trim())).map(r => key(r.name)));
    const markIL = () => { if (yIL.size) P.forEach(p => { if (p.side === meSide && p.type !== 'fa' && yIL.has(key(p.name))) p.type = 'ir'; }); }; markIL();
    // anyone in an injured-list spot on Yahoo, whatever his status: dropping him frees no roster spot, so he's never a pickup's drop
    const ilSlot = new Set((opts.yahooRows || []).filter(r => /^IL/.test(r.slot || '')).map(r => key(r.name)));
    // reconcile with a newer Yahoo roster (BBM can lag hours behind pickups)
    ctx0reconcile: if (opts.roster && opts.roster.length >= 8) {
      const meS = opts.swap ? 1 : 0; const pool = []; const seenK = new Set(); P.filter(p => p.side === meS).sort((a, b) => (a.type === 'fa') - (b.type === 'fa')).forEach(p => { const k = key(p.name); if (!seenK.has(k)) { seenK.add(k); pool.push(p); } });
      const mt = matchPlayers(opts.roster, pool, opts.idmap || {}); const onY = new Set(mt.pairs.map(x => x.b));
      P._recon = { gone: [], joined: [], unmatched: mt.unmatched, pairs: mt.pairs.filter(x => x.pid && x.b.bbm).map(x => ({ pid: x.pid, bbm: x.b.bbm })) };
      const joined = mt.pairs.map(x => x.b).filter(p => p.type === 'fa');
      // gone: on BBM's copy of your roster but not on Yahoo's. A Yahoo name BBM can't match only holds back a player with the same surname
      const unL = new Set(mt.unmatched.map(n => last(n)));
      const gone = P.filter(p => p.side === meS && p.type !== 'fa' && !onY.has(pool.find(q => key(q.name) === key(p.name))) && !unL.has(last(p.name)));
      if (gone.length > 4 || joined.length > 4) break ctx0reconcile; // too different: don't guess
      gone.forEach(p => { p.type = 'fa'; p.games = p.games.map(g => g && Object.assign({}, g, { on: false })); p._gone = true; });
      joined.forEach(j => P.filter(p => p.side === meS && key(p.name) === key(j.name)).forEach(p => { p.type = 'cur'; p._joined = true; }));
      P._recon.gone = gone.map(p => p.name); P._recon.joined = joined.map(p => p.name);
    }
    markIL(); // again, for players BBM didn't yet show on your roster (they come back from the reconcile as 'cur')
    const mine = P.filter(p => p.side === meSide && p.type !== 'fa');
    const opp = P.filter(p => p.side !== meSide && p.type !== 'fa');
    const fas = P.filter(p => p.side === meSide && p.type === 'fa');
    const ctx = { recon: P._recon || null, model, cats, need, nd, slots, eligOf, open, mine, opp, fas, meName: meSide ? model.opp : model.me, oppName: meSide ? model.me : model.opp };
    ctx.ilSlot = ilSlot;
    ctx.obj = opts.obj === 'cats' ? 'cats' : 'win'; ctx.punt = (opts.punt || []).filter(c => cats.includes(c));
    const setList = arr => { const L = []; arr.forEach(pl => pl.games.forEach(g => { if (g && g.on) L.push({ pl, g }); })); return L; };
    ctx.setMine = setList(mine); ctx.setOpp = setList(opp);
    return ctx;
  }

  // ---------- the week's lineups (owner, 29 Nov: Basketball Monster chooses, Sixth Man ranks nobody) ----------
  // Who starts each day is Basketball Monster's Team Lineup Schedule (src(date) = its active players). A day it hasn't given keeps the
  // starters Yahoo has (or Matchup Monster's ticks when no Yahoo copy is read). Nobody Yahoo lists as out or keeps on the injured list
  // starts, and nobody is moved up into a spot that leaves free: the page says so instead.
  function lineup(ctx, roster, src) {
    const out = [];
    for (let d = 0; d < ctx.nd; d++) {
      const avail = roster.filter(r => d >= r.from && d <= r.to).map(r => r.pl).filter(pl => pl.games[d]);
      if (!ctx.open[d]) { avail.forEach(pl => { if (pl.games[d].on) out.push({ pl, g: pl.games[d] }); }); continue; } // played days stay as Yahoo had them
      const want = src(ctx.model.days[d].date); const picked = pl => want ? want.has(key(pl.name)) : !!pl.games[d].on;
      const cand = avail.filter(pl => !pl.games[d].zero && pl.type !== 'ir' && picked(pl));
      const chosen = []; for (const pl of cand) { if (chosen.length >= ctx.slots.length) break; if (canFit(chosen.concat([pl]), ctx.slots, ctx.eligOf)) chosen.push(pl); }
      chosen.forEach(pl => out.push({ pl, g: pl.games[d] }));
    }
    return out;
  }
  function plan(model, opts) {
    opts = opts || {}; const ctx = build(model, opts); const nd = ctx.nd;
    // opts.bbmLu: { date: { start: [names], bench, out, bad } } from Team Lineup Schedule; opts.yStart: { date: [names] } Yahoo's starters
    const setOf = a => new Set((a || []).map(x => key(typeof x === 'string' ? x : x.name)));
    const srcOf = date => { const b = opts.bbmLu && opts.bbmLu[date]; if (b && !b.bad) return 'bbm'; return opts.yStart && opts.yStart[date] ? 'yahoo' : 'ticks'; };
    const src = date => { const w = srcOf(date); return w === 'bbm' ? setOf(opts.bbmLu[date].start) : w === 'yahoo' ? setOf(opts.yStart[date]) : null; };
    const full = pl => ({ pl, from: 0, to: nd - 1 }); const roster0 = ctx.mine.map(full); let roster = roster0;
    const firstOpen = ctx.open.indexOf(true); const moves = [];
    const waitTill = {}; Object.entries((opts.rules || {}).waiverUntil || {}).forEach(([k, d]) => waitTill[key(k)] = d);
    const dayOK = (f, d) => !waitTill[key(f.name)] || (model.days[d] && model.days[d].date >= waitTill[key(f.name)]);
    const gamesFrom = (pl, d) => pl.games.filter((g, i) => g && i >= d && !g.zero).length;
    // the pickup is Find Free Agents' (opts.board.picks); the plan only places it on the first day he can be added and has a game
    const picks = (opts.board && opts.board.picks) || []; const adds = Math.max(0, opts.addsLeft == null ? 2 : opts.addsLeft);
    for (const bp of picks.slice(0, adds)) { if (firstOpen < 0) break;
      const f = ctx.fas.find(x => key(x.name) === key(bp.add) && !roster.some(r => r.pl === x)); const k = bp.drop ? roster.find(r => r.to === nd - 1 && !r.added && key(r.pl.name) === key(bp.drop)) : null;
      if (!f || (bp.drop && !k)) continue;
      let d = f.games.findIndex((g, i) => g && i >= firstOpen && !g.zero && dayOK(f, i)); if (d < 0) d = model.days.findIndex((x, i) => i >= firstOpen && dayOK(f, i));
      if (d < 0 || (k && k.from > d)) continue;
      roster = roster.filter(r => r !== k).concat(k ? [{ pl: k.pl, from: k.from, to: d - 1, dropped: true }] : [], [{ pl: f, from: d, to: nd - 1, added: true }]);
      const mv = { board: true, open: !k, add: f.name, addTeam: f.team, addPos: f.pos, drop: k ? k.pl.name : null, day: d, date: model.days[d].date, label: model.days[d].label, futWk: bp.season || 0, score: bp.season || 0, verdict: 'long',
        picked: !!bp.picked, forced: !!bp.picked, games: gamesFrom(f, d), dropGames: k ? gamesFrom(k.pl, d) : 0, alts: [], cats: [], catWeek: [], catLater: [], hAdd: null, hDrop: null, next: null, why: null, dropOpts: [] };
      if (k) mv.dropOpts = [{ name: k.pl.name, score: mv.score, futWk: mv.futWk, day: d, date: mv.date, label: mv.label, injured: false, rank: k.pl.sr || k.pl.rank, games: mv.dropGames, addGames: mv.games, catWeek: [], catLater: [], verdict: 'long', next: null, note: noteView(k.pl), why: null }];
      moves.push(mv);
    }
    const list = lineup(ctx, roster, src); const keyOf = L => new Set(L.map(x => x.pl.name + '|' + x.g.day)); const setK = keyOf(ctx.setMine), planK = keyOf(list);
    const bbmSaid = (date, pl) => { const b = opts.bbmLu && opts.bbmLu[date]; if (!b || b.bad) return null; const k = key(pl.name); return ['start', 'bench', 'out'].find(w => (b[w] || []).some(x => key(x.name) === k)) || 'unlisted'; };
    const days = model.days.map((dd, d) => {
      const pool = roster.filter(r => d >= r.from && d <= r.to && r.pl.games[d]).map(r => r.pl);
      const start = pool.filter(pl => planK.has(pl.name + '|' + d)), bench = pool.filter(pl => !planK.has(pl.name + '|' + d));
      const asg = canFit(start, ctx.slots, ctx.eligOf) || {};
      return { label: dd.label, date: dd.date, open: ctx.open[d], src: srcOf(dd.date), bad: (opts.bbmLu && opts.bbmLu[dd.date] && opts.bbmLu[dd.date].bad) || null, start: start.map(pl => ({ name: pl.name, slot: asg[pl.name], opp: pl.games[d].opp, bbm: bbmSaid(dd.date, pl) })),
        bench: bench.map(pl => ({ name: pl.name, opp: pl.games[d].opp, zero: pl.games[d].zero || pl.type === 'ir', il: pl.type === 'ir', bbm: bbmSaid(dd.date, pl) })),
        toStart: start.filter(pl => !setK.has(pl.name + '|' + d)).map(pl => pl.name), toBench: ctx.setMine.filter(x => x.g.day === d && !planK.has(x.pl.name + '|' + d)).map(x => x.pl.name + (roster.some(r => r.pl.name === x.pl.name && d >= r.from && d <= r.to) ? '' : ' (dropped)')) };
    });
    // Matchup Monster's game ticks for your side (free-agent rows of planned adds included), so its numbers read the planned lineup
    const select = {}; const meSide = opts.swap ? 1 : 0;
    model.players.filter(p => p.side === meSide).forEach(p => p.games.forEach((g, d) => { if (g && g.cb && ctx.open[d]) select[g.cb] = planK.has(p.name + '|' + d) && roster.some(r => r.pl.name === p.name && d >= r.from && d <= r.to); }));
    // the categories as Matchup Monster gives them (its chance you win each), nothing of our own
    const W = model.bbmWin || {}; const cats = ctx.cats.filter(c => W[c] != null).map(c => { const p = opts.swap ? 1 - W[c] : W[c]; return { c, label: LBL[c], bbm: p, p }; });
    return { league: model.league, me: ctx.meName, opp: ctx.oppName, start: model.start, end: model.end, need: ctx.need, ncat: ctx.cats.length, obj: ctx.obj, Ecats: cats.reduce((t, x) => t + x.p, 0),
      cats, moves, boardConflict: false, boardImpact: null, holds: [], test: null, streams: null, W: {},
myGames: { set: ctx.setMine.length, plan: list.length },
      faNames: [...new Set(ctx.fas.map(f => f.name))].sort(), rosterNames: roster.filter(r => r.to === nd - 1).map(r => r.pl.name), mineNames: ctx.mine.map(p => p.name), recon: ctx.recon, days, select, slots: ctx.slots };
  }
  const api = { plan, build, noteView, key, LBL, matchPlayers };
  if (typeof module !== 'undefined') module.exports = api; else root.SEASON = api;
})(typeof window !== 'undefined' ? window : globalThis);
