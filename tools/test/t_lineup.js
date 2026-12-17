// Lineup setting, end to end: node tools/test/t_lineup.js <store export.json>
// On a real roster (any export with yr:, bx:, ysetp:), offline, with the page's clock at the export's own time:
//   nobody Yahoo tags out (O, INJ, SUSP, NA) is planned to start today, nor later unless Basketball Monster has him active that day
//   a game-time decision (GTD) starts only into a spot no healthy player with a game can fill
//   a player who's left your Yahoo roster is never planned to start
//   "Set lineups": what's sent, applied as Yahoo would, only shows "Done" when no reported day still needs attention; while it runs
//   the markers pulse, and a day Yahoo refused shows red
// Plus the Yahoo-side assignment on its own: only listed starters go in, never anyone out, never a gap filled from the bench list.
'use strict';
const fs = require('fs'); const path = require('path'); const { JSDOM } = require('jsdom'); const { render } = require('./render');
const { assign } = require(path.join(__dirname, '..', '..', 'firefox', 'yroster.js'));
const file = process.argv[2]; if (!file) { console.log('usage: node tools/test/t_lineup.js <store export.json>'); process.exit(1); }
const rep = JSON.parse(fs.readFileSync(file, 'utf8')); const base = rep.store || rep; const NOW = rep.at;
let bad = 0; const ok = (c, m, more) => { console.log((c ? '✓ ' : '✗ ') + m + (!c && more ? '\n    ' + String(more).slice(0, 500) : '')); if (!c) bad++; };
const clone = o => JSON.parse(JSON.stringify(o)); const HARD = /^(O|OUT|INJ|SUSP|NA|OFS)$/i;
const leagueArg = process.argv.indexOf('--league');
const league = leagueArg >= 0 ? process.argv[leagueArg + 1] : base.activeLeague;
const yk = Object.keys(base).find(k => k.startsWith('yr:') && base[k].rows && (!league || base[k].league === league));
if (!yk) { console.log('no Yahoo roster (yr:) for the selected league'); process.exit(1); }
const lid = yk.slice(3);
base.activeLeague = base[yk].league;
const latestRoster = store => {
  const reads = Object.values(store['ylu:' + lid] || {}).map(day => day.ts || 0);
  store[yk].ts = Math.max(Date.parse(NOW), store[yk].ts, ...reads) + 1;
  return store[yk].rows;
};
const tagOf = r => String(r.inj || '').trim().split(/\s/)[0];
const luRow = x => ({ name: x.name, slot: x.slot, pid: x.pid, locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '', inj: x.inj || '', elig: x.elig || [], team: x.team || '' });
async function run(store, lineupDay) { const r = await render(store, { now: NOW, lineupDay }); const pk = Object.keys(r.writes).find(k => k.startsWith('plan:')); const team = JSDOM.fragment('<div>' + ((r.pages.team || {}).html || '') + '</div>').firstChild;
  return { r, plan: pk ? r.writes[pk] : null, team, chips: [...team.querySelectorAll('.dchip')].map(b => ({ date: b.dataset.day, cls: b.className })) }; }
const openDays = plan => plan.days.filter(d => d.open && (d.start.length || d.bench.length));
const starts = (plan, n) => openDays(plan).filter(d => d.start.some(x => x === n)).map(d => d.date);
// the days a player tagged out on Yahoo starts wrongly (17 Dec 2026): today, unless his spot is locked already, and any later day Basketball
// Monster's own lineup doesn't start him
const NM = require(path.join(__dirname, '..', '..', 'firefox', 'names.js')) && global.NAMES || require(path.join(__dirname, '..', '..', 'firefox', 'names.js'));
const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(NOW));
const lockedIn = n => { const r = base[yk].rows.find(x => x.name === n); return !!(r && r.locked && r.slot !== 'BN'); };
const wrong = (store, plan, n) => starts(plan, n).filter(d => { if (d <= ET) return !lockedIn(n); const b = ((store['bbmlu:' + lid] || {}).days || {})[d]; return !(b && !b.bad && NM.pick(b.start || [], n)); });

(async () => {
  // ---- 1. the Yahoo side on its own ----
  { const R = (name, slot, o) => Object.assign({ pid: name, name, slot, elig: ['PG', 'Util', 'BN', 'IL'], locked: false, hasGame: true, inj: '' }, o || {});
    const rows = [R('A', 'PG'), R('Bout', 'BN', { inj: 'O' }), R('Cout', 'Util', { inj: 'O' }), R('D', 'BN'), R('Eil', 'IL', { inj: 'INJ' })];
    const { asg } = assign(rows, ['A', 'NotHere'], ['Bout', 'D'], [], []);
    ok(asg.A === 'PG', 'assign: a listed starter gets a starting spot');
    ok(asg.Bout === 'BN' && asg.Cout === 'BN', 'assign: nobody out goes into (or stays in) a starting spot, even with a starter missing', JSON.stringify(asg));
    ok(asg.D === 'BN', 'assign: a missing starter\'s spot is never filled from the bench list', JSON.stringify(asg));
    ok(asg.Eil === 'IL', 'assign: injured-list players stay on the injured list'); }

  // ---- 2. your roster as exported ----
  const y0 = base[yk]; const outNames = y0.rows.filter(r => HARD.test(tagOf(r))).map(r => r.name);
  const a = await run(clone(base)); ok(a.r.errors.length === 0 && a.plan, 'the season panel renders and plans the week', a.r.errors.join('\n'));
  if (!a.plan) { console.log('\nno plan: stopping'); process.exit(1); }
  const od = openDays(a.plan); console.log(`  open days: ${od.map(d => d.date).join(', ') || 'none'} · out on Yahoo: ${outNames.join(', ') || 'nobody'}`);
  ok(outNames.every(n => !wrong(base, a.plan, n).length), 'nobody Yahoo tags out is planned to start today, or later without Basketball Monster', outNames.map(n => n + ': ' + wrong(base, a.plan, n).join(',')).join('; '));
  const today = od[0]; if (!today) { console.log('\nno open day with games in this export: the rest needs one'); process.exit(bad ? 1 : 0); }
  const healthy = today.start.filter(n => { const r = y0.rows.find(x => x.name === n); return r && !tagOf(r) && !r.locked; }); // a locked player (game under way) can't be moved
  // Basketball Monster's Team Lineup Schedule for the open days (owner, 29 Nov: it chooses): the export's own copy if it has one, else
  // this plan's starters, so every check below runs on Basketball Monster's lineup
  if (!base['bbmlu:' + lid]) base['bbmlu:' + lid] = { ts: Date.parse(NOW), days: Object.fromEntries(od.map(d => [d.date, { start: d.start.map(n => ({ name: n })), bench: d.bench.map(n => ({ name: n })), out: [] }])) };
  { const c0 = await run(clone(base)); ok(openDays(c0.plan).every(d => d.src === 'bbm'), "every open day's starters come from Basketball Monster's lineup", openDays(c0.plan).map(d => d.date + ':' + d.src).join(', '));
    }

  // ---- 3. a healthy starter turns out on Yahoo ----
  if (healthy.length) { const s = clone(base); const n = healthy[0]; latestRoster(s).find(r => r.name === n).inj = 'O'; const b = await run(s, today.date);
    ok(!wrong(s, b.plan, n).length, `${n} tagged out on Yahoo: not started today; later days follow Basketball Monster`, wrong(s, b.plan, n).join(','));
    const row = [...b.team.querySelectorAll('.lu .lrow')].find(el => el.textContent.includes(n));
    ok(row && /Out on Yahoo \(O\)/.test(row.textContent), 'the Team page says why: "Out on Yahoo (O)"');
    const bbmHad = ((s['bbmlu:' + lid].days[today.date] || {}).start || []).some(x => (x.name || x) === n);
    const said = (b.team.textContent.match(/[^.]*(?:\.[^.]*)*? (?:is|are) out on Yahoo: benched/) || [''])[0];
    if (bbmHad) ok(said.includes(n), 'the page says he is out on Yahoo and benched', said);
    const bd3 = b.plan.days.find(d => d.date === today.date), up = bd3.start.filter(x => !today.start.includes(x));
    ok(up.length <= 1 && (!up.length || /takes the free spot/.test(b.team.textContent)), 'his spot goes to one bench player, and the page says so', JSON.stringify(up)); }

  // ---- 4. Basketball Monster decides who sits: a game-time decision it starts, starts; a spot its starters leave free is filled from the bench ----
  if (healthy.length) { const n = healthy[0]; const c0b = await run(clone(base));
    { const s = clone(base); latestRoster(s).find(r => r.name === n).inj = 'GTD'; const b = await run(s); const d = openDays(b.plan).find(x => x.date === today.date);
      ok(d && d.start.includes(n), `${n} GTD on Yahoo, active on Basketball Monster: starts`, d && JSON.stringify(d.start)); }
    { const s = clone(base); const bd = s['bbmlu:' + lid].days[today.date]; bd.start = bd.start.filter(x => x.name !== n); bd.bench = bd.bench.concat([{ name: n }]); const b = await run(s); const d = openDays(b.plan).find(x => x.date === today.date);
      const t0 = openDays(c0b.plan).find(x => x.date === today.date);
      ok(d && t0 && d.start.length === t0.start.length, `${n} benched by Basketball Monster with a spot free: the spot is filled from the bench (owner, 1 Dec: a full lineup)`, d && JSON.stringify(d.start));
      ok(/takes the free spot|take the free spots/.test(b.team.textContent), 'the Lineup page says who takes the free spot'); }
    { const s = clone(base); s['bbmlu:' + lid].days[today.date].bad = 'Basketball Monster shows 9 active, 8 shaded'; const b = await run(s); const d = openDays(b.plan).find(x => x.date === today.date);
      ok(d && d.src === 'yahoo' && /Yahoo's lineup is kept for this day/.test(b.team.textContent), "an unreadable Basketball Monster day keeps Yahoo's lineup and says so", d && d.src); } }

  // ---- 5. a starter you've dropped on Yahoo (Basketball Monster still lists him) ----
  if (healthy.length) { const s = clone(base); const n = healthy[healthy.length - 1]; s[yk].rows = latestRoster(s).filter(r => r.name !== n); const b = await run(s);
    ok(!starts(b.plan, n).length, `${n} no longer on your Yahoo roster: never planned to start`, starts(b.plan, n).join(',')); }

  // ---- 6. "Set lineups", as Yahoo would apply it ----
  { const s = clone(base); const t0 = Date.parse(NOW); const lu = {};
    // each open day as Yahoo shows it, with one planned starter left on the bench so the day needs a change
    od.forEach(d => { const rows = s[yk].rows.map(r => Object.assign(luRow(r), { hasGame: d.date === y0.date ? !!r.hasGame : d.start.concat(d.bench).includes(r.name) })); lu[d.date] = { ts: t0 - 60e3, rows, empty: [] }; });
    // the day to test on: the first open day with a planned starter whose game hasn't locked (on a day where every starter is
    // locked, nothing can be moved, so the day needs no change and is rightly never red)
    const movable = d => d.start.find(n => { const r = lu[d.date].rows.find(x => x.name === n); return r && r.slot !== 'BN' && !/^IL/.test(r.slot) && !r.locked; });
    const td = od.find(d => movable(d)) || today; const n0 = movable(td);
    if (n0) { const r = lu[td.date].rows.find(x => x.name === n0); r.slot = 'BN'; }
    s['ylu:' + lid] = lu; const b = await run(s); const chip = c => (b.chips.find(x => x.date === c) || {}).cls || '';
    ok(!n0 || / chg/.test(chip(td.date)), `before: ${td.date} needs a change (${n0} is on the bench on Yahoo)`, chip(td.date));
    // what "Set lineups" sends, applied the way Yahoo would
    const sent = openDays(b.plan); const after = clone(lu);
    sent.forEach(d => { const e = after[d.date]; if (!e) return; const { asg } = assign(e.rows, d.start, d.bench, [], e.empty); e.rows.forEach(r => { if (asg[r.pid]) r.slot = asg[r.pid]; }); e.ts = t0 + 30e3; });
    const s2 = clone(s); s2['ylu:' + lid] = after; const id = t0 + 1e3;
    // while it runs: markers pulse
    { const s3 = clone(s); s3.yWeek = { id, lid, days: sent.map(d => d.date), done: false, results: [], beat: id }; const c = await run(s3);
      ok(sent.every(d => / busy/.test((c.chips.find(x => x.date === d.date) || {}).cls || '') || !d.start.length), 'while Set runs, each day still to do pulses', JSON.stringify(c.chips)); }
    // a day Yahoo refused: red
    if (n0) { const s4 = clone(s); s4.yWeek = { id, lid, days: [td.date], done: true, results: [{ date: td.date, ok: false, msg: 'Yahoo said: test refusal' }] }; const c = await run(s4);
      ok(/ fail/.test((c.chips.find(x => x.date === td.date) || {}).cls || ''), 'a day Yahoo refused shows red', JSON.stringify(c.chips)); }
    else console.log('  - refused-day check skipped: every planned starter on every open day is locked');
    s2.yWeek = { id, lid, days: sent.map(d => d.date), done: true, results: sent.map(d => ({ date: d.date, ok: true, changes: 1 })) };
    const c = await run(s2); const greens = sent.filter(d => d.start.length).map(d => ({ d: d.date, cls: (c.chips.find(x => x.date === d.date) || {}).cls || '' }));
    const pending = greens.filter(g => / chg/.test(g.cls));
    ok(greens.length && greens.every(g => / (?:ok|chg)(?: |$)/.test(g.cls)), 'after Set: each day is confirmed or needs attention', JSON.stringify(greens));
    ok(pending.length ? /still needs? attention on Yahoo/.test(c.team.textContent) && !/Done: all/.test(c.team.textContent) : /Done: all \d+ days? set on Yahoo and checked/.test(c.team.textContent), 'the summary agrees with the day markers');
    ok(outNames.every(nm => { const r = after[today.date].rows.find(x => x.name === nm); return !r || r.locked || r.slot === 'BN' || /^IL/.test(r.slot) || !r.hasGame; }), 'after Set, nobody out is in a starting spot with a game', outNames.join(', ')); }

  console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0); })();
