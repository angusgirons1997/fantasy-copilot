// Two-week matchups and big totals (15 Dec, from the 30 Nov - 13 Dec week 7 in both leagues):
// 1. Yahoo writes totals of 1,000 and up with a comma; the matchup reader kept dropping them (Boomers week 7: half the teams had no points).
// 2. Matchup dates come from the daily log of Yahoo's week number, never from Monday-to-Sunday Matchup Monster weeks the log contradicts.
// 3. The sync's live dates run through a matchup's second week. 4. The report never calls a score from incomplete totals Yahoo's.
// Run: node tools/test/t_weeks.js
'use strict';
const assert = require('assert'); const { JSDOM } = require('jsdom');
const w = new JSDOM('').window; global.DOMParser = w.DOMParser; global.window = global;
global.browser = { storage: { local: { get: async () => ({}), set: async () => {} } } };
require('../../firefox/names.js'); require('../../firefox/sync.js');
const R = require('../../firefox/replay.js'); const P = require('../../firefox/perfreport.js');
const { doc, build, LID } = require('./fixtures/perf_league.js');

// 1. comma totals
{ const row = (tid, n, v) => `<tr><td><a href="/nba/${LID}/${tid}">${n}</a></td><td>${v.fg}</td><td>.475</td><td>${v.p}</td><td>${v.r}</td><td>${v.s}</td></tr>`;
  const d = new w.DOMParser().parseFromString(`<table><thead><tr><th>Team</th><th>FGM/A*</th><th>FG%</th><th>PTS</th><th>REB</th><th>Score</th></tr></thead><tbody>${row('9', 'Mine', { fg: '434/914', p: '1,019', r: '375', s: '5' })}${row('2', 'Theirs', { fg: '1,002/2,110', p: '919', r: '1,383', s: '6' })}</tbody></table>`, 'text/html');
  const t = global.SYNC.parseLive(d, LID); assert.ok(t, 'table read');
  assert.strictEqual(t[0].st.p, 1019, 'points 1,019'); assert.strictEqual(t[1].st.r, 1383, 'rebounds 1,383'); assert.strictEqual(t[1].st.fg, 1002); assert.strictEqual(t[1].st.fga, 2110);
  console.log('✓ totals of 1,000 and up are read (1,019 points, 1,002/2,110 field goals)'); }

// Yahoo's Totals tab as read live on 2 Jan (Boomers): a starred attempts heading and a starred value are read, never worked out
{ const H = ['Team', 'FGM', 'FGA*', 'FG%', 'FTM', '3PTM', 'PTS', 'REB', 'AST', 'ST', 'BLK', 'TO', 'DD', '']; const row = (tid, v) => `<tr><td><a href="/nba/${LID}/${tid}">T${tid}</a></td>${v.map(x => `<td>${x}</td>`).join('')}</tr>`;
  const t = global.SYNC.parseLive(new w.DOMParser().parseFromString(`<table><thead><tr>${H.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${row(9, [168, 360, '.467*', 109, 43, 488, 169, 99, 31, 25, 41, 5, 8])}${row(4, [162, 347, '.467*', 64, 57, 445, 151, 107, 19, 15, 55, 4, 3])}</tbody></table>`, 'text/html'), LID);
  assert.deepStrictEqual([t[0].st.fga, t[0].st['fg%'], t[0].st.est, t[0].score, t[1].score], [360, 0.467, undefined, 8, 3]); const src = require('fs').readFileSync(require('path').join(__dirname, '../../firefox/sync.js'), 'utf8'); assert.strictEqual((src.match(/&date=totals`/g) || []).length, 2, 'both score reads ask for the Totals tab');
  assert.strictEqual(global.SYNC.weekGaps({ teams: { 1: { st: { fg: 5, 'fg%': 0.5, fga: 10, est: ['fga'] } }, 2: { st: { fg: 5, 'fg%': 0.5, fga: 10, est: ['fga'] } } } }), 2, 'a finished week with worked-out attempts is read again'); console.log('✓ live scores come from Yahoo\'s Totals tab; starred headings and values are read'); }

// 2. week dates from the log: week 7 ran 30 Nov - 13 Dec; Matchup Monster's 7-13 Dec week never stands in for it
const days = {}; const add = (from, to, wk) => { for (let d = from; d <= to; d = R.addDay ? R.addDay(d, 1) : new Date(new Date(d + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10)) days[d] = wk; };
add('2026-11-23', '2026-11-29', 6); add('2026-11-30', '2026-12-13', 7); add('2026-12-14', '2026-12-15', 8);
{ const mm = (s, e) => doc('mmforecast', LID, s, { start: s, end: e });
  const docs = build({ rosters: [{ date: '2026-12-08', week: 7 }], extra: [doc('weeklog', LID, 'days', { days }), mm('2026-11-30', '2026-12-06'), mm('2026-12-07', '2026-12-13')] });
  const tl = R.timeline(docs, LID);
  assert.deepStrictEqual([tl.weekDates[7].start, tl.weekDates[7].end, tl.weekDates[7].source], ['2026-11-30', '2026-12-13', 'yahoo-week-log'], 'week 7: ' + JSON.stringify(tl.weekDates[7]));
  assert.deepStrictEqual([tl.weekDates[6].start, tl.weekDates[6].end], ['2026-11-23', '2026-11-29'], 'week 6 from its logged days, never Matchup Monster\'s 30 Nov - 6 Dec week');
  assert.deepStrictEqual([tl.weekDates[8].start, tl.weekDates[8].end], ['2026-12-14', '2026-12-20'], 'week 8: the calendar week its logged days fall in');
  console.log('✓ week 7 is 30 Nov to 13 Dec from Yahoo\'s week log; Matchup Monster\'s Monday-to-Sunday weeks never replace it');
  // one logged day and nothing before it: the calendar week, and the report says the dates are assumed
  const tl2 = R.timeline(build({ rosters: [{ date: '2026-12-08', week: 7 }], extra: [mm('2026-12-07', '2026-12-13')] }), LID);
  assert.strictEqual(tl2.weekDates[7].source, 'yahoo-week-number-start-assumed'); }

// 2b. (16 Dec) before the week log existed: single days from the old advice log and roster reads. The unassigned calendar week goes to the
// matchup with clearly more games played league-wide; not clear = both left undated
{ const games = n => ({ 1: { st: {}, opp: '2', games: { total: n } }, 2: { st: {}, opp: '1', games: { total: n } } }); const one = (day, wk) => doc('legacyadvice', LID, day, { day, week: wk });
  const mk = (g7, g8) => build({ rosters: [{ date: '2026-12-08', week: 7 }], matchups: { 6: games(40), 7: games(g7), 8: games(g8) }, extra: [one('2026-11-23', 6), one('2026-11-26', 6), one('2026-12-14', 8)] });
  const a = R.timeline(mk(70, 42), LID).weekDates; assert.deepStrictEqual([a[6].end, a[7].start, a[7].end, a[7].source], ['2026-11-29', '2026-11-30', '2026-12-13', 'yahoo-week-number-and-games'], JSON.stringify(a));
  const b = R.timeline(mk(42, 41), LID).weekDates; assert.ok(!b[6] && !b[7] && b[8], 'not clear: undated ' + JSON.stringify(b));
  // no day logged in week 7 at all, and a one-week Matchup Monster read inside it: the whole gap or nothing, never a hole before week 8
  const mk2 = g7 => build({ matchups: { 6: games(40), 7: games(g7), 8: games(42) }, extra: [one('2026-11-23', 6), one('2026-12-15', 8), doc('mmforecast', LID, 'a', { start: '2026-11-30', end: '2026-12-06' })] });
  const c = R.timeline(mk2(70), LID).weekDates; assert.deepStrictEqual([c[6].end, c[7].start, c[7].end, c[8].start], ['2026-11-29', '2026-11-30', '2026-12-13', '2026-12-14'], JSON.stringify(c));
  const e = R.timeline(mk2(43), LID).weekDates; assert.ok(!e[7], 'not clear: undated ' + JSON.stringify(e));
  console.log('✓ a two-week matchup is dated from single logged days and the games played; left undated when that is not clear'); }

// 2c. the "fouls" mark, columns not shown, and a schedule that writes a team's name differently
{ const ix = R.dayIndex({ 'Zach Edey \u00a0fouls': [1, 10, 0, 12, 1, 0, 2, 4, 8, 2, 2, 1], 'Plain Guy': [1, 20, 2, 5, 5, 1, 0, 8, 15, 2, null, 3] });
  assert.strictEqual(R.lineOf(ix, 'Zach Edey').line.r, 12, 'results stored with the mark still count'); assert.strictEqual(R.lineOf(ix, 'Plain Guy').line.fta, null, 'a column not shown is unknown, not 0');
  const tl = R.timeline(build({ extra: [doc('nbaschedule', null, 'season', { by: { PHO: ['2026-11-24'], NOR: ['2026-11-25'] } })] }).filter((d, i, A) => d.type !== 'nbaschedule' || i === A.length - 1), LID);
  assert.ok(tl.sched.PHX && tl.sched.PHX.has('2026-11-24') && tl.sched.NOP, 'PHX and NOP find their games'); console.log('✓ foul-trouble marks, missing columns and team codes no longer lose results'); }

// 2d. the reader: names from the player's link, another league's columns when the selected one lacks free throws, your league put back
{ const head = ['Name', 'g', 'pts', '3', 'reb', 'ast', 'stl', 'blk', 'fg%', 'fga', 'ft%', 'fta', 'to']; const T = h => '<table><tr>' + h.map(x => '<td>' + x + '</td>').join('') + '</tr><tr>' + h.map(x => '<td>' + ({ Name: '<a href="/playerinfo.aspx?i=1">Zach Edey</a>&nbsp; <small title="foul trouble">fouls</small>', g: 1, pts: 10, 3: 0, reb: 12, ast: 1, stl: 0, blk: 2, 'fg%': '.500', fga: 8, 'ft%': '1.000', fta: 2, to: 1, fg: 4, ft: 2 }[x]) + '</td>').join('') + '</tr></table>';
  const D = h => new w.DOMParser().parseFromString(h, 'text/html'); const a = global.SYNC.rangeTable(D(T(head))); assert.deepStrictEqual(a.by, { 'Zach Edey': [1, 10, 0, 12, 1, 0, 2, 4, 8, 2, 2, 1] }); assert.deepStrictEqual(a.missing, []);
  const b = global.SYNC.rangeTable(D(T(['Name', 'g', 'pts', '3', 'reb', 'ast', 'stl', 'blk', 'fg', 'ft', 'to']))); assert.deepStrictEqual(b.missing, ['fg%', 'fga', 'ft%', 'fta']); assert.ok(b.core); assert.deepStrictEqual(b.by['Zach Edey'].slice(7, 11), [4, null, 2, null]);
  assert.deepStrictEqual(global.SYNC.rangeTable(D('<p>No games</p>')), { by: {}, missing: [], core: true }, 'no table at all: a day without games'); assert.strictEqual(global.SYNC.rangeTable(D('<table><tr><td>Name</td><td>Rank</td></tr></table>')), null, 'a player table without totals is a failed read');
  console.log('✓ player results: the name is his link, missing columns stay unknown, an empty day is not a failure'); }

// 3. the sync's dates: start confirmed by the log, the second week of a two-week matchup included
{ const s = global.SYNC.weekSpan(days, 7); assert.deepStrictEqual(s, { start: '2026-11-30', end: '2026-12-13', startSure: true, endSure: true });
  const part = Object.fromEntries(Object.entries(days).filter(([d]) => d <= '2026-12-09'));
  const p = global.SYNC.weekSpan(part, 7); assert.ok(p.startSure && p.start === '2026-11-30' && !p.endSure, 'mid-matchup: start sure, end open');
  console.log('✓ mid-matchup the sync starts week 7 on 30 Nov (a 7-day window is moved on a week at a time to cover the second week)'); }

// 4. the report: a category total missing -> Yahoo's own score, said so
{ const st = { p: 900, r: 300, fg: 400, fga: 900, to: 80 }; const op = { r: 310, fg: 380, fga: 860, to: 90 }; // their points were not read
  const docs = build({ rosters: [{ date: '2026-12-08', week: 7 }], matchups: { 7: { 1: { st, opp: '2', score: 2 }, 2: { st: op, opp: '1', score: 2 } } },
    extra: [doc('weeklog', LID, 'days', { days })] });
  const c = P.collect ? P.collect(docs, LID, { asOf: '2026-12-15' }) : null;
  const per = c ? (c.periods || []).find(x => x.week === 7) : null;
  if (per) { assert.deepStrictEqual(per.yahoo, { w: 2, l: 2, t: 0, from: 'yahoo-score' }, JSON.stringify(per.yahoo)); console.log('✓ a score from totals with a category missing is replaced by Yahoo\'s own score'); }
  else { const r = P.build(docs, { asOf: '2026-12-15', leagues: [{ lid: LID, name: 'Test' }], register: [], appVersion: 'x', now: '2026-12-15T00:00:00Z' }); const md = P.markdown(r);
    assert.match(md, /Actual Yahoo result: 2-2-0 \(Yahoo's score; a category total was not read\)/, md.split('\n').filter(l => /Actual|Matchup:/.test(l)).join(' | '));
    assert.match(md, /week 7 \(2026-11-30 to 2026-12-13\)/, 'report dates');
    console.log('✓ a score from totals with a category missing is replaced by Yahoo\'s own score, and the report shows 30 Nov to 13 Dec'); } }

// 5. attempts worked out from made / percentage (Yahoo didn't show them): Yahoo's own percentage decides, never called exact
{ const me = { fg: 400, fga: 851, 'fg%': 0.470, est: ['fga'] }, op = { fg: 380, fga: 800, 'fg%': 0.475 };
  const s = R.score(R.official(me), R.official(op), ['fg%']); assert.strictEqual(s.per['fg%'].me, 0.470, "Yahoo's shown 0.470, not 400/851");
  assert.ok(s.per['fg%'].reconstructed, 'marked'); console.log('✓ estimated attempts: Yahoo\'s shown FG% decides and the category is marked reconstructed'); }

// 6. the evidence copy on the PC: saving while copying never leaves a record behind, and an old gap is filled by the daily full send
(async () => { const E = require('../../firefox/evidence.js'); const base = E.memAdapter(); const wait = () => new Promise(r => setTimeout(r, 2));
  const ad = Object.assign({}, base, { get: async k => { const o = JSON.parse(JSON.stringify(await base.get(k))); await wait(); return o; }, set: async o => { await wait(); return base.set(o); } });
  const A = E.Archive(ad); const got = new Set(); const post = async b => { JSON.parse(b).revs.forEach(x => got.add(x.key)); return true; };
  for (let i = 0; i < 60; i += 6) await Promise.all([A.put([0, 1, 2, 3, 4, 5].map(j => ({ type: 'event', lid: '1', key: 'k' + (i + j), payload: { n: i + j }, observedAt: 1, completeness: 'complete' }))), E.mirror(A, post)]);
  await E.mirror(A, post); assert.strictEqual(got.size, 60, 'copied ' + got.size + ' of 60');
  got.clear(); await A.setMeta({ mirrorSeq: 9999, mirrorFull: 0 }); await E.mirror(A, post); assert.strictEqual(got.size, 60, 'the daily full send fills a gap');
  console.log('✓ PC evidence copy: nothing left behind when a save and a copy overlap; the daily full send fills old gaps'); })().catch(e => { console.error(e); process.exit(1); });
